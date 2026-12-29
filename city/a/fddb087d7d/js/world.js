// 맵 데이터, 지형 생성, 편집(도로/구역/건물/철거) 연산
import { W, H, TERRAIN, ROAD, ZONE, ZONE_REACH, ROAD_TYPES, BRIDGE_MULT, BUILDINGS, MAP_LEGACY, setMapSize, isHW, RAIL } from './config.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(rand) {
  const G = 256;
  const p = new Float32Array(G * G);
  for (let i = 0; i < p.length; i++) p[i] = rand();
  const s = (t) => t * t * (3 - 2 * t);
  const g = (a, b) => p[(a & 255) * G + (b & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = s(x - xi), v = s(y - yi);
    const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y) {
  let v = 0, amp = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { v += n(x * f, y * f) * amp; amp *= 0.5; f *= 2; }
  return v / 0.9375;
}

// 지형 공식: 시드 하나로 어느 자리든(맵 밖까지) 물·풀 명암·숲을 구한다. 3D 보기가 맵 밖 풍경을 이어 그릴 때도 쓴다 (v3d_land.js)
export function terrainField(rand, W, H) {
  const n1 = makeNoise(rand), n2 = makeNoise(rand), n3 = makeNoise(rand), n4 = makeNoise(rand), hy = (H / 2) | 0;
  return {
    water(x, y) {
      let water = false;
      const rw = 1.6 + fbm(n3, y / 9, 1.3) * 2.2;
      if (Math.abs(x - (W * 0.7 + (fbm(n2, y / 22, 3.7) - 0.5) * 26)) < rw) water = true; // 강
      const safe = x < 24 && Math.abs(y - hy) < 13;
      if (!safe && fbm(n1, x / 16, y / 16) < 0.33) water = true;
      // 큰 맵: 오른쪽 가장자리에 바다(해안선) — 해군 기지·조선소·담수화 시설 부지
      if (W >= 120 && x > W - 7 - fbm(n2, y / 14, 9.1) * 16) water = true;
      return water;
    },
    shade: (x, y) => fbm(n4, x / 6, y / 6),
    forest: (x, y) => fbm(n3, x / 9 + 40, y / 9 + 40),
  };
}

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// 건물 저장: 객체마다 키 이름을 반복하지 않도록 열 이름(bk) 한 번 + 값 배열(bv)로 저장한다.
// 160×160 도시에서 건물이 8천 개를 넘으면 키 이름만으로 저장본이 2MB를 넘어 클라우드 한도(1.5MB)를 넘었다.
// door·_seen 은 시뮬레이션이 다시 계산하는 값이라 저장하지 않는다. 소수는 4자리로 줄인다.
// face(바라보는 길)·site(공사 단계)도 화면에만 쓰는 값이라 저장하지 않는다 → 저장본 모양은 예전과 같다
const SKIP_KEYS = new Set(['door', '_seen', 'def', '_sp', '_spk', 'face', 'site', 'siteT', 'siteN']);
// 건물 객체를 늘 같은 필드 순서로 만든다. 저장본에서 키를 하나씩 붙여 만들면 건물마다 내부 모양이 달라져
// 수천 채를 도는 계산이 느려진다. def: 시설 정의(BUILDINGS[type]), 구역 건물은 null — 이름으로 매번 찾지 않게 붙여 둔다
export function shapeBuilding(b) {
  const o = {
    id: b.id, type: b.type, x: b.x, y: b.y, w: b.w, h: b.h, level: b.level, occ: b.occ,
    pop: b.pop, jobs: b.jobs, seed: b.seed, age: b.age, bad: b.bad,
    powered: b.powered, watered: b.watered, abandoned: b.abandoned, abDays: b.abDays, burning: b.burning, zone: b.zone,
    door: b.door, happy: b.happy, railComp: b.railComp, railOk: b.railOk, def: BUILDINGS[b.type] || null,
    face: b.face || 0, site: 0, siteT: 0, siteN: 0, // face: 앞면이 보는 쪽 0 +y · 1 +x · 2 -y · 3 -x (sim.js computeDoor) / site: 공사 단계 0 다 지음 · 1 터파기 · 2 골조 · 3 마감
    _sp: null, _spk: -1, // 화면이 쓰는 스프라이트 캐시 (render.js spriteOf)
  };
  for (const k in b) if (!(k in o) && k !== '_seen') o[k] = b[k];
  return o;
}
// ───────── 잔해 ─────────
// 미사일에 맞거나 불타 무너진 건물은 그 자리에 잔해로 남는다. 짓는 데 걸림돌은 되지 않는다:
//  · 도로·선로·시설·구역 건물을 그 위에 지으면 그 칸의 잔해가 치워진다 · 철거 도구로도 치운다
//  · 구역이 남아 있는 자리는 REBUILD 일이 지나면 새 건물이 들어선다 (sim.js growth)
// 렌더러가 건물과 똑같이 다룰 수 있게 같은 필드 이름을 쓴다. lean: 큰 건물의 일부만 치우고 남은 낮은 돌무더기
// hit: 얼마나 세게 맞았나. 0 = 불타 무너짐, 1 = 폭발에 무너짐, 2 = 한가운데에서 납작해짐 (sprites_ruin.js 가 모양을 고른다)
export const REBUILD = 14, RUIN_COST = 3, HEAL = 30; // HEAL: 그을린 땅이 한 단계 아무는 데 걸리는 날
export function shapeRuin(r) {
  return {
    ruin: true, id: 0, type: r.type || '', x: r.x, y: r.y, w: r.w, h: r.h, level: r.level || 1, zone: r.zone || 0, seed: r.seed || 0,
    age: r.age || 0, burnt: r.burnt ? 1 : 0, lean: r.lean ? 1 : 0, hit: r.hit || 0, powered: false, watered: false, abandoned: false, burning: 0, door: 0, def: null, _sp: null, _spk: -1,
  };
}
const packRuins = (list) => list.map((r) => [r.x, r.y, r.w, r.h, r.type, r.level, r.zone, r.seed % 1000, Math.min(r.age, 9999), r.burnt + r.lean * 2 + r.hit * 4]);
const unpackRuins = (list) => (Array.isArray(list) ? list : []).filter((a) => Array.isArray(a) && [0, 1, 2, 3].every((k) => Number.isInteger(a[k])) && a[2] > 0 && a[3] > 0)
  .map(([x, y, w, h, type, level, zone, seed, age, f]) => shapeRuin({ x, y, w, h, type, level, zone, seed, age, burnt: f & 1, lean: f & 2, hit: Math.min(2, (f >> 2) & 3) }));

export function packBuildings(list) {
  const bk = [], at = new Map();
  for (const b of list) for (const k in b) if (!SKIP_KEYS.has(k) && !at.has(k)) { at.set(k, bk.length); bk.push(k); }
  const bv = list.map((b) => {
    const row = new Array(bk.length).fill(null);
    for (const k in b) {
      if (SKIP_KEYS.has(k)) continue;
      let v = b[k];
      if (typeof v === 'number' && !Number.isInteger(v)) v = Math.round(v * 1e4) / 1e4;
      row[at.get(k)] = v === undefined ? null : v;
    }
    while (row.length && row[row.length - 1] === null) row.pop();
    return row;
  });
  return { bk, bv };
}
export function unpackBuildings(d) {
  return d.bv.map((row) => {
    const b = {};
    for (let k = 0; k < row.length; k++) if (row[k] !== null) b[d.bk[k]] = row[k];
    return b;
  });
}

// ───────── 맵 늘리기 ─────────
// 저장된 월드(직렬화 객체)를 새 크기로 넓힌다. 기존 도시는 왼쪽 가장자리에 붙인 채(시작 고속도로가 계속 맵 밖과 이어지도록)
// 위아래로 가운데 맞춰 옮기고, 새로 생긴 땅은 같은 시드로 지형을 만들어 채운다.
// 위·아래·오른쪽 가장자리에 닿아 있던 고속도로와 철도는 새 가장자리까지 곧게 늘여 외부 연결을 유지한다.
export const MAP_STEPS = [72, 96, 128, 160, 192];
export function nextMapSize(cur) { return MAP_STEPS.find((s) => s > cur) || 0; }
export function expandWorldData(d, nW, nH = nW) {
  const oW = d.w || MAP_LEGACY, oH = d.h || d.w || MAP_LEGACY;
  if (nW < oW || nH < oH) throw new Error('맵은 줄일 수 없습니다');
  const dy = (nH - oH) >> 1;
  setMapSize(nW, nH);
  const f = new World(d.seed);
  f.generate();
  const at = (s, k) => s.charCodeAt(k) - 48;
  for (let y = 0; y < oH; y++) for (let x = 0; x < oW; x++) {
    const o = y * oW + x, i = (y + dy) * nW + x;
    f.terrain[i] = at(d.terrain, o); f.tree[i] = at(d.tree, o); f.road[i] = at(d.road, o); f.zone[i] = at(d.zone, o);
    f.rail[i] = d.rail ? at(d.rail, o) : 0;
    f.shade[i] = d.shade[o] / 99;
    if (d.burn) f.burn[i] = at(d.burn, o);
  }
  const lay = (i, isRail) => {
    if (isRail) f.rail[i] = 1; else f.road[i] = ROAD.HIGHWAY;
    f.tree[i] = 0; f.zone[i] = 0;
    if (f.terrain[i] === TERRAIN.SAND) f.terrain[i] = TERRAIN.GRASS;
  };
  for (const isRail of [false, true]) {
    const has = (x, y) => (isRail ? d.rail && at(d.rail, y * oW + x) : isHW(at(d.road, y * oW + x)));
    for (let x = 0; x < oW; x++) {
      if (has(x, 0)) for (let y = dy - 1; y >= 0; y--) lay(y * nW + x, isRail);
      if (has(x, oH - 1)) for (let y = dy + oH; y < nH; y++) lay(y * nW + x, isRail);
    }
    for (let y = 0; y < oH; y++) if (has(oW - 1, y)) for (let x = oW; x < nW; x++) lay((y + dy) * nW + x, isRail);
  }
  f.burnt = !!d.burn;
  const out = f.serialize();
  const list = (d.bk ? unpackBuildings(d) : d.buildings).map((b) => ({ ...b, y: b.y + dy }));
  Object.assign(out, packBuildings(list), { highwayY: d.highwayY + dy, nextId: d.nextId });
  if (d.craters) out.craters = d.craters.map((c) => [c[0], c[1] + dy * 100, c[2]]);
  if (d.ruins) out.ruins = d.ruins.map((r) => [r[0], r[1] + dy, ...r.slice(2)]);
  return { data: out, dx: 0, dy };
}

export class World {
  constructor(seed = (Math.random() * 1e9) | 0) {
    const N = W * H;
    this.seed = seed;
    this.W = W; this.H = H; // 생성 시점의 맵 크기 (저장본에 기록)
    this.N = N;
    this.terrain = new Uint8Array(N);
    this.shade = new Float32Array(N);
    this.tree = new Uint8Array(N);
    this.road = new Uint8Array(N);
    this.rail = new Uint8Array(N);   // 철도 (도로와 겹치면 평면 교차)
    this.zone = new Uint8Array(N);
    this.bld = new Array(N).fill(null);
    this.buildings = [];
    this.ruins = [];                       // 무너진 건물 (shapeRuin)
    this.ruinAt = new Array(N).fill(null);
    this.burn = new Uint8Array(N);         // 폭격·화재로 그을린 정도 0~9, +16 = 끊긴 길의 아스팔트 조각
    this.craters = [];                     // 구덩이 { x, y, r } (칸 단위, 가운데)
    this.burnt = false; this.burnVersion = 0;
    this.fell = [];                        // 방금 무너지거나 철거된 자리 [x, y, w, h, 종류]: 화면이 먼지를 일으키고 비운다 (저장하지 않음)
    this.nextId = 1;
    // 계산 값
    this.waterProx = new Float32Array(N);
    this.lotVersion = 0; // 구역 건물이 서거나 없어진 횟수 (새 규칙: 전기·물이 건물을 타고 흐르므로 이어진 덩어리를 다시 센다)
    this.reach = ZONE_REACH; // 새 규칙 도시는 sim.js 가 LOT_REACH 로 바꾼다
    this.roadDist = new Uint8Array(N);
    this.access = new Uint8Array(N);
    this.accessSrc = new Int32Array(N).fill(-1);
    this.connected = new Uint8Array(N);
    this.power = new Uint8Array(N);
    this.water = new Uint8Array(N);
    this.pol = new Float32Array(N);
    this.lv = new Float32Array(N);
    this.traffic = new Float32Array(N);
    this.freight = new Float32Array(N);
    this.cov = {
      police: new Float32Array(N), fire: new Float32Array(N), health: new Float32Array(N),
      edu: new Float32Array(N), park: new Float32Array(N), transit: new Float32Array(N),
    };
    this.version = 0; // 변경 카운터 (렌더 캐시용: 성장·레벨업 포함)
    // 네트워크 구조 카운터: 도로·구역·시설 배치가 바뀔 때만 증가 (구역 건물의 자동 성장/소멸은 제외)
    // 구역 타일 위 건물은 이미 전력·수도가 흐르는 칸이라 연결 구조를 바꾸지 않는다
    this.structVersion = 0;
    // 새로 서거나 없어지거나 층수가 바뀐 건물 [건물, 이전 레벨]: 렌더러가 그 둘레만 다시 그리고 비운다
    this.touched = [];
    this.siteOn = true;
  }

  touch(b, level = b.level) { if (this.touched.length < 4000) this.touched.push([b, level]); }

  idx(x, y) { return y * W + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }

  generate() {
    const rand = mulberry32(this.seed);
    const field = terrainField(rand, W, H), hy = (H / 2) | 0;
    this.highwayY = hy;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      this.shade[i] = field.shade(x, y);
      this.terrain[i] = field.water(x, y) ? TERRAIN.WATER : TERRAIN.GRASS;
    }
    // 물 근접도 & 모래
    this.computeWaterProx();
    for (let i = 0; i < this.N; i++) {
      if (this.terrain[i] === TERRAIN.GRASS && this.waterProx[i] > 0.99) this.terrain[i] = TERRAIN.SAND;
    }
    // 나무
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = this.idx(x, y);
      if (this.terrain[i] !== TERRAIN.GRASS) continue;
      const f = field.forest(x, y);
      if ((f > 0.6 && rand() < 0.8) || rand() < 0.02) this.tree[i] = 1;
    }
    // 고속도로 (외부 연결)
    for (let x = 0; x <= 12; x++) {
      const i = this.idx(x, hy);
      this.road[i] = ROAD.HIGHWAY; this.tree[i] = 0;
      if (this.terrain[i] === TERRAIN.SAND) this.terrain[i] = TERRAIN.GRASS;
    }
    // 외부 철도 (맵 가장자리와 이어진 선로 — 기차역을 여기에 이으면 외부 노선이 된다)
    for (let x = 0; x <= 9; x++) {
      const i = this.idx(x, hy + 5);
      if (this.terrain[i] === TERRAIN.WATER) break;
      this.rail[i] = 1; this.tree[i] = 0;
    }
    this.version++; this.structVersion++;
  }

  // 시작 고속도로 구간(외부 진입로)은 철거·변경 불가
  isFixed(i) {
    return isHW(this.road[i]) && ((i / W) | 0) === this.highwayY && i % W <= 12;
  }

  computeWaterProx() {
    const dist = new Uint8Array(this.N).fill(255);
    const q = [];
    for (let i = 0; i < this.N; i++) if (this.terrain[i] === TERRAIN.WATER) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0;
      if (dist[i] >= 4) continue;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!this.inb(nx, ny)) continue;
        const j = this.idx(nx, ny);
        if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); }
      }
    }
    for (let i = 0; i < this.N; i++) {
      const d = dist[i];
      this.waterProx[i] = d === 0 ? 0 : d <= 4 ? (5 - d) / 4 : 0;
    }
  }

  // ───────── 편집 연산 ─────────
  // 결과: { ok, cost, msg }
  roadPath(x0, y0, x1, y1) {
    // L자 경로: 먼저 더 긴 축으로
    const path = [];
    const horizFirst = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    let x = x0, y = y0;
    path.push([x, y]);
    const stepX = () => { while (x !== x1) { x += Math.sign(x1 - x); path.push([x, y]); } };
    const stepY = () => { while (y !== y1) { y += Math.sign(y1 - y); path.push([x, y]); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    return path;
  }

  // 이미 같거나 더 높은 등급의 도로가 있는 칸은 건너뛴다 (등급 = rank, 업그레이드는 차액만)
  canRoad(i, type) {
    const cur = this.road[i];
    if (this.bld[i] || cur === ROAD.TOLL) return false;
    return !cur || ROAD_TYPES[cur].rank < ROAD_TYPES[type].rank;
  }

  roadCost(path, type) {
    let cost = 0, valid = 0, blocked = 0;
    for (const [x, y] of path) {
      if (!this.inb(x, y)) continue;
      const i = this.idx(x, y);
      if (this.bld[i]) { blocked++; continue; }
      if (!this.canRoad(i, type)) continue;
      const base = ROAD_TYPES[type].cost - (this.road[i] ? ROAD_TYPES[this.road[i]].cost : 0);
      cost += this.terrain[i] === TERRAIN.WATER ? base * BRIDGE_MULT : base;
      if (this.tree[i]) cost += 2;
      valid++;
    }
    return { cost, valid, blocked };
  }

  placeRoad(path, type) {
    let n = 0;
    for (const [x, y] of path) {
      if (!this.inb(x, y)) continue;
      const i = this.idx(x, y);
      if (!this.canRoad(i, type)) continue;
      this.road[i] = type; this.tree[i] = 0; this.zone[i] = 0; this.takeRuin(i); this.unscar(i); n++;
    }
    if (n) { this.version++; this.structVersion++; }
    return n;
  }

  // 톨게이트: 고속도로 칸에만, 이웃에 다른 톨게이트가 없을 때 (요금 중복 징수 방지)
  checkToll(x, y) {
    if (!this.inb(x, y)) return { ok: false, msg: '맵 밖입니다' };
    const i = this.idx(x, y);
    if (this.road[i] === ROAD.TOLL) return { ok: false, msg: '이미 톨게이트가 있습니다' };
    if (this.road[i] !== ROAD.HIGHWAY) return { ok: false, msg: '고속도로 위에만 설치할 수 있습니다' };
    if (this.rail[i]) return { ok: false, msg: '철도 건널목에는 설치할 수 없습니다' };
    // 넓은 고속도로(2칸 이상 붙인 것)는 폭 전체에 요금소를 한 줄로 세운다 → 옆 차로로 빠져나가는 차가 없다
    const row = this.wideGroup(i);
    for (const j of row) {
      if (this.rail[j]) return { ok: false, msg: '철도 건널목에는 설치할 수 없습니다' };
      const jx = j % W, jy = (j / W) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = jx + dx, ny = jy + dy;
        if (!this.inb(nx, ny)) continue;
        const k = this.idx(nx, ny);
        if (this.road[k] === ROAD.TOLL && !row.includes(k)) return { ok: false, msg: '톨게이트를 바로 옆에 붙여 지을 수 없습니다' };
      }
    }
    const n = row.filter((j) => this.road[j] === ROAD.HIGHWAY).length;
    return { ok: true, cost: (ROAD_TYPES[ROAD.TOLL].cost - ROAD_TYPES[ROAD.HIGHWAY].cost) * n, n };
  }

  placeToll(x, y) {
    for (const j of this.wideGroup(this.idx(x, y))) if (this.road[j] === ROAD.HIGHWAY) this.road[j] = ROAD.TOLL;
    this.version++; this.structVersion++;
  }

  // ───────── 넓은 도로 ─────────
  // 같은 종류의 도로를 나란히 붙여 깔면 (예: 가로 도로 두 줄을 위아래로) 칸마다 따로인 도로가 아니라
  // 폭이 2칸(이상)인 도로 하나로 본다: 그림은 한 도로로 이어지고, 교통은 폭 전체의 용량을 함께 쓴다(2칸 = 2배).
  // 축(가로/세로)은 그 칸을 지나는 같은 종류 도로의 연속 길이가 더 긴 쪽 (2칸 묶음 자체보다 도로 길이가 길다)
  // 결과: wAxis 0=아님 1=가로(x 방향으로 뻗음, 폭은 y 방향) 2=세로 · wPos 폭 안에서의 순번 · wLen 폭(칸 수)
  computeWide() {
    if (this._wideVer === this.structVersion && this.wAxis) return;
    this._wideVer = this.structVersion;
    const N = this.N, r = this.road;
    if (!this.wAxis || this.wAxis.length !== N) {
      this.wAxis = new Uint8Array(N); this.wPos = new Uint8Array(N); this.wLen = new Uint8Array(N);
      this._hRun = new Uint16Array(N); this._vRun = new Uint16Array(N);
    }
    const ax = this.wAxis, pos = this.wPos, len = this.wLen, hr = this._hRun, vr = this._vRun;
    const kind = (t) => (t === ROAD.TOLL ? ROAD.HIGHWAY : t); // 톨게이트 칸은 고속도로와 한 묶음
    // 같은 종류로 이어진 가로/세로 연속 길이
    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        const i = y * W + x, k = kind(r[i]);
        if (!k) { hr[i] = 0; x++; continue; }
        let e = x + 1;
        while (e < W && kind(r[y * W + e]) === k) e++;
        for (let q = x; q < e; q++) hr[y * W + q] = e - x;
        x = e;
      }
    }
    for (let x = 0; x < W; x++) {
      let y = 0;
      while (y < H) {
        const i = y * W + x, k = kind(r[i]);
        if (!k) { vr[i] = 0; y++; continue; }
        let e = y + 1;
        while (e < H && kind(r[e * W + x]) === k) e++;
        for (let q = y; q < e; q++) vr[q * W + x] = e - y;
        y = e;
      }
    }
    for (let i = 0; i < N; i++) {
      pos[i] = 0; len[i] = 0;
      ax[i] = !r[i] ? 0 : hr[i] >= 2 && hr[i] >= vr[i] ? 1 : vr[i] >= 2 ? 2 : 0;
    }
    // 가로 도로는 세로로 이웃한 가로 도로 칸끼리, 세로 도로는 가로로 이웃한 칸끼리 한 폭으로 묶는다
    const group = (a, step, count, outer, oStep) => {
      for (let o = 0; o < outer; o++) {
        let q = 0;
        while (q < count) {
          const i = o * oStep + q * step;
          if (ax[i] !== a) { q++; continue; }
          const k = kind(r[i]);
          let e = q + 1;
          while (e < count && ax[o * oStep + e * step] === a && kind(r[o * oStep + e * step]) === k) e++;
          if (e - q >= 2) for (let t = q; t < e; t++) { const j = o * oStep + t * step; pos[j] = Math.min(255, t - q); len[j] = Math.min(255, e - q); }
          q = e;
        }
      }
    };
    group(1, W, H, W, 1); // 가로 도로: 열마다 y 방향으로
    group(2, 1, W, H, W); // 세로 도로: 행마다 x 방향으로
    for (let i = 0; i < N; i++) if (!len[i]) ax[i] = 0;
  }

  // 칸 i 가 속한 넓은 도로의 폭 방향 칸들 (넓은 도로가 아니면 [i])
  wideGroup(i) {
    this.computeWide();
    const L = this.wLen[i];
    if (!L) return [i];
    const step = this.wAxis[i] === 1 ? W : 1, s = i - this.wPos[i] * step, out = [];
    for (let t = 0; t < L; t++) out.push(s + t * step);
    return out;
  }

  // ───────── 철도 ─────────
  canRail(i) {
    return !this.rail[i] && !this.bld[i] && this.road[i] !== ROAD.TOLL;
  }

  railCost(path) {
    let cost = 0, valid = 0;
    for (const [x, y] of path) {
      if (!this.inb(x, y)) continue;
      const i = this.idx(x, y);
      if (!this.canRail(i)) continue;
      cost += this.terrain[i] === TERRAIN.WATER ? RAIL.cost * BRIDGE_MULT : RAIL.cost;
      if (this.tree[i]) cost += 2;
      valid++;
    }
    return { cost, valid };
  }

  placeRail(path) {
    let n = 0;
    for (const [x, y] of path) {
      if (!this.inb(x, y)) continue;
      const i = this.idx(x, y);
      if (!this.canRail(i)) continue;
      this.rail[i] = 1; this.tree[i] = 0; this.zone[i] = 0; this.takeRuin(i); this.unscar(i); n++;
    }
    if (n) { this.version++; this.structVersion++; }
    return n;
  }

  rectTiles(x0, y0, x1, y1) {
    const out = [];
    const ax = Math.max(0, Math.min(x0, x1)), bx = Math.min(W - 1, Math.max(x0, x1));
    const ay = Math.max(0, Math.min(y0, y1)), by = Math.min(H - 1, Math.max(y0, y1));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) out.push([x, y]);
    return out;
  }

  canZone(i) {
    return this.terrain[i] !== TERRAIN.WATER && !this.road[i] && !this.rail[i] && !this.bld[i] && this.roadDist[i] <= this.reach;
  }

  paintZone(tiles, zone) {
    let n = 0;
    for (const [x, y] of tiles) {
      const i = this.idx(x, y);
      if (zone === 0) {
        if (this.zone[i] && !this.bld[i]) { this.zone[i] = 0; n++; }
      } else if (this.canZone(i) && this.zone[i] !== zone) { this.zone[i] = zone; n++; }
    }
    if (n) { this.version++; this.structVersion++; }
    return n;
  }

  checkBuild(type, x, y) {
    const def = BUILDINGS[type];
    let nearWater = false;
    for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
      const tx = x + dx, ty = y + dy;
      if (!this.inb(tx, ty)) return { ok: false, msg: '맵 밖입니다' };
      const i = this.idx(tx, ty);
      if (this.terrain[i] === TERRAIN.WATER) return { ok: false, msg: '물 위에는 지을 수 없습니다' };
      if (this.road[i]) return { ok: false, msg: '도로 위에는 지을 수 없습니다' };
      if (this.rail[i]) return { ok: false, msg: '철도 위에는 지을 수 없습니다' };
      if (this.bld[i]) return { ok: false, msg: '이미 건물이 있습니다' };
      if (this.waterProx[i] >= 0.99) nearWater = true;
    }
    if (def.nearWater && !nearWater) return { ok: false, msg: '물가에 붙여 지어야 합니다' };
    if (def.unique && this.buildings.some((b) => b.type === type)) return { ok: false, msg: `${def.name}은(는) 국가에 하나만 지을 수 있습니다` };
    return { ok: true, cost: def.cost };
  }

  addBuilding(type, x, y, extra = {}) {
    const def = BUILDINGS[type];
    const w = def ? def.w : extra.w || 1, h = def ? def.h : extra.h || 1; // 구역 건물도 여러 칸일 수 있다 (sim.js mergeLots)
    const b = shapeBuilding({
      id: this.nextId++, type, x, y, w, h, level: 1, occ: def ? 1 : 0.25,
      pop: 0, jobs: 0, seed: (Math.random() * 1e9) | 0, age: 0, bad: 0,
      powered: false, watered: false, abandoned: false, abDays: 0, burning: 0, ...extra,
    });
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      const i = this.idx(x + dx, y + dy);
      this.takeRuin(i); this.unscar(i);
      this.bld[i] = b; this.tree[i] = 0;
      if (def) this.zone[i] = 0;
    }
    this.buildings.push(b);
    this.touch(b);
    this.version++;
    if (def) this.structVersion++; else this.lotVersion++;
    return b;
  }

  // 모습만 바뀐다(방향·공사 단계): 예전 모습과 새 모습의 자리를 둘 다 다시 그리게 한다
  restyle(b, key, v) {
    if (b[key] === v) return;
    if (this.touched.length < 4000) this.touched.push([{ ...b }, b.level]);
    b[key] = v; this.touch(b); this.version++;
  }
  // 공사 시작. 겉모습만이라 인구·일자리·세금은 그대로 돈다. 빠른 배속(siteOn = false)에서는 번쩍거리기만 해서 건너뛴다
  startSite(b) {
    if (!this.siteOn) return;
    const area = b.w * b.h;
    b.siteN = b.siteT = b.def ? 5 + Math.min(10, area) : 4 + b.level * 2 + area; b.site = 1;
  }
  stepSite(b) {
    b.siteT = b.burning || b.abandoned ? 0 : b.siteT - 1;
    const f = 1 - b.siteT / b.siteN;
    this.restyle(b, 'site', b.siteT <= 0 ? 0 : f < 0.25 ? 1 : f < 0.65 ? 2 : 3);
  }

  removeBuilding(b) {
    for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) {
      const i = this.idx(b.x + dx, b.y + dy);
      if (this.bld[i] === b) this.bld[i] = null;
    }
    const k = this.buildings.indexOf(b);
    if (k >= 0) this.buildings.splice(k, 1);
    this.touch(b);
    this.version++;
    if (BUILDINGS[b.type]) this.structVersion++; else this.lotVersion++;
  }

  dust(x, y, w, h, kind) { if (this.fell.length < 40) this.fell.push([x, y, w, h, kind]); }

  // 건물이 파괴됐다: 없애고 잔해를 남긴다
  wreck(b, burnt = true, hit = 0) {
    this.removeBuilding(b);
    const r = shapeRuin({ type: b.def ? b.type : '', x: b.x, y: b.y, w: b.w, h: b.h, level: b.level, zone: b.zone, seed: b.seed % 1000, burnt, hit });
    this.addRuin(r); this.charRuin(r);
    this.dust(b.x, b.y, b.w, b.h, 'fall');
    return r;
  }
  // ───────── 그을린 땅과 구덩이 ─────────
  // 잔해 밑과 바로 둘레는 탄 자국이 남는다
  charRuin(r) {
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      if (!this.inb(x, y)) continue;
      const inX = x >= r.x && x < r.x + r.w, inY = y >= r.y && y < r.y + r.h;
      this.char(this.idx(x, y), inX && inY ? (r.burnt ? 6 : 3) : (inX || inY) && r.burnt ? 2 : 0);
    }
    this.burnVersion++;
  }
  char(i, v, road) {
    if (this.terrain[i] === TERRAIN.WATER || !(v > 0) && !road) return;
    this.burn[i] = Math.max(this.burn[i] & 15, Math.min(9, Math.round(v))) | (this.burn[i] & 16) | (road ? 16 : 0); this.burnt = true;
  }
  // 구덩이를 판다. 남아 있는 건물·길·물에 걸치면 그만큼 줄이고, 그래도 좁으면 파지 않는다. 그 안의 잔해는 흔적 없이 사라진다
  addCrater(x, y, r) {
    const near = (f) => { const C = Math.ceil(r + 1); for (let ty = Math.floor(y) - C; ty <= y + C; ty++) for (let tx = Math.floor(x) - C; tx <= x + C; tx++) if (this.inb(tx, ty)) f(this.idx(tx, ty), tx, ty); };
    near((i, tx, ty) => { if (this.bld[i] || this.road[i] || this.rail[i] || this.terrain[i] === TERRAIN.WATER) r = Math.min(r, Math.hypot(Math.max(tx - x, 0, x - tx - 1), Math.max(ty - y, 0, y - ty - 1)) * 0.96); });
    if (r < 0.4) return false;
    near((i, tx, ty) => { if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) < r) { this.takeRuin(i); this.tree[i] = 0; this.char(i, 9); this.burn[i] &= 15; } });
    this.craters = this.craters.filter((c) => Math.hypot(c.x - x, c.y - y) > Math.max(r, c.r) * 0.8 || c.r > r * 1.5);
    this.craters.push({ x, y, r }); if (this.craters.length > 60) this.craters.shift();
    this.burnt = true; this.burnVersion++; this.version++;
    return true;
  }
  // 그 자리에 무언가를 지었다: 자국을 지우고, 걸린 구덩이는 메운다
  unscar(i) {
    if (!this.burnt) return;
    const x = i % W, y = (i / W) | 0, n = this.craters.length;
    if (this.burn[i]) { this.burn[i] = 0; this.burnVersion++; }
    if (n) { this.craters = this.craters.filter((c) => Math.hypot(Math.max(x - c.x, 0, c.x - x - 1), Math.max(y - c.y, 0, c.y - y - 1)) >= c.r); if (this.craters.length < n) this.burnVersion++; }
  }
  // 세월이 지나면 풀이 다시 덮는다 (HEAL 일마다 한 단계). 잔해가 남은 자리는 그대로
  heal() {
    if (!this.burnt) return;
    let any = 0;
    for (let i = 0; i < this.N; i++) { const v = this.burn[i] & 15; if (!v) continue; if (this.ruinAt[i] && v <= (this.ruinAt[i].burnt ? 5 : 2)) { any++; continue; } this.burn[i] = v > 1 ? (v - 1) | (this.burn[i] & 16) : 0; if (v > 1) any++; }
    this.craters = this.craters.filter((c) => this.burn[this.idx(c.x | 0, c.y | 0)] & 15);
    this.burnt = any > 0 || this.craters.length > 0; this.burnVersion++; this.version++;
  }
  // 자국이 없던 때 저장한 도시: 불타 무너진 잔해가 몰린 곳일수록 둘레 땅도 탔다고 본다
  guessBurn() {
    const f = new Float32Array(this.N);
    for (const r of this.ruins) {
      if (!r.burnt || r.lean) continue;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, R = 2.6 + Math.max(r.w, r.h) / 2, k = 2.1 * Math.sqrt(r.w * r.h);
      for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(H, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(W, cx + R); x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R; if (d < 1) f[y * W + x] += k * (1 - d * d); }
    }
    for (let i = 0; i < this.N; i++) if (f[i] >= 0.5 && !this.road[i] && !this.rail[i] && !this.bld[i]) this.char(i, Math.min(8, f[i]));
  }
  addRuin(r) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = this.idx(x, y); this.takeRuin(i); this.ruinAt[i] = r; this.tree[i] = 0; }
    this.ruins.push(r); this.touch(r); this.version++;
  }
  // 칸 하나의 잔해를 치운다. 큰 건물의 잔해였다면 나머지 칸은 낮은 돌무더기로 남는다
  takeRuin(i) {
    const r = this.ruinAt[i];
    if (!r) return false;
    const k = this.ruins.indexOf(r);
    if (k >= 0) this.ruins.splice(k, 1);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const j = this.idx(x, y);
      if (this.ruinAt[j] !== r) continue;
      if (j === i) { this.ruinAt[j] = null; continue; }
      const q = this.ruinAt[j] = shapeRuin({ ...r, x, y, w: 1, h: 1, seed: (r.seed + x * 7 + y * 13) % 1000, lean: 1 });
      this.ruins.push(q); this.touch(q);
    }
    this.touch(r); this.version++;
    return true;
  }

  clearZone(b) {
    for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) this.zone[this.idx(b.x + dx, b.y + dy)] = 0;
  }

  bulldozeCost(tiles) {
    let cost = 0, n = 0;
    const seen = new Set();
    for (const [x, y] of tiles) {
      const i = this.idx(x, y);
      const b = this.bld[i];
      if (b) { if (!seen.has(b)) { seen.add(b); n++; cost += BUILDINGS[b.type] ? 20 : 5; } }
      else if (this.road[i] && !this.isFixed(i)) { n++; cost += isHW(this.road[i]) ? 10 : 2; }
      else if (this.rail[i]) { n++; cost += 4; }
      else if (this.ruinAt[i]) { n++; cost += RUIN_COST; } // 잔해 치우기
      else if (this.tree[i]) { n++; cost += 2; }
      else if (this.zone[i]) n++; // 빈 구역 해제는 무료
    }
    return { cost, n };
  }

  bulldoze(tiles) {
    const seen = new Set();
    let n = 0;
    for (const [x, y] of tiles) {
      const i = this.idx(x, y);
      const b = this.bld[i];
      const zoned = this.zone[i];
      // 철거한 자리는 구역도 해제해 곧바로 다시 지어지지 않게 한다
      if (b) { if (!seen.has(b)) { seen.add(b); this.clearZone(b); this.removeBuilding(b); this.dust(b.x, b.y, b.w, b.h, 'doze'); n++; } }
      else if (this.road[i] && !this.isFixed(i)) { this.road[i] = 0; n++; }
      else if (this.rail[i]) { this.rail[i] = 0; n++; }
      else if (this.takeRuin(i)) { if (this.burn[i]) { this.burn[i] = Math.min(3, this.burn[i] & 15); this.burnVersion++; } this.dust(x, y, 1, 1, 'doze'); n++; }
      else if (this.tree[i]) { this.tree[i] = 0; n++; }
      else if (zoned) n++;
      this.zone[i] = 0;
    }
    if (n) { this.version++; this.structVersion++; }
    return n;
  }

  // ───────── 저장 ─────────
  serialize() {
    const enc = (arr) => Array.from(arr).join('');
    return {
      seed: this.seed, highwayY: this.highwayY, w: this.W, h: this.H,
      terrain: enc(this.terrain), tree: enc(this.tree), road: enc(this.road), zone: enc(this.zone), rail: enc(this.rail),
      shade: Array.from(this.shade, (v) => Math.round(v * 99)),
      ...packBuildings(this.buildings), nextId: this.nextId,
      ...(this.ruins.length ? { ruins: packRuins(this.ruins) } : {}),
      ...(this.burnt ? { burn: Array.from(this.burn, (v) => String.fromCharCode(48 + v)).join(''), craters: this.craters.map((c) => [Math.round(c.x * 100), Math.round(c.y * 100), Math.round(c.r * 100)]) } : {}), // 잔해가 없으면 예전과 똑같은 저장본
    };
  }

  static deserialize(d) {
    // 예전 저장본에는 크기가 없으므로 72×72 로 본다
    setMapSize(d.w || MAP_LEGACY, d.h || d.w || MAP_LEGACY);
    const w = new World(d.seed);
    const dec = (s, arr) => { for (let i = 0; i < arr.length; i++) arr[i] = s.charCodeAt(i) - 48; };
    dec(d.terrain, w.terrain); dec(d.tree, w.tree); dec(d.road, w.road); dec(d.zone, w.zone);
    if (d.rail) dec(d.rail, w.rail); // 철도가 없던 저장본은 빈 선로
    d.shade.forEach((v, i) => (w.shade[i] = v / 99));
    w.highwayY = d.highwayY;
    w.computeWaterProx();
    for (const raw of d.bk ? unpackBuildings(d) : d.buildings) {
      const b = shapeBuilding(raw); // 예전 저장본에 남은 방문 표시(_seen)는 여기서 버린다
      w.buildings.push(b);
      for (let dy = 0; dy < b.h; dy++) for (let dx = 0; dx < b.w; dx++) w.bld[w.idx(b.x + dx, b.y + dy)] = b;
    }
    for (const r of unpackRuins(d.ruins)) { // 맵 밖이거나 다른 것과 겹치는 잔해는 버린다
      let ok = r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
      for (let y = r.y; ok && y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = w.idx(x, y); if (w.bld[i] || w.road[i] || w.rail[i] || w.ruinAt[i]) { ok = false; break; } }
      if (ok) w.addRuin(r);
    }
    if (typeof d.burn === 'string' && d.burn.length === w.N) {
      for (let i = 0; i < w.N; i++) { const v = d.burn.charCodeAt(i) - 48; if (v > 0 && v < 32 && w.terrain[i] !== TERRAIN.WATER) { w.burn[i] = Math.min(9, v & 15) | (v & 16); w.burnt = true; } }
      for (const c of Array.isArray(d.craters) ? d.craters : []) if (Array.isArray(c) && c.length === 3 && c.every(Number.isFinite) && c[2] > 0 && c[2] < 1000 && w.inb(Math.floor(c[0] / 100), Math.floor(c[1] / 100))) w.craters.push({ x: c[0] / 100, y: c[1] / 100, r: c[2] / 100 });
    } else if (w.ruins.length) w.guessBurn();
    for (const r of w.ruins) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) w.char(w.idx(x, y), r.burnt ? 5 : 2);
    w.burnVersion++;
    w.touched.length = 0;
    w.nextId = d.nextId;
    w.version++; w.structVersion++;
    return w;
  }
}
