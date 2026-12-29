// 기차와 선로 그림: 구간 점유(겹침 방지), 굽은 선로, 물 위 철도교, 열차 차량.
// 화면 연출만 담당한다 (저장하지 않고, 시뮬레이션 값에도 영향을 주지 않는다).
import { W, H, TW, TH, TERRAIN } from './config.js';
import { DIRS } from './world.js';

const HW = TW / 2, HH = TH / 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const DECK = 7;     // 다리 상판 높이 (px)
const SP = 0.62;           // 차량 중심 간격 (타일)
const CARL = 0.57, CARW = 0.115; // 차량 길이·반폭

// ───────── 선로 모양 ─────────
// 타일 안 선로 중심선 (타일 중심 기준 u,v). 두 방향만 이어지면 곡선, 그 밖에는 중심에서 뻗는 직선 가지
const cache = new Map();
function paths(mask) {
  let p = cache.get(mask);
  if (p) return p;
  const arms = [0, 1, 2, 3].filter((k) => mask & (1 << k)).map((k) => [DIRS[k][0] * 0.5, DIRS[k][1] * 0.5]);
  const bez = (a, b) => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, s = 1 - t;
    return [s * s * a[0] + t * t * b[0], s * s * a[1] + t * t * b[1]];
  });
  p = arms.length === 2 ? [bez(arms[0], arms[1])] : arms.map((a) => [[0, 0], [a[0] / 2, a[1] / 2], a]);
  if (!p.length) p = [bez([0.5, 0], [-0.5, 0])];
  cache.set(mask, p);
  return p;
}
// 중심선에서 옆으로 o 만큼 비켜난 점들
function offset(line, o) {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], d = Math.hypot(tx, ty) || 1;
    return [p[0] - (ty / d) * o, p[1] + (tx / d) * o];
  });
}

const trace = (g, pts) => { g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); };
const fillPoly = (g, pts, fill) => { g.beginPath(); trace(g, pts); g.closePath(); g.fillStyle = fill; g.fill(); };

// 자갈 도상 + 침목 + 레일. z(u,v) 로 높이를 주면 다리·경사로에도 같은 그림을 쓴다
export function drawTrack(g, x, y, mask, opt) {
  const { detail, overRoad = false, z = () => 0, lf = 1 } = opt;
  const P = ([u, v]) => iso(x + 0.5 + u, y + 0.5 + v, z(u, v));
  const c = (r, gg, b) => `rgb(${r * lf | 0},${gg * lf | 0},${b * lf | 0})`;
  const lines = paths(mask);
  if (!overRoad) {
    for (const [w, col] of detail >= 6 ? [[0.27, c(112, 103, 92)], [0.2, c(146, 136, 122)]] : [[0.27, c(138, 128, 115)]]) {
      for (const l of lines) fillPoly(g, offset(l, -w).concat(offset(l, w).reverse()).map(P), col);
    }
    if (detail >= 1) { // 침목
      g.strokeStyle = c(84, 62, 46); g.lineWidth = detail >= 6 ? 2 : 1.7; g.lineCap = 'butt';
      g.beginPath();
      for (const l of lines) {
        const a = offset(l, -0.18), b = offset(l, 0.18);
        if (l.length === 9) for (const i of [0, 2, 4, 6]) { // 곡선·직선 통과 구간
          const m0 = P([(a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2]), m1 = P([(b[i][0] + b[i + 1][0]) / 2, (b[i][1] + b[i + 1][1]) / 2]);
          g.moveTo(m0[0], m0[1]); g.lineTo(m1[0], m1[1]);
        } else for (const t of [0.22, 0.72]) {
          const at = (s) => P([s[1][0] + (s[2][0] - s[1][0]) * t, s[1][1] + (s[2][1] - s[1][1]) * t]);
          const m0 = at(a), m1 = at(b); g.moveTo(m0[0], m0[1]); g.lineTo(m1[0], m1[1]);
        }
      }
      g.stroke();
    }
  }
  const rails = [];
  for (const l of lines) rails.push(offset(l, -0.095).map(P), offset(l, 0.095).map(P));
  g.lineCap = 'round';
  if (detail >= 6 && !overRoad) { // 레일 옆면(녹슨 갈색) 위에 반짝이는 머리
    g.strokeStyle = c(92, 70, 56); g.lineWidth = 1.9; g.beginPath(); for (const r of rails) trace(g, r); g.stroke();
  }
  g.strokeStyle = overRoad ? c(217, 221, 226) : c(205, 210, 218); g.lineWidth = detail >= 6 ? 0.9 : 1.1;
  g.beginPath(); for (const r of rails) trace(g, r); g.stroke();
  g.lineCap = 'butt';
}

// ───────── 철도교 ─────────
export const isBridge = (w, i) => w.rail[i] && w.terrain[i] === TERRAIN.WATER && !w.road[i];

// (px,py) 위치의 선로 높이: 물 위는 상판 높이, 이어지는 땅 칸은 다리 쪽 절반이 경사로
export function deckZ(w, px, py) {
  const tx = Math.floor(px), ty = Math.floor(py);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return 0;
  const i = ty * W + tx;
  if (isBridge(w, i)) return DECK;
  if (w.road[i]) return 0;
  let z = 0;
  for (const [dx, dy] of DIRS) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H || !isBridge(w, ny * W + nx)) continue;
    const o = (px - tx - 0.5) * dx + (py - ty - 0.5) * dy;
    if (o > 0) z = Math.max(z, DECK * Math.min(1, o * 2));
  }
  return z;
}

// 물 위 선로(상판·교각·난간)와 양쪽 경사로를 그린다. 객체 깊이 순서 안에서 호출
export function drawRailDeck(g, w, x, y, mask, detail, Lt) {
  const i = y * W + x, water = isBridge(w, i);
  if (!water) { // 땅 칸: 물 위 선로와 맞닿은 경우에만 경사로
    if (w.road[i] || !DIRS.some(([dx, dy], k) => (mask & (1 << k)) && x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H && isBridge(w, (y + dy) * W + x + dx))) return;
  }
  const m = Lt.mul, lf = (m[0] + m[1] + m[2]) / 765;
  const c = (r, gg, b, a = 1) => `rgba(${r * lf | 0},${gg * lf | 0},${b * lf | 0},${a})`;
  const z = (u, v) => deckZ(w, x + 0.5 + u * 0.999, y + 0.5 + v * 0.999);
  const lines = paths(mask), WD = 0.33;
  const at = ([u, v], dz = 0) => iso(x + 0.5 + u, y + 0.5 + v, z(u, v) + dz);

  if (water) {
    // 물 위 그림자
    for (const l of lines) fillPoly(g, offset(l, -WD).concat(offset(l, WD).reverse()).map(([u, v]) => iso(x + 0.62 + u, y + 0.62 + v, -1)), 'rgba(6,22,44,0.3)');
    // 교각: 칸 가운데에 돌기둥 + 물살에 젖은 밑동
    const s = 0.14, q = (a, b, h) => iso(x + 0.5 + a, y + 0.5 + b, h);
    fillPoly(g, [q(-s, s, -3), q(s, s, -3), q(s, s, DECK - 3), q(-s, s, DECK - 3)], c(150, 142, 130));
    fillPoly(g, [q(s, s, -3), q(s, -s, -3), q(s, -s, DECK - 3), q(s, s, DECK - 3)], c(112, 106, 98));
    g.strokeStyle = c(228, 244, 255, 0.55); g.lineWidth = 1;
    g.beginPath(); trace(g, [q(-s - 0.05, s + 0.02, -3), q(s + 0.03, s + 0.03, -3), q(s + 0.02, -s - 0.05, -3)]); g.stroke();
  }
  // 상판 옆면: 화면 앞쪽을 향한 면만 (물 위는 강철 거더, 땅은 돌 옹벽)
  const sides = [];
  for (const l of lines) for (const o of [-WD, WD]) sides.push({ edge: offset(l, o), mid: l, front: 0 });
  for (const s of sides) { const k = s.edge.length >> 1; s.front = s.edge[k][0] + s.edge[k][1] - s.mid[k][0] - s.mid[k][1]; }
  const skirt = (e, col) => {
    for (let k = 1; k < e.length; k++) {
      const a = e[k - 1], b = e[k];
      const low = (p) => iso(x + 0.5 + p[0], y + 0.5 + p[1], water ? z(p[0], p[1]) - 4 : 0);
      fillPoly(g, [at(a), at(b), low(b), low(a)], col);
    }
  };
  for (const s of sides) if (s.front > 0) skirt(s.edge, water ? c(126, 62, 48) : c(140, 132, 118));
  for (const l of lines) fillPoly(g, offset(l, -WD).concat(offset(l, WD).reverse()).map((p) => at(p)), c(170, 166, 158));
  drawTrack(g, x, y, mask, { detail, z, lf });
  // 난간: 기둥과 윗대 (물 위에서는 트러스처럼 비스듬한 살을 더한다)
  const H0 = water ? 5.5 : 3;
  for (const s of sides) {
    const e = s.edge, col = water ? c(176, 82, 58) : c(120, 114, 104);
    g.strokeStyle = col; g.lineWidth = water ? 1.1 : 0.8;
    g.beginPath();
    trace(g, e.map((p) => at(p, H0)));
    const step = e.length === 9 ? 2 : 1;
    for (let k = 0; k < e.length; k += step) {
      const a = at(e[k]), b = at(e[k], H0);
      g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      if (water && detail >= 6 && k + step < e.length) { const d = at(e[k + step]); g.moveTo(b[0], b[1]); g.lineTo(d[0], d[1]); }
    }
    g.stroke();
  }
}

// ───────── 열차 ─────────
// 0=고속열차 1=통근열차 2=화물열차. 양 끝이 모두 운전칸이라 방향을 바꿔도 모양이 그대로다
const BODY = [
  { body: [0, 0, 94], roof: [210, 10, 82], stripe: [216, 78, 42] },
  { body: [205, 8, 76], roof: [210, 6, 60], stripe: [142, 62, 36] },
  { body: [4, 68, 42], roof: [215, 8, 34], stripe: [46, 90, 55] },
];
const CONT = [[8, 66, 46], [206, 62, 42], [42, 76, 50], [140, 42, 38], [268, 26, 48], [0, 0, 70]];

export class Trains {
  constructor() {
    this.list = [];
    this.tiles = [];
    this.key = '';
    this.world = null;
  }

  update(game, dt, simSpeed, maxTrains) {
    const w = game.world;
    const key = `${w.structVersion}|${w.buildings.reduce((n, b) => n + (b.railOk ? b.id : 0), 0)}`;
    if (w !== this.world || key !== this.key) {
      if (w !== this.world) this.list = [];
      this.world = w; this.key = key;
      const lines = new Set();
      for (const b of w.buildings) if (b.railOk) lines.add(b.railComp);
      this.tiles = [];
      if (lines.size && game.railComp) for (let i = 0; i < w.N; i++) if (w.rail[i] && lines.has(game.railComp[i])) this.tiles.push(i);
      // 선로 덩어리마다 다닐 수 있는 열차 수 (짧은 외길에 둘을 넣으면 마주 보고 오가기만 한다)
      const size = new Map(); for (const i of this.tiles) { const c = game.railComp[i]; size.set(c, (size.get(c) || 0) + 1); }
      this.comp = game.railComp; this.room = new Map([...size].map(([c, n]) => [c, Math.max(1, Math.round(n / 45))]));
      this.list = this.list.filter((t) => this.occupied(t).every((i) => w.rail[i] && this.room.has(this.comp[i]))); // 역에서 끊긴 선로 위의 열차도 치운다
    }
    const target = this.tiles.length < 8 ? 0 : Math.min(maxTrains, Math.max(1, Math.round(this.tiles.length / 45)));
    if (this.list.length > target) this.list.length = target;
    if (this.list.length < target) this.spawn();
    if (simSpeed === 0) return;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const tr = this.list[k];
      this.drive(tr, dt);
      if (tr.blocked > 14) this.list.splice(k, 1); // 끝내 길이 안 열리면 치우고 다른 곳에서 다시 출발
    }
  }

  // 차지한 칸: 앞으로 갈 칸부터 꼬리 다음 칸까지
  occupied(tr) { return tr.trail.slice(0, Math.floor(this.tailDist(tr)) + 2); }
  // 차단기가 내려가 있는 도로 칸: 열차가 있거나 두어 칸 안에 닿을 수 있는 건널목 (traffic.js 의 차가 그 앞에 선다)
  gates(out) {
    out.clear();
    const w = this.world; if (!w) return out;
    const add = (i) => { if (w.road[i]) out.add(i); };
    for (const tr of this.list) {
      this.occupied(tr).forEach(add);
      if (tr.waited > 0.3) continue; // 막혀 서 있으면 앞쪽은 열어 둔다
      let edge = [[tr.trail[0], tr.trail[1]]];
      for (let k = 0; k < 3; k++) { const next = []; for (const [i, from] of edge) for (const j of this.neighbors(i)) if (j !== from) { add(j); next.push([j, i]); } edge = next; }
    }
    return out;
  }
  headDist(tr) { return 1 - tr.t; }               // trail[0] 에서 머리 차량 중심까지의 거리
  tailDist(tr) { return tr.ds[tr.cars - 1]; }
  // 차량 위치를 곡선을 따라 잰 실제 거리로 배치한다 (곡선에서 차량이 서로 파고들지 않게). 열차가 움직일 때만 다시 계산
  layout(tr) {
    const ds = [this.headDist(tr)], step = 0.125;
    let d = ds[0], p = this.sample(tr, d), run = 0;
    while (ds.length < tr.cars && d < tr.trail.length + 2) {
      const q = this.sample(tr, d + step), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || step, need = ds.length * SP;
      while (ds.length < tr.cars && run + L >= ds.length * SP) ds.push(d + step * ((ds.length * SP - run) / L));
      run += L; d += step; p = q;
    }
    while (ds.length < tr.cars) ds.push(d);
    tr.ds = ds;
  }
  busy(i, self) { return this.list.some((t) => t !== self && this.occupied(t).includes(i)); }

  neighbors(i) {
    const w = this.world, x = i % W, y = (i / W) | 0, out = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && w.rail[ny * W + nx]) out.push(ny * W + nx);
    }
    return out;
  }

  spawn() {
    const tiles = this.tiles;
    for (let attempt = 0; attempt < 6; attempt++) {
      const start = tiles[(Math.random() * tiles.length) | 0];
      if (this.busy(start)) continue;
      if (this.room) { const c = this.comp[start]; if (this.list.filter((t) => this.comp[t.trail[0]] === c).length >= this.room.get(c)) continue; }
      const cars = 3 + ((Math.random() * 3) | 0), need = Math.ceil((cars - 1) * SP * 1.25) + 3;
      const trail = [start];
      while (trail.length < need) {
        const i = trail[trail.length - 1], prev = trail[trail.length - 2];
        const opts = this.neighbors(i).filter((j) => !trail.includes(j) && !this.busy(j));
        if (!opts.length) break;
        const st = prev === undefined ? -1 : i + (i - prev);
        trail.push(opts.includes(st) ? st : opts[(Math.random() * opts.length) | 0]);
      }
      const fit = Math.min(cars, Math.floor((trail.length - 2.001) / (SP * 1.25)) + 1);
      if (fit < 3) continue;
      const tr = { trail, t: 0.999, cars: fit, blocked: 0, patience: 1.5 + Math.random() * 2, waited: 0,
        speed: 1.5 + Math.random() * 0.6, kind: (Math.random() * 3) | 0, seed: (Math.random() * 1000) | 0, puff: 0 };
      this.layout(tr);
      this.list.push(tr);
      return;
    }
  }

  drive(tr, dt) {
    let t = tr.t + dt * tr.speed, moved = true;
    while (t >= 1) {
      const head = tr.trail[0], prev = tr.trail[1];
      const all = this.neighbors(head).filter((j) => j !== prev);
      const own = this.occupied(tr);
      const free = all.filter((j) => !own.includes(j) && !this.busy(j, tr));
      if (!free.length) {
        tr.t = 1; moved = false; this.layout(tr);
        if (all.length) { tr.blocked += dt; tr.run = 0; } // 막다른 선로에서 돌아 나오는 것은 막힌 것이 아니다
        tr.waited += dt;
        // 막다른 선로면 바로, 다른 열차에 막혔으면 잠시 기다렸다가 되돌아간다
        if (!all.length || tr.waited > tr.patience) { tr.t = 1; this.reverse(tr); tr.waited = 0; }
        return;
      }
      const st = head + (head - prev);
      tr.trail.unshift(free.includes(st) && Math.random() < 0.7 ? st : free[(Math.random() * free.length) | 0]);
      const keep = Math.ceil((tr.cars - 1) * SP * 1.25) + 4;
      if (tr.trail.length > keep) tr.trail.length = keep;
      t -= 1;
      if ((tr.run = (tr.run || 0) + 1) > 12) tr.blocked = 0; // 한참 달렸을 때만 풀린 것으로 친다 (되돌아 몇 칸 갔다가 또 막히는 것은 이어서 센다)
    }
    tr.t = t;
    this.layout(tr);
    if (moved) tr.waited = 0;
  }

  // 꼬리를 새 머리로
  reverse(tr) {
    const d = this.tailDist(tr), n = Math.floor(d), f = d - n;
    if (n + 1 >= tr.trail.length) return;
    tr.trail = tr.trail.slice(0, n + 2).reverse();
    tr.t = Math.min(f, 0.999);
    this.layout(tr);
  }

  // trail[0] 에서 d 칸 뒤의 위치. 선로 곡선과 같은 2차 곡선을 따라간다
  sample(tr, d) {
    const a = tr.trail, k = clamp(Math.round(d), 0, a.length - 1), u = clamp(d - k, -0.5, 0.5) + 0.5;
    const ctr = (i) => [(i % W) + 0.5, ((i / W) | 0) + 0.5];
    const C = ctr(a[k]);
    let P = k > 0 ? ctr(a[k - 1]) : null, N = k + 1 < a.length ? ctr(a[k + 1]) : null;
    if (!P) P = N ? [2 * C[0] - N[0], 2 * C[1] - N[1]] : C;
    if (!N) N = [2 * C[0] - P[0], 2 * C[1] - P[1]];
    const s = 1 - u;
    return [s * s * (P[0] + C[0]) / 2 + 2 * s * u * C[0] + u * u * (C[0] + N[0]) / 2,
      s * s * (P[1] + C[1]) / 2 + 2 * s * u * C[1] + u * u * (C[1] + N[1]) / 2];
  }

  // 차량 목록을 (그릴 칸 → 차량들) 로
  carsByTile(puff) {
    const at = new Map();
    for (const tr of this.list) {
      const d0 = tr.ds[0];
      for (let k = 0; k < tr.cars; k++) {
        const d = tr.ds[k], a = this.sample(tr, d - 0.17), b = this.sample(tr, d + 0.17);
        const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        const c = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, hx: (a[0] - b[0]) / L, hy: (a[1] - b[1]) / L,
          k, n: tr.cars, kind: tr.kind, seed: tr.seed + k * 37 };
        const half = c.hx + c.hy >= 0 ? CARL / 2 : -CARL / 2;
        const key = clamp(Math.floor(c.y + c.hy * half), 0, H - 1) * W + clamp(Math.floor(c.x + c.hx * half), 0, W - 1);
        let list = at.get(key);
        if (!list) at.set(key, (list = []));
        list.push(c);
      }
      // 화물열차 기관차의 배기
      if (tr.kind === 2 && puff && (tr.puff -= puff.dt) <= 0) {
        tr.puff = 0.22;
        const p = this.sample(tr, d0), [sx, sy] = iso(p[0], p[1], deckZ(this.world, p[0], p[1]) + 16);
        puff.emit(sx, sy, true, 0.45);
      }
    }
    for (const list of at.values()) if (list.length > 1) list.sort((a, b) => a.x + a.y - b.x - b.y);
    return at;
  }

  drawCar(g, c, Lt, detail, view) {
    const zb = deckZ(this.world, c.x, c.y);
    const [bx, by] = iso(c.x, c.y, zb);
    if (bx < view.x0 - 50 || bx > view.x1 + 50 || by < view.y0 - 40 || by > view.y1 + 40) return;
    const fine = detail >= 6, S = BODY[c.kind], m = Lt.mul, lf = (m[0] + m[1] + m[2]) / 765;
    const col = ([h, s, l], dl = 0) => `hsl(${h},${s}%,${clamp((l + dl) * lf, 0, 100)}%)`;
    const hx = c.hx, hy = c.hy, L = CARL / 2, wd = CARW;
    const end = c.k === 0 || c.k === c.n - 1, dir = c.k === 0 ? 1 : -1; // 끝 차량은 바깥쪽이 뾰족하다
    const at = (f, r, z) => iso(c.x + hx * f - hy * r, c.y + hy * f + hx * r, zb + z); // f=앞뒤, r=오른쪽
    const prism = (base, z0, z1, side, top, inset = 1) => {
      const lo = base.map(([f, r]) => at(f, r, z0)), hi = base.map(([f, r]) => at(f * (inset < 1 ? 0.97 : 1), r * inset, z1));
      const faces = base.map((_, i) => { const j = (i + 1) % base.length; return [i, j, lo[i][1] + lo[j][1]]; }).sort((a, b) => a[2] - b[2]);
      for (const [i, j] of faces) fillPoly(g, [lo[i], lo[j], hi[j], hi[i]], col(side, lo[j][0] > lo[i][0] ? -16 : 2));
      if (top) fillPoly(g, hi, col(top));
    };
    const box = (f0, f1, r, z0, z1, side, top, inset) => prism([[f0, -r], [f1, -r], [f1, r], [f0, r]], z0, z1, side, top || [side[0], side[1], side[2] + 8], inset);
    const nose = c.kind === 0 ? 0.19 : 0.07;
    // 끝 차량의 평면 모양: 고속열차는 길게, 나머지는 살짝 깎인 머리
    const shape = (w0) => end
      ? [[-L, -w0], [L - nose, -w0], [L, -w0 * 0.42], [L, w0 * 0.42], [L - nose, w0], [-L, w0]].map(([f, r]) => [f * dir, r])
      : [[-L, -w0], [L, -w0], [L, w0], [-L, w0]];

    // 그림자
    if (Lt.shadowA > 0.02) {
      const s = 11 * Lt.k * 1.3, ox = Lt.dir[0] * s, oy = Lt.dir[1] * s;
      const base = shape(wd).map(([f, r]) => at(f, r, 0));
      fillPoly(g, base.map(([px, py]) => [px + ox * 0.55, py + oy * 0.55]), `rgba(18,30,62,${Lt.shadowA * 0.8})`);
    }
    // 대차와 바퀴
    const dark = [215, 10, 16];
    for (const f of [-L * 0.62, L * 0.62]) {
      box(f - 0.085, f + 0.085, wd * 0.82, 0.6, 3, dark);
      if (fine) for (const o of [-0.05, 0.05]) for (const r of [-wd * 0.88, wd * 0.88]) { const [px, py] = at(f + o, r, 1.5); g.fillStyle = col([215, 8, 38]); g.beginPath(); g.arc(px, py, 1.1, 0, 6.283); g.fill(); }
    }
    // 연결기
    if (c.k < c.n - 1) box(-L - 0.07, -L + 0.02, 0.025, 2.4, 3.6, dark);

    // 옆면의 띠·창: 보이는 쪽 옆면에만 붙인다
    const side = (hx - hy) >= 0 ? 1 : -1; // 오른쪽(r=+1) 면이 화면 앞쪽인가
    const flank = (f0, f1, z0, z1, fill) => { const r = wd * side * 1.01; fillPoly(g, [at(f0, r, z0), at(f1, r, z0), at(f1, r, z1), at(f0, r, z1)], fill); };
    const fa = end && dir < 0 ? -L + nose : -L + 0.02, fb = end && dir > 0 ? L - nose : L - 0.02;
    const night = clamp(Lt.night * 1.4, 0, 1);
    const glass = night > 0.3 ? `rgba(255,${214 + (c.seed % 30)},150,${0.95})` : `rgba(${44 * lf | 0},${70 * lf | 0},${100 * lf | 0},0.96)`;

    if (c.kind === 2 && !end) { // 화물칸: 평판 위에 컨테이너·탱크·적재함
      box(-L, L, wd * 0.95, 3, 4.4, [215, 6, 30]);
      const type = (c.seed >> 1) % 3;
      if (type === 0) {
        for (const [f0, f1, q] of [[-L + 0.02, -0.01, 0], [0.01, L - 0.02, 1]]) {
          const cc = CONT[(c.seed + q * 5) % CONT.length];
          box(f0, f1, wd * 0.92, 4.4, 11.5, cc);
          if (fine) for (let u = 1; u < 5; u++) { const f = f0 + ((f1 - f0) * u) / 5, r = wd * 0.93 * side, a = at(f, r, 5), b = at(f, r, 11); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
        }
      } else if (type === 1) { // 탱크차
        const t = (c.seed % 2) ? [0, 0, 80] : [210, 10, 26];
        prism([[-L + 0.03, -wd * 0.7], [L - 0.03, -wd * 0.7], [L - 0.03, wd * 0.7], [-L + 0.03, wd * 0.7]], 4.4, 7, t, null, 1.2);
        prism([[-L + 0.03, -wd * 0.84], [L - 0.03, -wd * 0.84], [L - 0.03, wd * 0.84], [-L + 0.03, wd * 0.84]], 7, 10.5, t, [t[0], t[1], t[2] + 10], 0.45);
        box(-0.04, 0.04, 0.035, 10.5, 12, t);
      } else { // 석탄 적재함
        box(-L + 0.02, L - 0.02, wd * 0.92, 4.4, 9, [18, 45, 34], [210, 8, 14]);
        for (const f of [-0.13, 0.02, 0.14]) box(f - 0.07, f + 0.05, wd * 0.55, 9, 10.6, [215, 8, 14]);
      }
      return;
    }

    // 객차·기관차 몸통: 아랫부분 → 윗부분(안쪽으로 좁아지는 지붕)
    prism(shape(wd), 2.8, 10, S.body, null);
    prism(shape(wd), 10, 12, S.body, S.roof, 0.62);
    if (c.kind === 0) {
      flank(fa, fb, 3.6, 4.8, col(S.stripe)); flank(fa, fb, 5.4, 5.9, col(S.stripe, 12));
      flank(fa + 0.02, fb - 0.02, 6.4, 9, col([215, 28, 20]));
      if (fine) for (let u = 0; u < 6; u++) { const w0 = fa + 0.04 + ((fb - fa - 0.08) * u) / 6; flank(w0, w0 + (fb - fa - 0.08) / 6 - 0.018, 6.8, 8.6, glass); }
      else if (night > 0.3) flank(fa + 0.04, fb - 0.04, 6.8, 8.6, glass);
    } else if (c.kind === 1) {
      flank(fa, fb, 4, 5.4, col(S.stripe));
      const n = fine ? 5 : 3, step = (fb - fa) / n;
      for (let u = 0; u < n; u++) {
        const f0 = fa + u * step;
        if (fine && (u === 1 || u === 3)) { flank(f0 + 0.012, f0 + step - 0.012, 3.2, 9, col([205, 6, 52])); flank(f0 + 0.022, f0 + step - 0.022, 6.4, 8.4, glass); }
        else flank(f0 + 0.012, f0 + step - 0.012, 6, 8.8, glass);
      }
    } else { // 화물 기관차
      flank(fa, fb, 3.2, 4.6, col(S.stripe));
      if (fine) for (let u = 0; u < 6; u++) { const f = fa + 0.1 + u * 0.045; flank(f, f + 0.02, 6, 9, 'rgba(0,0,0,0.35)'); }
    }
    // 지붕 설비
    if (c.kind === 2) { box(-L * 0.55, L * 0.1, wd * 0.5, 12, 14, [215, 6, 40]); box(-0.03, 0.03, 0.035, 14, 16.5, dark); }
    else if (fine) {
      box(-L * 0.45, -L * 0.05, wd * 0.38, 12, 13.2, [210, 6, 62]);
      if (c.kind === 1 ? c.k % 2 === 0 : c.k === 1) { // 집전장치
        const a = at(0.02, 0, 12), b = at(0.12, 0, 16), d = at(0.06, 0, 19);
        g.strokeStyle = col([215, 8, 30]); g.lineWidth = 0.9; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.stroke();
        const e = at(0.06, -0.09, 19), f = at(0.06, 0.09, 19); g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(f[0], f[1]); g.stroke();
      }
    }
    // 운전석 유리와 전조등·후미등
    if (end) {
      const front = dir * L, back = dir * (L - nose);
      if ((hx + hy) * dir > -0.2) { // 앞 유리가 화면 쪽을 볼 때
        fillPoly(g, [at(front, -wd * 0.4, 8), at(front, wd * 0.4, 8), at(back, wd * 0.62, 11.2), at(back, -wd * 0.62, 11.2)].map((p) => p), col([212, 45, 24], c.kind === 0 ? 0 : 6));
        const lamp = c.k === 0 ? '#fff6c8' : '#ff5548';
        for (const r of [-wd * 0.28, wd * 0.28]) { const [px, py] = at(front, r, 4.6); g.fillStyle = lamp; g.beginPath(); g.arc(px, py, 1.2, 0, 6.283); g.fill(); }
      }
      if (c.k === 0 && night > 0.3) { // 전조등이 선로를 비춘다
        const a = at(front, 0, 4), far = [at(front + 1.2, -0.3, 0), at(front + 1.2, 0.3, 0)];
        const gr = g.createLinearGradient(a[0], a[1], (far[0][0] + far[1][0]) / 2, (far[0][1] + far[1][1]) / 2);
        gr.addColorStop(0, `rgba(255,240,190,${0.4 * night})`); gr.addColorStop(1, 'rgba(255,240,190,0)');
        fillPoly(g, [a, far[0], far[1]], gr);
      }
    }
  }
}
