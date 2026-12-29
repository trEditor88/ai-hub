// 도시 시뮬레이션: 네트워크, 유틸리티, 커버리지, 오염, 지가, 교통, 수요, 성장, 경제, 이벤트
import { NAME } from './brand.js';
import { W, H, TERRAIN, ROAD, ZONE_REACH, LOT_REACH, RULES, SEATS, SEAT_KINDS, ROAD_TYPES, ZONE_STATS, BUILDINGS, MILESTONES, MILESTONES_V1, START_MONEY, CITY_PROBLEMS, isHW, TOLL, RAIL, APT } from './config.js';
import { World, DIRS, REBUILD, HEAL } from './world.js';
import { crisisFactor, crisisTick } from './disaster.js';
import { MUTINY, startMutiny, startGrand, rollMutiny } from './mutiny.js';
import { ensureNation, nationTick, nationStats } from './nation.js';

const isZoned = (b) => !b.def;
// 물가·활주로·선로에 맞춰 그린 시설은 길 쪽으로 돌리지 않는다
const FIXED = new Set(['airbase', 'navalbase', 'armybase', 'missilebase']);
const turnable = (b) => !b.def || !(b.def.nearWater || b.def.rail || b.def.airport || FIXED.has(b.type));
// 구역 건물이 자라며 이웃과 합쳐질 때 바라는 땅 크기: [가로, 세로, 몫] (나머지는 한 칸 그대로). 수치는 칸 수에 비례하므로 도시 숫자는 그대로다
const LOT_WISH = {
  1: [null, [[2, 1, 0.35]], [[2, 1, 0.4], [2, 2, 0.1]], [[2, 2, 0.35], [3, 2, 0.15], [2, 1, 0.25]]],
  2: [null, [[2, 1, 0.4]], [[2, 1, 0.3], [2, 2, 0.15]], [[2, 2, 0.3], [2, 1, 0.2]]],
  3: [null, [[2, 1, 0.45], [2, 2, 0.1]], [[2, 2, 0.35], [2, 1, 0.2], [3, 2, 0.1]], [[2, 2, 0.35], [3, 2, 0.25]]],
};
const hash01 = (x, y, k) => { const n = Math.imul(x * 374761393 + y * 668265263 + k * 1442695041, 1274126177); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 반경 감쇠 커널 캐시: (반경, 건물 폭, 높이) → [dx, dy, d/r ...]
// 건물마다 Math.hypot 을 수백 번 부르던 것을 한 번 계산해 재사용한다
const KERNELS = new Map();
function kernel(r, bw, bh) {
  const key = `${r}|${bw}|${bh}`;
  let k = KERNELS.get(key);
  if (k) return k;
  const out = [], cx = bw / 2, cy = bh / 2;
  for (let dy = Math.floor(cy - r); dy <= Math.ceil(cy + r); dy++) {
    for (let dx = Math.floor(cx - r); dx <= Math.ceil(cx + r); dx++) {
      const d = Math.hypot(dx + 0.5 - cx, dy + 0.5 - cy);
      if (d < r) out.push(dx, dy, d / r);
    }
  }
  k = new Float32Array(out);
  KERNELS.set(key, k);
  return k;
}

// 행복도가 LEAVE 아래인 집에서는 주민이 조금씩 떠난다. 건물이 무너지지는 않고, 아무리 불행해도 반은 남는다.
// 하루에 떠나는 몫은 0.4%까지. 이 규칙이 없던 때 저장한 도시에는 1년(360일)에 걸쳐 서서히 걸린다 (state.mood.ease 0→1)
const LEAVE = 35, LEAVE_MAX = 0.5, LEAVE_RATE = 0.004, EASE_DAYS = 360;
export class Game {
  constructor(world, state) {
    this.world = world;
    this.state = state || {
      money: START_MONEY, day: 0, tax: { r: 9, c: 9, i: 9 }, milestone: 0,
      demand: { r: 50, c: 15, i: 25 }, cityName: NAME, msv: 2, rules: RULES,
    };
    const st = this.state;
    // 예전 저장본(7단계 마일스톤)의 번호를 새 단계표의 같은 인구 단계로 옮긴다
    if (st.msv !== 2) {
      const pop = MILESTONES_V1[Math.min(st.milestone | 0, MILESTONES_V1.length - 1)];
      let k = 0;
      while (k + 1 < MILESTONES.length && MILESTONES[k + 1].pop <= pop) k++;
      st.milestone = k; st.msv = 2;
    }
    if (st.tollRate == null) st.tollRate = TOLL.def;
    // 새 규칙: 길에 닿아야 돌아가고, 전기·물은 길과 건물로만 흐르고, 역은 이어진 동네에만, 학교·병원·경찰·소방에는 정원이 있다
    this.strict = st.rules >= 2;
    world.reach = this.strict ? LOT_REACH : ZONE_REACH;
    this.seats = new Map(); // 시설 id → { need, cap } (돌보는 주민 / 정원)
    this.lines = new Map(); // 기차역 id → { need, have } (둘레 통근 주민 / 노선으로 갈 수 있는 일자리)
    const old = !!state && !(st.mood && st.mood.ease >= 0); if (!st.mood || !(st.mood.ease >= 0)) st.mood = { ease: old ? 0 : 1 };
    this.gone = 0; this.why = [];
    this.stats = {};
    this.shortage = {}; // 도시 문제별 부족 정도 0~1
    this.nuis = new Float32Array(world.N);
    // BFS/계산용 재사용 버퍼 (틱마다 새로 할당하지 않음)
    this.qbuf = new Int32Array(world.N);
    this.vis = new Int32Array(world.N);
    this.visStamp = 0;
    this.jam = new Float32Array(world.N);
    this.jamTmp = new Float32Array(world.N);
    ensureNation(this.state);
    this.events = []; // UI 알림 큐
    this.zoneTiles = [];
    this.recomputeAll();
    if (old && this.stats.pop > 100 && this.stats.happiness < LEAVE) this.notify(`🧳 이제 행복도가 ${LEAVE}%보다 낮으면 주민이 조금씩 떠나요. 이 도시에는 1년에 걸쳐 서서히 적용됩니다`, 'info');
  }

  // at: 알림을 눌렀을 때 화면을 옮길 칸 { x, y }
  notify(text, kind = 'info', at = null, group = null) { this.events.push({ text, kind, at, group }); } // group: { id, n, text(n) } 같은 일이 이어지면 알림 하나에 수만 더한다 (ui.js toast)

  // 시설(구역 건물이 아닌 것)만 모은 목록: 시설은 구조가 바뀔 때만 생기고 없어진다 → 수천 채를 매번 훑지 않는다
  facilities() {
    const w = this.world;
    if (this._facVer !== w.structVersion || !this._fac) { this._facVer = w.structVersion; this._fac = w.buildings.filter((b) => b.def); }
    return this._fac;
  }

  // 길에 닿아 돌아가는 시설인가 (새 규칙). 일하는 사람이 없는 공원, 전기·물만 보내는 시설은 길이 없어도 된다
  works(b) { return !this.strict || b.door >= 0 || !b.def || !b.def.jobs || ((b.def.powerOut || b.def.waterOut) && !b.def.serve); }
  // 둘레에 길이나 다른 건물이 있나: 전기·물이 드나들 수 있는 자리
  linked(b) {
    const w = this.world;
    for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) {
      const ix = x >= b.x && x < b.x + b.w, iy = y >= b.y && y < b.y + b.h;
      if (ix === iy || !w.inb(x, y)) continue; // 안쪽과 대각선 모서리는 뺀다
      const i = y * W + x;
      if (w.road[i] || w.bld[i]) return true;
    }
    return false;
  }

  // 지을 자리를 고르는 동안 미리 알려 줄 문제 (새 규칙). 없으면 ''
  siteWarn(type, x, y) {
    const def = BUILDINGS[type], w = this.world;
    if (!this.strict || !def) return '';
    const b = { def, x, y, w: def.w, h: def.h, door: -1 };
    for (let k = 0; k < def.w; k++) for (const yy of [y - 1, y + def.h]) if (w.inb(x + k, yy) && w.connected[yy * W + x + k]) b.door = 0;
    for (let k = 0; k < def.h; k++) for (const xx of [x - 1, x + def.w]) if (w.inb(xx, y + k) && w.connected[(y + k) * W + xx]) b.door = 0;
    if (!this.works(b)) return '밖으로 이어진 길에 안 닿아 멈춰 있게 돼요';
    if ((def.powerOut || def.waterOut || def.power || def.water) && !this.linked(b)) return '길이나 건물에 안 닿아 전기·물이 안 통해요';
    return '';
  }

  spot(b) { return { x: b.x + (b.w - 1) / 2, y: b.y + (b.h - 1) / 2 }; }

  // 구조 변경 직후 호출
  recomputeAll() {
    this.computeRoads(true);
    this.computeRail();
    this.computeUtilities();
    this.computeCoverage();
    this.computePollution(true);
    this.computeTraffic();
    this.computeLandValue();
    this.computeStats();
  }

  // ───────── 도로 연결 & 접근성 ─────────
  // 구조(도로·구역·건물 배치)가 바뀌었을 때만 다시 계산한다 (world.version 으로 판단)
  computeRoads(force = false) {
    const w = this.world, N = w.N;
    if (!force && this._roadsVer === w.structVersion) return;
    this._roadsVer = w.structVersion;
    const conn = w.connected; conn.fill(0);
    const q = this.qbuf, road = w.road;
    let qt = 0;
    // 맵 가장자리의 고속도로만 외부 연결점
    const seed = (i) => { if (isHW(road[i]) && !conn[i]) { conn[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
    for (let h = 0; h < qt; h++) {
      const i = q[h], x = i % W;
      let j;
      if (x + 1 < W) { j = i + 1; if (road[j] && !conn[j]) { conn[j] = 1; q[qt++] = j; } }
      if (x > 0) { j = i - 1; if (road[j] && !conn[j]) { conn[j] = 1; q[qt++] = j; } }
      if (i + W < N) { j = i + W; if (road[j] && !conn[j]) { conn[j] = 1; q[qt++] = j; } }
      if (i >= W) { j = i - W; if (road[j] && !conn[j]) { conn[j] = 1; q[qt++] = j; } }
    }
    // roadDist: 아무 도로까지 거리 / access: 연결된 도로까지 거리 (클로저 없이 이웃을 직접 펼친다)
    const terrain = w.terrain, WATER = TERRAIN.WATER, REACH = ZONE_REACH;
    const bfs = (seedRoadOnly, distArr, srcArr) => {
      distArr.fill(255);
      if (srcArr) srcArr.fill(-1);
      let t = 0;
      for (let i = 0; i < N; i++) {
        if (seedRoadOnly ? road[i] > 0 : conn[i] === 1) { distArr[i] = 0; if (srcArr) srcArr[i] = i; q[t++] = i; }
      }
      for (let h = 0; h < t; h++) {
        const i = q[h], nd = distArr[i] + 1;
        if (nd > REACH) continue;
        const x = i % W, src = srcArr ? srcArr[i] : 0;
        for (let k = 0; k < 4; k++) {
          let j;
          if (k === 0) { if (x + 1 >= W) continue; j = i + 1; }
          else if (k === 1) { if (x === 0) continue; j = i - 1; }
          else if (k === 2) { j = i + W; if (j >= N) continue; }
          else { j = i - W; if (j < 0) continue; }
          if (terrain[j] === WATER || road[j]) continue;
          if (distArr[j] > nd) { distArr[j] = nd; if (srcArr) srcArr[j] = src; q[t++] = j; }
        }
      }
    };
    bfs(true, w.roadDist, null);
    const ad = this._ad && this._ad.length === N ? this._ad : (this._ad = new Uint8Array(N));
    bfs(false, ad, w.accessSrc);
    for (let i = 0; i < N; i++) w.access[i] = ad[i] <= w.reach ? 1 : 0;
    for (const b of w.buildings) this.computeDoor(b);
    // 성장 후보 타일 목록
    this.zoneTiles = [];
    for (let i = 0; i < N; i++) if (w.zone[i]) this.zoneTiles.push(i);
  }

  // 건물의 출입 도로(door): 인접한 연결 도로 우선, 없으면 구역 접근 BFS의 출처 도로
  computeDoor(b) {
    const w = this.world, conn = w.connected, ad = this._ad;
    let best = -1, bd = 999;
    for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) {
      const x = b.x + dx, y = b.y + dy, i = y * W + x;
      if (bd > 1) {
        if (x + 1 < W && conn[i + 1]) { best = i + 1; bd = 1; }
        else if (x > 0 && conn[i - 1]) { best = i - 1; bd = 1; }
        else if (y + 1 < H && conn[i + W]) { best = i + W; bd = 1; }
        else if (y > 0 && conn[i - W]) { best = i - W; bd = 1; }
      }
      if (ad && ad[i] < bd && w.accessSrc[i] >= 0) { bd = ad[i] + 1; best = w.accessSrc[i]; }
    }
    b.door = bd <= (this.strict ? 1 : ZONE_REACH + 1) ? best : -1;
    w.restyle(b, 'face', this.faceOf(b));
  }

  // 앞면이 볼 쪽: 닿아 있는 길 중 큰 길, 같으면 많이 닿은 쪽(그래도 같으면 2D 에서 보이는 두 면 먼저). 길에 안 닿았으면 드나드는 길 쪽
  faceOf(b) {
    if (!turnable(b)) return 0;
    const w = this.world, road = w.road, sq = b.w === b.h, par = b.def || b.w > b.h ? 0 : 1; // 길쭉한 땅은 긴 쪽이 앞이다
    let best = 0, top = 0;
    for (let f = 0; f < 4; f++) {
      if (!sq && (f & 1) !== par) continue;
      const n = f & 1 ? b.h : b.w, fx = f === 1 ? b.x + b.w : b.x - 1, fy = f === 0 ? b.y + b.h : b.y - 1;
      let rank = 0, cnt = 0;
      for (let k = 0; k < n; k++) {
        const x = f & 1 ? fx : b.x + k, y = f & 1 ? b.y + k : fy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = road[y * W + x];
        if (t) { cnt++; rank = Math.max(rank, isHW(t) ? 0.5 : ROAD_TYPES[t].rank); }
      }
      const s = cnt ? rank * 100 + cnt * 10 + (3 - f) : 0;
      if (s > top) { top = s; best = f; }
    }
    if (top) return best;
    if (!(b.door >= 0)) return sq ? 0 : par;
    const dx = (b.door % W) + 0.5 - b.x - b.w / 2, dy = ((b.door / W) | 0) + 0.5 - b.y - b.h / 2;
    if (sq ? Math.abs(dx) > Math.abs(dy) : par) return dx > 0 ? 1 : 3;
    return dy >= 0 ? 0 : 2;
  }

  // ───────── 철도 ─────────
  // 선로를 연결 요소로 나누고, 기차역이 어느 노선에 붙었는지 본다.
  // 노선이 '운행 중'이려면 역이 2개 이상이거나 맵 가장자리(외부 노선)에 닿아야 한다
  computeRail() {
    const w = this.world, N = w.N, rail = w.rail;
    if (this._railVer === w.structVersion) return;
    this._railVer = w.structVersion;
    const comp = this.railComp && this.railComp.length === N ? this.railComp : (this.railComp = new Int32Array(N));
    comp.fill(-1);
    const q = this.qbuf, edge = [], tiles = [];
    let id = 0;
    for (let s = 0; s < N; s++) {
      if (!rail[s] || comp[s] !== -1) continue;
      let t = 0, onEdge = false;
      comp[s] = id; q[t++] = s;
      for (let h = 0; h < t; h++) {
        const i = q[h], x = i % W, y = (i / W) | 0;
        tiles.push(i);
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) onEdge = true;
        let j;
        if (x + 1 < W) { j = i + 1; if (rail[j] && comp[j] === -1) { comp[j] = id; q[t++] = j; } }
        if (x > 0) { j = i - 1; if (rail[j] && comp[j] === -1) { comp[j] = id; q[t++] = j; } }
        if (i + W < N) { j = i + W; if (rail[j] && comp[j] === -1) { comp[j] = id; q[t++] = j; } }
        if (i >= W) { j = i - W; if (rail[j] && comp[j] === -1) { comp[j] = id; q[t++] = j; } }
      }
      edge.push(onEdge);
      id++;
    }
    const stations = new Array(id).fill(0);
    for (const b of w.buildings) {
      b.railComp = -1;
      if (!b.def || !b.def.rail) continue;
      // 역 둘레 한 칸에 선로가 있으면 그 노선에 연결
      for (let dy = -1; dy <= b.h && b.railComp < 0; dy++) for (let dx = -1; dx <= b.w; dx++) {
        if (dx >= 0 && dx < b.w && dy >= 0 && dy < b.h) continue;
        const x = b.x + dx, y = b.y + dy;
        if (!w.inb(x, y)) continue;
        const c = comp[w.idx(x, y)];
        if (c >= 0) { b.railComp = c; if (this.works(b)) stations[c]++; break; }
      }
    }
    for (const b of w.buildings) b.railOk = b.railComp >= 0 && this.works(b) && (stations[b.railComp] >= 2 || edge[b.railComp]);
    this.railLines = { count: id, edge, stations };
    this.railTiles = tiles.length;
  }

  // ───────── 전력 & 수도 ─────────
  buildingUse(b, kind) {
    const def = b.def;
    if (b.abandoned) return 0;
    if (def) return def.apt && def[kind] ? Math.round(def[kind] * (0.5 + 0.25 * b.level)) : def[kind] || 0;
    return ZONE_STATS[b.zone][kind][b.level] * b.w * b.h * Math.max(0.3, b.occ);
  }

  computeUtilities() {
    const w = this.world, N = w.N, q = this.qbuf;
    // 연결 요소(도로·건물·구역으로 이어진 덩어리)는 구조가 바뀔 때만 다시 라벨링
    const ver = w.structVersion + (this.strict ? w.lotVersion : 0);
    if (this._compVer !== ver || !this.comp || this.comp.length !== N) {
      this._compVer = ver;
      const comp = this.comp && this.comp.length === N ? this.comp : new Int32Array(N);
      comp.fill(-1);
      const road = w.road, bld = w.bld, zone = w.zone;
      const strict = this.strict; // 새 규칙: 빈 구역은 전기·물이 지나가지 못한다
      const conduit = (i) => road[i] > 0 || bld[i] !== null || (!strict && zone[i] > 0);
      let id = 0;
      for (let s = 0; s < N; s++) {
        if (comp[s] !== -1 || !conduit(s)) continue;
        let t = 0;
        comp[s] = id; q[t++] = s;
        for (let h = 0; h < t; h++) {
          const i = q[h], x = i % W;
          let j;
          if (x + 1 < W) { j = i + 1; if (comp[j] === -1 && conduit(j)) { comp[j] = id; q[t++] = j; } }
          if (x > 0) { j = i - 1; if (comp[j] === -1 && conduit(j)) { comp[j] = id; q[t++] = j; } }
          if (i + W < N) { j = i + W; if (comp[j] === -1 && conduit(j)) { comp[j] = id; q[t++] = j; } }
          if (i >= W) { j = i - W; if (comp[j] === -1 && conduit(j)) { comp[j] = id; q[t++] = j; } }
        }
        id++;
      }
      this.comp = comp;
      this._flow = { powerOut: new Map(), waterOut: new Map() };
    }
    const comp = this.comp, bs = w.buildings, n = bs.length;
    // 건물마다 필요한 값(사용량·방문·공급 여부)을 번호로 찾는 배열에 모은다: 칸을 훑는 동안 건물 객체를 건드리지 않는다
    let T = this._ut;
    if (!T || T.cap < n || T.at.length !== N) {
      const cap = Math.ceil(n * 1.25) + 64;
      T = this._ut = { cap, at: new Int32Array(N), pw: new Float64Array(cap), wt: new Float64Array(cap), seen: new Uint8Array(cap), on: new Uint8Array(cap) };
    }
    const at = T.at, seen = T.seen, on = T.on; // at: 칸 → 건물 번호 + 1 (0 = 없음)
    at.fill(0);
    for (let k = 0; k < n; k++) {
      const b = bs[k];
      T.pw[k] = this.buildingUse(b, 'power'); T.wt[k] = this.buildingUse(b, 'water');
      const i0 = b.y * W + b.x;
      for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) at[i0 + dy * W + dx] = k + 1;
    }
    // 공급량이 모자라 끊긴 건물 수와 그중 한 곳 (생산 시설과 이어져 있는데도 못 받은 경우만)
    const outage = { power: { n: 0, at: null }, water: { n: 0, at: null } };

    const distribute = (kind, outKey, use, grid, active) => {
      grid.fill(0); seen.fill(0); on.fill(0);
      let supplyTotal = 0, useTotal = 0;
      const producers = new Map(); // comp -> [건물 번호]
      const first = new Map();     // comp -> [건물 번호] : 전기를 먼저 받는 급수 시설
      for (let k = 0; k < n; k++) {
        const b = bs[k], def = b.def;
        useTotal += use[k];
        if (!def) continue;
        if (def[outKey] && active(b)) {
          const c = comp[b.y * W + b.x];
          if (!producers.has(c)) producers.set(c, []);
          producers.get(c).push(k);
          on[k] = 1;
          supplyTotal += def[outKey];
        }
        if (kind === 'power' && def.waterOut && def.power) {
          const c = comp[b.y * W + b.x];
          if (!first.has(c)) first.set(c, []);
          first.get(c).push(k);
        }
      }
      const out = outage[kind];
      for (const [c, prods] of producers) {
        let remain = 0;
        for (const k of prods) { remain += bs[k].def[outKey]; seen[k] = 1; }
        const give = (k) => {
          seen[k] = 1;
          const need = use[k];
          if (remain >= need) { remain -= need; on[k] = 1; }
          else if (out.n++ === 0) out.at = this.spot(bs[k]);
        };
        // 급수 시설에 전기가 먼저: 멀리 있다는 이유로 펌프가 꺼지면 정전이 곧바로 도시 전체 단수로 번진다
        for (const k of first.get(c) || []) if (!seen[k]) give(k);
        const order = this.flowOrder(outKey, c, prods.map((k) => bs[k]));
        for (let h = 0; h < order.length; h++) {
          const i = order[h], k = at[i];
          grid[i] = remain > 0 ? 1 : 0;
          if (k !== 0 && seen[k - 1] === 0) give(k - 1);
        }
      }
      for (let i = 0; i < N; i++) { const k = at[i]; if (k !== 0 && on[k - 1] === 1) grid[i] = 2; }
      return { supply: supplyTotal, use: useTotal };
    };

    // 발전소는 화재 중이 아니면 가동, 펌프는 전력 필요
    const p = distribute('power', 'powerOut', T.pw, w.power, (b) => !b.burning);
    for (let k = 0; k < n; k++) bs[k].powered = on[k] === 1;
    const wt = distribute('water', 'waterOut', T.wt, w.water, (b) => !b.burning && (!b.def.power || b.powered));
    for (let k = 0; k < n; k++) {
      const b = bs[k], def = b.def;
      b.watered = on[k] === 1;
      // 자원을 쓰지 않는 시설은 공급된 것으로 본다
      if (def && !def.power) b.powered = true;
      if (def && !def.water) b.watered = true;
    }
    // 빈 구역은 통로가 아니지만, 바로 옆까지 공급이 왔으면 정보 보기에서 '들어오면 받는 자리'로 칠한다
    if (this.strict) for (const i of this.zoneTiles) {
      if (at[i]) continue;
      const x = i % W, near = (g) => (x + 1 < W && comp[i + 1] >= 0 && g[i + 1] > 0) || (x > 0 && comp[i - 1] >= 0 && g[i - 1] > 0) || (i + W < N && comp[i + W] >= 0 && g[i + W] > 0) || (i >= W && comp[i - W] >= 0 && g[i - W] > 0);
      if (near(w.power)) w.power[i] = 1;
      if (near(w.water)) w.water[i] = 1;
    }
    this.util = { powerSupply: p.supply, powerUse: p.use, waterSupply: wt.supply, waterUse: wt.use };
    this.outage = outage;
  }

  // 생산 시설에서 가까운 순서로 늘어놓은 칸 목록 (공급은 이 순서대로, 모자라면 끝에서부터 끊긴다).
  // 순서는 연결 구조와 생산 시설이 그대로면 변하지 않으므로, 날마다 너비 우선 탐색을 다시 하지 않고 캐시해 둔다
  flowOrder(outKey, c, prods) {
    let sig = '';
    for (const b of prods) sig += `${b.id},`;
    const cache = this._flow[outKey], hit = cache.get(c);
    if (hit && hit.sig === sig) return hit.order;
    const w = this.world, N = w.N, q = this.qbuf, vis = this.vis, comp = this.comp;
    const stamp = ++this.visStamp;
    let t = 0;
    for (const b of prods) for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) { const i = w.idx(b.x + dx, b.y + dy); vis[i] = stamp; q[t++] = i; }
    for (let h = 0; h < t; h++) {
      const i = q[h], x = i % W;
      let j;
      if (x + 1 < W) { j = i + 1; if (vis[j] !== stamp && comp[j] === c) { vis[j] = stamp; q[t++] = j; } }
      if (x > 0) { j = i - 1; if (vis[j] !== stamp && comp[j] === c) { vis[j] = stamp; q[t++] = j; } }
      if (i + W < N) { j = i + W; if (vis[j] !== stamp && comp[j] === c) { vis[j] = stamp; q[t++] = j; } }
      if (i >= W) { j = i - W; if (vis[j] !== stamp && comp[j] === c) { vis[j] = stamp; q[t++] = j; } }
    }
    const order = q.slice(0, t);
    cache.set(c, { sig, order });
    return order;
  }

  // 정전·단수 알림: 시작할 때, 계속되면 30일마다, 풀리면 한 번
  reportOutage() {
    const day = this.state.day;
    const mem = this._outMem || (this._outMem = { power: { told: false, day: -99 }, water: { told: false, day: -99 } });
    for (const [kind, bad, good] of [
      ['power', (n) => `⚡ 정전! 전력이 모자라 건물 ${n}곳의 전기가 끊겼습니다`, '⚡ 전력 공급이 정상으로 돌아왔습니다'],
      ['water', (n) => `💧 단수! 수도가 모자라 건물 ${n}곳의 물이 끊겼습니다`, '💧 수도 공급이 정상으로 돌아왔습니다'],
    ]) {
      const o = this.outage[kind], m = mem[kind];
      if (o.n) {
        if (day - m.day >= (m.told ? 30 : 10)) { this.notify(bad(o.n.toLocaleString()), 'bad', o.at); m.day = day; m.told = true; }
      } else if (m.told) { m.told = false; this.notify(good, 'good'); }
    }
  }

  // ───────── 정원과 노선 (새 규칙) ─────────
  // 칸마다 사는 주민·일자리 수. 여러 칸 건물은 칸 수로 나눈다
  people() {
    const w = this.world, P = this._pp && this._pp.pop.length === w.N ? this._pp : (this._pp = { pop: new Float32Array(w.N), jobs: new Float32Array(w.N) });
    P.pop.fill(0); P.jobs.fill(0);
    for (const b of w.buildings) {
      if (!(b.pop > 0) && !(b.jobs > 0)) continue;
      const n = b.w * b.h;
      for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) { const i = (b.y + dy) * W + b.x + dx; P.pop[i] = (b.pop || 0) / n; P.jobs[i] = (b.jobs || 0) / n; }
    }
    return P;
  }
  around(b, fn) { // 시설 범위 안의 칸마다 fn(칸)
    const k = kernel(b.def.radius, b.w, b.h);
    for (let n = 0; n < k.length; n += 3) { const x = b.x + k[n], y = b.y + k[n + 1]; if (x >= 0 && y >= 0 && x < W && y < H) fn(y * W + x); }
  }
  // 겹치는 학교 둘은 주민을 정원 비율대로 나눠 맡는다. 5일마다, 또는 가동 중인 시설이 바뀌면 다시 센다
  computeSeats(act) {
    let sig = '';
    for (const b of act) sig += `${b.id}:${b.railComp >= 0 ? b.railComp : ''},`;
    const pop = this.stats.pop || 0;
    if (sig === this._seatSig && this.state.day % 5 && Math.abs(pop - this._seatPop) <= pop * 0.1) return;
    this._seatSig = sig; this._seatPop = pop;
    const P = this.people(), N = this.world.N, seats = new Map(), lines = new Map();
    const W0 = this._sw && this._sw.length === N ? this._sw : (this._sw = new Float32Array(N));
    for (const kind in SEAT_KINDS) {
      const list = act.filter((b) => b.def.cover === kind && SEATS[b.type]);
      if (!list.length) continue;
      W0.fill(0);
      for (const b of list) { const c = SEATS[b.type]; this.around(b, (i) => { W0[i] += c; }); }
      for (const b of list) { const c = SEATS[b.type]; let need = 0; this.around(b, (i) => { if (P.pop[i]) need += P.pop[i] * c / W0[i]; }); seats.set(b.id, { need: Math.round(need), cap: c }); }
    }
    // 기차역: 같은 노선의 다른 역 둘레(내 둘레와 겹치는 곳은 뺀다) 일자리 수만큼만 통근차가 준다. 맵 밖으로 나가는 노선은 바깥 일자리가 넉넉하다
    const rail = act.filter((b) => b.def.rail);
    for (const b of rail) {
      let need = 0, have = 0;
      const stamp = ++this.visStamp, vis = this.vis;
      this.around(b, (i) => { vis[i] = stamp; need += P.pop[i]; });
      need = Math.round(need * 0.6);
      if (this.railLines.edge[b.railComp]) have = Infinity;
      else for (const o of rail) if (o !== b && o.railComp === b.railComp) this.around(o, (i) => { if (vis[i] !== stamp) { vis[i] = stamp; have += P.jobs[i]; } });
      lines.set(b.id, { need, have: Math.round(have) });
    }
    this.seats = seats; this.lines = lines;
  }
  // 정원·노선 때문에 남는 효과 0~1 (자잘한 변화로 범위를 날마다 다시 칠하지 않게 5% 단위)
  seatFactor(b) {
    const s = this.seats.get(b.id), l = this.lines.get(b.id);
    const f = s && s.need > s.cap ? s.cap / s.need : l && l.have < l.need ? l.have / l.need : 1;
    return Math.ceil(f * 20 - 1e-9) / 20;
  }
  crowd(b) { const s = this.seats.get(b.id); return s ? s.need / s.cap : 0; }
  // 정원을 넘긴 시설을 종류별로: { kind, n, need, cap, at(가장 붐비는 곳) }
  overfull(over = 1.15) {
    const out = [];
    if (!this.strict || !this.seats.size) return out;
    for (const kind in SEAT_KINDS) {
      let n = 0, top = 0, best = null;
      for (const b of this.facilities()) {
        const s = b.def.cover === kind && this.seats.get(b.id);
        if (s && s.need > s.cap * over) { n++; if (s.need / s.cap > top) { top = s.need / s.cap; best = b; } }
      }
      if (n) out.push({ kind, n, top, at: this.spot(best), icon: SEAT_KINDS[kind][0], name: SEAT_KINDS[kind][1] });
    }
    return out.sort((a, b) => b.top - a.top);
  }

  // ───────── 서비스 커버리지 ─────────
  computeCoverage() {
    const w = this.world, act = [], open = [];
    let sig = `${w.structVersion}`;
    for (const b of this.facilities()) {
      const def = b.def;
      if (!def.cover || b.burning || !this.works(b)) continue;
      if (def.power && !b.powered) continue;
      if (def.rail && !b.railOk) continue; // 노선에 연결되지 않은 역은 대중교통 효과 없음
      open.push(b);
    }
    if (this.strict) this.computeSeats(open);
    for (const b of open) {
      const f = crisisFactor(this, b) * (this.strict ? this.seatFactor(b) : 1); // 재난으로 포화된 병원·소방서는 효과가 준다
      act.push([b, f]); sig += f < 1 ? `,${b.id}:${f}` : `,${b.id}`;
    }
    if (sig === this._covSig) return; // 가동 중인 시설이 어제와 같으면 범위도 같다
    this._covSig = sig;
    for (const k in w.cov) w.cov[k].fill(0);
    for (const [b, f] of act) {
      const def = b.def;
      const arr = w.cov[def.cover], k = kernel(def.radius, b.w, b.h);
      for (let n = 0; n < k.length; n += 3) {
        const x = b.x + k[n], y = b.y + k[n + 1];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const v = (1 - k[n + 2] * 0.6) * f, i = y * W + x;
        if (v > arr[i]) arr[i] = v;
      }
    }
  }

  // ───────── 오염 ─────────
  // 오염은 천천히 변하므로 도로·시설 배치가 바뀌었거나 5일마다만 다시 계산 (구역 건물의 성장·화재 진압 반영)
  // (world.version 은 성장 중인 도시에서 거의 매일 바뀌어 건너뛰기가 되지 않았다)
  computePollution(force = false) {
    const w = this.world;
    if (!force && this._polVer === w.structVersion && this.state.day % 5 !== 0) return;
    this._polVer = w.structVersion;
    w.pol.fill(0);
    for (const b of w.buildings) {
      let s = 0, r = 0;
      const def = b.def;
      if (def && def.pol) { s = def.pol; r = def.polR; if (b.burning) s = 0; }
      else if (!def && b.zone === 3 && !b.abandoned) { s = (10 + b.level * 8) * b.w * b.h; r = 4 + b.level; }
      if (!s) continue;
      const k = kernel(r, b.w, b.h);
      for (let n = 0; n < k.length; n += 3) {
        const x = b.x + k[n], y = b.y + k[n + 1];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        w.pol[y * W + x] += s * (1 - k[n + 2]);
      }
    }
    for (let i = 0; i < w.N; i++) {
      let p = w.pol[i];
      if (w.tree[i]) p *= 0.6;
      p *= 1 - w.cov.park[i] * 0.35;
      w.pol[i] = clamp(p, 0, 100);
    }
  }

  // ───────── 교통 (혼잡을 반영한 경로 배정) ─────────
  // 예전 방식은 목적지에서 너비 우선 탐색(BFS) 한 번으로 만든 '최단 칸 수' 트리 하나에 모든 차를 실었다.
  // 그래서 길이가 같은 우회로가 있어도 탐색 순서상 먼저 잡힌 한 줄로만 몰렸다.
  // 지금은 (1) 도로 종류별 속도와 혼잡도(BPR 함수)로 칸마다 통행 시간을 매기고 (2) 다익스트라로 최소 시간 경로를 찾고
  // (3) 날마다 새 배정을 기존 교통량에 일부만 섞는다(연속 평균법). 막히는 길은 비용이 올라 다음 배정에서 비어 있는 길로 넘어가고,
  // 여러 날에 걸쳐 경로들 사이의 통행 시간이 비슷해지는 균형(사용자 균형)으로 수렴한다.
  buildRoadGraph() {
    const w = this.world, N = w.N, road = w.road, conn = w.connected;
    if (this._graphVer === w.structVersion && this.G) return false;
    this._graphVer = w.structVersion;
    // nodeOf 는 새로 만든다: 이전 그래프의 교통량을 옮길 때 옛 매핑이 필요하다
    const nodeOf = new Int32Array(N).fill(-1);
    let M = 0;
    for (let i = 0; i < N; i++) if (road[i] && conn[i]) nodeOf[i] = M++;
    const tile = new Int32Array(M), nb = new Int32Array(M * 4).fill(-1);
    const base = new Float32Array(M), cap = new Float32Array(M), toll = new Uint8Array(M), edge = [];
    // 넓은 도로: 폭 방향으로 묶인 칸들은 대표 칸(grp) 하나의 혼잡도를 함께 쓴다 → 용량이 칸 수만큼 늘어난다
    w.computeWide();
    const grp = new Int32Array(M), gcap = new Float32Array(M);
    for (let i = 0; i < N; i++) {
      const n = nodeOf[i];
      if (n < 0) continue;
      tile[n] = i;
      const x = i % W, y = (i / W) | 0, rt = ROAD_TYPES[road[i]];
      base[n] = 1 / rt.speed; cap[n] = rt.cap; toll[n] = rt.toll ? 1 : 0;
      if (x + 1 < W) nb[n * 4] = nodeOf[i + 1];
      if (x > 0) nb[n * 4 + 1] = nodeOf[i - 1];
      if (y + 1 < H) nb[n * 4 + 2] = nodeOf[i + W];
      if (y > 0) nb[n * 4 + 3] = nodeOf[i - W];
      if (rt.hw && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) edge.push(n);
    }
    for (let n = 0; n < M; n++) {
      const i = tile[n];
      let g = n;
      if (w.wLen[i]) {
        const r = nodeOf[i - w.wPos[i] * (w.wAxis[i] === 1 ? W : 1)];
        if (r >= 0) g = r;
      }
      grp[n] = g; gcap[g] += cap[n];
    }
    const old = this.G;
    this.G = {
      M, nodeOf, tile, nb, base, cap, toll, grp, gcap, gflow: new Float32Array(M), edge: Int32Array.from(edge),
      cost: new Float32Array(M), dist: new Float32Array(M), parent: new Int32Array(M), order: new Int32Array(M),
      amt: new Float32Array(M), hn: new Int32Array(M * 5 + 16), hd: new Float32Array(M * 5 + 16),
      pass: new Float32Array(M), fre: new Float32Array(M), aonP: new Float32Array(M), aonF: new Float32Array(M),
    };
    // 구조가 바뀌어도 남아 있는 칸의 교통량은 이어받아 차가 갑자기 사라지지 않게 한다
    if (old) for (let n = 0; n < M; n++) {
      const o = old.nodeOf[tile[n]];
      if (o >= 0) { this.G.pass[n] = old.pass[o]; this.G.fre[n] = old.fre[o]; }
    }
    return true;
  }

  // 목적지 집합에서 거꾸로 다익스트라 → 출발지 수요를 경로 트리를 따라 목적지까지 쌓는다 (전량 배정)
  assign(seeds, out) {
    const G = this.G, M = G.M, nb = G.nb, cost = G.cost, dist = G.dist, parent = G.parent, order = G.order, amt = G.amt;
    const hn = G.hn, hd = G.hd;
    dist.fill(Infinity); parent.fill(-2);
    let hs = 0, no = 0;
    // 이진 힙 (지연 삭제)
    const push = (n, d) => {
      let k = hs++;
      while (k > 0) { const p = (k - 1) >> 1; if (hd[p] <= d) break; hn[k] = hn[p]; hd[k] = hd[p]; k = p; }
      hn[k] = n; hd[k] = d;
    };
    for (let s = 0; s < seeds.length; s++) { const n = seeds[s]; if (n >= 0 && dist[n] !== 0) { dist[n] = 0; parent[n] = -1; push(n, 0); } }
    while (hs > 0) {
      const n = hn[0], d = hd[0];
      // pop
      const ln = hn[--hs], ld = hd[hs];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= hs) break;
        if (c + 1 < hs && hd[c + 1] < hd[c]) c++;
        if (hd[c] >= ld) break;
        hn[k] = hn[c]; hd[k] = hd[c]; k = c;
      }
      hn[k] = ln; hd[k] = ld;
      if (d > dist[n]) continue;
      order[no++] = n;
      const cn = cost[n];
      for (let e = n * 4, ee = e + 4; e < ee; e++) {
        const m = nb[e];
        if (m < 0) continue;
        const nd = d + (cn + cost[m]) * 0.5;
        if (nd < dist[m]) { dist[m] = nd; parent[m] = n; if (hs < hn.length) push(m, nd); }
      }
    }
    // 먼 칸부터 부모 쪽으로 수요를 넘겨 누적 (건물마다 경로를 따라 걷지 않아도 됨: O(칸 수))
    for (let k = no - 1; k >= 0; k--) {
      const n = order[k], f = amt[n];
      if (!f) continue;
      out[n] += f;
      const p = parent[n];
      if (p >= 0) amt[p] += f;
      amt[n] = 0;
    }
    amt.fill(0);
  }

  computeTraffic() {
    const w = this.world, N = w.N;
    const fresh = this.buildRoadGraph();
    const G = this.G, M = G.M, nodeOf = G.nodeOf;
    w.traffic.fill(0); w.freight.fill(0);
    if (!M) { this.trafficTotal = 0; this.jamRatio = 0; this.tollFlow = 0; return; }
    const transit = w.cov.transit;
    // 출발지·목적지를 한 번만 모아 둔다 (배정을 여러 번 반복해도 건물을 다시 훑지 않게)
    const jobs = [], shops = [], homeN = [], homeW = [], homeS = [], freN = [], freW = [];
    for (const b of w.buildings) {
      if (!(b.door >= 0) || b.abandoned) continue;
      const n = nodeOf[b.door];
      if (n < 0) continue;
      if (b.jobs > 0) jobs.push(n);
      if (b.pop > 0) {
        const tr = transit[b.y * W + b.x];
        homeN.push(n); homeW.push(b.pop * 0.55 * (1 - tr * 0.35)); homeS.push(b.pop * 0.2 * (1 - tr * 0.2));
      }
      if (b.def) continue;
      if (b.zone === 2) { shops.push(n); freN.push(n); freW.push(b.jobs * 0.15); }
      else if (b.zone === 3) { freN.push(n); freW.push(b.jobs * 0.5); }
    }
    for (let e = 0; e < G.edge.length; e++) jobs.push(G.edge[e]);
    const tollT = (this.state.tollRate || 0) * TOLL.timePerWon;
    const iter = (this._tIter = (this._tIter || 0) + 1);
    // 칸별 통행 시간: 기본(1/속도) × BPR 혼잡 계수 + 통행료 + 아주 작은 흔들림(동률 경로 사이에서 한쪽으로만 쏠리지 않게)
    const setCost = () => {
      const { base, toll, pass, fre, cost, grp, gcap } = G;
      const gf = this.groupFlow();
      for (let n = 0; n < M; n++) {
        const g = grp[n];
        let x = gf[g] / gcap[g];
        if (x > 2.5) x = 2.5;
        const x2 = x * x;
        const h = (Math.imul(n + 1, 2654435761) ^ Math.imul(iter, 40503)) >>> 0;
        cost[n] = base[n] * (1 + 0.15 * x2 * x2) * (1 + (h % 1000) * 0.00006) + (toll[n] ? tollT : 0);
      }
    };
    const run = () => {
      const { amt, aonP, aonF } = G;
      aonP.fill(0); aonF.fill(0);
      setCost();
      // 출퇴근: 집 → 가장 가까운(시간 기준) 일자리 또는 외부. 대중교통 범위 안이면 일부는 기차·버스로
      for (let k = 0; k < homeN.length; k++) amt[homeN[k]] += homeW[k];
      this.assign(jobs, aonP);
      if (shops.length) {
        for (let k = 0; k < homeN.length; k++) amt[homeN[k]] += homeS[k];
        this.assign(shops, aonP);
      }
      // 화물: 산업·상업 → 외부
      if (G.edge.length) {
        for (let k = 0; k < freN.length; k++) amt[freN[k]] += freW[k];
        this.assign(G.edge, aonF);
      }
    };
    const blend = (a) => {
      const { pass, fre, aonP, aonF } = G;
      for (let n = 0; n < M; n++) { pass[n] += (aonP[n] - pass[n]) * a; fre[n] += (aonF[n] - fre[n]) * a; }
    };
    if (fresh) {
      // 도로망이 바뀐 직후: 같은 날 안에서 몇 번 반복해 균형에 가깝게 맞춘다 (연속 평균: 1, 1/2, 1/3 …)
      for (let k = 1; k <= 4; k++) { run(); blend(1 / k); }
    } else { run(); blend(0.3); }
    let total = 0, jammed = 0, tollFlow = 0;
    const gf = this.groupFlow();
    for (let n = 0; n < M; n++) {
      // 넓은 도로는 폭 전체의 교통량을 차로(칸) 용량 비율대로 고르게 나눠 보여 준다
      const i = G.tile[n], g = G.grp[n], own = G.pass[n] + G.fre[n];
      const v = g === n && G.gcap[g] === G.cap[n] ? own : gf[g] * (G.cap[n] / G.gcap[g]);
      w.traffic[i] = v; w.freight[i] = own > 0 ? G.fre[n] * (v / own) : 0;
      total += v;
      if (v > G.cap[n]) jammed++;
      if (G.toll[n]) tollFlow += v;
    }
    let roads = 0;
    for (let i = 0; i < N; i++) if (w.road[i]) roads++;
    this.trafficTotal = total;
    this.jamRatio = roads ? jammed / roads : 0;
    this.tollFlow = tollFlow;
  }

  // 넓은 도로 묶음별 교통량 합 (대표 칸 자리에 쌓는다)
  groupFlow() {
    const { M, grp, pass, fre, gflow } = this.G;
    gflow.fill(0);
    for (let n = 0; n < M; n++) gflow[grp[n]] += pass[n] + fre[n];
    return gflow;
  }

  congestion(i) {
    const w = this.world;
    return w.road[i] ? w.traffic[i] / ROAD_TYPES[w.road[i]].cap : 0;
  }

  // ───────── 지가 ─────────
  // 혐오시설: 주변 지가 하락
  computeNuisance() {
    const w = this.world, n = this.nuis, act = [];
    let sig = `${w.structVersion}`;
    for (const b of this.facilities()) if (b.def.nuis && !b.burning) { act.push(b); sig += `,${b.id}`; }
    if (sig === this._nuisSig) return;
    this._nuisSig = sig;
    n.fill(0);
    for (const b of act) {
      const def = b.def;
      const k = kernel(def.nuisR + Math.max(b.w, b.h) / 2, b.w, b.h);
      for (let m = 0; m < k.length; m += 3) {
        const x = b.x + k[m], y = b.y + k[m + 1];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        n[y * W + x] += def.nuis * (1 - k[m + 2]);
      }
    }
  }

  // 도시 문제: 인구 대비 처리 시설 용량이 모자라면 부족 정도(0~1)가 오른다
  computeServices() {
    const cap = {};
    for (const b of this.facilities()) {
      const def = b.def;
      if (!def.serve || b.burning || !this.works(b)) continue;
      if (def.power && !b.powered) continue;
      for (const k in def.serve) cap[k] = (cap[k] || 0) + def.serve[k];
    }
    // 국가 안보: 군 기지 기본값 + 보유 전력(국방력) × 40명
    const ns = this.nationStats || {};
    cap.defense = (cap.defense || 0) + Math.round((ns.power || 0) * 40);
    const pop = this.stats.pop || 0, list = [];
    for (const p of CITY_PROBLEMS) {
      const have = cap[p.id] || 0, uncovered = pop - p.from - have;
      const sev = uncovered > 0 ? clamp(uncovered / Math.max(300, pop * 0.15), 0, 1) : 0;
      this.shortage[p.id] = sev;
      list.push({ ...p, have, need: Math.max(0, pop - p.from), sev, active: pop >= p.from * 0.7 });
    }
    this.problems = list;
  }

  computeLandValue() {
    const w = this.world, mw = W, mh = H, water = TERRAIN.WATER; // 맵 크기는 모듈 변수라 반복문 안에서는 지역 상수로
    this.computeNuisance();
    let cityLv = 0;
    for (const p of CITY_PROBLEMS) cityLv += p.lv * (this.shortage[p.id] || 0);
    // 3×3 이웃 중 최대 혼잡도: 가로/세로 두 번의 최대값 필터 (타일당 9번 조회 → 6번 비교)
    const cg = this.jam, hm = this.jamTmp, road = w.road;
    for (let i = 0; i < w.N; i++) cg[i] = road[i] ? w.traffic[i] / ROAD_TYPES[road[i]].cap : 0;
    for (let y = 0; y < mh; y++) {
      const r0 = y * mw;
      for (let x = 0; x < mw; x++) {
        const i = r0 + x;
        let m = cg[i];
        if (x > 0 && cg[i - 1] > m) m = cg[i - 1];
        if (x + 1 < mw && cg[i + 1] > m) m = cg[i + 1];
        hm[i] = m;
      }
    }
    const { park, police, fire, health, edu } = w.cov, { terrain, lv, waterProx, pol } = w, nuis = this.nuis;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      if (terrain[i] === water) { lv[i] = 0; continue; }
      let jam = hm[i];
      if (y > 0 && hm[i - mw] > jam) jam = hm[i - mw];
      if (y + 1 < mh && hm[i + mw] > jam) jam = hm[i + mw];
      const v = 30 + park[i] * 18 + police[i] * 8 + fire[i] * 6 + health[i] * 9 + edu[i] * 9
        + waterProx[i] * 8 - pol[i] * 0.8 - clamp(jam - 0.7, 0, 1.5) * 12 - nuis[i] - cityLv;
      lv[i] = clamp(v, 0, 100);
    }
  }

  // ───────── 통계 & 수요 ─────────
  // ───────── 아파트 증축 ─────────
  // 다음 레벨로 올리는 비용과 조건. 지가·서비스는 건물 한가운데 칸 기준
  aptUpgrade(b) {
    const def = b.def, w = this.world;
    if (!def || !def.apt) return null;
    if (b.level >= APT.max) return { max: true };
    const i = w.idx(b.x + (b.w >> 1), b.y + (b.h >> 1)), c = w.cov;
    const cost = Math.round(def.cost * APT.upMul[b.level]);
    const needLv = APT.lv[b.level], needSvc = b.level + 1 >= APT.svc;
    const lvOk = w.lv[i] >= needLv, svcOk = !needSvc || (c.edu[i] > 0.1 && c.health[i] > 0.1);
    const msg = !b.powered || !b.watered ? '전력·수도가 필요합니다'
      : !lvOk ? `지가 ${needLv} 이상 필요 · 현재 ${Math.round(w.lv[i])}`
      : !svcOk ? '교육·의료 시설 범위 안이어야 합니다'
      : this.state.money < cost ? '자금이 부족합니다' : '';
    return { cost, needLv, needSvc, ok: !msg, msg };
  }

  upgradeApt(b) {
    const u = this.aptUpgrade(b);
    if (!u || !u.ok) return false;
    const def = b.def;
    this.state.money -= u.cost;
    // 입주민 수는 그대로 두고 정원만 늘린다 (occ 를 새 정원 기준으로 다시 계산)
    b.occ = Math.min(1, (b.occ * def.apt.pop[b.level]) / def.apt.pop[b.level + 1]);
    this.world.touch(b);
    b.level++;
    this.world.version++;
    this.recomputeAll();
    return true;
  }

  computeStats() {
    const w = this.world;
    this.computeServices();
    let probHap = 0;
    for (const p of CITY_PROBLEMS) probHap += p.hap * (this.shortage[p.id] || 0);
    let pop = 0, jobsC = 0, jobsI = 0, jobsS = 0, happySum = 0, homes = 0;
    let upkeep = 0, roadTiles = 0, incomeB = 0;
    const counts = { r: 0, c: 0, i: 0 };
    // 세금을 내는 주민·일자리: 정전·단수된 곳은 빠진다 (방금 들어선 건물은 다음 날 공급 계산 전까지 봐준다)
    let payPop = 0, payC = 0, payI = 0;
    const bad = { 전력: 0, 수도: 0, 오염: 0, 병원: 0, 치안: 0, 학교: 0 }; let room = 0, empty = 0; // 불행한 까닭(인구로 단 몫) · 빈집
    const happyOf = (b) => {
      const i = w.idx(b.x, b.y), c = w.cov;
      let hp = 40 + w.lv[i] * 0.35 + c.health[i] * 10 + c.police[i] * 6 * (1 - (this.shortage.crime || 0)) + c.edu[i] * 5 - w.pol[i] * 0.35 - probHap;
      if (!b.powered) { hp -= 25; bad.전력 += 25 * b.pop; }
      if (!b.watered) { hp -= 25; bad.수도 += 25 * b.pop; }
      bad.오염 += w.pol[i] * 0.35 * b.pop; bad.병원 += (1 - c.health[i]) * 10 * b.pop; bad.치안 += (1 - c.police[i]) * 6 * b.pop; bad.학교 += (1 - c.edu[i]) * 5 * b.pop;
      b.happy = clamp(hp, 0, 100);
      happySum += b.happy * b.pop; homes += b.pop;
    };
    for (const b of w.buildings) {
      const def = b.def;
      if (def) {
        upkeep += def.upkeep;
        // 아파트: 전력·수도·도로가 이어져 있어야 입주한다
        if (def.apt) {
          b.pop = b.powered && b.watered && !b.burning && b.door >= 0 ? Math.round(def.apt.pop[b.level] * b.occ) : 0;
          pop += b.pop; payPop += b.pop; counts.r++;
          if (b.pop > 0) happyOf(b);
        }
        const works = this.works(b);
        b.jobs = b.powered && !b.burning && works ? def.jobs : 0;
        jobsS += b.jobs;
        // 기업 시설은 전력·수도가 공급될 때만 매출이 발생한다
        if (def.revenue && works && b.powered && b.watered && !b.burning) incomeB += def.revenue * (def.rail && !b.railOk ? 0.3 : 1) / 30;
        continue;
      }
      const st = ZONE_STATS[b.zone], area = b.w * b.h; // 수치는 한 칸 기준
      const live = !b.abandoned && !b.burning;
      b.pop = live ? Math.round(st.pop[b.level] * area * b.occ) : 0;
      b.jobs = live ? Math.round(st.jobs[b.level] * area * b.occ) : 0;
      const served = (b.powered && b.watered) || b.age <= 1;
      if (b.zone === 1) {
        pop += b.pop; counts.r++;
        if (live && b.age > 40) { room += st.pop[b.level] * area; empty += st.pop[b.level] * area - b.pop; }
        if (served) payPop += b.pop;
        if (b.pop > 0) happyOf(b);
      } else if (b.zone === 2) { jobsC += b.jobs; counts.c++; if (served) payC += b.jobs; }
      else { jobsI += b.jobs; counts.i++; if (served) payI += b.jobs; }
    }
    // 도로 유지비는 구조가 바뀔 때만 다시 합산
    if (this._roadUpVer !== w.structVersion) {
      this._roadUpVer = w.structVersion;
      let n = 0, up = 0;
      let rl = 0;
      for (let i = 0; i < w.N; i++) {
        if (w.road[i]) { n++; up += ROAD_TYPES[w.road[i]].upkeep; }
        if (w.rail[i]) rl++;
      }
      this._roadTiles = n; this._roadUp = up; this._railUp = rl * RAIL.upkeep;
    }
    roadTiles = this._roadTiles; upkeep += this._roadUp + this._railUp;
    // 정부종합청사: 행정 효율로 시설·도로 유지비 5% 절감
    if (this.facilities().some((b) => b.type === 'govcomplex' && b.powered && this.works(b))) upkeep *= 0.95;
    // 국방비 (무기 유지비 · 편대 임무 · 국방 정책 반영)
    const ns = nationStats(this);
    this.nationStats = ns;
    upkeep += ns.upkeep;
    const crisis = this.state.crisis;
    happySum -= homes * (ns.happyPenalty + (crisis ? crisis.shock : 0) + (this.state.mutiny ? MUTINY.hap : 0));
    const t = this.state.tax;
    let happiness = homes ? happySum / homes : 60;
    happiness = clamp(happiness - Math.max(0, t.r - 9) * 2.5 - Math.max(0, (t.c + t.i) / 2 - 9) * 1.2, 0, 100);
    this.hapShift = homes ? happiness - (happySum / homes + ns.happyPenalty + (crisis ? crisis.shock : 0) + (this.state.mutiny ? MUTINY.hap : 0)) : 0; // 집집마다 다르지 않은 몫(세금·국방·위기)
    const why = Object.entries(bad).map(([k, v]) => [k, homes ? v / homes : 0]).concat(CITY_PROBLEMS.map((p) => [p.name, p.hap * (this.shortage[p.id] || 0)]), [['높은 세금', Math.max(0, t.r - 9) * 2.5 + Math.max(0, (t.c + t.i) / 2 - 9) * 1.2], ['국방·위기', ns.happyPenalty + (crisis ? crisis.shock : 0) + (this.state.mutiny ? MUTINY.hap : 0)]]);
    this.why = why.filter((q) => q[1] > 3).sort((a, b) => b[1] - a[1]).slice(0, 2).map((q) => q[0]);
    const workers = pop * 0.6;
    const jobs = jobsC + jobsI + jobsS;
    const incomeR = payPop * t.r * 0.010, incomeC = payC * t.c * 0.018, incomeI = payI * t.i * 0.016;
    // 통행료: 톨게이트를 지나는 하루 교통량 × 요금
    const incomeT = (this.tollFlow || 0) * (this.state.tollRate || 0) * TOLL.perUnit;
    this.stats = {
      pop, jobsC, jobsI, jobsS, jobs, workers, unemployed: Math.max(0, workers - jobs),
      happiness, counts, roadTiles, vacant: room ? empty / room : 0,
      incomeDay: incomeR + incomeC + incomeI + incomeB + incomeT, incomeR, incomeC, incomeI, incomeB, incomeT,
      upkeepMonth: upkeep, military: ns.upkeep, roadUp: this._roadUp, railUp: this._railUp,
    };
  }

  computeDemand() {
    const s = this.stats, t = this.state.tax, d = this.state.demand;
    let R = 45 + (100 * (s.jobs - s.workers)) / (s.workers + 40) + (s.happiness - 50) * 0.6 - (t.r - 9) * 5;
    R -= (s.vacant || 0) * 150; // 빈집이 많으면 새 집을 찾지 않는다
    if (s.pop < 60) R += 25;
    let C = 15 + (100 * (s.pop * 0.12 - s.jobsC)) / (s.jobsC + 30) - (t.c - 9) * 5;
    // 공항: 관광객이 상업 수요를 늘린다 (지방 공항 +6, 국제공항 +14, 최대 +24)
    let air = 0;
    for (const b of this.facilities()) { const d = b.def; if (d.airport && b.powered && this.works(b)) air += d.airport === 2 ? 14 : 6; }
    C += Math.min(24, air);
    let I = 25 + (100 * (s.pop * 0.22 + s.jobsC * 0.4 - s.jobsI)) / (s.jobsI + 40) - (t.i - 9) * 5;
    R = clamp(R, -100, 100); C = clamp(C, -100, 100); I = clamp(I, -100, 100);
    d.r = d.r * 0.7 + R * 0.3; d.c = d.c * 0.7 + C * 0.3; d.i = d.i * 0.7 + I * 0.3;
  }

  // ───────── 성장 ─────────
  growth() {
    const w = this.world, d = this.state.demand;
    const dem = [0, d.r, d.c, d.i];
    const tries = Math.min(this.zoneTiles.length, 12 + (this.zoneTiles.length / 5) | 0);
    let spawned = false, room = 2 + this.zoneTiles.length / 1500; // room: 하루에 합칠 수 있는 채 수
    for (let k = 0; k < tries; k++) {
      const i = this.zoneTiles[(Math.random() * this.zoneTiles.length) | 0];
      const z = w.zone[i];
      if (!z) continue;
      const b = w.bld[i];
      if (!b) {
        if (!w.access[i] || (this.strict && this._ad[i] !== 1) || w.terrain[i] === TERRAIN.WATER || dem[z] <= 0) continue;
        if (w.ruinAt[i] && w.ruinAt[i].age < REBUILD) continue; // 잔해를 치우는 동안은 새로 들어서지 않는다
        if (Math.random() > (dem[z] / 100) * 0.55) continue;
        const src = w.accessSrc[i];
        if (src >= 0 && this.congestion(src) > 2.2) continue;
        const x = i % W, y = (i / W) | 0;
        const nb = w.addBuilding(`z${z}`, x, y, { zone: z });
        w.startSite(nb);
        this.computeDoor(nb);
        spawned = true;
      } else if (isZoned(b) && !b.abandoned && !b.burning) {
        if (room >= 1 && Math.random() < 0.05 && this.mergeLots(b)) { room--; continue; }
        if (b.level >= 3 || !b.powered || !b.watered || b.age < 25 || dem[z] < -15 || b.occ < 0.95) continue;
        const lv = w.lv[i], c = w.cov;
        let ok = false;
        if (b.level === 1) ok = lv >= 35;
        else if (z === 1) ok = lv >= 55 && c.edu[i] > 0.1 && c.health[i] > 0.1;
        else ok = lv >= 50 && c.edu[i] > 0.1;
        // 여러 칸짜리는 칸 수만큼 자주 뽑히므로 그만큼 확률을 나눈다
        if (ok && Math.random() < 0.18 / (b.w * b.h)) { w.touch(b); b.level++; b.occ = 0.5; b.age = 0; w.version++; w.startSite(b); }
      }
    }
    return spawned;
  }

  // ───────── 땅 합치기 ─────────
  // 같은 구역·같은 레벨의 다 찬 건물들이 나란하면 헐고 여러 칸짜리 하나로 다시 짓는다.
  // 인구·일자리·전력·수도·공해는 칸 수에 비례하므로 합치기 전후가 같다. 바뀌는 것은 모습뿐이다
  mergeLots(b) {
    const w = this.world, bx = b.x >> 2, by = b.y >> 2;
    // 새 규칙: 길에 안 닿은 뒷땅은 혼자 못 짓고, 앞 건물이 넓혀 쓴다
    if (this.strict && b.w * b.h < 4 && (b.level > 1 || b.zone === 3) && this.state.demand[' rci'[b.zone]] > 0 && this.joinLot(b, [2, 2], true)) return true;
    let r = hash01(bx, by, b.level + b.zone * 7), want = null;
    for (const q of LOT_WISH[b.zone][b.level]) { if (r < q[2]) { want = q; break; } r -= q[2]; }
    if (!want || want[0] * want[1] <= b.w * b.h) return false;
    return this.joinLot(b, want, false);
  }
  // yard: 뒷땅(길에 안 닿은 빈 같은 구역)을 한 칸 이상 끼워 넓힌다
  joinLot(b, want, yard) {
    const w = this.world;
    const fit = (o) => o && !o.def && o.zone === b.zone && o.level === b.level && !o.abandoned && !o.burning && !o.siteT && o.powered && o.watered && o.age >= 25 && o.occ >= 0.95 && !(o.bad > 0);
    const turn = Math.random() < 0.5 ? 0 : 1;
    for (let t = 0; t < 2; t++) {
      const [cw, ch] = (t ^ turn) && want[0] !== want[1] ? [want[1], want[0]] : want;
      for (let y0 = b.y + b.h - ch; y0 <= b.y; y0++) for (let x0 = b.x + b.w - cw; x0 <= b.x; x0++) {
        if (x0 < 0 || y0 < 0 || x0 + cw > W || y0 + ch > H) continue;
        const set = new Set();
        let ok = true, back = 0;
        for (let y = y0; ok && y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) {
          const i = y * W + x, o = w.bld[i];
          if (yard && !o && w.zone[i] === b.zone && this._ad[i] !== 1 && !w.road[i] && !w.rail[i] && !w.ruinAt[i]) { back++; continue; }
          if (!fit(o) || o.x < x0 || o.y < y0 || o.x + o.w > x0 + cw || o.y + o.h > y0 + ch) { ok = false; break; }
          set.add(o);
        }
        if (!ok || (yard ? !back : set.size < 2) || !this.fronts(x0, y0, cw, ch)) continue;
        const n = cw * ch;
        let occ = 0, age = 0;
        for (const o of set) { occ += o.occ * o.w * o.h / n; age = Math.max(age, o.age); w.touch(o); w.removeBuilding(o); }
        if (back) age = 0; // 넓힌 만큼은 새로 들어올 자리라 빈집으로 치지 않는다
        const nb = w.addBuilding(`z${b.zone}`, x0, y0, { zone: b.zone, w: cw, h: ch, level: b.level, occ, age, powered: true, watered: true, happy: b.happy });
        nb.pop = Math.round(ZONE_STATS[b.zone].pop[b.level] * n * occ); nb.jobs = Math.round(ZONE_STATS[b.zone].jobs[b.level] * n * occ);
        w.startSite(nb);
        this.computeDoor(nb);
        return true;
      }
    }
    return false;
  }
  // 긴 쪽이 통째로 길에 닿는 땅인지 (정사각형은 아무 쪽이나)
  fronts(x0, y0, cw, ch) {
    const w = this.world, side = (x, y, dx, dy, n) => { for (let k = 0; k < n; k++) { const u = x + dx * k, v = y + dy * k; if (!w.inb(u, v)) return false; const i = v * W + u; if (!w.connected[i] || isHW(w.road[i])) return false; } return true; };
    return (cw >= ch && (side(x0, y0 + ch, 1, 0, cw) || side(x0, y0 - 1, 1, 0, cw))) || (ch >= cw && (side(x0 + cw, y0, 0, 1, ch) || side(x0 - 1, y0, 0, 1, ch)));
  }

  // 이 집에 남아 있을 주민의 몫 (1 = 다 산다)
  staying(b) { const ease = this.state.mood.ease; if (!ease || !(b.pop > 0) || !(b.happy >= 0)) return 1; return 1 - ease * LEAVE_MAX * clamp((LEAVE - b.happy - (this.hapShift || 0)) / LEAVE, 0, 1); }

  // 건물 상태 갱신(입주율, 문제, 방치, 화재)
  updateBuildings() {
    const w = this.world, s = this.stats;
    let changed = false;
    for (const r of w.ruins) r.age++;
    if (w.burnt && this.state.day % HEAL === 0) w.heal();
    const put = [], lost = [], left = []; // 큰불에서는 알림을 건물마다 띄우지 않고 하루에 한 번으로 묶는다
    for (const b of [...w.buildings]) {
      b.age++;
      if (b.siteT) w.stepSite(b);
      if (b.burning) {
        b.burning++;
        const i = w.idx(b.x, b.y);
        const fire = w.cov.fire[i];
        // 소방차가 출동했으면 물을 다 뿌릴 때까지 기다린다 (emergency.js). 너무 오래 끌면 원래 규칙대로. 발전소·정수장은 도시 전체가 멈추지 않게 짧게
        const crew = this.crews && this.crews.get(b.id);
        if (crew === 1 && b.burning < (b.def && (b.def.powerOut || b.def.waterOut) ? 14 : 45)) continue;
        if (crew === 2 || (fire > 0.25 && b.burning > 3 + (1 - fire) * 4)) {
          b.burning = 0; b.struck = 0; put.push(this.spot(b)); changed = true;
        } else if (b.burning > 9) {
          if (b.struck) w.clearZone(b);
          w.wreck(b); lost.push(this.spot(b)); changed = true;
        }
        continue;
      }
      const ad = b.def;
      if (ad && ad.apt) {
        // 입주율: 공급이 끊기면 빠지고, 주거 수요가 크게 모자라면 70%에서 멈춘다
        const ok = b.powered && b.watered && b.door >= 0;
        const tgt = ok ? (this.state.demand.r > -30 ? 1 : 0.7) : 0.4, stay = this.staying(b);
        const o0 = b.occ; b.occ = clamp(b.occ + (tgt > stay ? clamp(stay - b.occ, -LEAVE_RATE, 0.06) : clamp(tgt - b.occ, -0.03, 0.06)), 0, 1); if (tgt > stay && b.occ < o0) this.gone += (o0 - b.occ) * ad.apt.pop[b.level];
        continue;
      }
      if (!isZoned(b)) continue;
      if (b.abandoned) {
        b.abDays++;
        if (b.abDays > 45) { if (b.struck) { w.clearZone(b); w.wreck(b, false); } else w.removeBuilding(b); changed = true; }
        continue;
      }
      const stay = b.zone === 1 ? this.staying(b) : 1;
      if (b.occ < stay) b.occ = Math.min(stay, b.occ + (b.zone === 1 && b.age > 40 ? 0.02 : 0.08));
      else if (b.occ > stay) { const o0 = b.occ; b.occ = Math.max(stay, b.occ - LEAVE_RATE); this.gone += (o0 - b.occ) * ZONE_STATS[1].pop[b.level] * b.w * b.h; }
      const problem = !b.powered || !b.watered || b.door < 0;
      b.bad = problem ? b.bad + 1 : Math.max(0, b.bad - 2);
      if (b.bad > 30) {
        b.abandoned = true; b.abDays = 0; changed = true; w.version++;
        left.push(this.spot(b));
      }
      // 심한 오염 → 주거 레벨 하락
      if (b.zone === 1 && b.level > 1 && w.pol[w.idx(b.x, b.y)] > 55 && Math.random() < 0.01) { w.touch(b); b.level--; w.version++; }
    }
    if (put.length) this.notify(put.length > 1 ? `🚒 소방대가 화재 ${put.length}건을 진압했습니다` : '🚒 소방대가 화재를 진압했습니다', 'good', put[0]);
    if (lost.length) this.notify(lost.length > 1 ? `🔥 건물 ${lost.length}채가 화재로 소실되었습니다` : '🔥 건물이 화재로 소실되었습니다', 'bad', lost[0]);
    if (left.length) { const text = (n) => (n > 1 ? `🏚️ 건물 ${n.toLocaleString()}곳이 방치되었습니다 (전력/수도/도로 확인)` : '🏚️ 건물이 방치되었습니다 (전력/수도/도로 확인)'); this.notify(text(left.length), 'bad', left[0], { id: 'left', n: left.length, text }); }
    // 화재 발생
    if (s.pop > 150 && w.buildings.length) {
      for (let k = 0; k < 3; k++) {
        const b = w.buildings[(Math.random() * w.buildings.length) | 0];
        if (b.burning || b.abandoned || b.type === 'park' || b.type === 'plaza') continue;
        if (!b.def && b.w * b.h > 1 && Math.random() * b.w * b.h > 1) continue; // 합친 건물이 많다고 불타는 칸이 늘지 않게
        const f = w.cov.fire[w.idx(b.x, b.y)];
        if (Math.random() < 0.0035 * (1 - f) * (1 - f)) {
          b.burning = 1; changed = true;
          this.notify('🔥 화재 발생! 소방서 커버리지를 확인하세요', 'bad', this.spot(b), { id: 'fire', n: 1, text: (n) => (n > 1 ? `🔥 화재 ${n}건 발생! 소방서 커버리지를 확인하세요` : '🔥 화재 발생! 소방서 커버리지를 확인하세요') });
        }
      }
    }
    return changed;
  }

  // ───────── 하루 진행 ─────────
  tick() {
    const st = this.state;
    st.day++;
    this.computeRoads();
    this.computeRail();
    this.computeUtilities();
    this.computeCoverage();
    this.computePollution();
    this.computeTraffic();
    this.computeLandValue();
    this.computeDemand(); // 통계는 어제 마지막(또는 건설 직후 recomputeAll)에 낸 값
    this.growth();
    this.updateBuildings();
    nationTick(this);
    crisisTick(this);
    // 평소에도 군 기지가 있으면 달마다 2% 확률로 반란 (alarm: 화면이 속도를 늦추도록 알린다)
    if (st.day % 30 === 15 && !st.mutiny) {
      const kind = rollMutiny(MUTINY.grandMonthly, MUTINY.monthly);
      if (kind && (kind === 'grand' ? startGrand : startMutiny)(this)) this.alarm = true;
    }
    this.computeStats();
    this.reportOutage();
    // 경제
    const s = this.stats;
    const delta = s.incomeDay - s.upkeepMonth / 30;
    st.money += delta;
    if (st.day % 30 === 0) {
      this.notify(`📅 월간 결산: 수입 ₩${Math.round(s.incomeDay * 30).toLocaleString()} / 지출 ₩${Math.round(s.upkeepMonth).toLocaleString()}`, delta >= 0 ? 'info' : 'bad');
      this.autosave = true;
    }
    if (st.day % 45 === 20) for (const o of this.overfull()) this.notify(`${o.icon} ${o.name} ${o.n > 1 ? `${o.n}곳이` : '한 곳이'} 정원을 넘겼습니다. 근처에 하나 더 짓거나 더 큰 곳을 지으세요 (넘친 만큼 효과 감소)`, 'bad', o.at);
    if (st.day % 45 === 0 && this.problems) {
      for (const p of this.problems) if (p.sev > 0.25) this.notify(`${p.icon} ${p.name} 문제! ${p.fix}을(를) 지어야 해결됩니다 (행복도·지가 하락 중)`, 'bad');
    }
    st.mood.ease = Math.min(1, st.mood.ease + 1 / EASE_DAYS);
    if (st.day % 30 === 10) { const n = Math.round(Math.min(this.gone, (this.pop0 ?? s.pop) - s.pop)); this.gone = 0; this.pop0 = s.pop; if (n >= Math.max(5, s.pop * 0.004)) this.notify(`🧳 살기 힘들어 지난달 주민 ${n.toLocaleString()}명이 떠났습니다${this.why.length ? ` (까닭: ${this.why.join(', ')})` : ''}`, 'bad'); }
    if (st.money < 0 && st.day % 10 === 0) this.notify('⚠️ 재정 적자! 세율을 올리거나 지출을 줄이세요', 'bad');
    // 마일스톤
    while (st.milestone < MILESTONES.length - 1 && s.pop >= MILESTONES[st.milestone + 1].pop) {
      st.milestone++;
      const m = MILESTONES[st.milestone];
      st.money += m.reward;
      this.notify(`🎉 마일스톤 달성: ${m.name}! 보상 ₩${m.reward.toLocaleString()} · 새 건물 해금`, 'milestone');
    }
  }

  fires() { return this.world.buildings.filter((b) => b.burning); }

  // 현재 가장 중요한 조언
  advice() {
    const w = this.world, s = this.stats, u = this.util;
    const fires = this.fires();
    if (this.state.mutiny && this.state.mutiny.grand) return this.state.mutiny.phase === 'deploy' ? '🔥 군사 대반란! 상황판에서 진압군을 배치하고 작전을 개시하세요.' : `🔥 군사 대반란 진행 중! ${this.state.mutiny.goalName}을(를) 지키세요.`;
    if (this.state.mutiny) return `🚩 군사 반란 진행 중! 진압군을 보내 ${this.state.mutiny.goalName}을(를) 지키세요.`;
    if (fires.length) return `🔥 화재 ${fires.length}곳! 여기를 누르면 그곳으로 이동합니다.`;
    const connectedRoads = (() => { let n = 0; for (let i = 0; i < w.N; i++) if (w.connected[i] && !isHW(w.road[i])) n++; return n; })();
    if (connectedRoads === 0) return '🛣️ 왼쪽 고속도로 끝에서 도로를 이어 깔아 보세요.';
    if (this.zoneTiles.length === 0) return '🏠 도로 옆에 주거 구역을 드래그로 지정하세요.';
    if (!w.buildings.some((b) => b.def && b.def.powerOut)) return '⚡ 건물에 전력이 필요합니다. 발전소를 지어 도로와 연결하세요.';
    if (!w.buildings.some((b) => b.def && b.def.waterOut)) return '💧 수도가 필요합니다. 강가에 급수 펌프나 급수탑을 지으세요.';
    if (u.powerUse > u.powerSupply) return '⚡ 전력이 부족합니다! 발전소를 추가하세요.';
    if (u.waterUse > u.waterSupply) return '💧 수도가 부족합니다! 급수 시설을 추가하세요.';
    const worst = (this.problems || []).filter((p) => p.sev > 0.15).sort((a, b) => b.sev - a.sev)[0];
    if (worst) return `${worst.icon} ${worst.name} 문제 발생! ${worst.fix}을(를) 지어야 합니다.`;
    if (this.strict) {
      const shut = this.facilities().filter((b) => !b.burning && !this.works(b));
      if (shut.length) return `🚧 ${shut[0].def.name}${shut.length > 1 ? ` 등 ${shut.length}곳` : ''}이(가) 밖으로 이어진 길에 안 닿아 멈춰 있습니다. 바로 옆까지 도로를 이어 주세요.`;
      const o = this.overfull()[0];
      if (o) return `${o.icon} ${o.name} 정원이 넘쳤습니다 (맡은 주민이 정원의 ${Math.round(o.top * 100)}%). 근처에 하나 더 지으세요.`;
    }
    if (s.pop > 100 && s.happiness < LEAVE) return `😟 행복도가 낮아 주민이 조금씩 떠납니다.${this.why.length ? ` 까닭: ${this.why.join(', ')}` : ''}`;
    if (s.pop > 30 && s.counts.c + s.counts.i === 0) return '🏗️ 주민들이 일자리를 원합니다. 상업·산업 구역을 지정하세요.';
    if (this.strict) { // 찾는 사람은 많은데 지을 자리가 없을 때: 왜 안 크는지 알려 준다
      const d = this.state.demand, front = [0, 0, 0, 0], back = [0, 0, 0, 0];
      for (const i of this.zoneTiles) if (!w.bld[i]) (this._ad[i] === 1 ? front : back)[w.zone[i]]++;
      const z = [1, 2, 3].filter((k) => d[' rci'[k]] > 40 && !front[k]).sort((a, b) => d[' rci'[b]] - d[' rci'[a]])[0];
      if (z) { const nm = ZONE_STATS[z].name; return back[z] ? `${['', '🏠', '🏪', '🏗️'][z]} ${nm} 수요는 높은데 남은 ${nm} 구역이 길에 안 닿습니다. 사이로 골목길을 내거나 길가에 구역을 더 지정하세요.` : `${['', '🏠', '🏪', '🏗️'][z]} ${nm} 수요는 높은데 빈 ${nm} 구역이 없습니다. 길가에 더 지정하세요.`; }
    }
    if (this.state.demand.r > 30 && s.counts.r < 4) return '🏠 주거 수요가 높습니다. 주거 구역을 더 지정하세요.';
    if (this.state.demand.i > 40) return '🏗️ 산업 수요가 높습니다. 주거지에서 떨어진 곳에 산업 구역을 지정하세요.';
    if (this.state.demand.c > 40) return '🏪 상업 수요가 높습니다. 상업 구역을 지정하세요.';
    if (this.jamRatio > 0.15) return '🚗 교통 체증! 간선도로·고속도로로 우회로를 만들거나, 철도와 기차역으로 출퇴근 차량을 줄이세요.';
    if (this.state.money < 0) return '💸 적자입니다. 예산 창에서 세율을 조정하세요.';
    if (s.pop > 150 && !w.buildings.some((b) => b.type === 'fire')) return '🚒 화재 위험! 소방서를 지으세요.';
    if (s.pop > 400 && !w.buildings.some((b) => b.type === 'school')) return '🏫 학교와 병원을 지어 고층 건물이 들어서게 하세요.';
    return '✨ 도시가 순조롭게 성장 중입니다. 공원으로 지가를 높여 보세요!';
  }

  serialize() {
    return { v: 1, world: this.world.serialize(), state: this.state };
  }

  static deserialize(d) {
    const world = World.deserialize(d.world);
    return new Game(world, d.state);
  }
}
