// 3D 보기 — 거리에 서 있고 걸어 다니는 것: 가로등, 신호등, 길가에 댄 차, 사람. 보여 주기만 한다(저장·시뮬레이션과 상관없음).
// 서 있는 것은 보는 곳이 바뀌거나 도시가 바뀔 때만 다시 고르고, 사람은 보도를 따라 걷다가 건널목에서 신호와 차를 보고 건넌다.
import { hsl3, ZS } from './cap3d.js';
import { MAT, wall } from './v3d_mesh.js';
import { InstSet, model, BULB } from './v3d_inst.js';
import { tools } from './v3d_movers.js';
import { W, H, ROAD } from './config.js';
import { DIRS } from './world.js';

export const WALKWAY = { [ROAD.STREET]: 0.13, [ROAD.AVENUE]: 0.10, [ROAD.HIGHWAY]: 0.045, [ROAD.ALLEY]: 0.05, [ROAD.ARTERIAL]: 0.07, [ROAD.TOLL]: 0.045 }; // 보도 폭 (view3d.js 땅 셰이더의 sw 와 같다)
const RIGHT = [2, 3, 1, 0], POLE = [215, 8, 30], CLOTH = { mat: MAT.LEAF };
const hash = (a, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 2654435761) ^ Math.imul(b + 77, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const bulbUV = (k, mode) => [k * 256, mode * 256, k * 256, mode * 256, k * 256, mode * 256, k * 256, mode * 256];

// 가로등: 앞(+x)으로 팔을 뻗는다
function lampPost(m) {
  const t = tools(m), h = 0.4 * ZS;
  t.rect(-0.014, 0.014, 0.014, 0, 1.4, POLE); t.pole(0, 0, 1.4, h, POLE, 0.0065); t.box(-0.004, 0.115, -0.004, 0.004, h - 0.35, h + 0.1, POLE); t.rect(0.075, 0.135, 0.013, h - 0.5, h + 0.2, [215, 8, 40]);
  const y = 0.4 - 0.55 / ZS; wall(m, [0.08, y, -0.011], [0.13, y, -0.011], [0.13, y, 0.011], [0.08, y, 0.011], 0, -1, 0, [1, 0.8, 0.5], 1, MAT.BULB, bulbUV(4, BULB.NIGHT));
}
// 신호등: 기둥은 원점, 팔은 왼쪽(-z)으로 뻗고 등은 뒤(-x)를 본다. aux 1 빨강 2 노랑 3 초록
function signalMast(m) {
  const t = tools(m), h = 0.36 * ZS, col = [[1, 0.09, 0.05], [1, 0.62, 0.05], [0.12, 1, 0.45]];
  t.rect(-0.016, 0.016, 0.016, 0, 1.6, POLE); t.pole(0, 0, 1.6, h + 0.6, POLE, 0.008); t.box(-0.005, 0.005, -0.33, 0, h, h + 0.35, POLE);
  t.box(-0.014, 0.004, -0.33, -0.19, h - 0.9, h + 1, [215, 10, 13]); t.box(-0.013, 0.003, -0.02, 0.02, h * 0.42, h * 0.42 + 3.2, [215, 10, 13]);
  for (let k = 0; k < 3; k++) { const z = -0.307 + k * 0.047, y = h / ZS, q = 0.0155; wall(m, [-0.0155, y - q, z - q], [-0.0155, y - q, z + q], [-0.0155, y + q, z + q], [-0.0155, y + q, z - q], -1, 0, 0, col[k], 1, MAT.BULB, bulbUV(3.4, 3 + k)); }
}

// 사람: look 0 바지 · 1 치마에 긴 머리 · 2 배낭 멘 아이 · 3 정장. step -1·0·1 = 걸음
const LOOKS = [{ leg: [218, 30, 22], hair: [24, 25, 12], skin: [26, 48, 68] }, { leg: [26, 45, 64], hair: [20, 40, 18], skin: [26, 50, 72], skirt: [230, 20, 24] }, { leg: [212, 35, 38], hair: [0, 0, 8], skin: [28, 46, 66], bag: [354, 60, 42] }, { leg: [220, 8, 14], hair: [0, 0, 10], skin: [24, 42, 62] }];
function person(m, look, step) {
  const t = tools(m), L = LOOKS[look], z = (v) => v * ZS;
  for (const s of [-1, 1]) { // 다리와 팔은 서로 엇갈린다
    const f = step * s * 0.017;
    t.prism([[f - 0.0055, s * 0.0065 - 0.005], [f + 0.0075, s * 0.0065 - 0.005], [f + 0.0075, s * 0.0065 + 0.005], [f - 0.0055, s * 0.0065 + 0.005]], 0, z(0.004), [220, 10, 12]);
    const a = t.at(f, s * 0.0065, z(0.004)), b = t.at(0, s * 0.0065, z(0.053)), q = 0.0052, c = hsl3(L.leg);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = nx ? [0, q] : [q, 0]; wall(m, [a[0] + nx * q - u[0], a[1], a[2] + nz * q - u[1]], [a[0] + nx * q + u[0], a[1], a[2] + nz * q + u[1]], [b[0] + nx * q + u[0], b[1], b[2] + nz * q + u[1]], [b[0] + nx * q - u[0], b[1], b[2] + nz * q - u[1]], nx, 0, nz, c); }
    const g = -f * 0.8, y0 = 0.05, y1 = 0.084, w = 0.0036, r = s * 0.0165;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = nx ? [0, w] : [w, 0]; wall(m, [g + nx * w - u[0], y0, r + nz * w - u[1]], [g + nx * w + u[0], y0, r + nz * w + u[1]], [nx * w + u[0], y1, r * 0.85 + nz * w + u[1]], [nx * w - u[0], y1, r * 0.85 + nz * w - u[1]], nx, 0, nz, [1, 1, 1], 0.9, MAT.LEAF); }
  }
  if (L.skirt) t.prism([[-0.011, -0.013], [0.011, -0.013], [0.011, 0.013], [-0.011, 0.013]], z(0.034), z(0.056), L.skirt, undefined, 0.72, 0.72);
  t.prism([[-0.0075, -0.0125], [0.0075, -0.0125], [0.0085, 0], [0.0075, 0.0125], [-0.0075, 0.0125]], z(0.05), z(0.086), CLOTH, CLOTH, 1.04, 0.9);
  const hex = (r, f = 0) => Array.from({ length: 6 }, (_, k) => [f + Math.cos(k * 1.0472) * r, Math.sin(k * 1.0472) * r]);
  t.prism(hex(0.0095, 0.001), z(0.0885), z(0.106), L.skin); t.prism(hex(0.0108, -0.0015), z(L.skirt ? 0.084 : 0.099), z(0.112), L.hair, undefined, 0.7, 0.7);
  if (L.bag) t.box(-0.02, -0.0075, -0.01, 0.01, z(0.055), z(0.083), L.bag);
  if (look === 3) t.box(-0.004, 0.012, 0.0175, 0.022, z(0.032), z(0.05), [24, 40, 16]);
}
function umbrella(m) {
  const t = tools(m), N = 8, y0 = 0.118, y1 = 0.142, R = 0.036; t.pole(0.006, 0.008, 0.075 * ZS, 0.14 * ZS, [0, 0, 20], 0.0012);
  for (let k = 0; k < N; k++) { const a = (k / N) * 6.2832, b = ((k + 1) / N) * 6.2832, p = (q) => [0.006 + Math.cos(q) * R, y0, 0.008 + Math.sin(q) * R], c = (a + b) / 2; for (const u of [1, -1]) { const v = [p(a), p(b), [0.006, y1, 0.008]].map((q) => m.v(...q, Math.cos(c) * 0.5 * u, 0.86 * u, Math.sin(c) * 0.5 * u, MAT.LEAF, [1, 1, 1], u > 0 ? 1 : 0.55)); m.tri(...v); } }
}
const SHIRT = [[0, 0, 88], [212, 45, 42], [354, 55, 46], [46, 60, 58], [150, 30, 36], [220, 10, 22], [24, 50, 55], [330, 40, 66], [190, 40, 50], [30, 22, 48], [0, 0, 62], [262, 25, 48]].map((c) => hsl3(c));
const UMB = [[220, 15, 18], [354, 65, 44], [212, 60, 44], [48, 80, 58], [150, 40, 36], [0, 0, 84]].map((c) => hsl3(c));
const PARK = ['sedan', 'sedan', 'suv', 'suv', 'hatch', 'hatch', 'sedan', 'van', 'pickup'];

export class Street3D {
  constructor(gl, lite) {
    this.gl = gl; this.lite = lite; this.f = { x: -99, z: -99, r: 0 }; this.parked = []; this.masts = []; this.men = []; this.spots = []; this.cum = []; this.walk = new Set();
    this.lamps = new InstSet(gl, model(lampPost), 256); this.sigs = new InstSet(gl, model(signalMast), 32); this.umb = new InstSet(gl, model(umbrella), 64);
    this.body = LOOKS.map((_, k) => [-1, 0, 1].map((s) => new InstSet(gl, model((m) => person(m, k, s)), 32)));
    this.all = [this.lamps, this.sigs, this.umb, ...this.body.flat()];
  }
  road(w, x, y) { return x >= 0 && y >= 0 && x < W && y < H ? w.road[x + y * W] : 0; }

  // 보는 곳 둘레에 서 있을 것들을 고른다
  survey(w, tr, x0, z0, r, night, deck) {
    this.ver = w.version; this.w = w; this.f = { x: x0, z: z0, r }; this.nt = night > 0.5;
    this.lamps.clear(); this.parked.length = 0; this.masts.length = 0; this.spots.length = 0; this.cum.length = 0; let acc = 0;
    const near = Math.min(r, this.lite ? 11 : 19), used = (i) => !!w.bld[i];
    for (let y = Math.max(0, (z0 - r) | 0); y <= Math.min(H - 1, z0 + r); y++) for (let x = Math.max(0, (x0 - r) | 0); x <= Math.min(W - 1, x0 + r); x++) {
      const i = x + y * W, q = w.road[i]; if (!q) continue;
      const E = this.road(w, x + 1, y), Wd = this.road(w, x - 1, y), S = this.road(w, x, y + 1), N = this.road(w, x, y - 1), sw = WALKWAY[q], X = E || Wd, Y = S || N;
      if (((x + y) & 1) === 0 && q !== ROAD.ALLEY) { // 가로등: 땅에 비치는 불빛 자리(셰이더)에 맞춘다
        const s = ((x >> 1) & 1) === 0 ? 1 : -1, e = 0.5 - sw * 0.35; let px = 0, pz = 0, hx = 0, hz = 0;
        if (X && !Y) { if (!(s > 0 ? N : S)) { px = 0.36 * s; pz = -e * s; hz = s; } } else if (Y && !X) { if (!(s > 0 ? E : Wd)) { px = e * s; pz = -0.36 * s; hx = -s; } }
        else if (!this.road(w, x + s, y - s)) { px = e * s; pz = -e * s; hx = -s * 0.7071; hz = s * 0.7071; }
        if (px) this.lamps.add(x + 0.5 + px, deck(x + 0.5 + px, y + 0.5 + pz), y + 0.5 + pz, 1, hx, hz);
      }
      if (tr.sig && tr.sig[i]) DIRS.forEach(([dx, dy], d) => { // 신호등: 들어오는 쪽마다 건너편 오른쪽 모퉁이에
        const from = this.road(w, x - dx, y - dy); if (!from || from === ROAD.ALLEY) return;
        const [rx, ry] = DIRS[RIGHT[d]], k = 0.5 - sw * 0.4; if (this.road(w, x + dx, y + dy) && this.road(w, x + rx, y + ry) && this.road(w, x + dx + rx, y + dy + ry)) return;
        this.masts.push({ i, axis: d >> 1, x: x + 0.5 + (dx + rx) * k, z: y + 0.5 + (dy + ry) * k, hx: dx, hz: dy });
      });
      // 길가에 댄 차: 좁은 도로의 곧은 구간, 옆에 건물이 있을 때. 밤에는 집 앞이, 낮에는 가게 앞이 찬다
      if (q === ROAD.STREET && (!X || !Y) && w.terrain[i] !== 1 && !w.rail[i]) for (const s of [-1, 1]) {
        const j = X ? i + s * W : i + s; if (!used(j)) continue;
        for (const u of [-0.25, 0.25]) {
          const ahead = X ? (u > 0 ? E : Wd) : u > 0 ? S : N, n = X ? i + Math.sign(u) : i + Math.sign(u) * W; if (!ahead || tr.cnt[n] >= 3) continue; // 교차로 앞은 비운다
          const h = hash(i * 4 + (s > 0 ? 2 : 0) + (u > 0 ? 1 : 0), this.nt ? 5 : 9), home = w.zone[j] === 1 ? (this.nt ? 0.5 : 0.24) : this.nt ? 0.12 : 0.42; if (h > home) continue;
          const c = { type: PARK[(h * 1e4) % PARK.length | 0], look: (h * 1e6) | 0 }, o = s * (0.5 - sw - 0.057), a = u + (h * 97 % 1 - 0.5) * 0.06; // 오른쪽 통행: +y 쪽은 +x 로 간다
          this.parked.push({ c, x: x + 0.5 + (X ? a : o), z: y + 0.5 + (X ? o : a), hx: X ? s : 0, hz: X ? 0 : -s });
        }
      }
      // 사람이 나올 만한 보도
      if (q !== ROAD.HIGHWAY && q !== ROAD.TOLL && Math.abs(x + 0.5 - x0) < near && Math.abs(y + 0.5 - z0) < near) DIRS.forEach(([dx, dy], d) => { if (this.road(w, x + dx, y + dy) || !w.inb(x + dx, y + dy)) return; const j = i + dx + dy * W; if (!used(j)) return; acc += w.zone[j] === 2 ? 3 : w.zone[j] === 1 ? 1 : w.zone[j] === 3 ? 0.7 : 1.6; this.spots.push(i * 4 + d); this.cum.push(acc); });
    }
    this.lamps.upload();
    if (this.tv !== w.version) { this.tv = w.version; let n = 0; for (let i = 0; i < w.N; i++) if (used(i)) n += w.zone[i] === 2 ? 3 : 1; this.total = n; }
    this.near = near;
  }

  spawn(w, a) {
    const { cum } = this, r = Math.random() * cum[cum.length - 1]; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    const i = this.spots[lo] >> 2, n = this.spots[lo] & 3, d = n < 2 ? (Math.random() < 0.5 ? 2 : 3) : Math.random() < 0.5 ? 0 : 1, sw = WALKWAY[w.road[i]], o = 0.5 - sw * (0.3 + Math.random() * 0.45), look = Math.random();
    const p = { i, d, n, off: (0.5 - o) / sw, x: (i % W) + 0.5 + DIRS[n][0] * o, z: ((i / W) | 0) + 0.5 + DIRS[n][1] * o, q: [], go: 0, hx: DIRS[d][0], hz: DIRS[d][1], ph: Math.random() * 4, v: 0.13 + Math.random() * 0.08, a, life: 20 + Math.random() * 60, look: look < 0.42 ? 0 : look < 0.75 ? 1 : look < 0.87 ? 2 : 3, c: SHIRT[(Math.random() * SHIRT.length) | 0], u: UMB[(Math.random() * UMB.length) | 0], w8: -1, key: -1 };
    p.s = p.look === 2 ? 0.74 : 0.94 + Math.random() * 0.12;
    const t = Math.random() - 0.5; p.x += DIRS[d][0] * t; p.z += DIRS[d][1] * t; this.men.push(p);
  }
  // 다음에 갈 점들. p.i 칸 안에서 p.d 로 걷고 있고 보도는 p.n 쪽에 있다
  plan(p, w) {
    const x = p.i % W, y = (p.i / W) | 0, [dx, dy] = DIRS[p.d], [nx, ny] = DIRS[p.n], at = (i, a, b, dd = p.d, nn = p.n) => [(i % W) + 0.5 + DIRS[dd][0] * a + DIRS[nn][0] * b, ((i / W) | 0) + 0.5 + DIRS[dd][1] * a + DIRS[nn][1] * b];
    const edge = (i) => 0.5 - (WALKWAY[w.road[i]] || 0.1) * p.off, e = edge(p.i), f = this.road(w, x + dx, y + dy), j = f ? p.i + dx + dy * W : -1;
    if (!f || f === ROAD.HIGHWAY || f === ROAD.TOLL) { // 길이 끝나거나 꺾인다 → 바깥 모퉁이를 돈다
      if (f) { p.d ^= 1; p.q.push(at(p.i, 0, e)); return; }
      p.q.push(at(p.i, e, e)); const d = p.d; p.d = p.n ^ 1; p.n = d; return;
    }
    if (!this.road(w, x + dx + nx, y + dy + ny)) { p.q.push(at(j, 0, edge(j))); p.i = j; return; } // 곧장
    const k = j + nx + ny * W, ek = edge(k), corner = at(j, -ek, edge(j)); // 갈림길 모퉁이
    if (this.road(w, x + 2 * dx + nx, y + 2 * dy + ny) || w.road[k] === ROAD.HIGHWAY || w.road[k] === ROAD.TOLL || Math.random() < 0.4) { p.q.push(corner); if (w.road[k] === ROAD.HIGHWAY || w.road[k] === ROAD.TOLL) { p.life = 0; return; } const n = p.n; p.n = p.d ^ 1; p.d = n; p.i = k; p.q.push(at(k, -0.2, ek)); return; }
    // 건널목: 옆길(k)의 끝을 건넌다
    const a = [corner[0] + nx * (0.105 + 0.5 - edge(j)), corner[1] + ny * (0.105 + 0.5 - edge(j))], b = [a[0] + dx * 2 * ek, a[1] + dy * 2 * ek];
    p.q.push(corner, a, { j, k, n: p.n }, b, at(j, ek, edge(j)));
    if (this.road(w, x + 2 * dx, y + 2 * dy)) p.i = j; else { p.i = k; const n = p.n, d = p.d; p.d = n; p.n = d; p.q.pop(); }
  }
  // 지금 건너도 되는가
  safe(c, tr) {
    if (tr.sig[c.j] && tr.signal(c.j, (c.n >> 1) ^ 1) !== 0) return false;
    const L = tr.list;
    for (let n = tr.head[c.k]; n >= 0; n = tr.nx[n]) { const o = L[n]; if (!o) continue; if (o.j === c.j ? (o.go === c.j || (o.v > 0.2 && (1 - o.t) * o.len < 0.55 && !tr.sig[c.j])) : o.prev === c.j && o.t < 0.5 + o.L) return false; }
    for (let n = tr.inn[c.j]; n >= 0; n = tr.ni[n]) { const o = L[n]; if (o && (o.i === c.j ? o.j : o.k) === c.k) return false; }
    return true;
  }

  update(R, cam, fwd, dt, speed, night, deck) {
    const w = R.world, tr = R.traffic, far = cam.dist, r = Math.min(this.lite ? 26 : 46, far * 1.5 + 7), x = cam.x + fwd[0] * far * 0.3, z = cam.z + fwd[2] * far * 0.3, f = this.f, show = far < 60;
    this.show = show; for (const s of this.all) if (s !== this.lamps) s.clear();
    if (!show || !tr.cnt || !tr.head) { this.lamps.clear(); this.w = null; this.men.length = 0; this.walk.clear(); return; }
    if (this.w !== w || this.ver !== w.version || Math.hypot(x - f.x, z - f.z) > r * 0.12 || Math.abs(r - f.r) > r * 0.1 || this.nt !== night > 0.5) this.survey(w, tr, x, z, r, night, deck);
    for (const m of this.masts) this.sigs.add(m.x, deck(m.x, m.z), m.z, 1, m.hx, m.hz, null, [3, 2, 1][tr.signal(m.i, m.axis)]);
    // 사람
    const tod = R.tod, act = (tod < 0.72 ? 1 : Math.max(0.12, 1 - (tod - 0.72) * 7)) * (1 - 0.55 * Math.max(R.wx.rain, R.wx.snow * 0.6)), all = this.cum.length ? this.cum[this.cum.length - 1] : 0;
    const want = far > 34 || !all ? 0 : Math.round(Math.min(this.lite ? 90 : 300, this.spots.length * 0.55, 6 + R.game.stats.pop * 0.35 * Math.min(1, all / (this.total || 1))) * act), M = this.men;
    if (speed || !M.length) for (let n = want - M.length > want * 0.5 ? want - M.length : Math.min(2, want - M.length); n > 0; n--) this.spawn(w, want - M.length > want * 0.4 ? 1 : 0);
    if (M.length > want * 1.2 + 3) M[(Math.random() * M.length) | 0].life = 0;
    this.walk.clear(); const wet = Math.max(R.wx.rain, R.wx.snow * 0.7) > 0.15, D = speed ? Math.min(dt, 0.12) : 0;
    for (let k = M.length - 1; k >= 0; k--) {
      const p = M[k]; p.life -= D; if (p.life <= 0 && p.key < 0) p.a -= D * 2; else if (p.a < 1) p.a = Math.min(1, p.a + D * 2);
      if (p.a <= 0 || !w.road[p.i] || Math.abs(p.x - x) > this.near + 3 || Math.abs(p.z - z) > this.near + 3) { M[k] = M[M.length - 1]; M.pop(); continue; }
      let go = p.v * D * (p.key >= 0 ? 1.35 : 1), still = false;
      while (go > 0) {
        if (!p.q.length) this.plan(p, w); let q = p.q[0]; if (!q) break;
        if (q.j !== undefined) { if (!this.safe(q, tr)) { still = true; const [ax, ay] = p.q[1]; p.hx = Math.sign(Math.round(ax - p.x)); p.hz = Math.sign(Math.round(ay - p.z)); if (!p.hx && !p.hz) p.hx = 1; break; } p.key = q.k * 4 + (q.n ^ 1); p.q.shift(); p.over = true; continue; }
        const ex = q[0] - p.x, ez = q[1] - p.z, l = Math.hypot(ex, ez); if (l <= go) { p.x = q[0]; p.z = q[1]; go -= l; p.q.shift(); if (p.over) { p.over = false; p.key = -1; } if (l > 1e-4) { p.hx = ex / l; p.hz = ez / l; } continue; }
        p.x += (ex / l) * go; p.z += (ez / l) * go; p.hx += (ex / l - p.hx) * Math.min(1, D * 9); p.hz += (ez / l - p.hz) * Math.min(1, D * 9); p.ph += go * 34; go = 0;
      }
      if (p.key >= 0) this.walk.add(p.key);
      const s = p.s * Math.min(1, p.a), hl = Math.hypot(p.hx, p.hz) || 1, st = still ? 1 : [0, 1, 2, 1][p.ph & 3], y = deck(p.x, p.z);
      this.body[p.look][st].add(p.x, y + (st === 1 && !still ? 0.0015 : 0), p.z, s, p.hx / hl, p.hz / hl, p.c);
      if (wet) this.umb.add(p.x, y, p.z, s, p.hx / hl, p.hz / hl, p.u);
    }
    tr.walk = this.walk; for (const s of this.all) if (s !== this.lamps) s.upload();
  }
  draw() { if (this.show) for (const s of this.all) s.draw(); }
}
