// 3D 보기 — 물 위의 도로와 선로를 다리로: 뭍에서부터 서서히 올라가는 상판, 교각, 난간, 긴 다리의 주탑과 케이블, 철교의 트러스.
// 상판의 차선·선로 무늬는 땅 셰이더가 그대로 칠한다(uDeck = 1). 차·기차·사람·가로등은 at(x, z) 로 높이를 묻는다.
import { hsl3 } from './cap3d.js';
import { wall, MAT, VB } from './v3d_mesh.js';
import { model } from './v3d_inst.js';
import { W, H, ROAD, isHW, TERRAIN } from './config.js';
import { DIRS } from './world.js';

const TOP = 0.3, RISE = 0.11, GIRDER = 0.075, RW = 0.21; // 상판 높이 · 한 칸에 오르는 높이 · 상판 두께 · 철교 반폭
const CON = hsl3([35, 6, 66]), CON2 = hsl3([35, 6, 50]), STEEL = hsl3([205, 12, 74]), CABLE = hsl3([210, 8, 86]), RUST = hsl3([152, 18, 34]);

export class Bridges {
  constructor(gl) { this.gl = gl; this.hc = new Float32Array(0); this.w = null; this.n = 0; this.ni = 0; this.at = (x, z) => this.height(x, z); }
  // 두 칸이 이어진 길인가
  link(w, i, x, y, d) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) return (w.road[i] ? isHW(w.road[i]) : w.rail[i]) ? -2 : -1; const j = nx + ny * W; return (w.road[i] && w.road[j]) || (w.rail[i] && w.rail[j]) ? j : -1; }

  build(w) {
    if (this.w === w && this.ver === w.structVersion && this.hc.length === w.N) return;
    this.w = w; this.ver = w.structVersion;
    const hc = (this.hc = new Float32Array(w.N)), on = [], step = new Int32Array(w.N); let q = [];
    for (let i = 0; i < w.N; i++) if (w.terrain[i] === TERRAIN.WATER && (w.road[i] || w.rail[i])) on.push(i);
    const is = (i) => w.terrain[i] === TERRAIN.WATER && (w.road[i] || w.rail[i]);
    for (const i of on) for (let d = 0; d < 4; d++) { const j = this.link(w, i, i % W, (i / W) | 0, d); if (j === -2 || (j >= 0 && !is(j))) { step[i] = 1; q.push(i); break; } }
    for (let s = 2; q.length; s++) { const nx = []; for (const i of q) for (let d = 0; d < 4; d++) { const j = this.link(w, i, i % W, (i / W) | 0, d); if (j >= 0 && is(j) && !step[j]) { step[j] = s; nx.push(j); } } q = nx; }
    for (const i of on) hc[i] = Math.min(TOP, Math.max(0.04, ((step[i] || 9) - 0.5) * RISE));
    this.mesh(w, on);
  }
  edge(i, d) { const w = this.w, j = this.link(w, i, i % W, (i / W) | 0, d); return j === -1 ? this.hc[i] : j === -2 || !this.hc[j] ? 0 : (this.hc[i] + this.hc[j]) / 2; }
  height(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z); if (tx < 0 || tz < 0 || tx >= W || tz >= H) return 0;
    const i = tx + tz * W, h = this.hc[i]; if (!h) return 0;
    const u = x - tx - 0.5, v = z - tz - 0.5; return Math.max(0, h + (this.edge(i, u > 0 ? 0 : 1) - h) * 2 * Math.abs(u) + (this.edge(i, v > 0 ? 2 : 3) - h) * 2 * Math.abs(v));
  }

  mesh(w, on) {
    const gl = this.gl, top = [], E = [0, 0, 0, 0], L = [0, 0, 0, 0], span = new Set();
    const m = model((m) => {
      const bar = (a, b, r, n, c) => { const u = Math.abs(b[1] - a[1]) > Math.hypot(b[0] - a[0], b[2] - a[2]) ? (n[0] ? [0, 0, r] : [r, 0, 0]) : [0, r, 0]; wall(m, [a[0] - u[0], a[1] - u[1], a[2] - u[2]], [a[0] + u[0], a[1] + u[1], a[2] + u[2]], [b[0] + u[0], b[1] + u[1], b[2] + u[2]], [b[0] - u[0], b[1] - u[1], b[2] - u[2]], n[0], n[1], n[2], c); };
      const post = (x0, x1, z0, z1, y0, y1, c) => { for (const [a, b, n] of [[[x0, z0], [x1, z0], [0, 0, -1]], [[x1, z0], [x1, z1], [1, 0, 0]], [[x1, z1], [x0, z1], [0, 0, 1]], [[x0, z1], [x0, z0], [-1, 0, 0]]]) wall(m, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], ...n, c, 0.75); wall(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0, c); };
      for (const i of on) {
        const x = i % W, y = (i / W) | 0, h = this.hc[i], road = w.road[i], cx = x + 0.5, cz = y + 0.5;
        for (let d = 0; d < 4; d++) { L[d] = this.link(w, i, x, y, d) !== -1; E[d] = this.edge(i, d); }
        const X = L[0] || L[1], Y = L[2] || L[3], hx = road || !Y || X ? 0.5 : RW, hz = road || !X || Y ? 0.5 : RW, y0 = (u, v) => h + (E[u > 0 ? 0 : 1] - h) * 2 * Math.abs(u) + (E[v > 0 ? 2 : 3] - h) * 2 * Math.abs(v);
        // 상판 네 조각
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const p = [[0, 0], [u * hx, 0], [u * hx, v * hz], [0, v * hz]].map(([a, b]) => [cx + a, y0(a, b), cz + b]); for (const k of [0, 1, 2, 0, 2, 3]) top.push(p[k][0], p[k][2], p[k][1]);
          wall(m, ...p.map((q) => [q[0], Math.max(-0.02, q[1] - GIRDER), q[2]]), 0, -1, 0, CON2, 0.6);
        }
        // 옆면과 난간
        for (let d = 0; d < 4; d++) {
          if (L[d]) continue; const [dx, dy] = DIRS[d], r = dx ? hx : hz, n = [dx, 0, dy], len = dx ? hz : hx, P = (t, up, out = 0) => { const a = dx ? dx * r : t, b = dy ? dy * r : t; return [cx + a + dx * out, y0(a, b) + up, cz + b + dy * out]; };
          for (const [t0, t1] of [[-len, 0], [0, len]]) {
            wall(m, P(t0, -GIRDER), P(t1, -GIRDER), P(t1, 0.012), P(t0, 0.012), ...n, road ? CON : RUST, 0.8);
            if (!road) { // 철교: 삼각 트러스
              const T = 0.3, mid = (t0 + t1) / 2; bar(P(t0, T), P(t1, T), 0.011, n, RUST); bar(P(t0, 0), P(mid, T), 0.009, n, RUST); bar(P(mid, T), P(t1, 0), 0.009, n, RUST); bar(P(t0, 0), P(t0, T), 0.007, n, RUST);
            } else if (isHW(road)) wall(m, P(t0, 0.01, -0.01), P(t1, 0.01, -0.01), P(t1, 0.05, -0.01), P(t0, 0.05, -0.01), ...n, CON);
            else { bar(P(t0, 0.066, -0.01), P(t1, 0.066, -0.01), 0.0045, n, STEEL); bar(P(t0, 0.038, -0.01), P(t1, 0.038, -0.01), 0.0025, n, STEEL); for (let k = 0; k < 4; k++) { const t = t0 + ((t1 - t0) * (k + 0.5)) / 4; bar(P(t, 0, -0.01), P(t, 0.066, -0.01), 0.0035, n, STEEL); } }
          }
          if (!road && len === 0.5) { const T = 0.3; if (d < 2 ? d === 0 : d === 2) bar([cx + (dx ? -hx : 0), h + T, cz + (dy ? -hz : 0)], [cx + (dx ? hx : 0), h + T, cz + (dy ? hz : 0)], 0.009, [dy, 0, dx], RUST); }
        }
        // 교각: 두 칸에 하나, 갈림길 아래에는 늘
        if (h > 0.07 && (((x + y) & 1) === 0 || (X && Y))) {
          const b = h - GIRDER + 0.004, along = !X; // 다리가 세로로 놓였나
          const box = (a0, a1, b0, b1, z0, z1, c) => (along ? post(cx + a0, cx + a1, cz + b0, cz + b1, z0, z1, c) : post(cx + b0, cx + b1, cz + a0, cz + a1, z0, z1, c));
          const wd = road ? 0.42 : 0.17; box(-wd, wd, -0.055, 0.055, b - 0.05, b, CON); for (const s of road ? [-0.28, 0.28] : [0]) box(s - 0.07, s + 0.07, -0.045, 0.045, -0.02, b - 0.05, CON2); box(-wd, wd, -0.075, 0.075, -0.02, 0.018, CON2);
        }
        // 긴 다리: 일곱 칸 넘게 곧게 뻗은 큰길 한가운데에 주탑과 케이블
        if (road && road !== ROAD.STREET && road !== ROAD.ALLEY && X !== Y) for (const s of [0, 1]) {
          const a = X ? 0 : 2, sd = X ? 2 + s : s, step = DIRS[a][0] + DIRS[a][1] * W; if (L[sd] || span.has(i * 4 + sd)) continue;
          const ok = (j) => j >= 0 && j < w.N && this.hc[j] && w.road[j] === road && this.link(w, j, j % W, (j / W) | 0, a) !== -1 && this.link(w, j, j % W, (j / W) | 0, a + 1) !== -1 && this.link(w, j, j % W, (j / W) | 0, sd) === -1;
          let n0 = 0, n1 = 0; while (n0 < 60 && ok(i - (n0 + 1) * step)) n0++; while (n1 < 60 && ok(i + (n1 + 1) * step)) n1++; const n = n0 + n1 + 1; for (let k = -n0; k <= n1; k++) span.add((i + k * step) * 4 + sd);
          if (n < 7) continue; const R = Math.min(4, (n - 1) / 2), num = Math.max(1, Math.round(n / 14)), [ox, oz] = DIRS[sd], [ax, az] = DIRS[a];
          for (let t = 0; t < num; t++) {
            const c = -n0 + Math.floor((n * (t + 0.5)) / num), px = cx + ax * c + ox * 0.53, pz = cz + az * c + oz * 0.53, base = this.height(cx + ax * c, cz + az * c), Ht = 0.45 + R * 0.38;
            post(px - 0.05, px + 0.05, pz - 0.05, pz + 0.05, -0.02, base + Ht * 0.62, CON); post(px - 0.034, px + 0.034, pz - 0.034, pz + 0.034, base + Ht * 0.62, base + Ht, CON); post(px - 0.09, px + 0.09, pz - 0.09, pz + 0.09, -0.02, 0.03, CON2);
            for (const g of [-1, 1]) for (let k = 1; k <= 7; k++) { const f = (g * k * R) / 7, ex = cx + ax * (c + f) + ox * 0.49, ez = cz + az * (c + f) + oz * 0.49; bar([px, base + Ht * (0.5 + 0.065 * k), pz], [ex, this.height(cx + ax * (c + f), cz + az * (c + f)) + 0.02, ez], 0.0045, [ox, 0, oz], CABLE); }
            wall(m, ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [px + p * 0.012, base + Ht + 0.02, pz + q * 0.012]), 0, 1, 0, [1, 0.1, 0.06], 1, MAT.BULB, [900, 0, 900, 0, 900, 0, 900, 0]);
          }
        }
      }
    }, 4096);
    for (const k of ['vao', 'tvao']) if (this[k]) gl.deleteVertexArray(this[k]); for (const k of ['vb', 'ib', 'tb']) if (this[k]) gl.deleteBuffer(this[k]);
    this.ni = m.ni; this.n = top.length / 3; if (!this.n) return;
    this.vao = gl.createVertexArray(); this.vb = gl.createBuffer(); this.ib = gl.createBuffer(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, m.u.subarray(0, m.n * VB), gl.STATIC_DRAW);
    for (const [l, n, t, z, o] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 4, gl.UNSIGNED_SHORT, false, 20]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, z, VB, o); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx.subarray(0, m.ni), gl.STATIC_DRAW);
    this.tvao = gl.createVertexArray(); this.tb = gl.createBuffer(); gl.bindVertexArray(this.tvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(top), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  drawTop() { if (this.n) { this.gl.bindVertexArray(this.tvao); this.gl.drawArrays(this.gl.TRIANGLES, 0, this.n); } }
  draw() { if (this.n) { this.gl.bindVertexArray(this.vao); this.gl.drawElements(this.gl.TRIANGLES, this.ni, this.gl.UNSIGNED_INT, 0); } }
}
