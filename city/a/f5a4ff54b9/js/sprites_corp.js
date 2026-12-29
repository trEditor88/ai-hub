// 기업 건물(기업·삼성·빅테크·중공업)의 고품질 그리기. detail 3(상) 이상에서만 쓰고, 중 이하는 sprites.js 원래 그림을 쓴다.
// 품질별: 3=새 형태·유리 외벽·옥상 설비 4=+창마다 다른 반사·창살·주차 차량·가로등 6=+비친 스카이라인·구름, 세로 핀 그늘, 사람·화단
// 좌표는 타일 단위(x: 오른쪽 아래, y: 왼쪽 아래), 높이 z 는 픽셀. 화면에 보이는 벽은 y=y1(왼쪽)과 x=x1(오른쪽)뿐이라 뒤 → 앞 순서로 그린다
import { mulberry32 } from './world.js';

const TAU = Math.PI * 2;
import { CAP } from './cap3d.js';
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const rng = (...n) => mulberry32((n.reduce((a, b) => a * 31.7 + b * 1000, 11)) | 0);
const PAVE = hsl(38, 10, 72), COOL = hsl(210, 6, 68), ASPH = hsl(220, 5, 36), GRASS = hsl(100, 34, 42);
const WHITE = [210, 8, 92], STEEL = [210, 7, 70], DARK = [215, 8, 24];
const BLUE = [207, 34, 48], SKY = [200, 32, 58], NAVY = [216, 40, 36], SMOKE = [210, 10, 28], TEAL = [184, 30, 44];
const SAMSUNG = { bg: '#1428a0', oval: true }, NV = { bg: '#76b900', fg: '#0b0b0b' }, MS = { bg: '#f3f3f3', fg: '#5e5e5e' }, TESLA = { bg: '#cc0000' };

// 3D 보기의 간판: 글자를 쓸 수 없으니 바탕판 위에 글자 자리마다 토막을 놓는다 (멀리서 보면 글씨처럼 보인다)
export function signCap(poly, F, z, hp, len, text, bg, fg) {
  const q = (u0, u1, a, b, c) => poly([F(u0, a), F(u1, a), F(u1, b), F(u0, b)], c);
  if (bg) q(0, 1, z, z + hp, bg);
  const n = Math.min(12, [...text].length), cw = Math.min(0.86 / n, (hp * 0.62) / 45 / Math.max(0.05, len)), u0 = 0.5 - (cw * n) / 2;
  if (n * cw * len < 0.08) return;
  for (let k = 0; k < n; k++) if (text[k] !== ' ') { const a = u0 + k * cw, h = (k * 7 + text.charCodeAt(k)) % 3; q(a + cw * 0.12, a + cw * 0.88, z + hp * 0.22, z + hp * (0.78 - h * 0.05), fg); }
}
export function kit(c) {
  const { K, g, P, S, D, mid, fine } = c;
  const path = (p) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let k = 1; k < p.length; k++) g.lineTo(p[k][0], p[k][1]); g.closePath(); };
  const poly = (p, f) => { path(p); g.fillStyle = f; g.fill(); };
  const ell = (x, y, a, b, f) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fillStyle = f; g.fill(); };
  const vg = (y0, y1, ...cs) => { const q = g.createLinearGradient(0, y0, 0, y1); cs.forEach((v, k) => q.addColorStop(k / (cs.length - 1), v)); return q; };
  // 보이는 두 벽. u 는 화면 왼쪽 → 오른쪽, k 는 밝기
  // R=1: 그늘진 오른쪽 벽, front: 건물의 앞면(y=y1). 옆으로 돌려 세운 건물(P.o)은 앞면이 오른쪽에 온다
  const sides = (x0, y0, x1, y1) => (P.o ? [
    { F: (u, z) => P(x1, y0 + (y1 - y0) * u, z), len: y1 - y0, k: 1, R: 0, front: false },
    { F: (u, z) => P(x1 - (x1 - x0) * u, y1, z), len: x1 - x0, k: 0.74, R: 1, front: true }] : [
    { F: (u, z) => P(x0 + (x1 - x0) * u, y1, z), len: x1 - x0, k: 1, R: 0, front: true },
    { F: (u, z) => P(x1, y1 - (y1 - y0) * u, z), len: y1 - y0, k: 0.74, R: 1, front: false }]);
  const quad = (F, u0, u1, z0, z1) => [F(u0, z0), F(u1, z0), F(u1, z1), F(u0, z1)];
  const span = (F, z0, z1) => { const a = F(0, z1)[1], b = F(1, z1)[1], d = F(0, z0)[1], e = F(1, z0)[1]; return [Math.min(a, b), Math.max(d, e)]; };
  const strokes = (style, w, fn) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); fn((a, b) => { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }); g.stroke(); };

  // 난간이 있는 평지붕: 바깥 테두리 → 안쪽 벽 → 낮은 바닥
  const roof = (x0, y0, x1, y1, z, [h, s, l], floor = null) => {
    const e = Math.min(0.045, (x1 - x0) * 0.1, (y1 - y0) * 0.1), d = 1.8, f = floor || [h, s * 0.4, Math.min(76, Math.max(34, l - 12))];
    const T = [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    poly(T, hsl(h, s, Math.min(97, l + 9)));
    const I = [P(x0 + e, y0 + e, z), P(x1 - e, y0 + e, z), P(x1 - e, y1 - e, z), P(x0 + e, y1 - e, z)];
    g.save(); path(I); g.clip();
    poly(I, hsl(f[0], f[1], f[2] - 16));
    const B = [P(x0 + e, y0 + e, z - d), P(x1, y0 + e, z - d), P(x1, y1, z - d), P(x0 + e, y1, z - d)], q = g.createLinearGradient(B[0][0], B[0][1], B[2][0], B[2][1]);
    q.addColorStop(0, hsl(f[0], f[1], f[2] + 4)); q.addColorStop(1, hsl(f[0], f[1], f[2] - 4)); poly(B, q);
    if (mid) { // 방수층 이음과 물 자국
      const r = rng(x0, y1, z);
      strokes(hsl(f[0], f[1], f[2] - 20, 0.22), 0.3, (m) => { for (let x = x0 + 0.2; x < x1; x += 0.2) m(P(x, y0, z - d), P(x, y1, z - d)); });
      for (let k = 0, n = fine ? 5 : 2; k < n; k++) { const [a, b] = P(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z - d); ell(a, b, 3 + r() * 6, 1.5 + r() * 2, 'rgba(30,34,40,0.07)'); }
    }
    g.restore(); K.grain(g, I, 0.5);
    g.strokeStyle = hsl(h, s, Math.min(99, l + 20), 0.7); g.lineWidth = 0.45; g.beginPath(); g.moveTo(...T[3]); g.lineTo(...T[2]); g.lineTo(...T[1]); g.stroke();
  };

  // 유리 커튼월 덩어리. t=유리 색, fl=층 높이, bay=창 폭, fin=몇 칸마다 세로 핀, sp=층 띠 비율, cap=난간·핀 색
  const glass = (x0, y0, x1, y1, z, h, { t = BLUE, fl = 7, bay = 0.12, fin = 0, sp = 0.24, cap = STEEL, spc = null, floor = null, top = true } = {}) => {
    c.shadow([x0, y0, x1, y1, z + h]); K.hide([P(x0, y1, z), P(x1, y1, z), P(x1, y0, z), P(x1, y0, z + h), P(x0, y0, z + h), P(x0, y1, z + h)]);
    if (CAP.on) { const q = CAP.find([P(x0, y0, z)]); if (q) CAP.back(q[0][0], q[0][1], q[0][0] + x1 - x0, q[0][1] + y1 - y0, q[0][2], h); }
    const r = rng(x0, y1, z, h), nf = Math.max(1, Math.round(h / fl)), fh = h / nf;
    for (const { F, len, k, R } of sides(x0, y0, x1, y1)) {
      const [ya, yb] = span(F, z, z + h), all = quad(F, 0, 1, z, z + h), C = (dl, ds = 1) => hsl(t[0], t[1] * ds, (t[2] + dl) * k), n = Math.max(2, Math.round(len / bay));
      poly(all, vg(ya, yb, C(30, 0.8), C(12), C(-4), C(-15)));
      g.save(); path(all); g.clip();
      if (mid && h > 26) { // 맞은편 건물이 비친 그림자 + 구름
        for (let j = 0, m = fine ? 6 : 3; j < m; j++) { const u = (j + r() * 0.6) / m, w = 0.08 + r() * 0.15, th = h * (0.18 + r() * 0.36); poly(quad(F, u, u + w, z, z + th), `rgba(14,24,40,${0.12 + r() * 0.14})`); }
        if (fine) for (let j = 0; j < 4; j++) { const [a, b] = F(r(), z + h * (0.55 + r() * 0.4)), w = 7 + r() * 12, q = g.createRadialGradient(a, b, 0, a, b, w); q.addColorStop(0, `rgba(255,255,255,${0.32 * k})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(a - w, b - w, w * 2, w * 2); }
      }
      for (let f = 0; f < nf; f++) {
        const zb = z + f * fh, z0 = zb + fh * sp, z1 = zb + fh;
        for (let b = 0; b < n; b++) { // 창마다 다른 반사
          const v = r(); if (v > (mid ? 0.5 : 0.28)) continue;
          poly(quad(F, b / n, (b + 1) / n, z0, z1), v < 0.14 ? 'rgba(8,16,30,0.24)' : v < 0.3 ? `rgba(226,240,252,${0.1 + r() * 0.16})` : v < 0.4 ? 'rgba(250,236,206,0.17)' : 'rgba(110,170,210,0.14)');
        }
        const gp = n > 8 ? 2 : 1; for (let b = 0; b < n; b += gp) c.lamp(quad(F, (b + 0.12) / n, Math.min(n, b + gp - 0.12) / n, z0 + 0.4, z1 - 0.5));
        poly(quad(F, 0, 1, zb, z0), spc ? hsl(spc[0], spc[1], spc[2] * k) : C(-20, 0.7));
      }
      if (mid) strokes(`rgba(235,244,250,${0.4 * k})`, 0.28, (m) => { for (let f = 0; f < nf; f++) { const q = z + f * fh + fh * sp; m(F(0, q), F(1, q)); } });
      strokes(R ? 'rgba(8,14,24,0.4)' : 'rgba(225,236,244,0.36)', 0.3, (m) => { for (let b = 1; b < n; b++) m(F(b / n, z), F(b / n, z + h)); });
      if (mid) { const q = g.createLinearGradient(F(0, 0)[0], 0, F(1, 0)[0], 0), o = R ? 0.62 : 0.3; q.addColorStop(o - 0.14, 'rgba(255,255,255,0)'); q.addColorStop(o, `rgba(240,248,255,${0.24 * k})`); q.addColorStop(o + 0.05, 'rgba(255,255,255,0)'); poly(all, q); }
      if (fin) {
        const fs = []; for (let b = 0; b <= n; b += fin) fs.push(b / n);
        if (fine) strokes('rgba(6,12,22,0.3)', 0.7, (m) => { for (const u of fs) { const a = F(u, z), b = F(u, z + h); m([a[0] + 0.8, a[1]], [b[0] + 0.8, b[1]]); } });
        strokes(hsl(cap[0], cap[1], cap[2] * (R ? 0.8 : 1.02)), fine ? 0.7 : 0.9, (m) => { for (const u of fs) m(F(u, z), F(u, z + h)); });
      }
      poly(quad(F, 0, 1, z, z + Math.min(12, h)), vg(yb - 26, yb, 'rgba(0,0,0,0)', 'rgba(4,8,16,0.3)'));
      g.restore();
      poly(quad(F, 0, 1, z + h - 1.5, z + h), hsl(cap[0], cap[1], cap[2] * (R ? 0.78 : 1)));
    }
    strokes('rgba(244,250,255,0.6)', 0.5, (m) => m(P(x1, y1, z), P(x1, y1, z + h)));
    if (top) roof(x0, y0, x1, y1, z + h, cap, floor);
  };

  // 불투명 외벽. win: ribbon=가로 띠창 punch=낱창 tall=세로 긴 창 none=없음
  const wall = (x0, y0, x1, y1, z, h, col, { win = 'ribbon', fl = 9, bay = 0.2, joint = 0.25, band = null, bandZ = 0.72, floor = null, top = true, z0 = 2.5, ribs = false } = {}) => {
    c.shadow([x0, y0, x1, y1, z + h]); K.hide([P(x0, y1, z), P(x1, y1, z), P(x1, y0, z), P(x1, y0, z + h), P(x0, y0, z + h), P(x0, y1, z + h)]);
    if (CAP.on) { const q = CAP.find([P(x0, y0, z)]); if (q) CAP.back(q[0][0], q[0][1], q[0][0] + x1 - x0, q[0][1] + y1 - y0, q[0][2], h); }
    const [hu, sa, li] = col, r = rng(x0, y1, z, h, li), nf = Math.max(1, Math.round((h - z0) / fl));
    for (const { F, len, k, R } of sides(x0, y0, x1, y1)) {
      const [ya, yb] = span(F, z, z + h), all = quad(F, 0, 1, z, z + h), L = (d) => hsl(hu, sa, (li + d) * (R ? 0.8 : 1)), n = Math.max(1, Math.round(len / bay));
      poly(all, vg(ya, yb, L(4), L(0), L(-9))); K.grain(g, all, fine ? 0.3 : 0.45);
      if (ribs) { // 골강판
        strokes(L(-16), 0.35, (m) => { const q = Math.round(len / (fine ? 0.035 : 0.07)); for (let b = 1; b < q; b++) m(F(b / q, z), F(b / q, z + h)); });
      } else if (mid) strokes(hsl(hu, sa, (li - 24) * k, 0.3), 0.26, (m) => { const q = Math.round(len / joint); for (let b = 1; b < q; b++) m(F(b / q, z), F(b / q, z + h)); for (let v = z + 4.5; v < z + h - 1; v += 4.5) m(F(0, v), F(1, v)); });
      if (fine && h > 12) for (let j = 0, m = Math.ceil(len * 4); j < m; j++) { const u = r(), t = F(u, z + h - 1.5), d = h * (0.15 + r() * 0.35); poly(quad(F, u, Math.min(1, u + 0.03 / len), z + h - 1.5 - d, z + h - 1.5), vg(t[1], t[1] + d, 'rgba(40,36,30,0.13)', 'rgba(40,36,30,0)')); }
      if (band) poly(quad(F, 0, 1, z + h * bandZ, z + h * bandZ + Math.max(1.4, h * 0.07)), hsl(band[0], band[1], band[2] * (R ? 0.78 : 1)));
      if (win !== 'none') for (let f = 0; f < nf; f++) {
        const fh = (h - z0) / nf, a = z + z0 + f * fh + fh * (win === 'tall' ? 0.08 : 0.2), b = z + z0 + f * fh + fh * (win === 'tall' ? 0.86 : 0.76), qs = [];
        if (win === 'ribbon') qs.push([0.04 / len, 1 - 0.04 / len]); else for (let j = 0; j < n; j++) { const p = win === 'tall' ? 0.14 : 0.24; qs.push([(j + p) / n, (j + 1 - p) / n]); }
        for (const [u0, u1] of qs) {
          const q = quad(F, u0, u1, a, b), [q0, q1] = [Math.min(q[2][1], q[3][1]), Math.max(q[0][1], q[1][1])];
          poly(q, vg(q0, q1, hsl(206, 30, 66 * k), hsl(210, 30, 40 * k), hsl(214, 32, 24 * k)));
          const m = win === 'ribbon' ? n : 1;
          for (let j = 0; j < m; j++) {
            const v0 = u0 + ((u1 - u0) * j) / m, v1 = u0 + ((u1 - u0) * (j + 1)) / m, v = r(), w = (v1 - v0) * 0.06, p = quad(F, v0 + w, v1 - w, a + 0.3, b - 0.3);
            c.lamp(p); if (v < 0.2) poly(p, 'rgba(240,232,210,0.34)'); else if (v < 0.42) poly(p, 'rgba(8,14,26,0.28)'); else if (v < 0.6 && mid) poly(p, 'rgba(210,232,248,0.22)');
          }
          if (m > 1) strokes('rgba(230,236,240,0.55)', 0.35, (ln) => { for (let j = 1; j < m; j++) { const u = u0 + ((u1 - u0) * j) / m; ln(F(u, a), F(u, b)); } });
          strokes('rgba(0,0,0,0.42)', 0.6, (ln) => ln(q[3], q[2])); if (mid) strokes('rgba(255,255,255,0.55)', 0.4, (ln) => ln(q[0], q[1]));
        }
      }
      if (z === 0) poly(quad(F, 0, 1, 0, Math.min(7, h)), vg(yb - 20, yb, 'rgba(0,0,0,0)', 'rgba(20,16,10,0.22)'));
    }
    strokes(hsl(hu, sa, Math.min(98, li + 18), 0.6), 0.5, (m) => m(P(x1, y1, z), P(x1, y1, z + h)));
    if (top) roof(x0, y0, x1, y1, z + h, col, floor);
  };

  // 매장 유리: 안쪽 진열대가 비치는 밝은 전면
  const shop = (x0, y0, x1, y1, z, h, { tone = [40, 50, 78], only = -1, bay = 0.17 } = {}) => {
    const r = rng(x0, y1, h, z);
    for (const { F, len, k, R, front } of sides(x0, y0, x1, y1)) {
      if (only >= 0 && only !== (front ? 0 : 1)) continue;
      const [ya, yb] = span(F, z, z + h), n = Math.max(1, Math.round(len / bay)), all = quad(F, 0, 1, z, z + h);
      poly(all, vg(ya, yb, hsl(tone[0], tone[1], tone[2] * k), hsl(tone[0], tone[1] * 0.6, (tone[2] - 26) * k), hsl(212, 18, 24 * k)));
      for (let j = 0; j < n; j++) {
        const u0 = j / n, u1 = (j + 1) / n, w = (u1 - u0) / 5; c.lamp(quad(F, u0 + w * 0.3, u1 - w * 0.3, z + 0.6, z + h - 0.6));
        if (mid) { poly(quad(F, u0 + w * 0.7, u1 - w * 0.7, z + 0.8, z + h * 0.32), hsl(28, 14, 40 * k)); for (let q = 0; q < (fine ? 4 : 2); q++) { const u = u0 + w * (0.9 + q * (fine ? 0.85 : 1.7)); poly(quad(F, u, u + w * 0.55, z + h * 0.32, z + h * (0.42 + r() * 0.18)), hsl(r() * 360, 45, 56 * k)); } }
      }
      const q = g.createLinearGradient(F(0, 0)[0], ya, F(1, 0)[0], yb); q.addColorStop(0, 'rgba(225,242,255,0.5)'); q.addColorStop(0.45, 'rgba(225,242,255,0.08)'); q.addColorStop(0.55, 'rgba(225,242,255,0.3)'); q.addColorStop(0.62, 'rgba(225,242,255,0.04)'); q.addColorStop(1, 'rgba(225,242,255,0.12)'); poly(all, q);
      strokes('rgba(40,46,54,0.8)', 0.5, (m) => { for (let j = 0; j <= n; j++) m(F(j / n, z), F(j / n, z + h)); m(F(0, z + h), F(1, z + h)); m(F(0, z), F(1, z)); });
    }
  };

  // 유리 원통 (r: 화면 픽셀 반지름)
  const drum = (cx, cy, z, r, h, { t = BLUE, fl = 7, cap = STEEL, n = 22, fin = false } = {}) => {
    const d = r / 46, [x, y] = P(cx, cy, z), nf = Math.max(1, Math.round(h / fl)), fh = h / nf, R = rng(cx, cy, h); c.shadow([cx - d, cy - d, cx + d, cy + d, z + h]);
    K.hide([[x - r, y], [x - r * 0.7, y + r * 0.35], [x, y + r / 2], [x + r * 0.7, y + r * 0.35], [x + r, y], [x + r, y - h], [x, y - h - r / 2], [x - r, y - h]]);
    const body = () => { g.beginPath(); g.ellipse(x, y, r, r / 2, 0, 0, Math.PI); g.lineTo(x - r, y - h); g.ellipse(x, y - h, r, r / 2, 0, Math.PI, 0, true); g.closePath(); };
    const q = g.createLinearGradient(x - r, 0, x + r, 0); [[0, -8], [0.18, 14], [0.32, 34], [0.45, 10], [0.75, -12], [1, -24]].forEach(([a, l]) => q.addColorStop(a, hsl(t[0], t[1], t[2] + l)));
    body(); g.fillStyle = q; g.fill(); g.save(); body(); g.clip();
    g.fillStyle = vg(y - h, y + r / 2, 'rgba(230,244,255,0.32)', 'rgba(230,244,255,0)', 'rgba(4,10,22,0.42)'); g.fillRect(x - r, y - h - r, r * 2, h + r * 2);
    const at = (k, v) => { const a = Math.PI * (1 - k / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r / 2 - v]; };
    for (let f = 0; f < nf; f++) for (let k = 0; k < n; k++) { const p = [at(k, f * fh + 1.8), at(k + 1, f * fh + 1.8), at(k + 1, (f + 1) * fh), at(k, (f + 1) * fh)], v = R(); if (k & 1) c.lamp(p); if (v < 0.16) poly(p, 'rgba(8,16,30,0.24)'); else if (v < 0.34) poly(p, 'rgba(232,244,252,0.18)'); }
    for (let f = 0; f <= nf; f++) { g.strokeStyle = hsl(t[0], t[1] * 0.6, t[2] - 22, 0.85); g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y - f * fh - 0.8, r, r / 2, 0, 0, Math.PI); g.stroke(); if (mid) { g.strokeStyle = 'rgba(236,246,252,0.4)'; g.lineWidth = 0.3; g.beginPath(); g.ellipse(x, y - f * fh - 1.7, r, r / 2, 0, 0, Math.PI); g.stroke(); } }
    strokes(fin ? hsl(cap[0], cap[1], cap[2]) : 'rgba(225,236,244,0.34)', fin ? 0.7 : 0.3, (m) => { for (let k = 1; k < n; k++) m(at(k, 0), at(k, h)); });
    g.restore();
    ell(x, y - h, r, r / 2, hsl(cap[0], cap[1], cap[2] + 8)); ell(x, y - h + 0.5, r * 0.93, r * 0.455, hsl(cap[0], cap[1] * 0.5, cap[2] - 24)); ell(x, y - h + 1.4, r * 0.9, r * 0.43, hsl(cap[0], cap[1] * 0.5, cap[2] - 10));
  };

  // 비스듬한 유리 지붕 (x0 쪽이 높다)
  const wedge = (x0, y0, x1, y1, z, h, t = BLUE, lo = 0) => {
    c.shadow([x0, y0, (x0 + x1) / 2, y1, z + h * 0.8]);
    poly([P(x1, y1, z), P(x1, y0, z), P(x1, y0, z + lo), P(x1, y1, z + lo)], hsl(t[0], t[1], t[2] - 18));
    const f = [P(x0, y1, z), P(x1, y1, z), P(x1, y1, z + lo), P(x0, y1, z + h)]; poly(f, vg(f[3][1], f[1][1], hsl(t[0], t[1], t[2] + 22), hsl(t[0], t[1], t[2] - 6)));
    const T = (u, v) => P(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + h + (lo - h) * u), q = [T(0, 0), T(1, 0), T(1, 1), T(0, 1)], gr = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    gr.addColorStop(0, hsl(t[0], t[1], t[2] + 34)); gr.addColorStop(0.5, hsl(t[0], t[1], t[2] + 14)); gr.addColorStop(1, hsl(t[0], t[1], t[2] + 2)); poly(q, gr);
    const n = Math.max(3, Math.round((x1 - x0) / 0.12)), m = Math.max(3, Math.round((y1 - y0) / 0.12));
    strokes('rgba(236,246,252,0.55)', 0.35, (l) => { for (let k = 0; k <= n; k++) { l(T(k / n, 0), T(k / n, 1)); l(P(x0 + ((x1 - x0) * k) / n, y1, z), T(k / n, 1)); } if (mid) for (let k = 0; k <= m; k++) l(T(0, k / m), T(1, k / m)); });
  };

  // 둥근 아치 지붕 (x 방향으로 길다). cell=true 면 태양광 비늘 패널
  const vault = (x0, y0, x1, y1, z, rise, [h, s, l], { cell = false, end = SKY, n = 10 } = {}) => {
    c.shadow([x0, y0 + (y1 - y0) * 0.2, x1, y1 - (y1 - y0) * 0.2, z + rise]);
    const at = (x, k) => { const a = (Math.PI * k) / n; return P(x, y0 + ((y1 - y0) * (1 - Math.cos(a))) / 2, z + Math.sin(a) * rise); }, r = rng(x0, y0, rise);
    const e = []; for (let k = 0; k <= n; k++) e.push(at(x1, k)); K.hide(e); K.hide([at(x0, n), at(x1, n), at(x1, n >> 1), at(x0, n >> 1)]); poly(e, vg(at(x1, n / 2)[1], P(x1, y1, z)[1], hsl(end[0], end[1], end[2]), hsl(end[0], end[1], end[2] - 28)));
    strokes('rgba(236,244,250,0.6)', 0.4, (m) => { for (let k = 1; k < n; k++) { const a = (Math.PI * k) / n; m(at(x1, k), P(x1, y0 + ((y1 - y0) * (1 - Math.cos(a))) / 2, z)); } }); const foot = (i) => P(x1, y0 + ((y1 - y0) * (1 - Math.cos((Math.PI * i) / n))) / 2, z); for (let k = 1; k < n - 1; k++) c.lamp([foot(k), foot(k + 1), at(x1, k + 1), at(x1, k)]);
    for (let k = 0; k < n; k++) {
      const d = 14 * Math.cos(((k + 0.5) / n - 0.36) * Math.PI) - 5, q = [at(x0, k), at(x1, k), at(x1, k + 1), at(x0, k + 1)]; poly(q, hsl(h, s, l + d));
      g.strokeStyle = hsl(h, s, l + d); g.lineWidth = 0.4; g.stroke();
      if (cell && mid) { const m = Math.round((x1 - x0) / 0.13), M = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (let j = 0; j < m; j++) if (r() < 0.55) poly([M(q[0], q[1], j / m), M(q[0], q[1], (j + 1) / m), M(q[3], q[2], (j + 1) / m), M(q[3], q[2], j / m)], r() < 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(10,20,50,0.16)'); }
    }
    strokes(hsl(h, s, l - 24, 0.4), 0.35, (m) => { for (let x = x0; x <= x1 + 0.001; x += (x1 - x0) / Math.round((x1 - x0) / 0.26)) for (let k = 0; k < n; k++) m(at(x, k), at(x, k + 1)); if (cell || fine) for (let k = 1; k < n; k++) m(at(x0, k), at(x1, k)); });
    strokes(hsl(h, s, l + 24), 0.9, (m) => { for (let k = 0; k < n; k++) m(at(x1, k), at(x1, k + 1)); });
  };

  // 톱니 지붕: 오른쪽을 보는 고창
  const saw = (x0, y0, x1, y1, z, rise, n, [h, s, l]) => {
    for (let k = 0; k < n; k++) {
      const a = x0 + ((x1 - x0) * k) / n, b = x0 + ((x1 - x0) * (k + 1)) / n, t = [P(a, y0, z), P(b, y0, z + rise), P(b, y1, z + rise), P(a, y1, z)];
      c.shadow([a, y0, b, y1, z + rise * 0.7]); K.hide([P(a, y1, z), P(b, y1, z), P(b, y0, z), P(b, y0, z + rise), P(a, y0, z)]); poly(t, hsl(h, s, l + 6)); K.grain(g, t, 0.5);
      if (mid) strokes(hsl(h, s, l - 18, 0.4), 0.3, (m) => { for (let y = y0; y < y1; y += fine ? 0.07 : 0.14) m(P(a, y, z), P(b, y, z + rise)); });
      poly([P(a, y1, z), P(b, y1, z), P(b, y1, z + rise)], hsl(h, s, l - 4));
      const q = [P(b, y1, z), P(b, y0, z), P(b, y0, z + rise), P(b, y1, z + rise)]; poly(q, vg(q[2][1], q[0][1], '#a9c6d8', '#40586c')); if (k === n - 1) for (let y = y0; y + 0.13 < y1; y += 0.14) c.lamp([P(b, y + 0.13, z + 0.5), P(b, y + 0.01, z + 0.5), P(b, y + 0.01, z + rise - 0.5), P(b, y + 0.13, z + rise - 0.5)]);
      strokes('rgba(240,246,250,0.7)', 0.4, (m) => { for (let y = y0; y <= y1; y += 0.14) m(P(b, y, z), P(b, y, z + rise)); m(q[2], q[3]); });
    }
  };

  // 간판: 왼쪽 벽(R=0) 또는 오른쪽 벽(R=1). bg 가 없으면 글자만 붙인다
  const sign = (a, b, at, z, hp, text, { bg = null, fg = '#fff', oval = false, R = 0 } = {}) => {
    if (P.o) [a, b] = [b, a]; // 글자는 늘 화면 왼쪽에서 오른쪽으로
    if (CAP.on) { signCap(poly, R ? (u, v) => P(at, a + (b - a) * u, v) : (u, v) => P(a + (b - a) * u, at, v), z, hp, Math.abs(b - a), text, bg, fg); return; }
    const p = R ? P(at, a, z) : P(a, at, z), q = R ? P(at, b, z) : P(b, at, z), W = q[0] - p[0];
    g.save(); g.transform(1, (q[1] - p[1]) / W, 0, 1, p[0], p[1]);
    const shape = () => { g.beginPath(); if (oval) g.ellipse(W / 2, -hp / 2, W / 2, hp / 2, 0, 0, TAU); else g.rect(0, -hp, W, hp); };
    if (bg) { const A = []; if (oval) for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU, u = 0.5 + Math.cos(t) / 2; A.push([p[0] + W * u, p[1] + (q[1] - p[1]) * u - hp / 2 + (Math.sin(t) * hp) / 2]); } else A.push(p, q, [q[0], q[1] - hp], [p[0], p[1] - hp]); K.hide(A); K.glow(A); g.save(); g.translate(0.8, 1); shape(); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(); g.restore(); shape(); g.fillStyle = bg; g.fill(); g.fillStyle = vg(-hp, 0, 'rgba(255,255,255,0.24)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.16)'); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.4; g.stroke(); }
    let f = hp * (bg ? 0.66 : 0.95); const font = () => { g.font = `bold ${f}px Arial, "Noto Sans KR", sans-serif`; }; font();
    const mw = W * (oval ? 0.72 : 0.9), tw = g.measureText(text).width; if (tw > mw) { f *= mw / tw; font(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!bg && mid) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(text, W / 2 + 0.5, -hp / 2 + 0.6); }
    g.fillStyle = fg; g.fillText(text, W / 2, -hp / 2 + f * 0.05); g.restore();
  };
  // 옥상 위 간판 (받침대 포함)
  const roofSign = (x0, x1, y, z, hp, text, o) => { for (let k = 0; k < 4; k++) { const x = x0 + ((x1 - x0) * (k + 0.5)) / 4; S.ln([[x, y - 0.06, z], [x, y, z + 3]], '#4a535c', 0.6); S.ln([[x, y, z], [x, y, z + 3]], '#6d7780', 0.6); } sign(x0, x1, y, z + 2.5, hp, text, o); };
  const totem = (x, y, hp, col, text, fg = '#fff') => { S.shade(x + 0.04, y, 5); S.b(x, y, x + 0.16, y + 0.04, 0, hp, col, 8); if (text) sign(x + 0.005, x + 0.155, y + 0.042, hp - 4.4, 3.2, text, { fg }); };

  // ── 옥상 ──
  const fan = (x, y, z, r = 1.9) => { const [a, b] = P(x, y, z); ell(a, b, r * 1.2, r * 0.6, '#c6cdd3'); ell(a, b, r, r / 2, '#343c44'); if (mid) strokes('rgba(200,208,214,0.75)', 0.3, (m) => { m([a - r * 0.9, b], [a + r * 0.9, b]); m([a - r * 0.5, b - r * 0.36], [a + r * 0.5, b + r * 0.36]); m([a + r * 0.5, b - r * 0.36], [a - r * 0.5, b + r * 0.36]); }); };
  const chiller = (x, y, z, n = 2, col = [210, 6, 76]) => { S.b(x, y, x + 0.12 * n, y + 0.13, z, 3.2, col, 8); if (mid) S.ln([[x, y + 0.131, z + 1.2], [x + 0.12 * n, y + 0.131, z + 1.2]], 'rgba(40,48,56,0.6)', 0.9); for (let k = 0; k < n; k++) fan(x + 0.06 + k * 0.12, y + 0.065, z + 3.2); };
  const chillers = (x0, y0, x1, y1, z, col) => { const st = mid ? 0.2 : 0.3; for (let y = y0; y + 0.13 <= y1; y += st) for (let x = x0; x + 0.24 <= x1; x += 0.32) chiller(x, y, z, 2, col); };
  const plant = (x0, y0, x1, y1, z, h = 5, col = STEEL) => { // 루버로 두른 기계실
    c.shadow([x0, y0, x1, y1, z + h]); S.b(x0, y0, x1, y1, z, h, col, 6); for (const { F, len } of sides(x0, y0, x1, y1)) strokes('rgba(30,38,46,0.34)', 0.35, (m) => { for (let q = z + 0.9; q < z + h - 0.6; q += 0.9) m(F(0.04 / len, q), F(1 - 0.04 / len, q)); });
    if (mid) for (let x = x0 + 0.1; x < x1 - 0.06; x += 0.18) fan(x, (y0 + y1) / 2, z + h, 1.7);
  };
  const solar = (x0, y0, x1, y1, z) => {
    const st = mid ? 0.2 : 0.3; for (let y = y0; y + st * 0.8 <= y1 + 0.001; y += st) { const q = [P(x0, y + st * 0.72, z + 0.3), P(x1, y + st * 0.72, z + 0.3), P(x1, y, z + 2.4), P(x0, y, z + 2.4)], gr = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]); gr.addColorStop(0, '#1b2f5e'); gr.addColorStop(0.5, '#34548f'); gr.addColorStop(1, '#1a2b55'); poly(q, gr); strokes('rgba(200,220,245,0.55)', 0.28, (m) => { for (let x = x0; x <= x1 + 0.001; x += 0.1) m(P(x, y + st * 0.72, z + 0.3), P(x, y, z + 2.4)); m(q[0], q[1]); m(q[2], q[3]); }); }
  };
  const skylights = (x0, y0, x1, y1, z, nx, ny) => { for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) { const w = (x1 - x0) / nx, d = (y1 - y0) / ny, a = x0 + k * w + w * 0.2, b = y0 + j * d + d * 0.2; S.b(a, b, a + w * 0.6, b + d * 0.6, z, 1.2, [205, 34, 66], 14); S.wall([[a + w * 0.06, b + d * 0.06, z + 1.2], [a + w * 0.3, b + d * 0.06, z + 1.2], [a + w * 0.2, b + d * 0.54, z + 1.2], [a + w * 0.06, b + d * 0.54, z + 1.2]], 'rgba(255,255,255,0.4)'); } };
  const garden = (x0, y0, x1, y1, z, n = 3) => { S.rect(x0, y0, x1, y1, GRASS, z); if (mid) S.ln([[x0, y1, z], [x1, y1, z], [x1, y0, z]], 'rgba(240,240,232,0.8)', 0.6); const r = rng(x0, y0, z); for (let k = 0; k < n; k++) { const x = x0 + ((x1 - x0) * (k + 0.5)) / n, y = y0 + (y1 - y0) * (0.35 + r() * 0.3); c.tree(x, y, 0.36 + r() * 0.12, 0, z); } };
  const helipad = (x, y, z, r = 11) => { const [a, b] = P(x, y, z); ell(a, b + 1, r, r / 2, '#59626b'); ell(a, b, r, r / 2, '#3f6f63'); g.strokeStyle = '#f2f4f2'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(a, b, r * 0.8, r * 0.4, 0, 0, TAU); g.stroke(); const d = r / 46 * 0.5; strokes('#fff', 1.1, (m) => { m(P(x - d, y - d * 0.7, z), P(x - d, y + d * 0.7, z)); m(P(x + d, y - d * 0.7, z), P(x + d, y + d * 0.7, z)); m(P(x - d, y, z), P(x + d, y, z)); }); };
  const mast = (x, y, z, h, red = true) => { S.ln([[x, y, z], [x, y, z + h]], '#8d98a3', 1.3); S.ln([[x, y, z], [x, y, z + h]], '#e8edf1', 0.45); if (mid) for (const t of [0.35, 0.6, 0.8]) { const [a, b] = P(x, y, z + h * t); strokes('#c9d1d8', 0.6, (m) => m([a - 2, b], [a + 2, b])); } if (red) { const [a, b] = P(x, y, z + h); ell(a, b, 1.3, 1.3, '#ff3b30'); } };
  const dish = (x, y, z, r = 4) => { const [a, b] = P(x, y, z); strokes('#7b8691', 1, (m) => m([a, b], [a, b - r])); g.save(); g.translate(a, b - r * 1.3); g.rotate(-0.5); const q = g.createLinearGradient(-r, 0, r, 0); q.addColorStop(0, '#fbfcfd'); q.addColorStop(1, '#a9b3bc'); ell(0, 0, r, r * 0.62, q); ell(0, -0.3, r * 0.78, r * 0.44, '#cfd6dc'); strokes('#59636d', 0.4, (m) => { m([0, 0], [0.4, -r * 0.8]); }); g.restore(); };

  // ── 산업 설비 ──
  const stack = (x, y, z, h, r, col = [210, 6, 84], bands = 2) => {
    if (z) { const [a, b] = P(x, y, z); ell(a, b, r * 1.5, r * 0.75, 'rgba(0,0,0,0.2)'); }
    const Q = z ? { ...S } : S; if (z) { g.save(); g.translate(0, -z); } Q.lathe(x, y, [[0, r * 1.18], [h * 0.3, r * 1.02], [h * 0.65, r * 0.9], [h, r * 0.82]], col, 1);
    const [a, b] = P(x, y); for (let k = 0; k < bands; k++) { const t = h - 3 - k * 8, R = r * 0.86; g.beginPath(); g.ellipse(a, b - t, R, R / 2, 0, 0, Math.PI); g.lineTo(a - R, b - t - 0); g.lineTo(a - R, b - t - 3.6 + 3.6); g.ellipse(a, b - t + 3.6, R * 1.01, R / 2, 0, Math.PI, 0, true); g.closePath(); const q = g.createLinearGradient(a - R, 0, a + R, 0); q.addColorStop(0, '#d8463c'); q.addColorStop(0.3, '#ee6a5e'); q.addColorStop(1, '#8e231d'); g.fillStyle = q; g.fill(); }
    if (mid) { strokes('rgba(230,236,240,0.8)', 0.35, (m) => { m([a - r * 0.5, b + r * 0.4], [a - r * 0.4, b - h + r * 0.4]); }); g.strokeStyle = '#c3cbd2'; g.lineWidth = 0.5; for (const d of [0, 1.8]) { g.beginPath(); g.ellipse(a, b - h * 0.6 - d, r * 1.2, r * 0.6, 0, 0, Math.PI); g.stroke(); } }
    if (z) g.restore(); c.shadow([x - r / 46, y - r / 46, x + r / 46, y + r / 46, z + h]);
  };
  const tank = (x, y, r, h, col, top = 'dome') => { S.shade(x, y, r * 1.5); K.cyl(g, P, x, y, 0, r, h, col); if (top === 'dome') S.dome(x, y, h, r, r * 0.42, [col[0], col[1], Math.min(92, col[2] + 4)], mid ? 8 : 0); else if (top === 'cone') { const [a, b] = P(x, y, h), q = g.createLinearGradient(a - r, 0, a + r, 0); q.addColorStop(0, hsl(col[0], col[1], col[2] + 8)); q.addColorStop(1, hsl(col[0], col[1], col[2] - 22)); g.fillStyle = q; g.beginPath(); g.moveTo(a - r, b); g.lineTo(a, b - r * 0.7); g.lineTo(a + r, b); g.ellipse(a, b, r, r / 2, 0, 0, Math.PI); g.fill(); } if (mid) { const [a, b] = P(x, y, h); g.strokeStyle = 'rgba(236,240,244,0.85)'; g.lineWidth = 0.4; g.beginPath(); g.ellipse(a, b - 1.4, r, r / 2, 0, 0, Math.PI); g.stroke(); } };
  const ball = (x, y, r, col) => { const [a, b] = P(x, y); S.shade(x, y, r * 1.4); strokes('#7d8892', 0.9, (m) => { for (const t of [-0.8, -0.3, 0.3, 0.8]) m([a + r * t, b + (1 - Math.abs(t)) * r * 0.4], [a + r * t, b - r * 0.9]); }); const q = g.createRadialGradient(a - r * 0.35, b - r * 1.7, r * 0.1, a, b - r * 1.3, r); q.addColorStop(0, hsl(col[0], col[1], col[2] + 12)); q.addColorStop(0.5, hsl(col[0], col[1], col[2] - 4)); q.addColorStop(1, hsl(col[0], col[1], col[2] - 36)); ell(a, b - r * 1.3, r, r, q); g.strokeStyle = 'rgba(60,70,80,0.35)'; g.lineWidth = 0.4; g.beginPath(); g.ellipse(a, b - r * 1.3, r, r * 0.4, 0, 0, Math.PI); g.stroke(); c.shadow([x - r / 46, y - r / 46, x + r / 46, y + r / 46, r * 2.2]); };
  const column = (x, y, r, h, col = [210, 6, 78]) => { K.cyl(g, P, x, y, 0, r, h, col); const [a, b] = P(x, y); for (let z = h * 0.25; z < h; z += h * 0.24) { g.strokeStyle = '#d9a52a'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(a, b - z, r * 1.5, r * 0.75, 0, 0, Math.PI); g.stroke(); if (mid) { g.lineWidth = 0.35; g.beginPath(); g.ellipse(a, b - z - 1.8, r * 1.5, r * 0.75, 0, 0, Math.PI); g.stroke(); } } };
  const pipe = (pts, col = [210, 6, 72], w = 1.4) => { S.ln(pts, hsl(col[0], col[1], col[2] - 34), w); S.ln(pts.map(([x, y, z]) => [x, y, z + 0.25]), hsl(col[0], col[1], col[2]), w * 0.62); S.ln(pts.map(([x, y, z]) => [x, y, z + 0.5]), hsl(col[0], col[1], col[2] + 20, 0.7), w * 0.2); };
  const rack = (x0, x1, y, z, n = 3) => { for (let x = x0; x <= x1 + 0.001; x += 0.3) for (const d of [0, 0.12]) S.ln([[x, y + d, 0], [x, y + d, z]], '#59646e', 0.7); for (let k = 0; k < n; k++) pipe([[x0, y + 0.02 + k * 0.045, z], [x1, y + 0.02 + k * 0.045, z]], [[210, 6, 78], [44, 60, 56], [205, 40, 58], [6, 50, 52]][k % 4], 1.2); };
  const conveyor = (a, b, col = [210, 6, 62]) => { const [x0, y0, z0] = a, [x1, y1, z1] = b; for (const t of [0.35, 0.7]) S.ln([[x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0], [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t]], '#5d6771', 0.9); S.ln([a, b], hsl(col[0], col[1], col[2] - 26), 4.4); S.ln([[x0, y0, z0 + 0.8], [x1, y1, z1 + 0.8]], hsl(col[0], col[1], col[2]), 2.8); S.ln([[x0, y0, z0 + 2], [x1, y1, z1 + 2]], hsl(col[0], col[1], col[2] + 18), 0.7); };
  const cooler = (x, y, r, h, em = true) => { const [a, b] = P(x, y); K.hide([[a - r, b], [a, b + r / 2], [a + r, b], [a + r * 0.84, b - h], [a - r * 0.84, b - h]]); S.lathe(x, y, [[0, r], [h * 0.35, r * 0.86], [h * 0.7, r * 0.78], [h, r * 0.84]], [210, 6, 82], 1); c.shadow([x - r / 46, y - r / 46, x + r / 46, y + r / 46, h]); if (em) c.out.emit.push([x, y, h + 2]); };

  // ── 대지 ──
  const lot = (col = PAVE) => S.rect(0.04, 0.04, c.w - 0.04, c.h - 0.04, col);
  const CAR = [[0, 0, 92], [215, 50, 44], [0, 0, 20], [4, 62, 46], [210, 5, 66], [44, 60, 54], [150, 24, 38]];
  const car = (x, y, along, k = 0, col = null) => { const w = along ? 0.19 : 0.09, d = along ? 0.09 : 0.19, q = col || CAR[k % 7], i = along ? [0.05, 0.012] : [0.012, 0.05]; S.shade(x + w / 2, y + d / 2, 5, 2.6, 0.35); S.b(x, y, x + w, y + d, 0.6, 1.8, q, 6); S.b(x + i[0], y + i[1], x + w - i[0], y + d - i[1], 2.4, 1.4, [212, 24, 24], 6); if (fine) S.wall([[x + i[0] + 0.01, y + i[1] + 0.01, 3.9], [x + w - i[0] - 0.01, y + i[1] + 0.01, 3.9], [x + w - i[0] - 0.01, y + d - i[1] - 0.01, 3.9], [x + i[0] + 0.01, y + d - i[1] - 0.01, 3.9]], hsl(q[0], q[1], Math.min(96, q[2] + 8))); };
  // 주차장: x0 부터 n 칸, 세로 주차
  const parking = (x0, y, n, seed = 1, fill = 0.7, col = null) => { const r = rng(x0, y, seed), w = 0.14; S.rect(x0 - 0.02, y - 0.02, x0 + n * w + 0.02, y + 0.26, ASPH); for (let k = 0; k <= n; k++) S.ln([[x0 + k * w, y, 0], [x0 + k * w, y + 0.23, 0]], 'rgba(250,250,245,0.75)', 0.45); for (let k = 0; k < n; k++) if (r() < fill) car(x0 + k * w + 0.025, y + 0.02, false, (r() * 7) | 0, col); };
  const truck = (x, y, col = [210, 8, 90], along = true) => { S.shade(x + (along ? 0.2 : 0.06), y + (along ? 0.06 : 0.2), 10, 5); if (along) { S.b(x, y, x + 0.3, y + 0.12, 1.2, 6, col); S.b(x + 0.32, y + 0.008, x + 0.41, y + 0.112, 1.2, 4.4, [210, 10, 82]); S.wall([[x + 0.411, y + 0.02, 3.2], [x + 0.411, y + 0.1, 3.2], [x + 0.411, y + 0.1, 5], [x + 0.411, y + 0.02, 5]], '#2b3c4b'); for (const d of [0.04, 0.1, 0.25, 0.36]) { const [a, b] = P(x + d, y + 0.122, 0.9); ell(a, b, 0.9, 1.1, '#17191c'); } } else { S.b(x, y, x + 0.12, y + 0.3, 1.2, 6, col); S.b(x + 0.008, y + 0.32, x + 0.112, y + 0.41, 1.2, 4.4, [210, 10, 82]); S.wall([[x + 0.02, y + 0.411, 3.2], [x + 0.1, y + 0.411, 3.2], [x + 0.1, y + 0.411, 5], [x + 0.02, y + 0.411, 5]], '#2b3c4b'); for (const d of [0.04, 0.1, 0.25, 0.36]) { const [a, b] = P(x + 0.122, y + d, 0.9); ell(a, b, 0.9, 1.1, '#17191c'); } } };
  const docks = (x0, x1, y, n, h = 7) => { const w = (x1 - x0) / n; for (let k = 0; k < n; k++) { const a = x0 + k * w + w * 0.16, b = x0 + (k + 1) * w - w * 0.16, q = [P(a, y, 1.2), P(b, y, 1.2), P(b, y, h), P(a, y, h)]; S.wall([[a - 0.02, y, 0.4], [b + 0.02, y, 0.4], [b + 0.02, y, h + 1], [a - 0.02, y, h + 1]], '#2d343b'); poly(q, vg(q[2][1], q[0][1], '#dfe4e8', '#9aa4ad')); strokes('rgba(50,60,70,0.5)', 0.35, (m) => { for (let z = 2.2; z < h; z += 1.1) m(P(a, y, z), P(b, y, z)); }); if (k & 1) c.lamp(q); if (mid) S.ln([[a, y + 0.01, 0.6], [b, y + 0.01, 0.6]], '#e8b91f', 0.8); } };
  // 정문: 유리문·차양·계단. R=1 이면 오른쪽 벽
  const door = (u, at, w = 0.14, h = 7, col = STEEL, R = 0) => { const X = (a, d, z) => (R ? [at + d, a, z] : [a, at + d, z]), q = [X(u - w, 0.004, 0), X(u + w, 0.004, 0), X(u + w, 0.004, h), X(u - w, 0.004, h)].map((p) => P(...p)); poly(q, vg(q[2][1], q[0][1], '#ffe9bd', '#53483a')); c.lamp(q); strokes('rgba(40,46,54,0.85)', 0.5, (m) => { for (const t of [-1, -0.33, 0.33, 1]) m(P(...X(u + w * t, 0.005, 0)), P(...X(u + w * t, 0.005, h))); }); if (R) S.b(at, u - w - 0.05, at + 0.12, u + w + 0.05, h, 1.1, col, 10); else S.b(u - w - 0.05, at, u + w + 0.05, at + 0.12, h, 1.1, col, 10); };
  // 앞쪽 두 면 가장자리의 조경
  const edge = (gap = null) => {
    const { w, h } = c, r = rng(w, h, 5), strip = (x0, x1) => { if (x1 - x0 < 0.1) return; S.hedge(x0, h - 0.085, x1, h - 0.045, 1.8); if (fine) S.flowers(x0, h - 0.12, x1, h - 0.088, (r() * 6) | 0, 0.2); };
    if (gap) { strip(0.06, gap[0]); strip(gap[1], w - 0.08); } else strip(0.06, w - 0.08);
    if (mid) for (let x = 0.12; x < w; x += w > 2 ? 0.92 : 0.86) S.lampPost(x, h - 0.05, 9);
  };
  const people = (l) => { if (mid) l.slice(0, fine ? 99 : 2).forEach(([x, y], k) => S.person(x, y, k)); };
  // 조명 띠. 야간 발광 면은 잘게 나눠야 앞 물체에 가린 토막만 꺼진다
  const led = (x0, y0, x1, y1, z, col, w = 0.9) => { const p = [[x0, y1 + 0.004, z], [x1, y1 + 0.004, z], [x1 + 0.004, y0, z]], gw = Math.max(w, 1) * 0.7; for (let k = 0; k < 2; k++) for (let j = 0; j < 8; j++) { const at = (t, q) => P(p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t, q); K.glow([at(j / 8, z - gw), at((j + 1) / 8, z - gw), at((j + 1) / 8, z + gw), at(j / 8, z + gw)]); } if (mid) { g.save(); g.globalAlpha = 0.35; S.ln(p, col, w * 3); g.restore(); } S.ln(p, col, w); };
  const columns = (x0, x1, y, h, n, col = [40, 10, 88]) => { for (let k = 0; k < n; k++) { const x = x0 + ((x1 - x0) * k) / (n - 1), [a, b] = P(x, y), q = g.createLinearGradient(a - 1.6, 0, a + 1.6, 0); q.addColorStop(0, hsl(col[0], col[1], col[2])); q.addColorStop(0.35, hsl(col[0], col[1], col[2] + 8)); q.addColorStop(1, hsl(col[0], col[1], col[2] - 28)); g.fillStyle = q; g.fillRect(a - 1.5, b - h, 3, h); S.b(x - 0.035, y - 0.035, x + 0.035, y + 0.035, 0, 1.1, col); S.b(x - 0.035, y - 0.035, x + 0.035, y + 0.035, h - 1, 1.1, col); } };
  // 전광판: 색 띠가 흐르는 화면
  const screen = (a, b, at, z, h, hue = 200, R = 0) => { const F = (u, v) => (R ? P(at, a + (b - a) * u, v) : P(a + (b - a) * u, at, v)), q = quad(F, 0, 1, z, z + h); K.hide(quad(F, -0.04, 1.04, z - 0.7, z + h + 0.7)); K.glow(q); poly(quad(F, -0.04, 1.04, z - 0.7, z + h + 0.7), '#15181d'); const gr = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]); gr.addColorStop(0, hsl(hue, 80, 42)); gr.addColorStop(0.5, hsl(hue + 40, 78, 60)); gr.addColorStop(1, hsl(hue + 90, 74, 52)); poly(q, gr); poly(quad(F, 0.1, 0.45, z + h * 0.2, z + h * 0.8), 'rgba(255,255,255,0.35)'); poly(quad(F, 0.55, 0.9, z + h * 0.55, z + h * 0.68), 'rgba(255,255,255,0.75)'); poly(quad(F, 0.55, 0.8, z + h * 0.32, z + h * 0.42), 'rgba(255,255,255,0.55)'); if (fine) strokes('rgba(0,0,0,0.14)', 0.2, (m) => { for (let v = z; v < z + h; v += 0.8) m(F(0, v), F(1, v)); }); };
  const awning = (x0, x1, y, z, d, hue, sa = 60) => { const n = Math.max(4, Math.round((x1 - x0) / 0.06)); for (let k = 0; k < n; k++) { const a = x0 + ((x1 - x0) * k) / n, b = x0 + ((x1 - x0) * (k + 1)) / n, f = k & 1 ? '#f6f3ec' : hsl(hue, sa, 46); S.wall([[a, y, z + 2.6], [b, y, z + 2.6], [b, y + d, z], [a, y + d, z]], f); S.wall([[a, y + d, z], [b, y + d, z], [b, y + d, z - 1], [a, y + d, z - 1]], k & 1 ? '#d6d2c8' : hsl(hue, sa, 36)); } };
  Object.assign(c, { path, poly, ell, vg, sides, quad, strokes, roof, glass, wall, shop, drum, wedge, vault, saw, sign, roofSign, totem, fan, chiller, chillers, plant, solar, skylights, garden, helipad, mast, dish, stack, tank, ball, column, pipe, rack, conveyor, cooler, lot, car, parking, truck, docks, door, edge, people, led, columns, screen, awning });
}

// ───────── 유형별 틀 ─────────
// 데이터센터: 루버 외벽의 서버동 + 옥상 냉각기 격자 + 오른쪽 발전기 마당
const hall = (text, sg, { col = DARK, led = null, H = 22, acc = [205, 40, 50], stacks = 0, two = false } = {}) => (c, out) => {
  const { w, h, S, mid, fine } = c, x1 = w - 0.5, y1 = h - 0.32, wide = w >= 3;
  c.lot(COOL); S.rect(x1 + 0.03, 0.08, w - 0.06, h - 0.1, ASPH);
  const bodies = two ? [[0.12, 0.12, x1, h / 2 - 0.16], [0.12, h / 2 + 0.06, x1, y1]] : [[0.12, 0.12, x1, y1]];
  bodies.forEach(([a, b, d, e], i) => {
    c.wall(a, b, d, e, 0, H, col, { win: 'none', joint: 0.3 });
    for (const { F, len, R, front } of c.sides(a, b, d, e)) { // 흡기 루버
      const n = Math.round(len / 0.3);
      for (let k = 0; k < n; k++) { if (front && i === bodies.length - 1 && (c.P.o ? n - 1 - k : k) < 2) continue; const q = c.quad(F, (k + 0.14) / n, (k + 0.86) / n, H * 0.16, H * 0.62); c.poly(q, R ? 'rgba(4,8,14,0.6)' : 'rgba(10,16,24,0.55)'); c.strokes(R ? 'rgba(170,184,196,0.28)' : 'rgba(210,222,232,0.42)', 0.32, (m) => { for (let z = H * 0.2; z < H * 0.6; z += fine ? 1.1 : 1.8) m(F((k + 0.16) / n, z), F((k + 0.84) / n, z)); }); }
    }
    if (led) { c.led(a, b, d, e, H * 0.7, led, 1); if (fine) c.led(a, b, d, e, H * 0.1, led, 0.4); }
    c.chillers(a + 0.1, b + 0.1, d - 0.08, e - 0.1, H - 1.8, [acc[0], 6, 74]);
    if (mid) c.pipe([[a + 0.06, b + 0.1, H], [a + 0.06, e - 0.08, H], [d - 0.05, e - 0.05, H]], [acc[0], acc[1], acc[2]], 1.1);
  });
  // 정문 유리 로비
  const ly = y1 + 0.13; c.glass(0.2, y1, 0.72, ly, 0, H * 0.62, { t: SKY, fl: 7, cap: [acc[0], acc[1], acc[2]] }); c.door(0.46, ly, 0.09, 5.5, [acc[0], acc[1], acc[2]]);
  c.sign(wide ? 0.95 : 0.76, wide ? Math.min(x1 - 0.12, 2.7) : x1 - 0.05, y1 + 0.004, H * 0.66, H * 0.28 + (wide ? 1.4 : 0), text, sg);
  // 발전기·냉각탑 마당
  for (let k = 0, n = Math.floor((h - 0.5 - stacks * 0.4) / 0.32); k < n; k++) { const y = 0.16 + stacks * 0.42 + k * 0.32; S.shade(x1 + 0.25, y + 0.1, 10); S.b(x1 + 0.1, y, x1 + 0.38, y + 0.18, 0.6, 6.4, k % 3 === 2 ? [acc[0], acc[1], acc[2]] : [210, 6, 78]); if (mid) { c.strokes('rgba(30,38,46,0.45)', 0.35, (m) => { for (let z = 2; z < 6; z += 1) m(c.P(x1 + 0.12, y + 0.182, z), c.P(x1 + 0.3, y + 0.182, z)); }); c.fan(x1 + 0.2, y + 0.09, 7, 1.6); S.ln([[x1 + 0.33, y + 0.09, 7], [x1 + 0.33, y + 0.09, 11]], '#6b757f', 1.2); } }
  for (let k = 0; k < stacks; k++) c.cooler(x1 + 0.24, 0.3 + k * 0.42, 9, 24);
  S.fence([[w - 0.05, 0.06], [w - 0.05, h - 0.06], [0.85, h - 0.06]], 4, '#8b959e'); if (w > 2) c.car(1.2, h - 0.2, true, 1); c.car(0.9, h - 0.2, true, 4);
  if (mid) { S.lampPost(0.1, h - 0.08, 10); S.lampPost(w - 0.45, h - 0.12, 12); } S.hedge(0.06, h - 0.1, 0.36, h - 0.06, 1.8); c.people([[0.52, h - 0.12], [0.66, h - 0.1]]);
};

// 공장: 뒤쪽 설비 마당 + 본동(지붕 종류 선택) + 앞쪽 하역장
const works = (text, sg, { col = WHITE, band = null, H = 22, roof = 'sky', stacks = [], tanks = 0, office = true, ribs = false, rcol = null, sh = 0 } = {}) => (c, out) => {
  const { w, h, S, mid, fine } = c, y0 = tanks || stacks.length ? 0.56 : 0.14, y1 = h - 0.44, x1 = w - 0.14, ox = office ? 0.74 : 0;
  c.lot(COOL); S.rect(0.08, y1 + 0.02, w - 0.08, h - 0.12, ASPH);
  for (let k = 0; k < tanks; k++) c.tank(0.4 + k * 0.44, 0.32, 8, 17, k & 1 ? WHITE : [band ? band[0] : 205, 22, 78]);
  if (tanks && mid) c.pipe([[0.3, 0.5, 6], [w - 0.5, 0.5, 6]], [44, 60, 56]);
  for (const [x, z] of stacks) { c.stack(x, 0.3, 0, z, 4.6); out.emit.push([x, 0.3, z + 2]); }
  c.wall(0.14, y0, x1, y1, 0, H, col, { win: 'ribbon', fl: Math.max(9, (H - H * 0.45) * 1), z0: H * 0.62, bay: 0.16, ribs, band, bandZ: 0.5 });
  const Z = H - 1.8;
  if (roof === 'saw') c.saw(0.2, y0 + 0.05, x1 - 0.05, y1 - 0.05, H, 7, Math.round((x1 - 0.2) / 0.42), rcol || [212, 8, 70]);
  else if (roof === 'solar') { c.solar(0.26, y0 + 0.1, x1 * 0.66, y1 - 0.08, Z); c.chillers(x1 * 0.72, y0 + 0.12, x1 - 0.06, y1 - 0.1, Z); }
  else if (roof === 'clean') { for (let x = 0.3; x < x1 - 0.34; x += 0.46) { c.plant(x, y0 + 0.14, x + 0.32, y0 + (y1 - y0) * 0.45, Z, 6, WHITE); c.plant(x, y0 + (y1 - y0) * 0.55, x + 0.32, y1 - 0.12, Z, 6, WHITE); } c.pipe([[0.24, y0 + (y1 - y0) * 0.5, H + 1], [x1 - 0.08, y0 + (y1 - y0) * 0.5, H + 1]], [205, 30, 72], 2); }
  else { c.skylights(0.24, y0 + 0.1, x1 - 0.42, y1 - 0.08, Z, Math.round(w * 2), 2); c.plant(x1 - 0.36, y0 + 0.14, x1 - 0.1, y1 - 0.2, Z, 5); }
  // 사무동 유리 + 하역문
  if (office) { c.glass(0.14, y1, ox, y1 + 0.14, 0, H * 0.82, { t: band ? [band[0], 34, 46] : BLUE, fl: 6.5, cap: WHITE }); c.door(0.44, y1 + 0.14, 0.09, 5.5, band || STEEL); }
  const dn = Math.max(2, Math.round((x1 - ox - 0.2) / 0.34)); c.docks(ox + 0.08, x1 - 0.06, y1 + 0.003, dn, H * 0.32);
  const ex = Math.min(x1 - 0.1, ox + 0.1 + Math.max(1, text.length * 0.13)); c.sign(ox + 0.1, ex, y1 + 0.006, H * 0.42 + sh, H * 0.44, text, sg);
  c.truck(ox + 0.16, y1 + 0.05, [210, 8, 92], false); if (w > 2) c.truck(ox + 0.16 + ((x1 - ox) / dn) * 2, y1 + 0.05, band ? [band[0], band[1], band[2]] : [205, 50, 46], false);
  c.car(0.24, h - 0.24, true, 3); if (mid) c.car(0.5, h - 0.24, true, 0); c.edge([ox + 0.1, w - 0.2]); c.people([[0.36, h - 0.27], [ox + 0.5, h - 0.2], [w - 0.4, h - 0.2]]);
};

// 매장: 유리 전면 + 띠 간판 + 옥상 설비
const store = (text, sg, { col = WHITE, H = 17, tone = [40, 50, 80], upper = 0, t = SKY, roof = 0, site = null, hp = 5.4 } = {}) => (c, out) => {
  const { w, h, S, mid } = c, x1 = w - 0.12, y1 = h - 0.24, gl = H * 0.56; c.lot(PAVE); c.tree(0.12, 0.12, 0.5, 0);
  c.wall(0.1, 0.1, x1, y1, 0, H, col, { win: 'none', top: !upper }); c.shop(0.14, 0.14, x1 - 0, y1 + 0.003, 0.6, gl);
  if (upper) { c.glass(0.1, 0.1, x1, y1, H, upper, { t, cap: col, fl: 7.5, fin: 2 }); }
  const Z = H + upper - 1.8; if (roof) c.solar(0.2, 0.2, x1 - 0.3, y1 - 0.12, Z); c.chiller(x1 - 0.32, 0.26, Z, w > 1 ? 2 : 1); if (w > 1 || !roof) c.plant(0.24, 0.24, 0.24 + w * 0.2, 0.46, Z, 3.4);
  S.b(0.06, y1, x1 + 0.05, y1 + 0.09, gl + 0.8, 1, col, 8); S.b(x1, 0.1, x1 + 0.05, y1, gl + 0.8, 1, col, 8); // 차양
  c.sign(0.16, x1 - 0.06, y1 + 0.012, gl + 2.6, Math.min(hp, H - gl - 2.8), text, sg); c.door(w / 2, y1 + 0.004, 0.07, gl - 0.6, col);
  if (site) site(c, out); else c.car(0.14, h - 0.13, true, w); if (mid) S.lampPost(w - 0.07, h - 0.06, 9); S.shrub(0.09, h - 0.08, 0.7); c.people([[w / 2 + 0.1, h - 0.12], [w * 0.7, h - 0.09]]);
};

// ───────── 건물 ─────────
const CORP = {
  // ── 기업 ──
  office(c, out) {
    c.lot(PAVE); c.tree(0.16, 0.3, 0.6, 0); c.tree(1.0, 0.13, 0.6, 0);
    c.glass(0.2, 0.2, 1.74, 1.7, 0, 13, { t: TEAL, fl: 6.5, cap: WHITE, floor: [100, 22, 44] }); c.garden(0.26, 1.5, 1.6, 1.64, 11.4, 4);
    c.glass(0.36, 0.36, 1.5, 1.42, 13, 74, { t: BLUE, fin: 2, cap: WHITE }); c.glass(0.36, 0.36, 1.22, 1.14, 87, 24, { t: BLUE, fin: 2, cap: WHITE }); c.plant(1.26, 0.5, 1.44, 1.1, 85.2, 4); c.plant(0.48, 0.48, 1.1, 0.72, 109.2, 5); c.helipad(0.84, 0.93, 110, 9);
    c.door(0.97, 1.7, 0.16, 7, WHITE); c.S.basin(0.4, 1.83, 0, 5, 1.4); c.edge([0.6, 1.4]); c.people([[0.85, 1.85], [1.1, 1.88], [1.25, 1.8]]); out.beacon = [0.84, 0.93, 112];
  },
  hotel(c, out) {
    const { S } = c, col = [30, 26, 78]; c.lot(PAVE); c.tree(0.14, 0.5, 0.6, 0);
    c.wall(0.16, 0.16, 1.8, 1.62, 0, 12, [28, 22, 66], { win: 'tall', fl: 9, bay: 0.18, floor: [36, 14, 66] });
    c.wall(0.22, 0.2, 1.72, 0.86, 12, 58, col, { win: 'punch', fl: 7.2, bay: 0.15, z0: 1, top: true });
    if (c.mid) for (let z = 14.6; z < 68; z += 7.2) { S.ln([[0.24, 0.9, z], [1.7, 0.9, z]], 'rgba(255,250,240,0.9)', 0.7); S.ln([[0.24, 0.9, z + 1.8], [1.7, 0.9, z + 1.8]], 'rgba(70,60,50,0.5)', 0.35); }
    c.plant(0.4, 0.3, 0.9, 0.6, 68.2, 5, col); c.roofSign(0.62, 1.66, 0.84, 70, 11, 'HOTEL', { fg: '#ffd98a' });
    S.pond(0.75, 1.24, 0.42, 0.22, hsl(192, 62, 58), 10.6); for (let k = 0; k < 4; k++) { S.b(1.2 + k * 0.12, 1.36, 1.26 + k * 0.12, 1.5, 10.6, 0.8, [0, 0, 94]); } c.tree(1.5, 1.08, 0.4, 1, 10.2); c.tree(0.3, 1.45, 0.4, 1, 10.2);
    S.b(0.62, 1.62, 1.34, 1.84, 8.4, 1.6, [36, 40, 52], 12); for (const x of [0.66, 1.3]) S.ln([[x, 1.82, 0], [x, 1.82, 8.4]], '#e9d9b0', 1.2); c.door(0.98, 1.62, 0.16, 7, col); c.car(0.86, 1.72, true, 2); S.b(0.9, 1.64, 1.06, 1.9, 0, 0.3, [350, 60, 40]); c.edge([0.55, 1.4]); c.people([[0.8, 1.7], [1.2, 1.88]]); out.beacon = [0.65, 0.45, 76];
  },
  studio(c, out) {
    const { S } = c, col = [262, 16, 60]; c.lot(COOL); c.tree(0.14, 1.2, 0.5, 0);
    c.wall(0.16, 0.16, 1.1, 1.0, 0, 34, [262, 12, 44], { win: 'none', band: [285, 60, 60] }); c.dish(0.4, 0.45, 32, 7); c.dish(0.8, 0.4, 32, 5); c.mast(0.62, 0.8, 32, 40);
    c.glass(1.14, 0.2, 1.76, 1.0, 0, 24, { t: [262, 26, 44], cap: WHITE }); c.chiller(1.3, 0.4, 22.2, 2);
    c.wall(0.16, 1.04, 1.76, 1.62, 0, 19, col, { win: 'none' }); c.shop(1.0, 1.1, 1.76, 1.624, 0.6, 12); c.screen(0.24, 0.92, 1.63, 5, 11, 270); c.dish(1.5, 1.3, 17.4, 5.5); c.plant(0.4, 1.14, 0.9, 1.44, 17.2, 4);
    c.sign(1.02, 1.7, 1.63, 13, 5.4, 'TV', { bg: '#6a3fb5' }); c.truck(0.3, 1.72, [0, 0, 94]); c.dish(0.42, 1.78, 7, 3); c.edge([0.25, 1.6]); c.people([[1.2, 1.76], [1.4, 1.82], [1.55, 1.74]]); out.beacon = [0.62, 0.8, 74];
  },
  bank(c, out) {
    const { S } = c, st = [42, 18, 80]; c.lot(PAVE); c.tree(0.13, 0.13, 0.5, 0); for (let k = 0; k < 3; k++) S.b(0.2 - k * 0.03, 0.2, 1.72 + k * 0.03, 1.7 + k * 0.05, 0, 3 - k, [40, 10, 82 - k * 3], 6);
    c.wall(0.24, 0.24, 1.6, 1.42, 3, 30, st, { win: 'tall', fl: 14, bay: 0.2 }); c.columns(0.36, 1.5, 1.58, 28, c.mid ? 8 : 6);
    S.b(0.26, 1.36, 1.6, 1.64, 27, 5, st, 8); c.poly([c.P(0.26, 1.64, 32), c.P(1.6, 1.64, 32), c.P(0.93, 1.64, 42)], hsl(42, 18, 84)); c.poly([c.P(0.42, 1.645, 33), c.P(1.44, 1.645, 33), c.P(0.93, 1.645, 40)], hsl(42, 18, 68)); c.sign(0.4, 1.46, 1.645, 27.4, 4.4, 'BANK', { fg: '#5a4312' });
    c.K.cyl(c.g, c.P, 0.92, 0.82, 33, 19, 8, st); S.dome(0.92, 0.82, 41, 19, 19, [44, 54, 52], 12); c.mast(0.92, 0.82, 60, 8, false); c.shadow([0.6, 0.5, 1.2, 1.1, 58]);
    c.door(0.93, 1.43, 0.12, 12, [44, 50, 44]); c.edge([0.6, 1.3]); c.people([[0.8, 1.86], [1.1, 1.84]]);
  },
  cinema(c, out) {
    const { S } = c; c.lot(PAVE); c.wall(0.14, 0.14, 1.78, 1.2, 0, 36, [345, 34, 36], { win: 'none', band: [44, 80, 58], bandZ: 0.86 }); c.chillers(0.3, 0.3, 1.4, 0.9, 34.2);
    c.wall(0.14, 1.24, 1.78, 1.6, 0, 25, [345, 38, 44], { win: 'none' }); c.shop(0.14, 1.24, 1.78, 1.604, 0.6, 10, { tone: [36, 80, 74] });
    for (let k = 0; k < 4; k++) c.screen(0.24 + k * 0.38, 0.5 + k * 0.38, 1.61, 13.4, 9.6, [210, 350, 120, 30][k]);
    S.b(0.3, 1.6, 1.64, 1.76, 10, 3.6, [44, 70, 54], 12); c.sign(0.32, 1.62, 1.764, 10.2, 3.3, 'CINEMA', { bg: '#8a1f3d' }); if (c.mid) for (let k = 0; k < 26; k++) { const [a, b] = c.P(0.3 + k * 0.0536, 1.765, k & 1 ? 9.9 : 13.7); c.ell(a, b, 0.5, 0.5, '#fff2b0'); }
    c.roofSign(0.5, 1.5, 1.56, 25, 9, 'CINEMA', { fg: '#ffd35a' }); S.b(0.8, 1.62, 1.1, 1.9, 0, 0.3, [350, 66, 38]); c.edge([0.5, 1.4]); c.people([[0.6, 1.84], [0.7, 1.8], [1.2, 1.86], [1.3, 1.82], [1.45, 1.85]]);
  },
  mart: store('24', { bg: '#1f8a4a' }, { col: [140, 22, 88], H: 15, tone: [50, 60, 84] }),
  gasstation(c, out) {
    const { S } = c; c.lot(ASPH); c.wall(0.1, 0.1, 0.84, 0.34, 0, 9, WHITE, { win: 'none' }); c.shop(0.1, 0.1, 0.84, 0.344, 0.5, 6);
    for (const x of [0.24, 0.72]) { S.b(x - 0.05, 0.52, x + 0.05, 0.8, 0, 0.8, [40, 6, 78]); for (const y of [0.56, 0.7]) { S.b(x - 0.03, y, x + 0.03, y + 0.06, 0.8, 4.4, [4, 66, 50]); S.wall([[x - 0.02, y + 0.062, 3], [x + 0.02, y + 0.062, 3], [x + 0.02, y + 0.062, 4.6], [x - 0.02, y + 0.062, 4.6]], '#dfeaf0'); } S.ln([[x, 0.66, 0], [x, 0.66, 15]], '#e3e8ec', 1.8); }
    c.car(0.36, 0.56, false, 1); c.car(0.55, 0.62, false, 0); c.shadow([0.08, 0.46, 0.9, 0.88, 17]); S.b(0.08, 0.46, 0.9, 0.86, 14, 3.4, [4, 72, 48], 0); c.roof(0.08, 0.46, 0.9, 0.86, 17.4, WHITE); c.sign(0.16, 0.6, 0.864, 14.2, 3, 'OIL', {}); c.led(0.08, 0.46, 0.9, 0.86, 14.2, '#ffe9b0', 0.5); c.totem(0.06, 0.92, 15, [4, 70, 46], 'OIL');
  },
  restaurant(c, out) {
    const { S } = c; c.lot(PAVE); const Q = [[0.1, 0.62, 20, [12, 46, 48], 8], [0.66, 1.24, 25, [40, 40, 72], 150], [1.28, 1.86, 18, [205, 26, 56], 38]];
    Q.forEach(([a, b, H, col, hu], k) => { c.wall(a, 0.1, b, 0.66, 0, H, col, { win: 'punch', fl: 9, z0: 9, bay: 0.18 }); c.shop(a + 0.03, 0.1, b, 0.664, 0.5, 6.6, { tone: [36, 76, 74] }); c.awning(a + 0.02, b - 0.02, 0.664, 7.4, 0.09, hu); c.sign(a + 0.08, b - 0.08, 0.668, 10.4, 3.8, ['맛집', 'FOOD', 'CAFE'][k], { bg: ['#7a2415', '#b5651d', '#22384c'][k] }); c.chiller(a + 0.12, 0.24, H - 1.8, 1); });
    for (let k = 0; k < 4; k++) { const x = 0.34 + k * 0.4, [a, b] = c.P(x, 0.84, 2.6); c.ell(a, b, 2.4, 1.2, '#e9dcc4'); S.ln([[x, 0.84, 0], [x, 0.84, 7.4]], '#6b5a44', 0.5); const [u, v] = c.P(x, 0.84, 7.4); c.g.fillStyle = hsl([8, 44, 150, 205][k], 58, 52); c.g.beginPath(); c.g.moveTo(u - 5, v + 1); c.g.lineTo(u, v - 3); c.g.lineTo(u + 5, v + 1); c.g.ellipse(u, v + 1, 5, 2, 0, 0, Math.PI); c.g.fill(); }
    if (c.mid) { S.lampPost(0.1, 0.94, 9); S.lampPost(1.9, 0.94, 9); } c.people([[0.5, 0.88], [0.9, 0.9], [1.3, 0.88], [1.7, 0.88]]);
  },
  telecom(c, out) {
    const { S, mid } = c; c.lot(hsl(36, 8, 62)); S.b(0.14, 0.16, 0.42, 0.44, 0, 9, WHITE); c.chiller(0.2, 0.22, 9, 1); const A = (k, t) => { const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4], q = 0.17 * (1 - t * 0.78); return [0.6 + a * q, 0.56 + b * q, 58 * t]; };
    const n = mid ? 9 : 6; for (const k of [0, 1, 3, 2]) S.ln([A(k, 0), A(k, 1)], '#b8c0c8', 1.1);
    for (let j = 0; j < n; j++) for (let k = 0; k < 4; k++) { const f = (j & 1) ? '#c8483e' : '#e9edf0'; S.ln([A(k, j / n), A(k + 1, (j + 1) / n)], f, 0.5); if (mid) S.ln([A(k + 1, j / n), A(k, (j + 1) / n)], f, 0.5); S.ln([A(k, (j + 1) / n), A(k + 1, (j + 1) / n)], f, 0.6); }
    for (const z of [40, 49]) for (const [x, y] of [[0.47, 0.66], [0.6, 0.7], [0.72, 0.56]]) S.b(x - 0.02, y - 0.015, x + 0.02, y + 0.015, z, 6.5, [0, 0, 95]); c.dish(0.66, 0.62, 30, 3.4); c.dish(0.52, 0.66, 24, 2.8); c.mast(0.6, 0.56, 58, 14); c.shadow([0.5, 0.46, 0.7, 0.66, 58]);
    S.b(0.2, 0.62, 0.36, 0.7, 0, 6, [210, 6, 74]); S.fence([[0.92, 0.08], [0.92, 0.92], [0.08, 0.92]], 5, '#8b959e'); out.beacon = [0.6, 0.56, 73];
  },
  mall(c, out) {
    const { S } = c; c.lot(COOL); c.parking(0.2, 0.08, 11, 2, 0.75);
    c.wall(0.12, 0.46, 0.84, 1.66, 0, 25, [28, 26, 80], { win: 'none', band: [350, 60, 54] }); c.skylights(0.2, 0.56, 0.76, 1.56, 23.2, 2, 3);
    c.glass(0.84, 0.5, 1.16, 1.74, 0, 28, { t: SKY, cap: WHITE, top: false }); c.g.save(); c.vault(0.84, 0.5, 1.16, 1.74, 28, 1, SKY, { n: 4 }); c.g.restore();
    c.wall(1.16, 0.46, 1.86, 1.66, 0, 22, [28, 22, 74], { win: 'none', band: [190, 50, 50] }); c.garden(1.24, 0.56, 1.78, 1.0, 20.4, 3); c.chiller(1.3, 1.2, 20.2, 3);
    c.shop(0.14, 0.5, 0.82, 1.664, 0.5, 9); c.shop(1.18, 0.5, 1.86, 1.664, 0.5, 9); c.screen(0.24, 0.72, 1.67, 12, 8, 330); c.screen(1.3, 1.74, 1.67, 11, 7, 180); c.sign(0.86, 1.14, 1.746, 20, 6, 'MALL', { bg: '#e84a5f' }); c.door(1.0, 1.744, 0.1, 9, [350, 60, 52]); c.edge([0.7, 1.4]); c.people([[0.8, 1.86], [0.95, 1.88], [1.1, 1.86], [1.3, 1.84], [1.5, 1.8], [0.5, 1.8]]);
  },
  department(c, out) {
    const st = [34, 20, 84]; c.lot(PAVE); c.tree(0.12, 0.12, 0.5, 0); c.wall(0.16, 0.16, 1.7, 1.62, 0, 13, [30, 16, 40], { win: 'none' }); c.shop(0.16, 0.16, 1.7, 1.624, 0.6, 9, { tone: [42, 66, 84] });
    c.glass(0.16, 0.16, 1.7, 1.62, 13, 30, { t: [34, 16, 66], fl: 7.5, fin: 1, bay: 0.09, cap: st, spc: [34, 18, 76] }); c.wall(0.3, 0.3, 1.5, 1.4, 43, 9, st, { win: 'ribbon', fl: 7, z0: 1 }); c.garden(0.4, 1.1, 1.3, 1.3, 50.2, 4); c.plant(0.5, 0.45, 1.2, 0.8, 50.2, 5, st);
    c.screen(1.06, 1.6, 1.63, 18, 18, 330); c.sign(0.24, 0.98, 1.63, 30, 8, 'DEPT', { bg: '#7a2a3c' }); c.led(0.16, 0.16, 1.7, 1.62, 11.4, '#ffe2a0', 0.7); c.door(0.93, 1.625, 0.14, 8.6, [44, 50, 50]); c.edge([0.6, 1.3]); c.people([[0.4, 1.8], [0.8, 1.84], [1.0, 1.86], [1.2, 1.8], [1.5, 1.8]]);
  },
  hypermart(c, out) {
    const { S } = c, bl = [212, 60, 46]; c.lot(COOL); c.wall(0.12, 0.12, 2.84, 1.2, 0, 21, [210, 10, 90], { win: 'none', band: bl, bandZ: 0.86, floor: [215, 5, 42] });
    for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) { S.ln([[0.3 + k * 0.15, 0.24 + r * 0.46, 19.4], [0.3 + k * 0.15, 0.48 + r * 0.46, 19.4]], 'rgba(250,250,245,0.7)', 0.4); if (c.mid && (k * 5 + r) % 3) { const z = 19.2; S.b(0.33 + k * 0.15, 0.27 + r * 0.46, 0.42 + k * 0.15, 0.45 + r * 0.46, z, 2, [[0, 0, 92], [215, 50, 44], [4, 60, 46], [0, 0, 24]][(k + r) % 4]); } } c.solar(1.8, 0.24, 2.7, 1.06, 19.2);
    c.shop(0.3, 0.2, 2.3, 1.204, 0.5, 9); S.b(0.9, 1.2, 1.7, 1.32, 0, 24, bl); c.shop(1.0, 1.2, 1.6, 1.324, 0.5, 9, { only: 0 }); c.sign(0.96, 1.64, 1.325, 13, 8.6, 'MART', { bg: '#1d5fbf' }); c.docks(2.36, 2.8, 1.205, 1, 8); c.parking(0.2, 1.42, 18, 4, 0.72); c.edge([1, 1.5]); c.people([[1.2, 1.38], [1.4, 1.39], [0.8, 1.38], [1.8, 1.36]]);
  },
  convention(c, out) {
    const { S } = c; c.lot(PAVE); c.glass(0.16, 0.2, 2.8, 2.24, 0, 20, { t: TEAL, fl: 10, bay: 0.16, cap: WHITE, top: false });
    for (let k = 0; k < 3; k++) c.vault(0.1, 0.16 + k * 0.7, 2.86, 0.86 + k * 0.7, 20, 13, [196, 8, 86], { n: c.mid ? 12 : 8 }); c.sign(0.6, 2.3, 2.25, 9, 9, 'EXPO', { bg: '#1f6f78' }); c.door(1.45, 2.245, 0.3, 8, WHITE);
    for (let k = 0; k < 6; k++) { const x = 0.4 + k * 0.4, [a, b] = c.P(x, 2.62); c.strokes('#e4e8ee', 0.8, (m) => m([a, b], [a, b - 20])); c.poly([[a, b - 20], [a + 5, b - 18.6], [a + 5, b - 10], [a, b - 11]], hsl([190, 30, 350, 140, 260, 210][k], 58, 52)); } c.S.basin(2.3, 2.62, 0, 9, 1.8); c.edge([1, 1.9]); c.people([[0.9, 2.5], [1.2, 2.6], [1.4, 2.45], [1.6, 2.7], [1.8, 2.5], [2.0, 2.4], [0.6, 2.7]]);
  },
  techpark(c, out) {
    const { S } = c; c.lot(PAVE); S.rect(0.2, 1.2, 2.8, 1.72, GRASS); c.glass(0.2, 0.2, 1.02, 1.0, 0, 66, { t: TEAL, fin: 2, cap: WHITE }); c.plant(0.4, 0.4, 0.8, 0.7, 64.2); c.glass(1.02, 0.42, 1.34, 0.66, 26, 7, { t: SKY, cap: WHITE });
    c.glass(1.34, 0.2, 2.72, 0.9, 0, 44, { t: BLUE, cap: WHITE, fl: 7 }); c.solar(1.44, 0.3, 2.6, 0.8, 42.2); for (const [x, y] of [[0.4, 1.36], [0.9, 1.5], [1.5, 1.36], [2.1, 1.5], [2.6, 1.36]]) c.tree(x, y, 0.7, 0); S.pond(1.35, 1.52, 0.3, 0.12, hsl(200, 52, 52));
    c.glass(0.24, 1.8, 1.3, 2.62, 0, 32, { t: SKY, cap: WHITE, spc: [210, 8, 88] }); c.garden(0.34, 1.9, 1.2, 2.5, 30.4, 5); c.glass(1.6, 1.8, 2.72, 2.62, 0, 48, { t: TEAL, fin: 2, cap: WHITE }); c.chillers(1.72, 1.92, 2.6, 2.5, 46.2); c.door(0.77, 2.62, 0.14, 7, WHITE); c.door(2.16, 2.62, 0.14, 7, WHITE); c.edge([1.25, 1.65]); c.people([[1.4, 2.0], [1.45, 2.4], [1.5, 2.7], [0.7, 2.8], [2.2, 2.8]]);
  },
  dc: hall('DATA', { bg: '#2a3b57' }, { col: [215, 8, 44], led: '#4fc3f7' }),
  hyperdc: hall('DATA CENTER', { bg: '#1e3a66' }, { col: [215, 8, 46], led: '#4fc3f7', H: 26, stacks: 1, two: true }),
  factory(c, out) {
    const { S } = c, br = [14, 34, 44]; c.lot(hsl(30, 5, 54)); c.stack(0.4, 0.4, 0, 68, 6.4, [12, 34, 42], 2); out.emit.push([0.4, 0.4, 70]); for (let k = 0; k < 3; k++) S.b(1.1, 0.14 + k * 0.16, 1.5, 0.27 + k * 0.16, 0, 6, [[8, 55, 46], [212, 50, 44], [40, 60, 50]][k]); S.b(1.1, 0.2, 1.5, 0.33, 6, 6, [150, 30, 38]); c.tank(1.74, 0.36, 7, 15, STEEL);
    c.wall(0.14, 0.76, 1.84, 1.62, 0, 19, br, { win: 'tall', fl: 15, bay: 0.2, z0: 3 }); c.saw(0.14, 0.76, 1.84, 1.62, 19, 9, 4, [212, 8, 56]); c.docks(1.1, 1.8, 1.625, 2, 8); c.door(0.4, 1.622, 0.1, 6, STEEL); c.truck(1.2, 1.66, [44, 60, 54]); c.truck(0.5, 1.76, [210, 8, 88]); if (c.mid) c.pipe([[1.74, 0.5, 8], [1.74, 0.76, 8]], [44, 60, 56]); c.people([[0.4, 1.76], [1.0, 1.76]]);
  },
  // ── 삼성 ──
  svc: store('SAMSUNG', SAMSUNG, { H: 16 }),
  plaza_s: store('SAMSUNG', SAMSUNG, { H: 16, upper: 9, t: [215, 44, 50] }),
  sstore(c, out) {
    const { S } = c; c.lot(PAVE); c.tree(0.12, 0.6, 0.5, 0); c.glass(0.18, 0.18, 1.72, 1.6, 0, 15, { t: [205, 24, 66], fl: 15, bay: 0.18, cap: WHITE, sp: 0.04 }); c.shop(0.18, 0.18, 1.72, 1.604, 0.5, 13, { tone: [205, 30, 86], bay: 0.22 });
    c.wall(0.12, 0.12, 1.8, 1.68, 15, 4, WHITE, { win: 'none' }); c.glass(0.3, 0.24, 1.72, 1.5, 19, 15, { t: [210, 30, 56], fin: 1, cap: WHITE }); c.garden(0.4, 1.2, 1.3, 1.42, 32.4, 4); c.plant(0.5, 0.4, 1.2, 0.75, 32.2); c.screen(0.44, 1.0, 1.505, 21, 10, 215); c.sign(1.06, 1.68, 1.505, 23, 7.6, 'SAMSUNG', SAMSUNG);
    c.door(0.95, 1.61, 0.16, 9, WHITE); c.edge([0.6, 1.35]); c.people([[0.7, 1.84], [0.9, 1.8], [1.1, 1.86], [1.3, 1.8]]);
  },
  phone(c, out) { works('SAMSUNG', SAMSUNG, { H: 27, band: [215, 60, 44], roof: 'clean', sh: 0 })(c, out); const { S } = c; c.S.b(2.3, 1.38, 2.62, 1.44, 25, 26, [220, 10, 14]); c.screen(2.325, 2.595, 1.445, 27, 22, 200); },
  appliance: works('SAMSUNG', SAMSUNG, { band: [212, 50, 48], roof: 'saw', stacks: [[2.6, 50]] }),
  sdi: works('SAMSUNG SDI', SAMSUNG, { band: [150, 40, 44], roof: 'solar', stacks: [[2.6, 56]], tanks: 3, H: 24 }),
  display: works('SAMSUNG DISPLAY', SAMSUNG, { band: [205, 60, 52], roof: 'clean', H: 30 }),
  selec: works('SAMSUNG', SAMSUNG, { band: [262, 34, 50], roof: 'sky', stacks: [[2.6, 48]], tanks: 2 }),
  semi(c, out) {
    const { S } = c, bl = [230, 66, 38]; c.lot(COOL); c.tank(0.34, 0.36, 10, 22, WHITE); c.tank(0.82, 0.36, 10, 22, WHITE); c.tank(1.26, 0.34, 7, 28, [205, 20, 84]); c.column(1.6, 0.34, 3.4, 40); c.column(1.8, 0.34, 2.6, 34); c.stack(2.5, 0.4, 0, 72, 6); out.emit.push([2.5, 0.4, 74]); c.rack(0.3, 2.3, 0.6, 12, 3);
    c.wall(0.14, 0.84, 2.84, 2.36, 0, 32, WHITE, { win: 'ribbon', fl: 26, z0: 22, bay: 0.16, band: bl, bandZ: 0.52 });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) c.plant(0.26 + k * 0.42, 0.94 + r * 0.44, 0.56 + k * 0.42, 1.22 + r * 0.44, 30.2, 6, WHITE); for (const y of [1.3, 1.74]) c.pipe([[0.24, y, 34], [2.72, y, 34]], [205, 30, 74], 2);
    c.glass(0.3, 2.36, 1.2, 2.52, 0, 25, { t: [212, 42, 46], cap: WHITE, fin: 2 }); c.door(0.75, 2.52, 0.14, 7, WHITE); c.sign(1.36, 2.6, 2.366, 19, 10.6, 'SAMSUNG', SAMSUNG); c.docks(1.4, 2.7, 2.364, 4, 9); c.truck(1.5, 2.44, WHITE, false); c.truck(2.2, 2.44, [212, 50, 44], false); c.edge([0.5, 1.0]); c.people([[0.7, 2.72], [0.85, 2.76], [1.2, 2.7]]);
  },
  bio(c, out) {
    const { S } = c; c.lot(COOL); for (let k = 0; k < 4; k++) c.tank(0.4 + k * 0.5, 0.34, 8.4, 26, [180, 10, 84]); c.rack(0.3, 2.6, 0.58, 14, 4); c.wall(0.14, 0.76, 1.7, 1.56, 0, 27, WHITE, { win: 'ribbon', fl: 8.4, bay: 0.13, band: [170, 46, 44], bandZ: 0.93 }); c.chillers(0.26, 0.88, 1.6, 1.46, 25.2);
    c.glass(1.7, 0.76, 2.84, 1.56, 0, 34, { t: [180, 32, 48], cap: WHITE, fin: 2 }); c.garden(1.8, 1.2, 2.74, 1.46, 32.4, 4); c.plant(1.9, 0.86, 2.6, 1.1, 32.2); c.sign(0.24, 1.6, 1.565, 13, 8, 'SAMSUNG BIO', SAMSUNG); c.door(2.2, 1.565, 0.16, 7, WHITE); c.parking(0.2, 1.62, 9, 3); c.tree(2.6, 1.78, 0.6, 0); c.tree(1.7, 1.8, 0.6, 0); c.edge([1.9, 2.4]); c.people([[2.1, 1.74], [2.3, 1.76]]);
  },
  slife(c, out) {
    c.lot(PAVE); c.tree(1.6, 0.4, 0.8, 0); c.tree(1.76, 0.75, 0.6, 0); c.glass(0.2, 0.2, 1.3, 0.92, 0, 104, { t: [212, 34, 46], fin: 1, bay: 0.14, cap: WHITE }); c.plant(0.4, 0.34, 1.1, 0.7, 102.2, 6, WHITE); c.glass(0.42, 0.96, 1.72, 1.6, 0, 84, { t: [206, 32, 52], fin: 1, bay: 0.14, cap: WHITE }); c.garden(0.52, 1.3, 1.62, 1.5, 82.4, 4); c.plant(0.6, 1.04, 1.5, 1.22, 82.2, 4, WHITE);
    c.sign(0.6, 1.55, 1.607, 73, 7.4, 'SAMSUNG', SAMSUNG); c.S.b(0.5, 1.6, 1.64, 1.74, 8, 1.4, WHITE); c.door(1.07, 1.606, 0.18, 7.6, WHITE); c.edge([0.7, 1.45]); c.people([[0.9, 1.84], [1.1, 1.82], [1.4, 1.84], [0.3, 1.5]]); out.beacon = [0.75, 0.55, 111];
  },
  smul(c, out) {
    c.lot(PAVE); c.tree(0.14, 0.9, 0.6, 0); c.glass(0.2, 0.2, 1.78, 1.68, 0, 12, { t: TEAL, fl: 12, bay: 0.16, cap: WHITE }); c.glass(0.36, 0.34, 1.56, 1.48, 12, 86, { t: [200, 34, 54], cap: WHITE, fin: 3, bay: 0.11, top: false }); c.wedge(0.36, 0.34, 1.56, 1.48, 98, 28, [200, 34, 56], 4);
    c.sign(0.5, 1.4, 1.487, 86, 7.4, 'SAMSUNG', SAMSUNG); c.door(1.0, 1.684, 0.18, 8, WHITE); c.S.basin(0.34, 1.83, 0, 5, 1.4); c.edge([0.6, 1.4]); c.people([[0.8, 1.84], [1.1, 1.86], [1.3, 1.82]]); out.beacon = [0.4, 0.9, 127];
  },
  sshosp(c, out) {
    const { S } = c; c.lot(PAVE); const X = c.w, Y = c.h, rx = X - 0.18; c.wall(0.16, 0.16, rx, Y - 0.34, 0, 14, WHITE, { win: 'ribbon', fl: 6.5, bay: 0.16 }); c.wall(0.24, 0.22, X * 0.56, Y * 0.72, 14, 48, WHITE, { win: 'ribbon', fl: 7, bay: 0.14 }); c.glass(X * 0.56, 0.3, X * 0.68, Y * 0.62, 14, 54, { t: [205, 40, 52], cap: WHITE }); c.wall(X * 0.68, 0.26, rx - 0.06, Y * 0.66, 14, 36, WHITE, { win: 'ribbon', fl: 7, bay: 0.14 });
    c.helipad(X * 0.4, Y * 0.46, 61, 12); c.plant(X * 0.72, 0.36, rx - 0.14, Y * 0.5, 48.2, 5); c.garden(0.26, Y * 0.76, X * 0.6, Y - 0.42, 12.4, 5); c.sign(0.36, X * 0.52, Y * 0.72 + 0.006, 50, 8, 'SAMSUNG', SAMSUNG);
    const a = X * 0.8, y = Y * 0.66 + 0.006; S.wall([[a - 0.02, y, 32], [a + 0.05, y, 32], [a + 0.05, y, 44], [a - 0.02, y, 44]], '#e53935'); S.wall([[a - 0.075, y, 36.2], [a + 0.105, y, 36.2], [a + 0.105, y, 40], [a - 0.075, y, 40]], '#e53935');
    S.b(X * 0.4, Y - 0.34, X * 0.66, Y - 0.16, 8, 1.4, [4, 66, 48]); c.door(X * 0.53, Y - 0.334, 0.15, 7, WHITE); c.car(X * 0.46, Y - 0.22, true, 0, [0, 0, 96]); c.edge([X * 0.36, X * 0.74]); c.people([[X * 0.35, Y - 0.2], [X * 0.75, Y - 0.2]]); out.beacon = [X * 0.4, Y * 0.46, 63];
  },
  rnd(c, out) {
    const { S } = c; c.lot(PAVE); S.rect(0.2, 1.24, 2.8, 1.8, GRASS); c.glass(0.18, 0.18, 1.3, 1.1, 0, 56, { t: [212, 38, 46], cap: WHITE, fin: 2 }); c.helipad(0.74, 0.64, 55, 11); c.glass(1.3, 0.4, 1.66, 0.7, 20, 8, { t: SKY, cap: WHITE }); c.wall(1.66, 0.18, 2.8, 1.1, 0, 42, WHITE, { win: 'ribbon', fl: 7.4, bay: 0.13 }); c.chillers(1.78, 0.3, 2.7, 1.0, 40.2);
    for (const [x, y] of [[0.4, 1.4], [0.95, 1.6], [2.0, 1.4], [2.5, 1.62]]) c.tree(x, y, 0.75, 0); S.basin(1.5, 1.5, 0, 11, 2); c.wall(0.18, 1.9, 1.86, 2.56, 0, 27, WHITE, { win: 'ribbon', fl: 8, bay: 0.13, band: [230, 60, 42], bandZ: 0.92 }); c.solar(0.3, 2.0, 1.76, 2.46, 25.2); c.drum(2.38, 2.2, 0, 21, 32, { t: [212, 40, 50], cap: WHITE }); c.sign(0.6, 1.6, 2.566, 15, 9, 'SAMSUNG', SAMSUNG); c.door(1.0, 2.565, 0.16, 7, WHITE); c.edge([0.75, 1.3]); c.people([[0.9, 2.74], [1.2, 2.76], [1.9, 2.7], [1.4, 1.8]]); out.beacon = [0.74, 0.64, 57];
  },
  hq(c, out) {
    c.lot(PAVE); c.glass(0.1, 0.1, 1.86, 1.76, 0, 13, { t: [208, 26, 56], fl: 13, bay: 0.16, cap: WHITE, floor: [100, 22, 46] }); const t = [212, 40, 44]; c.glass(0.18, 0.18, 0.9, 0.88, 13, 140, { t, fin: 2, cap: WHITE, bay: 0.09 }); c.plant(0.3, 0.3, 0.78, 0.54, 151.2, 6, WHITE); c.mast(0.4, 0.72, 151, 22); c.sign(0.24, 0.84, 0.886, 140, 7, 'SAMSUNG', {});
    c.glass(1.14, 0.2, 1.74, 0.74, 13, 48, { t: SKY, cap: WHITE, fin: 2 }); c.garden(1.2, 0.28, 1.68, 0.66, 59.4, 3); c.garden(0.2, 1.1, 0.96, 1.66, 11.6, 5); c.glass(1.04, 1.0, 1.76, 1.68, 13, 100, { t: [208, 38, 48], fin: 2, cap: WHITE, bay: 0.09 }); c.helipad(1.4, 1.34, 112, 11);
    c.sign(0.24, 0.92, 1.766, 3, 7.6, 'SAMSUNG', SAMSUNG); c.door(1.26, 1.766, 0.18, 8, WHITE); c.edge([1.0, 1.56]); c.people([[1.1, 1.88], [1.3, 1.87], [1.5, 1.86], [0.7, 1.86]]); out.beacon = [0.4, 0.72, 174];
  },
  // ── NVIDIA: 검은 외장 + 초록 빛 ──
  nvlounge: store('NVIDIA', NV, { col: [90, 5, 18], tone: [88, 60, 50] }),
  nvlab(c, out) { c.lot(COOL); c.tree(0.13, 0.7, 0.6, 0); c.glass(0.18, 0.18, 1.7, 1.6, 0, 26, { t: SMOKE, cap: [90, 6, 24], fin: 2 }); c.led(0.18, 0.18, 1.7, 1.6, 25, '#8fdc1a'); c.glass(0.18, 0.18, 1.3, 1.16, 26, 24, { t: SMOKE, cap: [90, 6, 24], fin: 2 }); c.led(0.18, 0.18, 1.3, 1.16, 49, '#8fdc1a'); c.garden(0.3, 1.26, 1.2, 1.5, 24.4, 4); c.chillers(0.3, 0.3, 1.2, 1.06, 48.2, [90, 6, 60]); c.solar(1.38, 0.28, 1.62, 1.4, 24.2); c.sign(0.7, 1.62, 1.607, 14, 8, 'NVIDIA', NV); c.door(0.46, 1.605, 0.12, 7, [84, 80, 40]); c.edge([0.25, 0.7]); c.people([[0.5, 1.8], [0.65, 1.84], [1.2, 1.82]]); },
  nvhq(c, out) { c.lot(COOL); nvShell(c, 0.14, 0.14, 2.82, 1.56, 26); c.sign(1.3, 2.6, 1.566, 13, 9, 'NVIDIA', NV); c.door(0.7, 1.565, 0.2, 8, [84, 80, 40]); c.parking(1.2, 1.63, 9, 3, 0.7); c.tree(0.2, 1.8, 0.6, 0); c.edge([0.45, 0.95]); c.people([[0.6, 1.78], [0.8, 1.76], [0.95, 1.8]]); },
  nvcampus(c, out) { c.lot(COOL); c.S.rect(0.1, 2.2, 3.9, 2.9, GRASS); nvShell(c, 0.14, 0.14, 3.84, 1.96, 30); c.sign(2.0, 3.5, 1.966, 14, 11, 'NVIDIA', NV); c.door(0.9, 1.965, 0.26, 9, [84, 80, 40]); c.S.rect(0.72, 2.0, 1.08, 2.94, PAVE); c.S.pond(1.8, 2.5, 0.42, 0.2, hsl(200, 50, 48)); for (const [x, y] of [[0.3, 2.4], [0.5, 2.7], [1.3, 2.3], [2.5, 2.35], [2.8, 2.65], [3.3, 2.4], [3.7, 2.7]]) c.tree(x, y, 0.8, 0); c.edge([0.65, 1.15]); c.people([[0.8, 2.3], [0.95, 2.5], [0.85, 2.7], [1.0, 2.8]]); },
  nvrobot(c, out) { const { S } = c; c.lot(COOL); c.glass(0.14, 0.14, 1.9, 1.5, 0, 24, { t: SMOKE, cap: [90, 6, 24], fin: 3 }); c.led(0.14, 0.14, 1.9, 1.5, 22.8, '#8fdc1a'); c.solar(0.26, 0.26, 1.78, 1.36, 22.2); c.drum(2.4, 0.9, 0, 21, 22, { t: [90, 10, 30], cap: [90, 6, 30] }); S.dome(2.4, 0.9, 22, 20, 15, [90, 14, 46], 12); c.sign(0.6, 1.8, 1.507, 12, 8.4, 'NVIDIA', NV); c.door(0.36, 1.505, 0.12, 7, [84, 80, 40]); S.rect(1.3, 1.6, 2.7, 1.86, ASPH); for (let k = 0; k < 4; k++) robot(c, 1.45 + k * 0.32, 1.72, k & 1 ? [84, 80, 42] : [0, 0, 86]); c.edge([0.2, 1.2]); c.people([[0.5, 1.7], [0.9, 1.74]]); },
  nvsuper: hall('NVIDIA', NV, { col: [90, 6, 20], led: '#8fdc1a', H: 26, acc: [84, 70, 40], stacks: 2, two: true }),
  // ── Google: 밝은 외장 + 여러 색 ──
  gstore: store('Google', { bg: '#ffffff', fg: '#4285f4' }, { tone: [44, 60, 86] }),
  gstartup(c, out) { c.lot(PAVE); c.wall(0.16, 0.16, 0.98, 1.6, 0, 34, [44, 72, 62], { win: 'punch', fl: 8, bay: 0.18 }); c.solar(0.26, 0.26, 0.88, 1.2, 32.2); c.wall(1.0, 0.16, 1.74, 0.86, 0, 27, [6, 58, 56], { win: 'punch', fl: 8, bay: 0.18 }); c.garden(1.08, 0.26, 1.66, 0.78, 25.4, 3); c.glass(1.0, 0.88, 1.74, 1.6, 0, 20, { t: SKY, cap: [216, 70, 56], fin: 2 }); c.garden(1.08, 0.98, 1.66, 1.5, 18.4, 3); c.sign(1.06, 1.7, 1.606, 11.4, 6.6, 'Google', { bg: '#ffffff', fg: '#4285f4' }); c.door(1.36, 1.605, 0.12, 7, [136, 50, 42]); c.edge([1.1, 1.65]); c.people([[1.2, 1.8], [1.5, 1.82], [0.6, 1.78], [0.75, 1.8]]); },
  gdc: hall('Google', { bg: '#ffffff', fg: '#4285f4' }, { col: [210, 6, 82], led: '#4285f4', acc: [6, 60, 54], stacks: 1 }),
  gcampus(c, out) { // 태양광 비늘 지붕이 겹친 캠퍼스
    c.lot(PAVE); c.glass(0.16, 0.2, 2.76, 2.2, 0, 13, { t: SKY, fl: 13, bay: 0.16, cap: WHITE, top: false }); for (let k = 0; k < 3; k++) c.vault(0.1 + k * 0.04, 0.14 + k * 0.7, 2.84, 0.92 + k * 0.7, 13, 17, [216, 22, 58], { cell: true, n: c.mid ? 12 : 8 }); c.sign(0.7, 1.9, 2.25, 3.4, 8, 'Google', { bg: '#ffffff', fg: '#4285f4' }); c.door(2.3, 2.21, 0.18, 8, [44, 80, 56]);
    c.S.rect(0.1, 2.42, 2.0, 2.86, GRASS); [[6, 60, 54], [44, 80, 56], [136, 46, 42], [216, 70, 56]].forEach((q, k) => c.S.b(0.4 + k * 0.24, 2.6, 0.52 + k * 0.24, 2.68, 0, 1.6, q)); for (const [x, y] of [[0.24, 2.6], [1.5, 2.56], [1.85, 2.72]]) c.tree(x, y, 0.7, 0); c.edge([2.05, 2.55]); c.people([[2.2, 2.5], [2.4, 2.6], [2.3, 2.75], [0.6, 2.78], [1.1, 2.76]]); },
  deepmind(c, out) { c.lot(PAVE); c.tree(0.14, 0.4, 0.6, 0); c.wall(0.18, 0.18, 1.74, 1.62, 0, 13, WHITE, { win: 'tall', fl: 10, bay: 0.16 }); c.drum(0.92, 0.86, 11.4, 34, 62, { t: [218, 44, 44], cap: WHITE, n: 26 }); c.drum(0.92, 0.86, 73, 22, 12, { t: [218, 40, 52], cap: WHITE, n: 18, fl: 6 }); c.mast(0.92, 0.86, 85, 24); c.sign(0.34, 1.4, 1.626, 13, 7.4, 'DeepMind', { bg: '#1a73e8' }); c.door(1.0, 1.625, 0.16, 7, WHITE); c.edge([0.65, 1.35]); c.people([[0.8, 1.82], [1.1, 1.84], [1.4, 1.8]]); out.beacon = [0.92, 0.86, 111]; },
  waymo(c, out) { const { S } = c, aw = [0, 0, 95]; c.lot(ASPH); c.wall(0.12, 0.12, 1.5, 1.0, 0, 17, WHITE, { win: 'none', band: [174, 100, 34], bandZ: 0.8 }); c.shop(0.16, 0.2, 1.5, 1.004, 0.5, 9); c.solar(0.22, 0.22, 1.4, 0.9, 15.2); c.sign(0.3, 1.36, 1.01, 10, 6.4, 'WAYMO', { bg: '#00a896' }); // 앞마당은 충전 차양 아래 자율주행차
    for (const [x0, n] of [[1.7, 8]]) { c.parking(x0, 0.2, n, 3, 1, aw); c.parking(x0, 0.7, n, 5, 1, aw); } for (const x of [1.72, 2.8]) S.ln([[x, 0.6, 0], [x, 0.6, 12]], '#c8d0d6', 1.4); c.shadow([1.66, 0.4, 2.86, 0.8, 13]); S.b(1.66, 0.4, 2.86, 0.8, 11.6, 1.4, [174, 60, 38]); c.solar(1.72, 0.42, 2.82, 0.8, 13); c.parking(0.2, 1.3, 18, 7, 0.85, aw); c.parking(0.2, 1.62, 18, 9, 0.8, aw); if (c.mid) { S.lampPost(0.1, 1.6, 14); S.lampPost(2.9, 1.6, 14); } c.people([[0.7, 1.14], [1.1, 1.16]]); },
  gquantum(c, out) { const { S } = c; c.lot(PAVE); c.wall(0.16, 0.16, 2.8, 0.96, 0, 34, WHITE, { win: 'ribbon', fl: 8, bay: 0.13 }); c.chillers(0.3, 0.28, 2.6, 0.84, 32.2); c.glass(0.16, 0.98, 1.24, 2.3, 0, 24, { t: SKY, cap: WHITE, fin: 2 }); c.solar(0.28, 1.1, 1.12, 2.16, 22.2); S.rect(1.3, 1.02, 2.84, 2.84, GRASS); c.drum(2.06, 1.74, 0, 28, 16, { t: [216, 40, 50], cap: WHITE, n: 24, fl: 8 }); S.dome(2.06, 1.74, 16, 26, 21, [210, 14, 80], 14); c.shadow([1.7, 1.4, 2.4, 2.1, 34]); // 희석 냉동기를 닮은 금빛 조형물
    for (let k = 0; k < 5; k++) { const [a, b] = c.P(0.7, 2.66, 14 - k * 2.6), r = 5.6 - k; c.ell(a, b + 0.8, r, r / 2, '#7d5a16'); c.ell(a, b, r, r / 2, '#e6b84a'); } S.ln([[0.7, 2.66, 0], [0.7, 2.66, 14]], '#c79a35', 0.8); c.sign(0.22, 1.2, 2.306, 13, 7, 'Google Quantum AI', { bg: '#ffffff', fg: '#4285f4' }); c.door(0.95, 2.305, 0.12, 7, [44, 70, 54]); for (const [x, y] of [[1.4, 2.6], [2.7, 2.3], [2.4, 2.7]]) c.tree(x, y, 0.7, 0); c.edge([0.75, 1.15]); c.people([[0.95, 2.5], [1.1, 2.6], [0.5, 2.6]]); },
  // ── Microsoft ──
  msstore: store('Microsoft', MS, { upper: 6, t: [205, 40, 56] }),
  msoffice(c, out) { c.lot(PAVE); c.tree(0.13, 0.6, 0.6, 0); const t = [204, 36, 54]; c.glass(0.2, 0.2, 1.72, 1.62, 0, 26, { t, cap: WHITE }); c.garden(1.34, 0.3, 1.64, 1.5, 24.4, 3); c.garden(0.3, 1.42, 1.3, 1.54, 24.4, 3); c.glass(0.2, 0.2, 1.3, 1.38, 26, 26, { t: [208, 40, 48], cap: WHITE, fin: 2 }); c.glass(0.32, 0.26, 1.48, 1.2, 52, 24, { t, cap: WHITE }); c.solar(0.42, 0.36, 1.0, 1.1, 74.2); c.plant(1.1, 0.4, 1.38, 1.0, 74.2); c.sign(0.72, 1.62, 1.627, 13, 7, 'Microsoft', MS); c.door(0.46, 1.625, 0.13, 7, WHITE); c.edge([0.25, 0.75]); c.people([[0.5, 1.82], [0.7, 1.84], [1.2, 1.82]]); out.beacon = [1.2, 0.7, 81]; },
  xbox(c, out) { const gr = [112, 62, 32]; c.lot(COOL); c.wall(0.16, 0.16, 1.74, 1.1, 0, 36, [110, 8, 20], { win: 'ribbon', fl: 9, bay: 0.15 }); c.chillers(0.3, 0.3, 1.0, 0.96, 34.2); c.solar(1.1, 0.3, 1.64, 0.96, 34.2); c.led(0.16, 0.16, 1.74, 1.1, 35, '#5be04a'); c.wall(0.16, 1.12, 1.74, 1.6, 0, 19, gr, { win: 'none' }); c.shop(0.9, 1.12, 1.74, 1.604, 0.5, 10, { tone: [112, 70, 56] }); c.screen(0.24, 0.84, 1.608, 4, 11, 100); c.led(0.16, 1.12, 1.74, 1.6, 18, '#7dff6a'); c.garden(0.26, 1.2, 1.2, 1.5, 17.4, 4); c.sign(0.94, 1.68, 1.61, 11.6, 5.6, 'XBOX', { bg: '#107c10' }); c.door(1.3, 1.608, 0.12, 7, gr); c.edge([1.0, 1.6]); c.people([[1.2, 1.78], [1.4, 1.82], [0.5, 1.8], [0.62, 1.78]]); },
  azure: hall('AZURE', { bg: '#0078d4' }, { col: [208, 26, 40], led: '#39b6ff', acc: [206, 80, 44], stacks: 1 }),
  azureai: hall('AZURE AI', { bg: '#0078d4' }, { col: [210, 30, 28], led: '#39d6ff', H: 27, acc: [206, 80, 44], stacks: 2, two: true }),
  msresearch(c, out) { const { S } = c; c.lot(PAVE); c.wall(0.14, 0.14, 1.9, 0.86, 0, 38, WHITE, { win: 'ribbon', fl: 8, bay: 0.13 }); c.solar(0.26, 0.24, 1.78, 0.76, 36.2); c.glass(0.14, 0.88, 1.9, 1.5, 0, 24, { t: SKY, cap: WHITE, fin: 2 }); c.garden(0.26, 1.0, 1.78, 1.38, 22.4, 6); c.drum(2.4, 0.86, 0, 21, 20, { t: [204, 40, 52], cap: WHITE }); S.dome(2.4, 0.86, 20, 19, 15, [205, 26, 66], 12); c.sign(0.6, 1.84, 1.506, 12.4, 7, 'Microsoft Research', MS); c.door(0.36, 1.505, 0.12, 7, WHITE); c.tree(2.3, 1.6, 0.7, 0); c.tree(2.7, 1.45, 0.7, 0); c.parking(0.8, 1.6, 8, 3); c.edge([0.2, 0.7]); c.people([[0.4, 1.7], [0.6, 1.74], [2.1, 1.7]]); },
  mscampus(c, out) { const { S } = c, t = [204, 36, 52]; c.lot(PAVE); S.rect(0.16, 1.2, 2.84, 1.8, GRASS); c.glass(0.18, 0.18, 1.36, 1.08, 0, 50, { t, cap: WHITE, fin: 2 }); c.solar(0.3, 0.3, 1.24, 0.96, 48.2); c.glass(1.36, 0.46, 1.66, 0.74, 18, 8, { t: SKY, cap: WHITE }); c.glass(1.66, 0.18, 2.8, 1.08, 0, 40, { t: [208, 40, 46], cap: WHITE, spc: [210, 8, 86] }); c.chillers(1.8, 0.3, 2.68, 0.96, 38.2); for (const [x, y] of [[0.35, 1.36], [0.8, 1.56], [1.3, 1.36], [2.2, 1.4], [2.65, 1.6]]) c.tree(x, y, 0.75, 0); S.pond(1.78, 1.52, 0.26, 0.13, hsl(200, 52, 52)); c.wall(0.18, 1.9, 1.5, 2.56, 0, 24, WHITE, { win: 'ribbon', fl: 8, bay: 0.13 }); c.garden(0.3, 2.0, 1.38, 2.44, 22.4, 6); c.glass(1.7, 1.9, 2.8, 2.56, 0, 32, { t, cap: WHITE, fin: 2 }); c.plant(1.9, 2.0, 2.6, 2.3, 30.2); c.sign(0.3, 1.4, 2.566, 14, 8, 'Microsoft', MS); c.door(2.24, 2.565, 0.16, 7, WHITE); c.edge([1.3, 2.5]); c.people([[1.6, 2.2], [1.6, 2.6], [2.2, 2.74], [2.4, 2.72], [1.0, 1.8]]); },
  // ── OpenAI: 절제된 흑백·콘크리트 ──
  oaioffice(c, out) { c.lot(PAVE); c.tree(0.13, 0.4, 0.6, 0); c.wall(0.18, 0.18, 1.7, 1.6, 0, 12, [34, 8, 84], { win: 'none' }); c.shop(0.18, 0.18, 1.7, 1.604, 0.5, 10, { tone: [36, 40, 82], bay: 0.24 }); c.wall(0.18, 0.18, 1.7, 1.6, 12, 26, [34, 8, 88], { win: 'tall', fl: 8.6, bay: 0.15, z0: 0.6 }); c.garden(0.3, 1.0, 1.58, 1.48, 36.4, 6); c.plant(0.4, 0.32, 1.3, 0.76, 36.2, 5, [34, 8, 80]); c.sign(0.4, 1.5, 1.61, 8.6, 5.6, 'OpenAI', { bg: '#111111' }); c.door(0.94, 1.608, 0.13, 7, DARK); c.edge([0.6, 1.3]); c.people([[0.8, 1.8], [1.1, 1.83], [1.4, 1.8]]); },
  oailab(c, out) { const t = [215, 10, 26], cap = [0, 0, 34]; c.lot(PAVE); c.tree(0.13, 0.9, 0.6, 0); c.glass(0.22, 0.22, 1.68, 1.58, 0, 34, { t, cap, fin: 1, bay: 0.1 }); c.garden(0.3, 0.3, 1.6, 1.5, 32.4, 6); c.shadow([0.4, 0.4, 1.4, 1.3, 40]); c.glass(0.42, 0.42, 1.4, 1.32, 32.6, 6, { t: [36, 50, 62], cap, fl: 6 }); c.glass(0.26, 0.26, 1.56, 1.48, 39, 30, { t, cap, fin: 1, bay: 0.1 }); c.plant(0.5, 0.4, 1.2, 0.8, 67.2, 5, cap); c.mast(0.9, 1.1, 67, 26); c.sign(0.5, 1.4, 1.487, 57, 7.6, 'OpenAI', { bg: '#f5f5f5', fg: '#111' }); c.door(0.95, 1.585, 0.16, 7, WHITE); c.edge([0.6, 1.3]); c.people([[0.8, 1.8], [1.05, 1.83], [1.4, 1.78]]); out.beacon = [0.9, 1.1, 94]; },
  oaidev(c, out) { c.lot(PAVE); c.glass(0.14, 0.14, 2.8, 1.48, 0, 17, { t: [205, 14, 52], fl: 17, bay: 0.16, cap: WHITE, top: false }); c.vault(0.08, 0.08, 2.86, 1.54, 17, 19, [0, 0, 90], { n: c.mid ? 16 : 10 }); c.sign(0.5, 2.0, 1.55, 6, 8, 'OpenAI DevDay', { bg: '#111111' }); c.door(2.3, 1.485, 0.2, 9, DARK); c.screen(0.16, 0.42, 1.486, 3, 11, 260); for (let k = 0; k < 5; k++) c.totem(0.4 + k * 0.4, 1.76, 9, [0, 0, 12]); c.edge([1.9, 2.6]); c.people([[2.1, 1.68], [2.3, 1.7], [2.4, 1.78], [2.0, 1.78], [1.6, 1.68], [1.2, 1.68], [0.8, 1.68]]); },
  oaidesign(c, out) { const co = [34, 8, 80]; c.lot(PAVE); c.tree(0.13, 0.5, 0.6, 0); c.wall(0.18, 0.18, 1.7, 1.6, 0, 20, co, { win: 'none' }); c.shop(0.18, 0.18, 1.7, 1.604, 0.5, 13, { tone: [36, 46, 82], bay: 0.24 }); c.saw(0.18, 0.18, 1.7, 1.6, 20, 9, 4, [34, 8, 80]); c.sign(0.5, 1.4, 1.61, 14, 5, 'OpenAI', { bg: '#111111' }); c.door(0.94, 1.61, 0.14, 8, DARK); c.S.basin(1.62, 1.8, 0, 5, 1.2, [0, 0, 40]); c.edge([0.6, 1.3]); c.people([[0.8, 1.8], [1.1, 1.82], [0.4, 1.76]]); },
  oaidc: hall('OpenAI', { bg: '#f5f5f5', fg: '#111' }, { col: [0, 0, 32], led: '#f2f6fa', H: 25, stacks: 1, two: true, acc: [0, 0, 60] }),
  stargate: hall('STARGATE', { bg: '#111111' }, { col: [0, 0, 26], led: '#ffd58a', H: 30, stacks: 3, two: true, acc: [38, 50, 50] }),
  // ── Tesla: 흰색 + 빨강 ──
  supercharger(c, out) { const { S } = c; c.lot(ASPH); for (let k = 0; k < 5; k++) { const x = 0.12 + k * 0.155; S.ln([[x, 0.36, 0], [x, 0.66, 0]], 'rgba(250,250,245,0.8)', 0.5); S.b(x + 0.05, 0.27, x + 0.1, 0.31, 0, 7, [0, 0, 95]); S.wall([[x + 0.06, 0.312, 2], [x + 0.09, 0.312, 2], [x + 0.09, 0.312, 5.6], [x + 0.06, 0.312, 5.6]], '#cc0000'); if (k !== 3) c.car(x + 0.03, 0.4, false, [0, 3, 1, 0, 2][k]); } for (const x of [0.12, 0.86]) S.ln([[x, 0.42, 0], [x, 0.42, 14]], '#dfe4e8', 1.6); c.shadow([0.06, 0.16, 0.92, 0.64, 15]); S.b(0.06, 0.16, 0.92, 0.64, 13.4, 1.6, WHITE); c.solar(0.1, 0.2, 0.88, 0.62, 15); c.led(0.06, 0.16, 0.92, 0.64, 13.6, '#ff3a30', 0.6); c.sign(0.2, 0.76, 0.648, 13.2, 3.4, 'TESLA', TESLA); c.totem(0.76, 0.86, 13, [0, 70, 42], 'T'); S.b(0.12, 0.8, 0.4, 0.9, 0, 5, WHITE); S.shrub(0.55, 0.88, 0.7); },
  tshow: store('TESLA', TESLA, { col: [0, 0, 96], H: 19, tone: [205, 14, 88], roof: 1, site: (c) => { c.car(0.2, c.h - 0.14, true, 3); c.car(0.56, c.h - 0.14, true, 0); c.car(1.36, c.h - 0.14, true, 2); } }),
  tservice(c, out) { const { S } = c; c.lot(ASPH); c.wall(0.1, 0.1, 0.88, 0.68, 0, 15, [0, 0, 94], { win: 'none', band: [0, 76, 42], bandZ: 0.88 }); c.docks(0.34, 0.86, 0.684, 3, 8); c.shop(0.1, 0.1, 0.34, 0.684, 0.5, 8, { only: 0 }); c.solar(0.18, 0.18, 0.8, 0.6, 13.2); c.sign(0.4, 0.84, 0.69, 9.4, 3.6, 'TESLA', TESLA); c.car(0.42, 0.72, false, 0); c.car(0.68, 0.74, false, 3); c.car(0.12, 0.84, true, 2); c.people([[0.3, 0.8]]); },
  megapack(c, out) { const { S, w, h } = c; c.lot(hsl(36, 8, 66)); for (let y = 0.16, r = 0; y + 0.18 < h - 0.4; y += 0.32, r++) for (let x = 0.14; x + 0.44 < w - 0.5; x += 0.5) { S.shade(x + 0.22, y + 0.1, 16, 7); c.shadow([x, y, x + 0.44, y + 0.18, 10]); S.b(x, y, x + 0.44, y + 0.18, 0.6, 9.4, [0, 0, 95]); for (let k = 0; k < 5; k++) S.wall([[x + 0.02 + k * 0.084, y + 0.182, 1.4], [x + 0.09 + k * 0.084, y + 0.182, 1.4], [x + 0.09 + k * 0.084, y + 0.182, 8.6], [x + 0.02 + k * 0.084, y + 0.182, 8.6]], k === 4 ? '#c9ced3' : '#e2e6ea'); if (c.mid) { S.ln([[x, y + 0.184, 9], [x + 0.44, y + 0.184, 9]], '#cc1a14', 0.6); c.fan(x + 0.12, y + 0.09, 10, 1.7); c.fan(x + 0.3, y + 0.09, 10, 1.7); } } // 변전 설비
    for (let k = 0; k < Math.max(1, Math.floor(h)); k++) { const y = 0.3 + k * 0.7; S.b(w - 0.38, y, w - 0.16, y + 0.26, 0, 9, [210, 7, 62]); for (const d of [0.05, 0.13, 0.21]) S.ln([[w - 0.27, y + d, 9], [w - 0.27, y + d, 14]], '#a5613a', 1.3); } c.pipe([[0.12, h - 0.42, 1], [w - 0.2, h - 0.42, 1]], [0, 60, 46]); S.fence([[w - 0.05, 0.06], [w - 0.05, h - 0.06], [0.06, h - 0.06]], 4.5, '#8b959e'); S.b(0.2, h - 0.3, Math.min(w - 0.3, 1.3), h - 0.26, 1, 8, [0, 0, 94]); c.sign(0.22, Math.min(w - 0.32, 1.28), h - 0.256, 1.8, 6.4, 'MEGAPACK', TESLA); c.people([[Math.min(w - 0.2, 1.5), h - 0.2]]); },
  giga(c, out) { works('TESLA GIGAFACTORY', TESLA, { col: [0, 0, 95], band: [0, 76, 42], H: 27, roof: 'solar', stacks: [[3.6, 48]], tanks: 3 })(c, out); },
  optimus(c, out) { works('TESLA OPTIMUS', TESLA, { col: [0, 0, 30], band: [0, 76, 42], H: 27, roof: 'sky', stacks: [[2.6, 50]], tanks: 2 })(c, out); for (let k = 0; k < 4; k++) robot(c, 1.7 + k * 0.26, 2.82, k & 1 ? [0, 0, 18] : [0, 0, 92]); },
  dojo: hall('TESLA DOJO', TESLA, { col: [0, 0, 22], led: '#ff3a30', H: 25, acc: [0, 74, 42], stacks: 1 }),
  // ── 중공업 ──
  logi(c, out) { const { S } = c, bl = [26, 70, 50]; c.lot(ASPH); c.wall(0.12, 0.12, 1.84, 1.3, 0, 19, [32, 10, 84], { win: 'none', ribs: true, band: bl, bandZ: 0.8 }); c.solar(0.24, 0.24, 1.1, 1.18, 17.2); c.skylights(1.16, 0.24, 1.76, 1.18, 17.2, 2, 3); c.docks(0.3, 1.8, 1.304, 5, 8); c.sign(0.3, 1.2, 1.31, 9.8, 5.4, 'LOGIS', { bg: '#c8791e' }); for (const [x, q] of [[0.36, WHITE], [0.98, bl], [1.56, [210, 50, 44]]]) c.truck(x, 1.34, q, false); S.b(0.12, 1.5, 0.28, 1.86, 0, 6, [212, 50, 42]); c.people([[0.86, 1.6], [1.4, 1.7]]); if (c.mid) S.lampPost(0.9, 1.9, 14); },
  recycle(c, out) { const { S } = c, gr = [136, 40, 40]; c.lot(hsl(30, 5, 56)); c.wall(0.14, 0.14, 1.3, 1.1, 0, 21, [130, 14, 78], { win: 'none', ribs: true, band: gr, bandZ: 0.8 }); c.solar(0.24, 0.24, 1.2, 1.0, 19.2); c.docks(0.7, 1.26, 1.104, 2, 10); c.sign(0.18, 0.7, 1.11, 10, 5.4, 'RECYCLE', { bg: '#2a8a3e' }); const bale = (x, y, hu, s, l) => { for (const z of [0, 5]) for (let k = 0; k < (z ? 2 : 3); k++) S.b(x + k * 0.11 + z * 0.01, y, x + 0.1 + k * 0.11 + z * 0.01, y + 0.16, z, 4.8, [hu, s, l + k * 3]); }; bale(1.44, 0.2, 200, 40, 56); bale(1.44, 0.48, 30, 34, 52); bale(1.44, 0.76, 210, 6, 66); c.conveyor([1.62, 1.5, 3], [1.2, 1.02, 14], [44, 60, 50]); for (const [x, y, hu] of [[1.66, 1.6, 120], [1.4, 1.7, 30]]) { const r = c.K.D * 14, R = rng(x, y); S.shade(x, y, 12); for (let k = 0; k < r; k++) { const t = k / r, [a, b] = c.P(x + (R() - 0.5) * 0.34 * (1 - t), y + (R() - 0.5) * 0.34 * (1 - t), t * 9); c.ell(a, b, 1.1, 0.8, hsl((hu + R() * 160) % 360, 30, 40 + R() * 30)); } } for (let k = 0; k < 4; k++) S.b(0.2 + k * 0.16, 1.7, 0.31 + k * 0.16, 1.82, 0, 5, [[212, 60, 44], [44, 76, 52], [136, 50, 36], [6, 60, 46]][k]); c.truck(0.3, 1.36, gr); c.people([[0.9, 1.6], [1.1, 1.4]]); },
  cement(c, out) { const { S } = c, co = [40, 6, 74]; c.lot(hsl(36, 6, 60)); for (let k = 0; k < 4; k++) c.tank(0.36 + k * 0.4, 0.4, 9.6, 48, co, 'cone'); if (c.mid) c.pipe([[0.3, 0.4, 57], [1.6, 0.4, 57]], STEEL, 2.4); c.stack(2.2, 0.4, 0, 66, 5.6, co); c.stack(2.66, 0.44, 0, 74, 5.6, co); out.emit.push([2.2, 0.4, 68], [2.66, 0.44, 76]);
    for (let k = 0; k < 5; k++) S.b(0.36, 0.98, 0.86, 1.4, k * 13, 1, [210, 6, 60]); for (const [x, y] of [[0.36, 1.4], [0.86, 1.4], [0.86, 0.98]]) S.ln([[x, y, 0], [x, y, 62]], '#66717b', 1.5); for (let k = 0; k < 4; k++) S.lathe && c.K.cyl(c.g, c.P, 0.61, 1.19, 3 + k * 14, 7, 10, [36, 8, 70 - k * 2]); c.shadow([0.36, 0.98, 0.86, 1.4, 62]); // 예열탑
    c.pipe([[0.9, 1.3, 14], [2.5, 1.3, 8]], [16, 26, 48], 9); for (const x of [1.3, 1.8, 2.3]) S.b(x, 1.24, x + 0.08, 1.4, 0, 7, co); c.wall(2.36, 1.0, 2.86, 1.6, 0, 24, co, { win: 'none', ribs: true }); c.plant(2.44, 1.1, 2.78, 1.4, 22.2); c.wall(0.16, 1.7, 1.5, 2.4, 0, 18, [36, 8, 70], { win: 'ribbon', fl: 14, z0: 9 }); c.vault(0.14, 1.68, 1.52, 2.42, 18, 9, [210, 6, 68]); c.conveyor([2.2, 2.3, 4], [2.5, 1.62, 20]); c.truck(1.7, 2.5, [36, 10, 80]); c.truck(0.5, 2.6, [36, 10, 80]); heap(c, 2.3, 2.3, 17, [38, 12, 62]); c.people([[1.4, 2.6], [1.7, 2.3]]); },
  chem(c, out) { const { S } = c; c.lot(hsl(36, 6, 60)); [[90, 24, 74], [44, 40, 72], WHITE].forEach((q, k) => c.tank(0.4 + k * 0.56, 0.42, 12.5, 20, q)); c.stack(2.5, 0.4, 0, 60, 5); out.emit.push([2.5, 0.4, 62]); c.rack(0.2, 2.8, 0.82, 16, 4); for (const [x, y, r, H] of [[0.4, 1.3, 4.4, 52], [0.72, 1.3, 3.4, 40], [1.0, 1.34, 5, 46]]) c.column(x, y, r, H); c.ball(1.6, 1.34, 11, [90, 10, 84]); c.ball(2.2, 1.34, 11, [0, 0, 90]); c.pipe([[0.4, 1.5, 10], [2.7, 1.5, 10]], [90, 40, 52]); c.pipe([[0.4, 1.56, 7], [2.7, 1.56, 7]], [6, 50, 52]); c.wall(0.16, 1.78, 1.6, 2.42, 0, 21, [90, 8, 82], { win: 'ribbon', fl: 8.6, band: [90, 44, 44], bandZ: 0.92 }); c.chillers(0.28, 1.9, 1.5, 2.3, 19.2); c.tank(2.0, 2.0, 9, 14, [90, 30, 66]); c.tank(2.5, 2.0, 9, 14, WHITE); c.parking(0.3, 2.56, 8, 3); c.truck(1.8, 2.5, [210, 6, 82]); c.people([[1.6, 2.6], [1.7, 2.4]]); if (c.mid) S.lampPost(2.8, 2.7, 12); },
  car(c, out) { works('MOTORS', { bg: '#223a5e' }, { col: [212, 8, 84], band: [212, 56, 40], H: 25, roof: 'saw', stacks: [[2.2, 58], [2.7, 66]], tanks: 2 })(c, out); c.parking(0.9, 2.72, 13, 3, 1); },
  shipyard(c, out) { const { S } = c, W = c.w, H = c.h, rd = [8, 60, 46]; c.lot(hsl(210, 5, 58)); c.wall(0.12, 0.12, 1.5, 1.1, 0, 30, [208, 14, 74], { win: 'none', ribs: true, band: rd, bandZ: 0.84 }); c.saw(0.12, 0.12, 1.5, 1.1, 30, 7, 4, [208, 8, 60]); c.docks(0.4, 1.3, 1.104, 1, 20); c.wall(1.7, 0.12, 2.9, 0.7, 0, 18, [208, 12, 80], { win: 'ribbon', fl: 7.6 }); c.skylights(1.8, 0.2, 2.8, 0.62, 16.2, 4, 1); c.stack(3.5, 0.36, 0, 62, 5); out.emit.push([3.5, 0.36, 64]);
    S.rect(0.4, 1.5, W - 0.2, H - 0.44, hsl(205, 46, 40)); S.ln([[0.4, 1.5, 0], [W - 0.2, 1.5, 0]], '#30383f', 1.6); // 도크와 건조 중인 배
    const x0 = 0.7, x1 = W - 0.45, cy = 2.0, d = 0.24, z = 15, B = [[x0, cy + d], [x1 - 0.5, cy + d], [x1, cy]]; for (const [z0, z1, f] of [[0, 6, '#8a2f28'], [6, z, '#2c4a68']]) S.wall([...B.map(([x, y]) => [x, y, z0]), ...B.slice().reverse().map(([x, y]) => [x, y, z1])], f); S.wall([[x0, cy - d, z], [x1 - 0.5, cy - d, z], [x1, cy, z], [x1 - 0.5, cy + d, z], [x0, cy + d, z]], '#a4553f'); if (c.mid) c.strokes('rgba(255,255,255,0.22)', 0.3, (m) => { for (let x = x0 + 0.15; x < x1 - 0.5; x += 0.15) m(c.P(x, cy + d, 0), c.P(x, cy + d, z)); }); S.ln(B.map(([x, y]) => [x, y, 6]), '#e9edf0', 0.7); c.shadow([x0, cy - d, x1 - 0.3, cy + d, z]); for (let k = 0; k < 4; k++) S.b(x0 + 0.6 + k * 0.4, cy - 0.14, x0 + 0.88 + k * 0.4, cy + 0.14, z, 1.8, k & 1 ? [40, 40, 52] : [210, 6, 60]); S.b(x0 + 0.08, cy - 0.17, x0 + 0.4, cy + 0.17, z, 15, WHITE); S.b(x0 + 0.06, cy - 0.2, x0 + 0.42, cy + 0.2, z + 15, 3, [210, 20, 40]);
    const gx = W * 0.6, gz = 56; for (const y of [1.44, H - 0.42]) for (const s of [-0.16, 0.16]) S.ln([[gx + s, y, 0], [gx + s * 0.4, y, gz]], hsl(8, 66, 48), 2); S.b(gx - 0.09, 1.38, gx + 0.09, H - 0.36, gz, 6, rd); if (c.mid) for (let y = 1.5; y < H - 0.5; y += 0.14) S.ln([[gx + 0.092, y, gz + 0.5], [gx + 0.092, y + 0.07, gz + 5.5]], 'rgba(255,240,230,0.5)', 0.4); S.ln([[gx, cy + 0.1, gz], [gx, cy + 0.1, 26]], '#2d343b', 0.6); S.b(gx - 0.12, cy, gx + 0.12, cy + 0.2, 20, 6, [40, 50, 52]); c.shadow([gx - 0.09, 1.38, gx + 0.09, H - 0.36, gz + 6]); // 골리앗 크레인
    for (let k = 0; k < 5; k++) S.b(0.3 + k * 0.42, H - 0.3, 0.6 + k * 0.42, H - 0.14, 0, 2 + (k % 3) * 1.5, [[208, 10, 52], [20, 30, 46], [208, 8, 64]][k % 3]); c.people([[2.6, H - 0.2], [2.8, H - 0.24], [3.1, H - 0.2]]); out.beacon = [gx, 1.5, gz + 8]; },
  steel(c, out) { const { S } = c, ru = [16, 24, 40]; c.lot(hsl(24, 7, 48)); c.stack(2.7, 0.4, 0, 74, 5.6, [12, 26, 44]); c.stack(2.2, 0.4, 0, 66, 5.6, [12, 26, 44]); c.stack(1.7, 0.4, 0, 58, 5.6, [12, 26, 44]); out.emit.push([2.7, 0.4, 76], [2.2, 0.4, 68], [1.7, 0.4, 60]); // 고로: 아래가 넓은 몸통 + 열풍로 + 경사 장입 컨베이어
    for (let k = 0; k < 3; k++) { c.tank(1.36 + k * 0.32, 1.06, 6.6, 34, [18, 14, 50]); } S.lathe(0.66, 0.78, [[0, 17], [12, 18], [30, 15], [44, 10], [52, 8]], ru, 1); for (const z of [14, 28, 42]) { const [a, b] = c.P(0.66, 0.78, z), r = 20 - z * 0.18; c.g.strokeStyle = '#c99a2c'; c.g.lineWidth = 0.8; c.g.beginPath(); c.g.ellipse(a, b, r, r / 2, 0, 0, Math.PI); c.g.stroke(); } c.shadow([0.3, 0.45, 1.0, 1.1, 50]); c.pipe([[0.66, 0.78, 54], [0.66, 0.78, 64], [1.36, 1.06, 60], [1.36, 1.06, 40]], [18, 16, 50], 3.4); c.conveyor([0.3, 1.64, 2], [0.62, 0.86, 50], [18, 10, 46]);
    { const a = c.P(0.66, 1.16, 1), q = c.g.createRadialGradient(a[0], a[1], 0, a[0], a[1], 12); q.addColorStop(0, 'rgba(255,214,110,0.95)'); q.addColorStop(0.35, 'rgba(255,120,30,0.6)'); q.addColorStop(1, 'rgba(255,80,10,0)'); c.g.fillStyle = q; c.g.fillRect(a[0] - 12, a[1] - 12, 24, 24); S.ln([[0.66, 1.16, 0.3], [0.66, 1.5, 0.3], [1.3, 1.5, 0.3]], '#ff9a2e', 1.3); }
    c.wall(0.9, 1.7, 2.86, 2.4, 0, 24, [210, 8, 56], { win: 'ribbon', fl: 18, z0: 12, ribs: true }); c.saw(0.9, 1.7, 2.86, 2.4, 24, 7, 5, [16, 16, 42]); c.docks(1.1, 2.7, 2.404, 4, 10); heap(c, 0.4, 2.1, 15, [18, 26, 30]); heap(c, 0.46, 2.55, 12, [0, 0, 18]); for (let k = 0; k < 5; k++) for (const z of [0, 3.4]) { const [a, b] = c.P(1.2 + k * 0.2 + z * 0.02, 2.72, z + 2.2); c.ell(a, b, 2.4, 2.4, '#7e8890'); c.ell(a - 0.3, b - 0.3, 1.8, 1.8, '#c0c8ce'); c.ell(a, b, 0.8, 0.8, '#39424a'); } c.truck(2.3, 2.6, [210, 8, 60]); },
  refinery(c, out) { const { S } = c; c.lot(hsl(36, 6, 58)); for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { if (r === 0 && k === 2) continue; c.tank(0.42 + k * 0.6, 0.42 + r * 0.6, 13, 15, r ? [40, 6, 88] : WHITE); } c.stack(2.2, 0.4, 0, 60, 5); c.stack(2.7, 0.4, 0, 68, 5); out.emit.push([2.2, 0.4, 62], [2.7, 0.4, 70]); c.rack(0.2, 2.8, 1.36, 15, 4); [[0.36, 1.76, 4.6, 66], [0.68, 1.76, 3.6, 52], [0.98, 1.76, 5.4, 58], [1.32, 1.76, 3.4, 44], [1.6, 1.78, 4.6, 50]].forEach((q) => c.column(...q)); if (c.mid) { c.pipe([[0.36, 1.86, 50], [0.68, 1.86, 40], [0.98, 1.86, 40]], STEEL, 1.4); c.pipe([[0.98, 1.88, 24], [1.6, 1.88, 24]], [44, 60, 56], 1.4); } c.ball(2.14, 1.86, 11, WHITE); c.ball(2.62, 1.86, 11, WHITE); c.wall(0.2, 2.16, 1.2, 2.56, 0, 14, [36, 8, 80], { win: 'ribbon', fl: 6 }); c.chiller(0.4, 2.26, 12.2, 3); S.b(1.5, 2.2, 1.9, 2.5, 0, 16, [16, 16, 48]); c.pipe([[1.3, 2.3, 9], [2.8, 2.3, 9]], [6, 50, 50]); // 가열로와 플레어 탑
    S.ln([[2.8, 2.5, 0], [2.8, 2.5, 48]], '#8a949d', 1.6); const [a, b] = c.P(2.8, 2.5, 48), q = c.g.createRadialGradient(a, b - 3, 0, a, b - 3, 8); q.addColorStop(0, 'rgba(255,236,150,1)'); q.addColorStop(0.4, 'rgba(255,140,40,0.7)'); q.addColorStop(1, 'rgba(255,90,10,0)'); c.g.fillStyle = q; c.g.fillRect(a - 8, b - 12, 16, 18); c.truck(1.4, 2.68, [210, 6, 84]); c.truck(2.1, 2.68, [6, 56, 46]); S.fence([[2.94, 0.06], [2.94, 2.94], [0.06, 2.94]], 4, '#8b959e'); },
};

// 엔비디아 본사형 지붕: 낮은 유리 벽 위에 삼각 판과 삼각 천창이 이어진 넓은 지붕
function nvShell(c, x0, y0, x1, y1, H) {
  const { P, S, mid } = c, r = rng(x0, x1, H), nx = Math.round((x1 - x0) / 0.44), ny = Math.max(2, Math.round((y1 - y0) / 0.44)), Z = (i, j) => H + (i === 0 || j === 0 || i === nx || j === ny ? 0 : 5 + ((i * 7 + j * 5) % 4) * 2.2), V = (i, j) => P(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny, Z(i, j));
  c.glass(x0 + 0.04, y0 + 0.04, x1 - 0.04, y1 - 0.04, 0, H, { t: SMOKE, cap: [90, 6, 24], fin: 3, fl: 8, top: false });
  for (let s = 0; s <= nx + ny - 2; s++) for (let i = 0; i < nx; i++) {
    const j = s - i; if (j < 0 || j >= ny) continue;
    const a = V(i, j), b = V(i + 1, j), d = V(i + 1, j + 1), e = V(i, j + 1), T = (i + j) & 1 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]];
    T.forEach((q, k) => { c.poly(q, hsl(210, 6, 24 + r() * 9 + (k ? 0 : 5))); c.g.strokeStyle = 'rgba(190,200,210,0.32)'; c.g.lineWidth = 0.35; c.g.stroke(); if ((i * 3 + j * 5 + k) % 3 === 0) { const m = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3], w = q.map((p) => [m[0] + (p[0] - m[0]) * 0.55, m[1] + (p[1] - m[1]) * 0.55]); c.poly(w, '#a7cbdc'); c.lamp(w); if (mid) c.poly([w[0], [(w[0][0] + w[1][0]) / 2, (w[0][1] + w[1][1]) / 2], w[2]], 'rgba(255,255,255,0.4)'); } });
  }
  c.led(x0 + 0.04, y0 + 0.04, x1 - 0.04, y1 - 0.04, H - 1, '#8fdc1a', 1);
}
// 사람형 로봇
function robot(c, x, y, col) { const { S } = c; S.shade(x + 0.03, y + 0.02, 3); S.b(x, y, x + 0.02, y + 0.03, 0, 3.4, col); S.b(x + 0.04, y, x + 0.06, y + 0.03, 0, 3.4, col); S.b(x - 0.005, y, x + 0.065, y + 0.035, 3.4, 3.6, col); S.b(x + 0.012, y + 0.004, x + 0.048, y + 0.03, 7.2, 1.8, [210, 10, 16]); }
// 원료 더미
function heap(c, x, y, r, [h, s, l]) { const [a, b] = c.P(x, y), g = c.g, R = rng(x, y, r), q = g.createLinearGradient(a - r, 0, a + r, 0); q.addColorStop(0, hsl(h, s, l + 8)); q.addColorStop(0.45, hsl(h, s, l + 2)); q.addColorStop(1, hsl(h, s, l - 12)); c.S.shade(x, y, r * 1.2); g.fillStyle = q; g.beginPath(); g.ellipse(a, b, r, r * 0.45, 0, 0, Math.PI); g.quadraticCurveTo(a - r * 0.4, b - r * 0.5, a, b - r * 0.8); g.quadraticCurveTo(a + r * 0.4, b - r * 0.5, a + r, b); g.fill(); if (c.mid) for (let k = 0, n = r * (c.fine ? 9 : 3); k < n; k++) { const t = R(), u = (R() * 2 - 1) * (1 - t) * 0.9; g.fillStyle = R() < 0.5 ? hsl(h, s, l + 16, 0.7) : hsl(h, s, l - 14, 0.7); g.fillRect(a + u * r, b - t * r * 0.72 + (1 - Math.abs(u)) * (1 - t) * r * 0.36, 0.7, 0.5); } }

// 새 그림에 필요한 스프라이트 높이 여유 (바닥 뒤 모서리 위쪽 픽셀). 나머지는 sprites.js 의 원래 높이를 쓴다
const TALL = { office: 128, slife: 124, smul: 138, hq: 190, oailab: 108, deepmind: 122, msoffice: 92, hotel: 96, studio: 86, techpark: 84, rnd: 74, sshosp: 82, nvlab: 66, mscampus: 70, department: 72, bank: 80, telecom: 88, steel: 96, refinery: 90, cement: 96, chem: 84, car: 88, shipyard: 84, semi: 94, giga: 74, optimus: 74, sdi: 78, appliance: 72, selec: 70, phone: 72, factory: 92 };
export const corpHeight = (type) => (CORP[type] ? TALL[type] || 64 : 0);

// 그렸으면 true
export function corp(K, g, P, S, type, def, out) {
  const fn = CORP[type]; if (!fn) return false;
  const c = { K, g, P, S, D: K.D, mid: K.D >= 4, fine: K.D >= 6, w: def.w, h: def.h, out, lamp: K.lamp, shadow: K.shadow, tree: (x, y, s, k, z = 0) => K.tree(g, (u, v, q = 0) => P(u, v, q + z), x, y, s, k) };
  kit(c); fn(c, out);
  return true;
}
