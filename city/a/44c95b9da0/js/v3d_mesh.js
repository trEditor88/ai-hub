// 3D 보기 — 도형 목록(cap3d.js) → 삼각형. 건물 종류마다 한 번만 만들어 두고(원형), 구역(청크)마다 이어 붙여 GPU 에 올린다.
// 좌표: X = 타일 x, Y = 위(타일 단위), Z = 타일 y.
import { W, H, BUILDINGS } from './config.js';
import { capture3d, zoneSprite, buildingSprite, siteSprite, buildable, treeSprite, ruinSprite } from './sprites.js';
import { zoneVariant } from './sprites_zone.js';
import { ruinKey } from './sprites_ruin.js';
import { ZS, RS } from './cap3d.js';

export const VB = 28;   // 꼭짓점 하나의 바이트 수
export const CHUNK = 16; // 청크 한 변(타일)
// 재질 번호 (셰이더 mesh 와 맞춘다)
export const MAT = { SOLID: 0, WINS: 1, LAMP: 2, LEAF: 3, SPIN: 4, PAINT: 5, GLASS: 6, BULB: 7, HILL: 8 };

// 꼭짓점: 위치 f32×3 | 법선 i8×3 + 재질 i8 | 색 u8×3 + 음영(ao) u8 | u16×4 (u, v, 씨앗, 창 비율)
export class Mesh {
  constructor(cap = 256) { this.n = 0; this.ni = 0; this.cap = cap; this.alloc(cap); this.idx = new Uint32Array(cap * 2); this.maxY = 0; }
  alloc(cap) {
    const buf = new ArrayBuffer(cap * VB);
    if (this.u) new Uint8Array(buf).set(this.u.subarray(0, this.n * VB));
    this.f = new Float32Array(buf); this.b = new Int8Array(buf); this.u = new Uint8Array(buf); this.s = new Uint16Array(buf);
    this.cap = cap;
  }
  v(x, y, z, nx, ny, nz, mat, c, ao = 1, u = 0, vv = 0, seed = 0, fr = 0) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const o = this.n * VB, fo = o >> 2, f = this.f, b = this.b, u8 = this.u, s = this.s;
    f[fo] = x; f[fo + 1] = y; f[fo + 2] = z;
    b[o + 12] = nx * 127; b[o + 13] = ny * 127; b[o + 14] = nz * 127; b[o + 15] = mat;
    u8[o + 16] = c[0] * 255; u8[o + 17] = c[1] * 255; u8[o + 18] = c[2] * 255; u8[o + 19] = ao * 255;
    s[(o + 20) >> 1] = u; s[(o + 22) >> 1] = vv; s[(o + 24) >> 1] = seed; s[(o + 26) >> 1] = fr;
    if (y > this.maxY) this.maxY = y;
    return this.n++;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
}

const clamp1 = (v) => Math.max(0, Math.min(1, v));
export const mul = (c, k) => [clamp1(c[0] * k), clamp1(c[1] * k), clamp1(c[2] * k)];
export const rnd = (a, b) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 2654435761); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

// 벽: 아래 두 점(a, b)은 땅에 가까워 어둡게, 위 두 점(c, d)은 밝게
export function wall(m, a, b, c, d, nx, ny, nz, col, lo = 1, mat = 0, uv = null, seed = 0, fr = 0) {
  const q = uv || [0, 0, 0, 0, 0, 0, 0, 0];
  m.quad(
    m.v(a[0], a[1], a[2], nx, ny, nz, mat, col, lo, q[0], q[1], seed, fr),
    m.v(b[0], b[1], b[2], nx, ny, nz, mat, col, lo, q[2], q[3], seed, fr),
    m.v(c[0], c[1], c[2], nx, ny, nz, mat, col, 1, q[4], q[5], seed, fr),
    m.v(d[0], d[1], d[2], nx, ny, nz, mat, col, 1, q[6], q[7], seed, fr));
}

// 회전체: prof = [[높이, 반지름], …] (타일 단위). 끝 반지름이 0 보다 크면 뚜껑을 덮는다
export function revolve(m, cx, cz, prof, col, N = 12, mat = 0, aoLo = 0.75, capCol = col) {
  const rows = [];
  for (let k = 0; k < prof.length; k++) {
    const [y, r] = prof[k], a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)];
    let ny = -(b[1] - a[1]), nr = b[0] - a[0]; const l = Math.hypot(ny, nr) || 1; ny /= l; nr /= l;
    const row = [], ao = aoLo + (1 - aoLo) * (prof.length > 1 ? k / (prof.length - 1) : 1);
    for (let j = 0; j <= N; j++) { const t = (j / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); row.push(m.v(cx + c * r, y, cz + s * r, c * nr, ny, s * nr, mat, col, ao, 256 * (k / Math.max(1, prof.length - 1)))); }
    rows.push(row);
  }
  for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < N; j++) m.quad(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]);
  const [ty, tr] = prof[prof.length - 1];
  if (tr > 1e-4 && capCol) {
    const c0 = m.v(cx, ty, cz, 0, 1, 0, mat, capCol, 1, 256);
    for (let j = 0; j < N; j++) { const t0 = (j / N) * Math.PI * 2, t1 = ((j + 1) / N) * Math.PI * 2; m.tri(c0, m.v(cx + Math.cos(t0) * tr, ty, cz + Math.sin(t0) * tr, 0, 1, 0, mat, capCol, 1, 256), m.v(cx + Math.cos(t1) * tr, ty, cz + Math.sin(t1) * tr, 0, 1, 0, mat, capCol, 1, 256)); }
  }
}

// 타원체(나무 수관): 아래는 그늘져 어둡고 위는 밝다. u = 바람에 흔들리는 정도
export function blob(m, cx, cy, cz, rx, ry, col, lat = 4, lon = 7, sway = 0.5) {
  const rows = [];
  for (let k = 0; k <= lat; k++) {
    const p = (k / lat) * Math.PI, sp = Math.sin(p), cp = -Math.cos(p), row = [];
    for (let j = 0; j <= lon; j++) {
      const t = (j / lon) * Math.PI * 2 + k * 0.4, c = Math.cos(t), s = Math.sin(t);
      const wob = 1 + (rnd((cx * 91 + j) | 0, (cz * 57 + k * 13) | 0) - 0.5) * 0.22;
      row.push(m.v(cx + c * sp * rx * wob, cy + cp * ry, cz + s * sp * rx * wob, c * sp, cp, s * sp, MAT.LEAF, col, 0.5 + 0.5 * (k / lat), 256 * sway * (0.6 + 0.4 * k / lat)));
    }
    rows.push(row);
  }
  for (let k = 0; k < lat; k++) for (let j = 0; j < lon; j++) m.quad(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]);
}

const BARK = [0.34, 0.25, 0.17];
function tree(m, x, z, y0, s, kind, col) {
  const j = rnd((x * 977) | 0, (z * 613) | 0), c = mul(col, 1.55 + j * 0.5); // 그림의 잎 색은 그늘 색이라 햇빛 받는 색으로 밝힌다
  if (kind === 1) { // 침엽수: 원뿔 세 단
    revolve(m, x, z, [[y0, 0.022 * s], [y0 + 0.14 * s, 0.018 * s]], BARK, 5, 0, 0.7);
    for (const [yb, r, hh] of [[0.08, 0.17, 0.22], [0.22, 0.13, 0.2], [0.35, 0.09, 0.2]]) {
      const base = m.n;
      revolve(m, x, z, [[y0 + yb * s, r * s], [y0 + (yb + hh) * s, 0.004]], c, 7, MAT.LEAF, 0.55);
      for (let k = base; k < m.n; k++) m.s[(k * VB + 20) >> 1] = 256 * (0.25 + yb);
    }
    return;
  }
  if (kind === 2) { // 미루나무: 길쭉한 수관
    revolve(m, x, z, [[y0, 0.02 * s], [y0 + 0.16 * s, 0.016 * s]], BARK, 5, 0, 0.7);
    blob(m, x, y0 + 0.42 * s, z, 0.1 * s, 0.3 * s, c, 5, 6, 0.7);
    return;
  }
  revolve(m, x, z, [[y0, 0.03 * s], [y0 + 0.26 * s, 0.02 * s]], BARK, 5, 0, 0.7);
  blob(m, x, y0 + 0.37 * s, z, 0.19 * s, 0.16 * s, c, 4, 7, 0.5);
  blob(m, x + (j - 0.5) * 0.16 * s, y0 + 0.29 * s, z + (0.5 - j) * 0.14 * s, 0.13 * s, 0.11 * s, mul(c, 0.9), 3, 6, 0.4);
}

// 다각형의 법선 (뉴얼 방법) + 넓이
function normalOf(p) {
  let nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < p.length; k++) {
    const a = p[k], b = p[(k + 1) % p.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz);
  return l < 1e-9 ? null : [nx / l, ny / l, nz / l, l / 2];
}

// 스프라이트 하나의 도형 목록 → 원형 메시
function buildProto(sp) {
  const m = new Mesh(Math.max(64, sp.prims.length * 8));
  const T = (p) => [p[0], p[2] / ZS, p[1]];
  let lines = 0, seedN = 1;
  for (const pr of sp.prims) {
    switch (pr.t) {
      case 'box': {
        const X0 = pr.x0, X1 = pr.x1, Z0 = pr.y0, Z1 = pr.y1, Y0 = pr.z0 / ZS, Y1 = (pr.z0 + pr.h) / ZS;
        if (X1 - X0 < 1e-4 || Z1 - Z0 < 1e-4 || pr.h <= 0) break;
        const lo = pr.h < 3 ? 1 : pr.z0 < 0.5 ? 0.68 : 0.86, c = pr.c;
        wall(m, [X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0], 1, 0, 0, c, lo);
        wall(m, [X0, Y0, Z1], [X0, Y0, Z0], [X0, Y1, Z0], [X0, Y1, Z1], -1, 0, 0, c, lo);
        wall(m, [X1, Y0, Z1], [X0, Y0, Z1], [X0, Y1, Z1], [X1, Y1, Z1], 0, 0, 1, c, lo);
        wall(m, [X0, Y0, Z0], [X1, Y0, Z0], [X1, Y1, Z0], [X0, Y1, Z0], 0, 0, -1, c, lo);
        wall(m, [X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1], 0, 1, 0, pr.ct, 1);
        break;
      }
      case 'roof': {
        const { x0, y0, x1, y1 } = pr, Y = pr.z / ZS, R = (pr.z + pr.rh) / ZS, c = pr.c, gc = mul(c, 0.72);
        const slope = (a, b, cc, d) => { const n = normalOf([a, b, cc, d]); if (!n) return; const s = n[1] < 0 ? -1 : 1; wall(m, a, b, cc, d, n[0] * s, n[1] * s, n[2] * s, c, 0.92); };
        const gable = (a, b, cc, nx, nz) => m.tri(m.v(a[0], a[1], a[2], nx, 0, nz, 0, gc, 0.9), m.v(b[0], b[1], b[2], nx, 0, nz, 0, gc, 0.9), m.v(cc[0], cc[1], cc[2], nx, 0, nz, 0, gc, 1));
        if (pr.alongX) {
          const zm = (y0 + y1) / 2;
          slope([x0, Y, y0], [x1, Y, y0], [x1, R, zm], [x0, R, zm]); slope([x1, Y, y1], [x0, Y, y1], [x0, R, zm], [x1, R, zm]);
          gable([x1, Y, y0], [x1, Y, y1], [x1, R, zm], 1, 0); gable([x0, Y, y0], [x0, Y, y1], [x0, R, zm], -1, 0);
        } else {
          const xm = (x0 + x1) / 2;
          slope([x0, Y, y1], [x0, Y, y0], [xm, R, y0], [xm, R, y1]); slope([x1, Y, y0], [x1, Y, y1], [xm, R, y1], [xm, R, y0]);
          gable([x0, Y, y1], [x1, Y, y1], [xm, R, y1], 0, 1); gable([x0, Y, y0], [x1, Y, y0], [xm, R, y0], 0, -1);
        }
        break;
      }
      case 'cyl': { const r = pr.r / RS; revolve(m, pr.px, pr.py, [[pr.z0 / ZS, r], [(pr.z0 + pr.h) / ZS, r]], pr.c, r > 0.6 ? 40 : r > 0.15 ? 18 : 10, 0, pr.z0 < 0.5 ? 0.7 : 0.88, pr.open ? null : mul(pr.c, 1.12)); break; }
      case 'ball': blob(m, pr.p[0], pr.p[2] / ZS, pr.p[1], pr.rx / RS, pr.ry / ZS, pr.c, 3, 6, 0.7); break;
      case 'disc': { // 바닥과 나란한 원판·고리 (+ 안쪽 단의 세로 벽)
        const r = pr.r / RS, ri = pr.ri / RS, n = r > 0.6 ? 40 : r > 0.15 ? 20 : 10, cx = pr.p[0], cz = pr.p[1];
        const Y = pr.p[2] / ZS + 0.0015 + 0.0004 * Math.min(pr.o || 0, 40) + (pr.p[2] < 0.5 ? 0.005 : 0);
        const ring = (rad) => { const ids = []; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; ids.push(m.v(cx + Math.cos(a) * rad, Y, cz + Math.sin(a) * rad, 0, 1, 0, 0, pr.c, 1)); } return ids; };
        const outer = ring(r);
        if (ri > 0.001) {
          const inner = ring(ri);
          for (let k = 0; k < n; k++) { const j = (k + 1) % n; m.tri(outer[k], outer[j], inner[j]); m.tri(outer[k], inner[j], inner[k]); }
          if (pr.drop > 0) { const Y0 = Y - pr.drop / ZS, cw = mul(pr.c, 0.8);
            for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, am = (a + b) / 2;
              wall(m, [cx + Math.cos(a) * ri, Y0, cz + Math.sin(a) * ri], [cx + Math.cos(b) * ri, Y0, cz + Math.sin(b) * ri], [cx + Math.cos(b) * ri, Y, cz + Math.sin(b) * ri], [cx + Math.cos(a) * ri, Y, cz + Math.sin(a) * ri], -Math.cos(am), 0, -Math.sin(am), cw, 0.8); } }
        } else for (let k = 1; k + 1 < n; k++) m.tri(outer[0], outer[k], outer[k + 1]);
        break;
      }
      case 'dome': {
        const r = pr.a / RS, hh = pr.b / RS, prof = [];
        for (let k = 0; k <= 5; k++) { const a = (k / 5) * Math.PI / 2; prof.push([pr.z / ZS + Math.sin(a) * hh, Math.max(0.001, Math.cos(a) * r)]); }
        revolve(m, pr.cx, pr.cy, prof, pr.c, 14, 0, 0.85);
        break;
      }
      case 'lathe': revolve(m, pr.cx, pr.cy, pr.prof.map(([z, r]) => [z / ZS, r / RS]), pr.c, 14, 0, 0.72, mul(pr.c, 0.6)); break;
      case 'tree': tree(m, pr.px, pr.py, (pr.z || 0) / ZS, pr.s, pr.kind, pr.c); break;
      case 'wins': {
        const { x0, y0, x1, y1, cols, rows } = pr, Y0 = pr.z0 / ZS, Y1 = (pr.z0 + pr.h) / ZS, e = 0.006;
        const fr = (Math.round(clamp1(pr.wFrac) * 255) << 8) | Math.round(clamp1(pr.hFrac) * 255), U = cols * 256, V = rows * 256, uv = [0, 0, U, 0, U, V, 0, V];
        wall(m, [x0, Y0, y1 + e], [x1, Y0, y1 + e], [x1, Y1, y1 + e], [x0, Y1, y1 + e], 0, 0, 1, pr.c, 1, MAT.WINS, uv, 1 + ((seedN++ * 7919) % 60000), fr);
        wall(m, [x1 + e, Y0, y1], [x1 + e, Y0, y0], [x1 + e, Y1, y0], [x1 + e, Y1, y1], 1, 0, 0, pr.c, 1, MAT.WINS, uv, 1 + ((seedN++ * 7919) % 60000), fr);
        wall(m, [x1, Y0, y0 - e], [x0, Y0, y0 - e], [x0, Y1, y0 - e], [x1, Y1, y0 - e], 0, 0, -1, pr.c, 1, MAT.WINS, uv, 1 + ((seedN++ * 7919) % 60000), fr);
        wall(m, [x0 - e, Y0, y0], [x0 - e, Y0, y1], [x0 - e, Y1, y1], [x0 - e, Y1, y0], -1, 0, 0, pr.c, 1, MAT.WINS, uv, 1 + ((seedN++ * 7919) % 60000), fr);
        break;
      }
      case 'poly': case 'lamp': {
        const p = pr.p.map(T), n = normalOf(p);
        if (!n || (pr.t === 'poly' && n[3] < 0.0003)) break;
        // 그림은 카메라(+x, +y, 위)를 향한 면만 그린다 → 법선을 그쪽으로 맞추고, 나중에 그린 것이 위에 오도록 조금씩 띄운다
        let s = n[0] + n[1] * 0.9 + n[2] >= 0 ? 1 : -1;
        if (pr.back) s = -n[0] + n[1] * 0.9 - n[2] >= 0 ? 1 : -1;
        const nx = n[0] * s, ny = n[1] * s, nz = n[2] * s;
        const lamp = pr.t === 'lamp', off = lamp ? 0.02 : 0.0015 + 0.0004 * Math.min(pr.o || 0, 40) + (Math.abs(ny) > 0.9 && p[0][1] < 0.02 ? 0.005 : 0);
        const seed = lamp ? 1 + ((seedN++ * 7919) % 60000) : 0, col = lamp ? [1, 0.86, 0.6] : pr.c;
        const ids = p.map((q) => m.v(q[0] + nx * off, q[1] + ny * off, q[2] + nz * off, nx, ny, nz, lamp ? MAT.LAMP : 0, col, 1, 0, 0, seed));
        for (let k = 1; k + 1 < ids.length; k++) m.tri(ids[0], ids[k], ids[k + 1]);
        break;
      }
      case 'line': {
        if (lines++ > 260) break;
        const a = T(pr.a), b = T(pr.b), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
        if (len < 0.03) break;
        const hw = Math.max(0.9, pr.w) / RS / 2, ux = d[0] / len, uy = d[1] / len, uz = d[2] / len;
        // 축에 수직인 두 방향
        let px = -uz, py = 0, pz = ux; if (Math.abs(uy) > 0.99) { px = 1; pz = 0; }
        const pl = Math.hypot(px, py, pz); px /= pl; py /= pl; pz /= pl;
        const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px;
        const corner = (base, sx, sy) => [base[0] + (px * sx + qx * sy) * hw, base[1] + (py * sx + qy * sy) * hw, base[2] + (pz * sx + qz * sy) * hw];
        for (const [sx, sy, fx, fy] of [[1, 1, 1, 0], [-1, 1, 0, 1], [-1, -1, -1, 0], [1, -1, 0, -1]]) {
          const s2 = fx ? [sx, -sy] : [-sx, sy];
          wall(m, corner(a, sx, sy), corner(a, s2[0], s2[1]), corner(b, s2[0], s2[1]), corner(b, sx, sy), px * fx + qx * fy, py * fx + qy * fy, pz * fx + qz * fy, pr.c, 1);
        }
        break;
      }
      case 'spin': { // 풍력 날개 3장: 위치는 허브, (u, v) 에 허브 기준 평면 좌표를 넣어 셰이더가 돌린다
        const hub = T([pr.x, pr.y, pr.z]), R = (pr.r / ZS) * 0.95, enc = (v) => Math.round((v + 1) * 20000), seed = 1 + ((seedN++ * 7919) % 60000);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), P2 = (r, w) => [ca * r - sa * w, sa * r + ca * w];
          const q = [P2(0.02, -0.022), P2(0.02, 0.022), P2(R, 0.008), P2(R, -0.008)].map(([x, y]) => m.v(hub[0], hub[1], hub[2], 0.707, 0, 0.707, MAT.SPIN, [0.95, 0.96, 0.98], 1, enc(x), enc(y), seed));
          m.quad(q[0], q[1], q[2], q[3]);
        }
        break;
      }
    }
  }
  return { u: m.u.slice(0, m.n * VB), idx: m.idx.slice(0, m.ni), n: m.n, maxY: m.maxY, boxes: sp.prims.filter((p) => p.t === 'box').map((p) => [p.x0, p.y0, p.x1, p.y1, p.z0 + p.h]), emit: (sp.emit || []).map(([x, y, z]) => [x, z / ZS, y]) };
}

const protos = new Map();
const treeHash = (x, y) => (Math.imul(x * 374761393 + y * 668265263, 1274126177) >>> 13) & 15;
function protoOf(key, make) {
  let p = protos.get(key);
  if (!p) { p = buildProto(capture3d(make)); protos.set(key, p); }
  return p;
}
export function buildingProto(b) {
  if (b.ruin) return protoOf(ruinKey(b), () => ruinSprite(b));
  if (BUILDINGS[b.type]) {
    const apt = BUILDINGS[b.type].art && BUILDINGS[b.type].art.k === 'apt', lv = apt ? b.level || 1 : 1;
    return turned(b, `b:${b.type}:${lv}`, () => buildingSprite(b.type, false, lv));
  }
  const v = zoneVariant(b, 6), w = b.face & 1 ? b.h : b.w, h = b.face & 1 ? b.w : b.h;
  return turned(b, `z:${b.zone}:${b.level}:${v}:${w}x${h}`, () => zoneSprite(b.zone, b.level, v, false, w, h));
}
// 원형은 앞면이 +y(3D 의 +z)를 보게 만들어져 있다. face 만큼 돌린 것은 꼭짓점은 그대로 나눠 쓰고 상자·연기 자리만 옮겨 둔다.
// 2D 그림이 옆으로 세운 건물을 x·y 를 맞바꿔 그리므로(sprites.js make) 여기서도 돌리지 않고 뒤집는다 → 두 화면의 모습이 같다
function turned(b, key, make) {
  let p = protoOf(key, make);
  const w = b.face & 1 ? b.h : b.w, h = b.face & 1 ? b.w : b.h;
  if (b.site && buildable(p)) p = protoOf(`${key}#${b.site}`, ((q) => () => siteSprite({ key, w, h, boxes: q.boxes }, b.site))(p));
  const f = b.face | 0;
  if (!f) return p;
  const T = p.turn || (p.turn = []);
  if (T[f]) return T[f];
  const mz = f >= 2, sw = f & 1;
  const box = ([x0, y0, x1, y1, z]) => { if (mz) [y0, y1] = [h - y1, h - y0]; return sw ? [y0, x0, y1, x1, z] : [x0, y0, x1, y1, z]; };
  return (T[f] = { ...p, turn: null, face: f, h, boxes: p.boxes.map(box), emit: p.emit.map(([x, y, z]) => { if (mz) z = h - z; return sw ? [z, y, x] : [x, y, z]; }) });
}
const treeProto = (x, y) => { const v = treeHash(x, y); return protoOf(`t:${v}`, () => treeSprite(v)); };

// 건물의 현재 모습을 한 수로 (바뀌면 그 청크를 다시 만든다)
const lookOf = (b) => (b.level | 0) * 8 + (b.abandoned ? 4 : 0) + (b.powered ? 2 : 0) + (b.burning ? 1 : 0) + (b.face | 0) * 64;

// 청크별 서명: 건물 구성과 나무가 그대로면 같은 수. 공사 단계는 따로 센다(site) → 겉모습만 바뀐 청크는 모아서 천천히 다시 만든다 (view3d.js syncChunks)
export function chunkSigs(world) {
  const nx = Math.ceil(W / CHUNK), ny = Math.ceil(H / CHUNK), sig = new Int32Array(nx * ny), site = new Int32Array(nx * ny), list = Array.from({ length: nx * ny }, () => []);
  for (const b of world.buildings) {
    const k = ((b.y / CHUNK) | 0) * nx + ((b.x / CHUNK) | 0);
    list[k].push(b);
    sig[k] = (Math.imul(sig[k] ^ (b.id * 31 + lookOf(b)), 16777619) + b.x * 131 + b.y) | 0;
    if (b.site) site[k] = (Math.imul(site[k] ^ (b.id * 4 + b.site), 16777619) + 1) | 0;
  }
  for (const r of world.ruins) { // 잔해는 번호가 없으므로 모양과 자리로 구분한다
    const k = ((r.y / CHUNK) | 0) * nx + ((r.x / CHUNK) | 0);
    list[k].push(r);
    sig[k] = (Math.imul(sig[k] ^ (r.seed * 31 + r.lean * 8 + r.hit * 64 + 5), 16777619) + r.x * 131 + r.y) | 0;
  }
  const tr = world.tree;
  for (let y = 0; y < H; y++) { const row = ((y / CHUNK) | 0) * nx; for (let x = 0; x < W; x++) if (tr[y * W + x]) { const k = row + ((x / CHUNK) | 0); sig[k] = (sig[k] + x * 7 + y * 13 + 1) | 0; } }
  return { sig, site, list, nx, ny };
}

// 청크 하나의 꼭짓점·색인 버퍼를 만든다
export function buildChunk(world, cx, cy, blds) {
  const parts = [], x0 = cx * CHUNK, y0 = cy * CHUNK, x1 = Math.min(W, x0 + CHUNK), y1 = Math.min(H, y0 + CHUNK);
  let nv = 0, ni = 0, maxY = 0.2;
  const emit = [];
  for (const b of blds) {
    const p = buildingProto(b);
    parts.push([p, b.x, b.y, b]); nv += p.n; ni += p.idx.length;
    if (p.maxY > maxY) maxY = p.maxY;
    if (p.emit.length && !b.abandoned && (b.powered || !BUILDINGS[b.type])) for (const e of p.emit) emit.push([b.x + e[0], e[1], b.y + e[2], b.type === 'coal' || b.type === 'factory' ? 1 : 0]);
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * W + x;
    if (!world.tree[i] || world.bld[i] || world.road[i]) continue;
    const p = treeProto(x, y);
    parts.push([p, x, y, null]); nv += p.n; ni += p.idx.length;
    if (p.maxY > maxY) maxY = p.maxY;
  }
  const buf = new ArrayBuffer(nv * VB), u = new Uint8Array(buf), f = new Float32Array(buf), s = new Uint16Array(buf), b8 = new Int8Array(buf), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const [p, ox, oz, b] of parts) {
    u.set(p.u, vo * VB);
    const dark = b && !b.powered, ab = b && b.abandoned, so = b ? b.seed % 9973 : 0;
    const fc = p.face | 0, mz = fc >= 2, sw = fc & 1;
    for (let k = 0; k < p.n; k++) {
      const o = (vo + k) * VB, fo = o >> 2, mat = b8[o + 15];
      if (mz) { f[fo + 2] = p.h - f[fo + 2]; b8[o + 14] = -b8[o + 14]; }
      if (sw) { const q = f[fo], r = b8[o + 12]; f[fo] = f[fo + 2]; f[fo + 2] = q; b8[o + 12] = b8[o + 14]; b8[o + 14] = r; }
      f[fo] += ox; f[fo + 2] += oz;
      if (mat === MAT.WINS || mat === MAT.LAMP || mat === MAT.SPIN) { const si = (o + 24) >> 1; s[si] = dark || ab ? 65535 : 1 + ((s[si] + so) % 60000); }
      if (ab) { const l = (u[o + 16] * 0.3 + u[o + 17] * 0.5 + u[o + 18] * 0.2) * 0.62; u[o + 16] = l * 1.06 + u[o + 16] * 0.08; u[o + 17] = l + u[o + 17] * 0.08; u[o + 18] = l * 0.9 + u[o + 18] * 0.08; }
    }
    if (mz !== !!sw) for (let k = 0; k < p.idx.length; k += 3) { idx[io + k] = p.idx[k] + vo; idx[io + k + 1] = p.idx[k + 2] + vo; idx[io + k + 2] = p.idx[k + 1] + vo; } // 한 번 뒤집었으면 삼각형의 앞뒤도 바꾼다
    else for (let k = 0; k < p.idx.length; k++) idx[io + k] = p.idx[k] + vo;
    vo += p.n; io += p.idx.length;
  }
  return { buf, idx, nv, ni, maxY, emit, x0, y0, x1, y1 };
}
