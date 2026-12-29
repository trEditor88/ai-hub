// 도로 위의 차. 보여 주기만 하고(저장 안 함) 게임 규칙의 교통량(world.traffic)은 건드리지 않는다. 2D 와 3D 가 같은 차를 쓴다.
// - 대수: 도시 인구에 비례한 '지금 달리는 차' 가운데, 보고 있는 둘레의 교통량 몫만큼만 굴린다 → 작은 마을은 한산하고 큰 도시는 붐빈다.
// - 움직임: 앞차와의 거리를 보고 속도를 줄이고 늘린다. 앞차를 뚫고 지나가는 일은 없다.
// - 교차로: 신호가 있으면 신호를, 없으면 먼저 온 차가 먼저. 나갈 자리가 있을 때만 들어가 교차로를 막지 않는다.
import { W, H, ROAD, ROAD_TYPES, isHW } from './config.js';
import { DIRS } from './world.js';
import { TYPES, pickVehicle } from './vehicles.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 도로 종류마다 한 방향 차로의 가운데 (중앙선에서 떨어진 거리, 타일)
export const LANES = { [ROAD.STREET]: [0.17], [ROAD.AVENUE]: [0.105, 0.27], [ROAD.ALLEY]: [0.12], [ROAD.ARTERIAL]: [0.115, 0.29], [ROAD.HIGHWAY]: [0.095, 0.22, 0.355], [ROAD.TOLL]: [0.095, 0.22, 0.355] };
// 나란히 깐 넓은 길(world.computeWide)은 가운데를 기준으로 오른쪽 통행: 칸 하나가 한 방향이다. 차로 수는 바닥의 차선과 같다
const PER = { [ROAD.STREET]: 2, [ROAD.AVENUE]: 2, [ROAD.ALLEY]: 1, [ROAD.ARTERIAL]: 3, [ROAD.HIGHWAY]: 4, [ROAD.TOLL]: 4 }, ONEWAY = {};
for (const k in PER) ONEWAY[k] = Array.from({ length: PER[k] }, (_, n) => -0.5 + (n + 0.5) / PER[k]).map((v, n, a) => (n === a.length - 1 ? Math.min(v, 0.36) : v));
// 넓은 길의 칸 i 를 d 방향으로 달리면 1 = 제 방향, -1 = 거꾸로, 0 = 상관없음(좁은 길·한가운데 칸·가로지르기)
export function flow(w, i, d) {
  const k = w.wLen[i]; if (!k || (d < 2) !== (w.wAxis[i] === 1)) return 0;
  const s = w.wPos[i] + 0.5 - k / 2; if (!s) return 0;
  return (d < 2 ? s > 0 : s < 0) === (d === 0 || d === 2) ? 1 : -1;
}
const lanesOf = (w, i, d) => (flow(w, i, d) > 0 ? ONEWAY : LANES)[w.road[i]];
// 칸마다 이어진 길의 수. 넓은 길에서 옆으로 붙은 칸은 세지 않는다 → 3 이상이면 진짜 갈림길 (땅 셰이더의 건널목도 이걸 쓴다)
export function joins(w) {
  w.computeWide(); const cnt = new Uint8Array(w.N);
  for (let i = 0; i < w.N; i++) { if (!w.road[i]) continue; const x = i % W, y = (i / W) | 0; DIRS.forEach(([dx, dy], d) => { if (!w.inb(x + dx, y + dy)) return; const j = i + dx + dy * W; if (w.road[j] && !beside(w, i, j, d)) cnt[i]++; }); }
  return cnt;
}
const beside = (w, i, j, d) => w.wLen[i] > 0 && w.wLen[j] === w.wLen[i] && w.wAxis[i] === w.wAxis[j] && (d < 2) !== (w.wAxis[i] === 1);
const CYCLE = 18, GREEN = 7, YELLOW = 1.3; // 신호 한 바퀴(초): 가로 초록·노랑·모두 빨강 → 세로
export const STOP = 0.24;                  // 교차로 앞 칸의 끝에서 정지선까지 (view3d.js 땅 셰이더의 건널목과 맞춘다)
const ON_ROAD = 0.07;                      // 사람 한 명당 지금 달리는 차 (가장 붐빌 때의 약 7할이 평소)
const bump = (t, c, w) => { const d = Math.min(Math.abs(t - c), 1 - Math.abs(t - c)); return Math.exp(-(d * d) / (2 * w * w)); };
// 하루 중 붐비는 정도 (tod 0 = 해 뜰 무렵, 0.72 = 해 질 무렵)
export const rush = (t) => 0.32 + 0.48 * (t < 0.72 ? 1 : clamp(1 - (t - 0.72) / 0.1, 0, 1)) + 0.35 * bump(t, 0.07, 0.05) + 0.4 * bump(t, 0.67, 0.06);
const dirOf = (i, j) => (j === i + 1 ? 0 : j === i - 1 ? 1 : j === i + W ? 2 : 3);
const right = [2, 3, 1, 0], left = [3, 2, 0, 1]; // DIRS 번호로 오른쪽·왼쪽
const turnOf = (a, b) => (a === b ? 0 : right[a] === b ? 1 : left[a] === b ? 2 : 3); // 직진·우회전·좌회전·유턴
// 두 차의 길이 교차로 안에서 겹치는가 (a 로 들어와 b 로 나감)
function crosses(a1, b1, a2, b2) {
  if (a1 === a2) return false;           // 같은 쪽에서 온 차는 앞차로 본다
  if (b1 === b2) return true;
  const t1 = turnOf(a1, b1), t2 = turnOf(a2, b2);
  if (t1 === 1 || t2 === 1) return false;
  if (a2 === (a1 ^ 1)) return t1 !== t2; // 마주 오는 차: 직진끼리·좌회전끼리는 비켜 간다
  return true;
}

export class Traffic {
  constructor(R) { this.R = R; this.list = []; this.t = 0; this.gate = new Set(); this.key = ''; this.tiles = []; this.cum = []; this.share = 0; this.ver = -1; this.f = { x: -99, y: -99, r: 0 }; }

  // 교차로와 신호등 자리
  survey(w) {
    this.ver = w.version; this.w = w;
    const cnt = (this.cnt = joins(w)), sig = (this.sig = new Uint8Array(w.N));
    for (let i = 0; i < w.N; i++) {
      if (cnt[i] < 3) continue;
      const x = i % W, y = (i / W) | 0; let big = 0, near = 0, wide = w.road[i] !== ROAD.STREET && w.road[i] !== ROAD.ALLEY;
      for (const [dx, dy] of DIRS) { if (!w.inb(x + dx, y + dy)) continue; const j = i + dx + dy * W; if (!w.road[j]) continue; if (w.road[j] !== ROAD.ALLEY) big++; if (w.road[j] !== ROAD.STREET && w.road[j] !== ROAD.ALLEY) wide = true; if (cnt[j] >= 3) near++; }
      if (big >= 3 && wide && !near) sig[i] = 1;
    }
    if (!this.head || this.head.length !== w.N) { this.head = new Int32Array(w.N).fill(-1); this.inn = new Int32Array(w.N).fill(-1); }
  }
  // 신호: axis 0 = 가로(x)로 오는 차, 1 = 세로(y). 0 초록 1 노랑 2 빨강
  signal(i, axis) {
    const off = ((Math.imul(i, 2654435761) >>> 0) / 4294967296) * CYCLE, p = (this.t + off + (axis ? CYCLE / 2 : 0)) % CYCLE;
    return p < GREEN ? 0 : p < GREEN + YELLOW ? 1 : 2;
  }

  // 보고 있는 둘레의 도로와 교통량 몫
  weigh(w, game, f) {
    const k = `${game.state.day >> 1}|${w.version}|${game.trafficTotal | 0}`, g = this.f;
    if ((k === this.key || --this.hold > 0) && this.w0 === w && Math.hypot(f.x - g.x, f.y - g.y) < g.r * 0.12 && Math.abs(f.r - g.r) < g.r * 0.12) return;
    this.key = k; this.hold = this.share ? 45 : 5; this.w0 = w; this.f = { ...f };
    const tiles = [], cum = []; let all = 0, acc = 0;
    for (let i = 0; i < w.N; i++) {
      const r = w.road[i];
      if (!r || !w.connected[i] || w.traffic[i] <= 0.5) continue;
      const T = ROAD_TYPES[r], v = Math.min(w.traffic[i], T.cap * 1.3) / (T.speed || 1) + 4; all += v;
      if (Math.abs((i % W) + 0.5 - f.x) > f.r || Math.abs(((i / W) | 0) + 0.5 - f.y) > f.r) continue;
      acc += v; tiles.push(i); cum.push(acc);
    }
    this.tiles = tiles; this.cum = cum; this.share = all ? acc / all : 0;
  }
  target(game, cap) { return Math.min(cap, Math.round((game.stats.pop || 0) * ON_ROAD * rush(this.R.tod) * this.share), Math.round(this.tiles.length * 0.7)); }

  spawn(w, a = 0) {
    const { tiles, cum } = this, r = Math.random() * cum[cum.length - 1];
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    const i = tiles[lo];
    if (!w.road[i] || this.cnt[i] >= 3 || w.rail[i]) return; // 교차로나 건널목 한가운데서 생기지 않는다
    const truck = Math.random() < Math.min(0.28, 0.6 * w.freight[i] / (w.traffic[i] + 1));
    let type = pickVehicle(truck);
    if (w.road[i] === ROAD.ALLEY && TYPES[type].L > 0.21) type = truck ? 'box' : 'van'; // 골목에는 큰 차가 다니지 않는다
    const x = i % W, y = (i / W) | 0, from = [];
    DIRS.forEach(([dx, dy], d) => { if (w.inb(x + dx, y + dy) && w.road[i + dx + dy * W] && flow(w, i, d ^ 1) >= 0 && !beside(w, i, i + dx + dy * W, d)) from.push(d ^ 1); });
    if (!from.length) return;
    const din = from[(Math.random() * from.length) | 0], lanes = lanesOf(w, i, din), c = { i, prev: -1, in: din, out: 0, t: 0.1 + Math.random() * 0.5, v: 0, a, len: 1, go: -1, stuck: 0, life: 25 + Math.random() * 50, type,
      look: (Math.random() * 1000) | 0, pull: 0, lane: Math.random(), ln: 0, L: TYPES[type].L, speed: (1.35 + Math.random() * 0.75) * (TYPES[type].L > 0.17 ? 0.85 : 1) };
    const [dx, dy] = DIRS[c.in]; c.prev = i - dx - dy * W;
    c.j = this.next(w, i, c.in);
    if (c.j < 0) return;
    c.out = dirOf(i, c.j); c.k = this.next(w, c.j, c.out); c.ln = lanes[Math.min(lanes.length - 1, (c.lane * lanes.length) | 0)];
    this.shape(c);
    for (let n = this.head[i]; n >= 0; n = this.nx[n]) { const o = this.list[n]; if (o.in === c.in && Math.abs(o.ln - c.ln) < 0.1 && Math.abs(o.t - c.t) < o.L + c.L + 0.15) return; } // 자리가 없으면 다음에
    if (a) c.v = c.speed * 0.8;
    const n = this.list.push(c) - 1; if (n < this.nx.length) { this.nx[n] = this.head[i]; this.head[i] = n; this.used.push(i); }
  }
  // 이 칸에서 달리는 길이: 꺾는 길은 안팎이 다르다
  shape(c) { const t = turnOf(c.in, c.out); c.len = t === 0 ? 1 : t === 1 ? Math.max(0.2, (0.5 - c.ln) * 1.571) : t === 2 ? (0.5 + c.ln) * 1.571 : 0.9; }

  // 다음 칸 고르기: 교통량이 많은 길로, 되도록 곧장. 막다른 길에서만 돌아 나온다. 맵 끝에 닿은 고속도로는 -1(맵 밖으로 나감)
  next(w, i, d) {
    const x = i % W, y = (i / W) | 0, stop = this.R.emergency.stop, hw = isHW(w.road[i]);
    let sum = 0, o = [], wrong = -1;
    for (let k = 0; k < 4; k++) {
      if (k === (d ^ 1)) continue;
      const [dx, dy] = DIRS[k]; if (!w.inb(x + dx, y + dy)) continue;
      const j = i + dx + dy * W;
      if (!w.road[j] || stop.has(j)) continue;
      let v = (Math.min(w.traffic[j], ROAD_TYPES[w.road[j]].cap * 1.5) + 4) * (k === d ? 1.7 : 1);
      if (flow(w, j, k) < 0) { if (wrong < 0 || k === d) wrong = j; continue; }                       // 넓은 길을 거꾸로 달리지 않는다 (다른 길이 없을 때만)
      if (beside(w, i, j, k)) v *= flow(w, i, d) < 0 ? (right[d] === k ? 400 : 0.01) : k === d ? 1 : 0.03; // 옆 칸으로는 가로지를 때나, 잘못 들어섰을 때만
      o.push(j, v); sum += v;
    }
    if (!o.length && wrong >= 0) return wrong;
    if (!o.length) { if (hw && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) return -1; const [dx, dy] = DIRS[d ^ 1], b = i + dx + dy * W; return w.inb(x + dx, y + dy) && w.road[b] ? b : -1; }
    let r = Math.random() * sum;
    for (let n = 0; n < o.length; n += 2) if ((r -= o[n + 1]) <= 0) return o[n];
    return o[0];
  }

  update(dt, speed, focus, cap) {
    const R = this.R, w = R.world, game = R.game, L = this.list;
    if (this.ver !== w.version || this.w !== w) this.survey(w);
    this.weigh(w, game, focus);
    const on = speed ? 1 : 0; dt = Math.min(dt, 0.12);
    if (on) this.t += dt;
    const want = cap ? this.target(game, cap) : 0;
    // 새로 찾아온 곳은 바로 채우고, 그 뒤로는 조금씩 (길가에서 나오듯 커지며 나타난다)
    this.link();
    const need = want - L.length, all = need > want * 0.4 && need > 3;
    if (this.cum.length) for (let n = all ? need * 2 : Math.min(3, need); n > 0 && L.length < want; n--) this.spawn(w, all ? 1 : 0);
    if (L.length > want * 1.15 + 4) for (let n = Math.ceil((L.length - want) * 0.1); n > 0; n--) L[(Math.random() * L.length) | 0].life = 0;
    if (!on) { for (const c of L) if (c.a < 1 && c.life > 0) c.a = Math.min(1, c.a + dt * 3); return; }
    this.link();
    R.trains.gates(this.gate);
    const { hot, stop } = R.emergency, F = this.f, far = F.r * 1.3 + 3;
    for (let n = L.length - 1; n >= 0; n--) if (!this.drive(L[n], n, dt, w, game, hot, stop, F, far)) { L[n] = L[L.length - 1]; L.pop(); this.link(); }
  }
  // 칸마다 그 칸의 차(head)와, 그 교차로에 들어가기로 한 차(inn)를 줄줄이 엮는다
  link() {
    const L = this.list, { head, inn } = this;
    if (this.used) for (const i of this.used) { head[i] = -1; inn[i] = -1; }
    const used = (this.used = []);
    if (!this.nx || this.nx.length < L.length + 8) { this.nx = new Int32Array(L.length * 2 + 1024); this.ni = new Int32Array(L.length * 2 + 1024); }
    for (let n = 0; n < L.length; n++) { const c = L[n]; this.nx[n] = head[c.i]; head[c.i] = n; used.push(c.i); if (c.go >= 0) { this.ni[n] = inn[c.go]; inn[c.go] = n; used.push(c.go); } }
  }

  // 다음 교차로에 들어가기로 한다. 차마다 줄은 하나(ni)뿐이라, 교차로가 붙어 있어 앞 교차로 줄에 아직 있으면 먼저 빠진다
  // (안 빼면 두 줄이 이어지고, 마주 건너는 차가 있으면 고리가 되어 줄을 훑는 반복이 끝나지 않는다)
  enter(c, id) {
    const { inn, ni } = this;
    if (c.go >= 0) {
      let n = inn[c.go];
      if (n === id) inn[c.go] = ni[id];
      else { while (n >= 0 && ni[n] !== id) n = ni[n]; if (n >= 0) ni[n] = ni[id]; }
    }
    c.go = c.j; ni[id] = inn[c.j]; inn[c.j] = id; this.used.push(c.j);
  }

  // 이 교차로에 들어가도 되는가
  clear(c, w) {
    const j = c.j, L = this.list, L2 = c.L * 2 + 0.08, k = c.k, out = k >= 0 ? dirOf(j, k) : c.out, t = turnOf(c.out, out);
    if (this.walk && (this.walk.has(c.i * 4 + c.out) || (k >= 0 && this.walk.has(k * 4 + (out ^ 1))))) return false; // 건널목에 사람이 있다 (v3d_street.js)
    if (this.sig[j]) {
      const s = this.signal(j, c.out >> 1);
      if (s === 2 || (s === 1 && c.v < 0.8)) return false;
      if (t === 2 || t === 3) { // 비보호 좌회전: 마주 오는 차가 지나간 뒤에
        const [dx, dy] = DIRS[c.out], m = j + dx + dy * W;
        if (m >= 0 && m < w.N) for (let n = this.head[m]; n >= 0; n = this.nx[n]) { const o = L[n]; if (o.j === j && o.go !== j && o.k >= 0 && o.t > 0.2 && o.v > 0.25 && turnOf(o.out, dirOf(j, o.k)) !== 2) return false; }
      }
    }
    let ahead = 0;
    for (let n = this.inn[j]; n >= 0; n = this.ni[n]) { const o = L[n]; if (o === c) continue;
      const oin = o.i === j ? o.in : o.out, oout = o.i === j ? o.out : o.k >= 0 ? dirOf(j, o.k) : o.out;
      if (crosses(c.out, out, oin, oout)) return false;
      if (oout === out) ahead += o.L * 2 + 0.08; }
    if (k >= 0) for (let n = this.head[k]; n >= 0; n = this.nx[n]) { const o = L[n]; if (o.prev === j && (o.t - o.L) * o.len < L2 + ahead && o.v < 0.7) return false; } // 나갈 자리가 없으면 꼬리를 물지 않는다
    return true;
  }

  // 건널목 건너편이 막혀 선로 위에 서게 되는가
  jam(c) {
    const L = this.list;
    for (let n = this.head[c.j]; n >= 0; n = this.nx[n]) { const o = L[n]; if (o.i === c.j && o.in === c.out && o.v < 0.3 && Math.abs(o.ln - c.ln) < 0.1) return true; }
    if (c.k >= 0) for (let n = this.head[c.k]; n >= 0; n = this.nx[n]) { const o = L[n]; if (o.i === c.k && o.prev === c.j && o.v < 0.3 && Math.abs(o.ln - c.ln) < 0.1 && o.t * o.len - o.L < c.L * 2 + 0.1) return true; }
    return false;
  }

  drive(c, id, dt, w, game, hot, stop, F, far) {
    if (!w.road[c.i] || (c.j >= 0 && !w.road[c.j])) return false;
    c.life -= dt;
    if (c.life <= 0) { if ((c.a -= dt * 2.5) <= 0) return false; } else if (c.a < 1) c.a = Math.min(1, c.a + dt * 2.5);
    const x = c.i % W, y = (c.i / W) | 0;
    if (c.life > 0 && (Math.abs(x + 0.5 - F.x) > far || Math.abs(y + 0.5 - F.y) > far)) return false; // 안 보이는 곳
    const L = this.list, T = ROAD_TYPES[w.road[c.i]], toEnd = (1 - c.t) * c.len, lanes = lanesOf(w, c.i, c.in);
    // 사이렌이 다가오면 오른쪽으로 비켜 천천히
    if (c.pull > 0 || hot.size) c.pull = clamp(c.pull + (hot.has(c.i) ? 4 : -1.5) * dt, 0, 1);
    const cross = c.j >= 0 && this.cnt[c.j] >= 3, turn = cross && c.k >= 0 ? turnOf(c.out, dirOf(c.j, c.k)) : 0;
    let li = Math.min(lanes.length - 1, (c.lane * lanes.length) | 0);
    if (turn === 1) li = lanes.length - 1; else if (turn > 1) li = 0; // 돌기 전에 차로를 옮긴다
    const ln = c.pull > 0.02 ? lanes[lanes.length - 1] + (lanes.length > 1 ? 0.045 : 0.09) * c.pull : lanes[li];

    // 앞차
    let gap = 9, beside = false;
    for (let n = this.head[c.i]; n >= 0; n = this.nx[n]) {
      const o = L[n]; if (n === id) continue;
      if (o.i !== c.i) { if (o.i === c.j && o.prev === c.i && o.in === c.out && Math.abs(o.ln - c.ln) < 0.1) gap = Math.min(gap, toEnd + o.t * o.len - o.L - c.L); continue; } // 이번 장면에서 막 다음 칸으로 넘어간 앞차
      if (o.in !== c.in) continue;
      const d = o.t * o.len - c.t * c.len, room = o.L + c.L; // 들어온 변에서 잰 거리 (도는 차와 곧장 가는 차는 길이가 다르다)
      if (Math.abs(o.ln - c.ln) < 0.1) { if (d > 0 || (d === 0 && n < id)) gap = Math.min(gap, d - room); }
      else if (Math.abs(d) < room + 0.1 && (o.ln - c.ln) * (ln - c.ln) > 0) beside = true;
    }
    if (c.j >= 0) for (let n = this.head[c.j]; n >= 0; n = this.nx[n]) { const o = L[n]; if (o.i === c.j && o.prev === c.i && o.in === c.out && Math.abs(o.ln - c.ln) < 0.1) gap = Math.min(gap, toEnd + o.t * o.len - o.L - c.L); }
    gap -= 0.045;

    // 교차로 앞: 허락을 받을 때까지 정지선에 선다
    if (cross && c.go !== c.j) {
      const inside = this.cnt[c.i] >= 3 || c.in !== c.out, line = Math.max(0, inside ? toEnd - 0.03 : toEnd - STOP - 0.03 - c.L);
      if (line < 0.25 + (c.v * c.v) / 5 && gap > line - 0.05 && this.clear(c, w)) this.enter(c, id);
      else gap = Math.min(gap, line);
    }
    // 철도 건널목: 차단기가 내려가 있거나 건너편에 자리가 없으면 선로 앞에 선다. 이미 다 와서 못 멈추면 그대로 건넌다
    if (c.j >= 0 && w.rail[c.j] && !w.rail[c.i]) {
      const line = toEnd - c.L - 0.1;
      if (line > -0.04 && line + 0.08 >= (c.v * c.v) / 7 && (this.gate.has(c.j) || this.jam(c))) gap = Math.min(gap, line);
    }
    if (c.k >= 0 && w.rail[c.k] && !w.rail[c.j] && this.gate.has(c.k)) gap = Math.min(gap, toEnd + 0.9 - c.L); // 빠른 차는 한 칸 앞에서부터 줄인다
    if (stop.size && c.j >= 0 && stop.has(c.j) && !stop.has(c.i)) gap = Math.min(gap, toEnd - c.L - 0.1);

    const cong = Math.max(game.congestion(c.i), c.j >= 0 ? game.congestion(c.j) : 0);
    let vm = c.speed * (T.speed || 1) * (cong > 1 ? Math.max(0.5, 1 / (1 + (cong - 1) * 0.8)) : 1) * (1 - c.pull * 0.75);
    if (c.in !== c.out) vm = Math.min(vm, 0.95); else if (c.j >= 0 && c.k >= 0 && dirOf(c.j, c.k) !== c.out) vm = Math.min(vm, Math.sqrt(0.9 + 5 * toEnd));
    const vs = gap <= 0 ? 0 : Math.min(Math.sqrt(5 * gap), gap / dt), v0 = c.v;
    c.v = Math.max(0, Math.min(c.v + 1.7 * dt, vm, vs));
    if (c.v > vm) c.v = Math.max(vm, v0 - 3 * dt);
    c.brake = c.v < 0.03 || c.v < v0 - 0.6 * dt; // 브레이크등
    // 오래 못 움직이면 길가에 댄 것으로 치고 사라진다 (앞차를 뚫고 가지는 않는다)
    c.stuck = c.v < 0.02 ? c.stuck + dt : 0; if (c.stuck > 40) c.life = 0;
    if (!beside && c.ln !== ln) { const s = Math.min(0.3 * c.v, 0.3) * dt; c.ln += clamp(ln - c.ln, -s, s); }
    c.t += (c.v * dt) / c.len;
    if (c.t >= 1) {
      const over = (c.t - 1) * c.len;
      if (c.j < 0) return false; // 맵 밖으로
      c.prev = c.i; c.in = c.out; c.i = c.j; c.j = c.k;
      if (c.j >= 0) c.out = dirOf(c.i, c.j);
      c.k = c.j >= 0 ? this.next(w, c.j, c.out) : -1;
      if (c.go !== c.i) c.go = -1;
      if (Math.random() < 0.08) c.lane = Math.random();
      this.shape(c); c.t = over / c.len;
    }
    return true;
  }
}
