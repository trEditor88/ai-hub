// 시설(광장·공원·발전소·경기장 등)의 품질별 그리기.
// 지면 표면(surf·pool)은 모든 시설이 함께 쓰고, facility()는 상자만으로는 품질 차이가 나지 않는 시설을 detail 3 이상에서 다시 그린다.
// detail 1=단색(sprites.js 원본) 2=명암 3=질감·새 형태 4=소품(벤치·가로등·꽃) 6=잔디 결·판석·사람까지
// 기본 도형은 sprites.js 의 것을 K 로 받아 쓴다 (순환 import 를 피하기 위해)
import { mulberry32 } from './world.js';
import { MILITARY } from './sprites_military.js';
import { corp } from './sprites_corp.js';
import { civic } from './sprites_civic.js';

const TAU = Math.PI * 2;
import { CAP } from './cap3d.js';
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const HSL = /^hsla?\(\s*([\d.-]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/;
const rng = (...n) => mulberry32((n.reduce((a, b) => a * 31.7 + b * 1000, 7)) | 0);

function path(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); g.closePath(); }
function poly(g, pts, fill) { path(g, pts); g.fillStyle = fill; g.fill(); }
function ell(g, x, y, a, b, fill, rot = 0) { g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); g.fillStyle = fill; g.fill(); }
function line(g, pts, style, w) { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); g.stroke(); }

// ───────── 지면 ─────────
// 색으로 재질을 고른다: 초록=잔디, 파랑=물, 어두운 회색=아스팔트, 나머지=포장. 반투명·hex 색(도로 표시)은 그대로 칠한다
export function surf(K, g, P, pts, color, z = 0) {
  if (CAP.on) { const q = CAP.find(pts.map(([x, y]) => P(x, y, z))); if (q) CAP.flat(q, color); return; }
  const q = pts.map(([x, y]) => P(x, y, z)), m = K.D >= 2 && HSL.exec(color);
  if (z > 6 && K.up) K.up(q); // 옥상 정원에도 눈이 앉는다
  if (!m || (m[4] !== undefined && +m[4] < 1)) { poly(g, q, color); return; }
  const h = +m[1], s = +m[2], l = +m[3], D = K.D;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const area = (x1 - x0) * (y1 - y0), r = rng(x0, y0, x1, y1);
  const a = P(x0, y0, z), b = P(x1, y1, z), gr = g.createLinearGradient(0, a[1], 0, b[1]);
  gr.addColorStop(0, hsl(h, s, l + 4)); gr.addColorStop(1, hsl(h, s, l - 4));
  const grass = h >= 60 && h <= 140 && s >= 10, water = h >= 190 && h <= 215 && s >= 40;
  if (grass && D >= 3) { // 형광빛 초록을 자연스러운 잔디색으로 눌러 준다
    const ng = g.createLinearGradient(0, a[1], 0, b[1]), ds = D >= 6 ? 0.78 : 0.88, dl = D >= 6 ? -2 : -2;
    ng.addColorStop(0, hsl(h - 6, s * ds, l - dl + 3)); ng.addColorStop(1, hsl(h - 4, s * ds, l - dl - 3)); poly(g, q, ng);
  } else poly(g, q, gr);
  if (D < 3 || area < 0.004) return;
  g.save(); path(g, q); g.clip();
  if (grass) {
    for (let k = 0, n = Math.ceil(area * 7); k < n; k++) { // 얼룩
      const [x, y] = P(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z), w = 6 + r() * 12;
      const sp = g.createRadialGradient(x, y, 0, x, y, w), c = r() < 0.5 ? '18,48,10' : '196,214,120';
      sp.addColorStop(0, `rgba(${c},0.16)`); sp.addColorStop(1, `rgba(${c},0)`); g.fillStyle = sp; g.fillRect(x - w, y - w, w * 2, w * 2);
    }
    if (D >= 4) { // 풀 결
      const n = Math.ceil(area * (D >= 6 ? 620 : 170)), ln = D >= 6 ? 1.3 : 1.7;
      for (const [c, off] of [['rgba(18,46,10,0.24)', 0], ['rgba(206,226,130,0.3)', 1]]) {
        g.strokeStyle = c; g.lineWidth = D >= 6 ? 0.28 : 0.42; g.beginPath();
        for (let k = off; k < n; k += 2) { const [x, y] = P(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 0.9, y - ln * (0.6 + r() * 0.7)); }
        g.stroke();
      }
    }
  } else if (water) {
    ripples(g, r, a, b, P(x0, y1, z)[0], P(x1, y0, z)[0], D, Math.ceil(area * (D >= 6 ? 60 : 24)));
  } else if (l <= 50 && s <= 10) { // 아스팔트: 알갱이·보수 자국
    for (let k = 0, n = Math.ceil(area * (D >= 6 ? 260 : D >= 4 ? 90 : 30)); k < n; k++) { const [x, y] = P(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z); g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.18)'; g.fillRect(x, y, 0.6, 0.4); }
    if (D >= 4) for (let k = 0, n = Math.ceil(area * 1.2); k < n; k++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), w = 0.08 + r() * 0.2, d = 0.05 + r() * 0.1;
      poly(g, [P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)], 'rgba(0,0,0,0.11)');
    }
  } else { // 포장: 판석마다 밝기를 달리하고 줄눈을 긋는다
    const st = D >= 6 ? 0.1 : D >= 4 ? 0.125 : 0.25;
    if (D >= 4) for (let x = Math.floor(x0 / st) * st; x < x1; x += st) for (let y = Math.floor(y0 / st) * st; y < y1; y += st) {
      const v = r(); if (v < 0.42) continue;
      poly(g, [P(x, y, z), P(x + st, y, z), P(x + st, y + st, z), P(x, y + st, z)], v < 0.72 ? `rgba(60,44,28,${0.03 + r() * 0.08})` : `rgba(255,252,240,${0.05 + r() * 0.12})`);
    }
    g.strokeStyle = `rgba(40,32,24,${D >= 4 ? 0.2 : 0.14})`; g.lineWidth = D >= 6 ? 0.26 : 0.4; g.beginPath();
    for (let x = Math.ceil(x0 / st) * st; x < x1; x += st) { const u = P(x, y0, z), v = P(x, y1, z); g.moveTo(u[0], u[1]); g.lineTo(v[0], v[1]); }
    for (let y = Math.ceil(y0 / st) * st; y < y1; y += st) { const u = P(x0, y, z), v = P(x1, y, z); g.moveTo(u[0], u[1]); g.lineTo(v[0], v[1]); }
    g.stroke();
  }
  g.restore();
  K.grain(g, q, 0.5);
  if (D >= 4) { // 경계석
    path(g, q); g.strokeStyle = 'rgba(30,26,20,0.3)'; g.lineWidth = 0.7; g.stroke();
    if (!grass && !water) { path(g, q.map(([x, y]) => [x, y - 0.5])); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 0.35; g.stroke(); }
  }
}

function ripples(g, r, a, b, xl, xr, D, n) {
  g.lineWidth = 0.35;
  for (let k = 0; k < n; k++) {
    const x = xl + r() * (xr - xl), y = a[1] + r() * (b[1] - a[1]), w = 1.2 + r() * 3;
    g.strokeStyle = r() < 0.6 ? `rgba(226,244,255,${0.18 + r() * 0.3})` : 'rgba(6,34,60,0.2)';
    g.beginPath(); g.ellipse(x, y, w, w * 0.3, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }
}

// 타원 지면 (연못·모래밭·그린). 반지름은 화면 픽셀
export function pool(K, g, x, y, a, b, color) {
  const m = K.D >= 2 && HSL.exec(color);
  if (!m) { ell(g, x, y, a, b, color); return; }
  const h = +m[1], s = +m[2], l = +m[3], D = K.D, r = rng(a, b, l), water = h >= 190 && h <= 215 && s >= 40;
  if (water) {
    if (D >= 3) { ell(g, x, y, a + 1.8, b + 1.1, hsl(38, 24, 62)); ell(g, x, y + 0.4, a + 0.7, b + 0.4, hsl(34, 22, 36)); } // 물가
    const w = g.createRadialGradient(x, y, 0, x, y, a), k = D >= 6 ? 0.78 : 1;
    w.addColorStop(0, hsl(h + 2, s * k, l - 18)); w.addColorStop(0.65, hsl(h, s * k, l - 6)); w.addColorStop(1, hsl(h - 14, s * 0.7, l + 7));
    ell(g, x, y, a, b, w);
    if (D >= 3) {
      g.save(); g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.clip();
      const sk = g.createLinearGradient(x - a, y - b, x + a * 0.4, y + b); sk.addColorStop(0, 'rgba(235,248,255,0.42)'); sk.addColorStop(0.5, 'rgba(235,248,255,0.05)'); sk.addColorStop(1, 'rgba(0,20,40,0.14)');
      g.fillStyle = sk; g.fillRect(x - a, y - b, a * 2, b * 2);
      ripples(g, r, [0, y - b], [0, y + b], x - a, x + a, D, Math.ceil(a * b * (D >= 6 ? 0.11 : 0.045)));
      g.restore();
    }
    if (D >= 4 && a > 8) for (let k = 0, n = D >= 6 ? Math.ceil(a * 1.5) : Math.ceil(a * 0.6); k < n; k++) { // 물가의 돌
      const t = (k / n) * TAU + r() * 0.1, q = 0.6 + r() * 0.8; ell(g, x + Math.cos(t) * (a + 1), y + Math.sin(t) * (b + 0.6), q, q * 0.6, hsl(30, 7, 52 + r() * 28));
    }
    return;
  }
  const c = g.createRadialGradient(x - a * 0.3, y - b * 0.4, 0, x, y, a); c.addColorStop(0, hsl(h, s, l + 5)); c.addColorStop(1, hsl(h, s, l - 6));
  ell(g, x, y, a, b, c);
  if (D >= 3 && a > 5) {
    g.strokeStyle = hsl(h, s, l - 22, 0.6); g.lineWidth = 0.5; g.beginPath(); g.ellipse(x, y - 0.2, a, b, 0, Math.PI, TAU); g.stroke();
    if (D >= 4) for (let k = 0, n = a * b * 0.35; k < n; k++) { const t = r() * TAU, d = Math.sqrt(r()) * 0.95; g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.14)'; g.fillRect(x + Math.cos(t) * a * d, y + Math.sin(t) * b * d, 0.6, 0.4); }
  }
}

// ───────── 소품 ─────────
const FLOWER = [[350, 74, 60], [44, 90, 62], [285, 48, 66], [12, 80, 60], [330, 58, 78], [0, 0, 96]];
export function props(K, g, P) {
  const { D, box, bits, lamp } = K, fine = D >= 6;
  const S = {
    K, g, P,
    s: (pts, c, z) => surf(K, g, P, pts, c, z),
    rect: (x0, y0, x1, y1, c, z) => surf(K, g, P, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c, z),
    pond: (cx, cy, rx, ry, c, z = 0) => { const [x, y] = P(cx, cy, z); pool(K, g, x, y, rx * 32, ry * 16, c); },
    b: (x0, y0, x1, y1, z, h, c, t) => bits(() => box(g, P, x0, y0, x1, y1, z, h, c, t)),
    ln: (pts, style, w) => line(g, pts.map((q) => P(...q)), style, w),
    wall: (pts, fill) => poly(g, pts.map((q) => P(...q)), fill),
    shade: (x, y, a, b = a / 2, al = 0.3) => { const [u, v] = P(x, y); g.save(); g.translate(u, v); g.scale(1, b / a); const q = g.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, `rgba(10,18,10,${al})`); q.addColorStop(1, 'rgba(10,18,10,0)'); g.fillStyle = q; g.fillRect(-a, -a, a * 2, a * 2); g.restore(); },
    shrub: (x, y, q = 1, hu = 104) => { const [a, b] = P(x, y), r = rng(x, y, q); S.shade(x, y, 4 * q); for (let k = 0, n = fine ? 26 : 11; k < n; k++) { const t = k / n; ell(g, a + (r() - 0.5) * 4.6 * q * (1 - t * 0.5), b - 0.6 - t * 3 * q, (fine ? 0.9 : 1.5) * q, (fine ? 0.7 : 1.1) * q, hsl(hu + r() * 16, 34, 17 + t * 22)); } },
    // 꽃밭: 흙 위에 잎과 꽃
    flowers: (x0, y0, x1, y1, seed = 0, z = 0) => {
      const r = rng(x0, y0, seed), n = Math.ceil((x1 - x0) * (y1 - y0) * (fine ? 1500 : 600)), f = FLOWER[seed % 6], f2 = FLOWER[(seed + 2) % 6];
      S.wall([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], hsl(100, 32, 26));
      for (let k = 0; k < n; k++) { const [x, y] = P(x0 + r() * (x1 - x0), y0 + (k / n) * (y1 - y0), z), q = fine ? 0.5 : 0.8, c = r() < 0.7 ? f : f2; if (r() < 0.35) ell(g, x, y - 0.4, q, q * 0.7, hsl(108, 36, 34)); else ell(g, x, y - 0.8 - r(), q, q * 0.8, hsl(c[0], c[1], c[2] + (r() - 0.5) * 14)); }
    },
    hedge: (x0, y0, x1, y1, h = 3, z = 0) => {
      S.b(x0, y0, x1, y1, z, h, [106, 34, 27], 9);
      if (!fine) return;
      const r = rng(x0, y1, h); g.fillStyle = 'rgba(190,220,120,0.4)';
      for (let k = 0, n = (x1 - x0 + y1 - y0) * 110; k < n; k++) { const [x, y] = P(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), z + h); g.fillRect(x, y, 0.5, 0.4); }
    },
    lampPost: (x, y, h = 11) => {
      const [a, b] = P(x, y); line(g, [[a, b], [a, b - h]], '#3b4248', 0.8); line(g, [[a - 0.3, b], [a - 0.3, b - h]], 'rgba(255,255,255,0.35)', 0.25);
      const q = [[a - 1.2, b - h], [a + 1.2, b - h], [a + 1.4, b - h - 2.4], [a - 1.4, b - h - 2.4]];
      poly(g, q, '#fff3cf'); poly(g, [[a - 1.7, b - h - 2.4], [a + 1.7, b - h - 2.4], [a, b - h - 3.8]], '#343a40'); lamp(q);
    },
    bench: (x, y, along = true) => {
      const w = along ? 0.17 : 0.05, d = along ? 0.05 : 0.17;
      S.b(x, y, x + w, y + d, 1, 0.9, [28, 40, 40], 8);
      if (along) S.b(x, y - 0.012, x + w, y, 1.9, 1.6, [28, 40, 34], 8); else S.b(x - 0.012, y, x, y + d, 1.9, 1.6, [28, 40, 34], 8);
    },
    person: (x, y, seed = 0, uniform = false) => { const [a, b] = P(x, y), r = rng(x, y, seed), c = r() * 360; ell(g, a + 0.6, b, 1.3, 0.5, 'rgba(0,0,0,0.25)'); g.fillStyle = hsl(220, 20, 22 + r() * 20); g.fillRect(a - 0.45, b - 1.7, 0.9, 1.7); g.fillStyle = uniform ? hsl(86, 24, 34) : hsl(c, 50, 48); g.fillRect(a - 0.6, b - 3.3, 1.2, 1.8); ell(g, a, b - 3.8, 0.55, 0.6, '#d8a982'); },
    crowd: (list) => { if (fine) list.forEach(([x, y], k) => S.person(x, y, k)); },
    // 울타리: 말뚝 + 가로대
    fence: (pts, h = 4, c = '#7a5a36', close = false) => {
      const seg = close ? pts.concat([pts[0]]) : pts;
      for (let k = 0; k + 1 < seg.length; k++) {
        const [x0, y0] = seg[k], [x1, y1] = seg[k + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (fine ? 0.1 : 0.2)));
        for (const z of [h * 0.45, h * 0.9]) S.ln([[x0, y0, z], [x1, y1, z]], c, fine ? 0.4 : 0.6);
        g.strokeStyle = c; g.lineWidth = fine ? 0.5 : 0.8; g.beginPath();
        for (let j = 0; j <= n; j++) { const u = P(x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n); g.moveTo(u[0], u[1]); g.lineTo(u[0], u[1] - h); }
        g.stroke();
      }
    },
    // 물 담긴 둥근 석조 수반. 바깥벽 → 테두리 → 물 순서
    basin: (cx, cy, z, r, h, c = [36, 12, 76]) => {
      const [x, y] = P(cx, cy, z), w = g.createLinearGradient(x - r, 0, x + r, 0); w.addColorStop(0, hsl(c[0], c[1], c[2])); w.addColorStop(0.3, hsl(c[0], c[1], c[2] + 9)); w.addColorStop(1, hsl(c[0], c[1], c[2] - 26));
      g.fillStyle = w; g.beginPath(); g.ellipse(x, y, r, r / 2, 0, 0, Math.PI); g.lineTo(x - r, y - h); g.ellipse(x, y - h, r, r / 2, 0, Math.PI, 0, true); g.closePath(); g.fill();
      ell(g, x, y - h, r, r / 2, hsl(c[0], c[1], c[2] + 11)); ell(g, x, y - h, r * 0.88, r * 0.44, hsl(c[0], c[1], c[2] - 30));
      const wy = y - h + Math.min(1.2, h * 0.3), wr = r * 0.86, q = g.createRadialGradient(x, wy, 0, x, wy, wr); q.addColorStop(0, hsl(192, 58, 72)); q.addColorStop(0.5, hsl(198, 58, 48)); q.addColorStop(1, hsl(204, 56, 36));
      ell(g, x, wy, wr, wr / 2, q);
      if (r > 8) { g.save(); g.beginPath(); g.ellipse(x, wy, wr, wr / 2, 0, 0, TAU); g.clip(); ripples(g, rng(cx, cy, r), [0, wy - wr / 2], [0, wy + wr / 2], x - wr, x + wr, D, fine ? 46 : 18); g.restore(); }
      if (fine && r > 12) { g.strokeStyle = 'rgba(60,48,36,0.3)'; g.lineWidth = 0.3; g.beginPath(); for (let k = 1; k < 18; k++) { const t = (k / 18) * Math.PI, u = x + Math.cos(t) * r, v = y + Math.sin(t) * r / 2; g.moveTo(u, v); g.lineTo(u, v - h); } g.stroke(); }
    },
    // 반구 지붕: 빛 받는 왼쪽 위에서 어두운 오른쪽으로, 고품질은 살(리브)을 긋는다
    dome: (cx, cy, z, a, b, c, ribs = 0) => {
      if (CAP.on) { const q = CAP.find([P(cx, cy, z)]); if (q) CAP.dome(q[0][0], q[0][1], q[0][2], a, b, c); return; }
      const [x, y] = P(cx, cy, z), q = g.createRadialGradient(x - a * 0.4, y - b * 0.65, a * 0.05, x, y - b * 0.3, a * 1.25);
      q.addColorStop(0, hsl(c[0], c[1], c[2] + 16)); q.addColorStop(0.45, hsl(c[0], c[1], c[2])); q.addColorStop(1, hsl(c[0], c[1], c[2] - 28));
      g.beginPath(); g.ellipse(x, y, a, b, 0, Math.PI, 0); g.ellipse(x, y, a, a / 2, 0, 0, Math.PI); g.closePath(); g.fillStyle = q; g.fill();
      if (ribs && D >= 4) {
        g.save(); g.clip(); g.strokeStyle = hsl(c[0], c[1], c[2] - 30, 0.4); g.lineWidth = 0.35;
        for (let k = 1; k < ribs; k++) { const u = Math.cos((k / ribs) * Math.PI) * a; g.beginPath(); g.ellipse(x, y, Math.abs(u), b, 0, u < 0 ? Math.PI : Math.PI * 1.5, u < 0 ? Math.PI * 1.5 : TAU); g.stroke(); }
        for (let k = 1; k < 4; k++) { const t = k / 4, w = a * Math.sqrt(1 - t * t); g.beginPath(); g.ellipse(x, y - b * t, w, w / 2, 0, 0, Math.PI); g.stroke(); }
        g.restore();
      }
    },
    // 옆면이 휜 회전체 (냉각탑·굴뚝): prof = [[높이, 반지름px], …]
    lathe: (cx, cy, prof, c, rings = 0) => {
      if (CAP.on) { const q = CAP.find([P(cx, cy)]); if (q) CAP.lathe(q[0][0], q[0][1], prof.map(([z, r]) => [z + q[0][2], r]), c); return; }
      const [x, y] = P(cx, cy), R = Math.max(...prof.map((q) => q[1])), top = prof[prof.length - 1], q = g.createLinearGradient(x - R, 0, x + R, 0);
      q.addColorStop(0, hsl(c[0], c[1], c[2] - 4)); q.addColorStop(0.3, hsl(c[0], c[1], c[2] + 9)); q.addColorStop(0.62, hsl(c[0], c[1], c[2] - 7)); q.addColorStop(1, hsl(c[0], c[1], c[2] - 30));
      g.beginPath(); g.ellipse(x, y - prof[0][0], prof[0][1], prof[0][1] / 2, 0, 0, Math.PI);
      for (const [z, r] of prof) g.lineTo(x - r, y - z);
      g.ellipse(x, y - top[0], top[1], top[1] / 2, 0, Math.PI, 0, true);
      for (let k = prof.length - 1; k >= 0; k--) g.lineTo(x + prof[k][1], y - prof[k][0]);
      g.closePath(); g.fillStyle = q; g.fill();
      if (rings && D >= 4) { g.strokeStyle = hsl(c[0], c[1], c[2] - 30, 0.22); g.lineWidth = 0.35; for (let k = 1; k < prof.length - 1; k++) { g.beginPath(); g.ellipse(x, y - prof[k][0], prof[k][1], prof[k][1] / 2, 0, 0, Math.PI); g.stroke(); } }
      if (fine && rings) { const r = rng(cx, cy); for (let k = 0; k < 9; k++) { const u = (r() - 0.5) * 1.5 * top[1]; const st = g.createLinearGradient(0, y - top[0], 0, y - top[0] * 0.45); st.addColorStop(0, 'rgba(40,34,28,0.16)'); st.addColorStop(1, 'rgba(40,34,28,0)'); g.fillStyle = st; g.fillRect(x + u, y - top[0] + Math.sqrt(Math.max(0, 1 - (u / top[1]) ** 2)) * top[1] / 2, 0.8 + r(), top[0] * 0.5); } }
      ell(g, x, y - top[0], top[1], top[1] / 2, hsl(c[0], c[1], c[2] + 9)); ell(g, x, y - top[0] + 0.3, top[1] * 0.88, top[1] * 0.42, hsl(c[0], c[1], c[2] - 42));
    },
    // 끝으로 갈수록 가늘어지는 풍력탑과 날개
    turbine: (x, y, h, r0, ang) => {
      if (CAP.on) { const q = CAP.find([P(x, y)]); if (q) CAP.lathe(q[0][0], q[0][1], [[q[0][2], r0], [q[0][2] + h, r0 * 0.5]], [210, 8, 90]), ang !== null && CAP.spin(q[0][0], q[0][1], q[0][2] + h + 1.5, 19); return; }
      const [a, b] = P(x, y); S.shade(x, y, 7);
      ell(g, a, b, r0 * 2.6, r0 * 1.3, hsl(40, 5, 70));
      const q = g.createLinearGradient(a - r0, 0, a + r0, 0); q.addColorStop(0, '#ffffff'); q.addColorStop(0.45, '#eef1f4'); q.addColorStop(1, '#a9b2bc');
      poly(g, [[a - r0, b], [a + r0, b], [a + r0 * 0.5, b - h], [a - r0 * 0.5, b - h]], q);
      if (D >= 4) { g.strokeStyle = 'rgba(60,70,80,0.28)'; g.lineWidth = 0.35; g.beginPath(); for (const t of [0.33, 0.66]) { const w = r0 * (1 - t * 0.5); g.moveTo(a - w, b - h * t); g.lineTo(a + w, b - h * t); } g.stroke(); poly(g, [[a - 0.6, b], [a + 0.6, b], [a + 0.6, b - 2.6], [a - 0.6, b - 2.6]], '#5b6670'); }
      const n = P(x, y, h + 1.5); poly(g, [[n[0] - 5, n[1] - 1.6], [n[0] + 2.4, n[1] - 2.2], [n[0] + 3.2, n[1] + 0.2], [n[0] + 2.2, n[1] + 1.8], [n[0] - 5, n[1] + 1.4]], '#e6eaee'); poly(g, [[n[0] - 5, n[1]], [n[0] + 3, n[1] + 0.2], [n[0] + 2.2, n[1] + 1.8], [n[0] - 5, n[1] + 1.4]], '#b5bdc6');
      if (ang !== null) blades(g, n[0], n[1], 19, ang, (v) => `rgb(${v},${v + 2},${v + 5})`);
      K.shadow([x - 0.03, y - 0.03, x + 0.03, y + 0.03, h]);
    },
    truss: (x0, y0, z0, x1, y1, z1, c, w) => S.ln([[x0, y0, z0], [x1, y1, z1]], c, w),
  };
  return S;
}

// 풍력 날개 3장 (render.js 의 도는 날개도 이 모양을 쓴다). col: 밝기(0~255) → 색
export function blades(g, x, y, R, ang, col) {
  for (let k = 0; k < 3; k++) {
    const a = ang + (k * TAU) / 3, c = Math.cos(a), s = Math.sin(a) * 0.92, F = (d, w) => [x + c * d - s * w, y + s * d + c * w];
    poly(g, [F(0, -0.8), F(R * 0.2, -1.5), F(R, -0.15), F(R, 0.2), F(R * 0.2, 0.9), F(0, 0.8)], col(246));
    poly(g, [F(0, 0.2), F(R * 0.2, 0.3), F(R, 0.05), F(R, 0.2), F(R * 0.2, 0.9), F(0, 0.8)], col(196));
  }
  ell(g, x, y, 1.9, 1.9, col(222)); ell(g, x - 0.5, y - 0.5, 0.8, 0.8, col(250));
}

const GRASS = hsl(102, 44, 43), PAVE = hsl(38, 25, 74), STONE = [38, 10, 78];

// ───────── 시설 ─────────
// 그렸으면 true. false 면 sprites.js 의 원래 그림을 쓴다
export function facility(K, g, P, type, def, out) {
  const { D, box, cyl, roof, windows, bits, lamp, shadow } = K, fine = D >= 6, mid = D >= 4;
  const tree = (x, y, s, k, z = 0) => K.tree(g, (u, v, q = 0) => P(u, v, q + z), x, y, s, k);
  const S = props(K, g, P), kind = DRAW[type] || MILITARY[type] || (def.art && (DRAW[def.art.k] || MILITARY[def.art.k]));
  if (civic(K, g, P, S, type, def, out) || corp(K, g, P, S, type, def, out)) return true;
  if (!kind) return false;
  kind({ K, D, g, P, S, box, cyl, roof, windows, tree, bits, lamp, shadow, fine, mid, def, type, a: def.art || {}, w: def.w, h: def.h }, out);
  return true;
}

const DRAW = {
  plaza({ g, P, S, tree, fine, mid, D }, out) {
    S.rect(0.04, 0.04, 1.96, 1.96, PAVE);
    // 분수를 둘러싼 동심원 포장
    const [x, y] = P(1, 1); g.save(); path(g, [P(0.05, 0.05), P(1.95, 0.05), P(1.95, 1.95), P(0.05, 1.95)]); g.clip();
    for (const [r, c] of [[50, 'rgba(128,84,56,0.34)'], [46, 'rgba(246,238,222,0.62)'], [40, 'rgba(128,84,56,0.26)'], [37, 'rgba(238,228,208,0.7)']]) ell(g, x, y, r, r / 2, c);
    if (mid) { g.strokeStyle = 'rgba(80,56,40,0.24)'; g.lineWidth = 0.35; g.beginPath(); for (let k = 0, n = fine ? 48 : 24; k < n; k++) { const t = (k / n) * TAU; g.moveTo(x + Math.cos(t) * 28, y + Math.sin(t) * 14); g.lineTo(x + Math.cos(t) * 50, y + Math.sin(t) * 25); } g.stroke(); }
    g.restore();
    const bed = (x0, y0, k) => {
      S.b(x0, y0, x0 + 0.44, y0 + 0.44, 0, 2.4, STONE, 8);
      S.rect(x0 + 0.03, y0 + 0.03, x0 + 0.41, y0 + 0.41, GRASS, 2.4);
      if (mid) { S.flowers(x0 + 0.05, y0 + 0.31, x0 + 0.39, y0 + 0.39, k, 2.4); S.flowers(x0 + 0.31, y0 + 0.05, x0 + 0.39, y0 + 0.31, k, 2.4); }
      tree(x0 + 0.2, y0 + 0.2, 1, 0, 2.4);
    };
    bed(0.12, 0.12, 0);
    if (mid) { S.bench(0.78, 0.2); S.bench(1.08, 0.2); S.bench(0.2, 0.78, false); S.bench(0.2, 1.08, false); S.lampPost(0.66, 0.3); S.lampPost(0.3, 0.66); }
    bed(1.44, 0.12, 1); bed(0.12, 1.44, 2);
    S.crowd([[0.72, 0.44], [0.98, 0.32], [0.42, 0.9], [0.36, 1.2]]);
    // 3단 분수
    S.shade(1, 1, 31, 16, 0.32); S.basin(1, 1, 0, 25, 4);
    S.basin(1, 1, 3, 3.6, 7); S.basin(1, 1, 9, 11, 2.2); S.basin(1, 1, 11, 2, 5); S.basin(1, 1, 15, 5.4, 1.6);
    g.lineCap = 'round'; // 수반에서 흘러내리는 물
    for (const [r, z0, z1, n] of [[11, 11, 3.4, fine ? 22 : 12], [5.4, 16.4, 11, fine ? 12 : 7]]) for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI, a = x + Math.cos(t) * r, b = y + Math.sin(t) * r / 2; line(g, [[a, b - z0], [a + Math.cos(t) * 1.1, b - z1]], `rgba(232,247,255,${fine ? 0.5 : 0.6})`, fine ? 0.45 : 0.8); }
    g.lineCap = 'butt';
    if (mid) { S.lampPost(1.68, 0.72); S.lampPost(0.72, 1.68); S.bench(1.74, 0.8, false); S.bench(1.74, 1.08, false); S.bench(0.8, 1.76); S.bench(1.08, 1.76); }
    S.crowd([[1.6, 0.82], [1.52, 1.12], [1.58, 1.16], [0.86, 1.6], [1.2, 1.56], [1.32, 1.66], [1.0, 1.84]]);
    bed(1.44, 1.44, 3);
    out.fountain = [1, 1, D >= 3 ? 17 : 0];
  },
  park({ S, tree, fine, mid }) {
    S.rect(0.04, 0.04, 0.96, 0.96, GRASS);
    const c = hsl(40, 30, 74); S.rect(0.45, 0.04, 0.55, 0.96, c); S.rect(0.04, 0.45, 0.96, 0.55, c); S.pond(0.5, 0.5, 0.29, 0.29, c);
    if (mid) { S.lampPost(0.4, 0.4); S.bench(0.6, 0.41); S.bench(0.4, 0.62, false); }
    tree(0.24, 0.24, 0.85, 0); tree(0.78, 0.2, 0.75, 1);
    S.basin(0.5, 0.5, 0, 5, 2.2);
    S.flowers(0.1, 0.64, 0.36, 0.72, 0); S.flowers(0.1, 0.78, 0.36, 0.86, 1);
    if (mid) { S.shrub(0.12, 0.4, 0.8); S.shrub(0.9, 0.38, 0.8); S.shrub(0.42, 0.9, 0.8); }
    S.crowd([[0.52, 0.3], [0.3, 0.5], [0.72, 0.52], [0.5, 0.78]]);
    tree(0.76, 0.76, 0.9, 0);
    if (mid) S.hedge(0.6, 0.91, 0.93, 0.94, 2.4);
  },
  playground({ g, P, S, box, fine, mid }) {
    S.rect(0.04, 0.04, 0.96, 0.96, hsl(38, 42, 70));
    for (const [x, y, r, c] of [[0.3, 0.3, 0.42, hsl(200, 38, 58)], [0.66, 0.68, 0.4, hsl(14, 58, 60)], [0.72, 0.32, 0.2, hsl(46, 72, 62)]]) S.pond(x, y, r, r, c); // 고무 바닥
    if (mid) S.fence([[0.05, 0.95], [0.05, 0.05], [0.95, 0.05]], 3.4, '#e9edf0');
    // 미끄럼틀 탑: 기둥·발판·난간·지붕
    S.shade(0.3, 0.26, 13);
    const post = (x, y, z0, z1, c, w = 1) => S.ln([[x, y, z0], [x, y, z1]], c, w);
    for (const [x, y] of [[0.14, 0.12], [0.42, 0.12], [0.14, 0.38], [0.42, 0.38]]) post(x, y, 0, 19, '#c8453b', 1.1);
    box(g, P, 0.14, 0.12, 0.42, 0.38, 8, 1.2, [44, 80, 58]);
    S.wall([[0.14, 0.38, 9.2], [0.28, 0.38, 9.2], [0.28, 0.38, 13], [0.14, 0.38, 13]], '#3b82c4');
    K_roof(S, 0.11, 0.09, 0.45, 0.41, 19, 7, [206, 62, 48]);
    for (let k = 0; k < 5; k++) S.ln([[0.17, 0.4 + k * 0.012, 8 - k * 1.8], [0.27, 0.4 + k * 0.012, 8 - k * 1.8]], '#f2c84b', 0.7); // 사다리
    S.wall([[0.42, 0.2, 9], [0.42, 0.32, 9], [0.86, 0.32, 1], [0.86, 0.2, 1]], '#f09a35'); // 미끄럼면
    S.wall([[0.42, 0.32, 9], [0.86, 0.32, 1], [0.86, 0.32, 3], [0.42, 0.32, 11.4]], '#d9741c'); S.ln([[0.42, 0.2, 11.4], [0.86, 0.2, 3]], '#ffc06a', 0.7);
    // 그네
    S.shade(0.5, 0.74, 16, 7);
    for (const x of [0.16, 0.86]) { S.ln([[x, 0.62, 0], [x, 0.72, 17], [x, 0.82, 0]], '#2f6fb0', 1.2); }
    S.ln([[0.16, 0.72, 17], [0.86, 0.72, 17]], '#3f86cb', 1.4);
    for (const [x, c] of [[0.32, '#e24b4b'], [0.52, '#f2c84b'], [0.72, '#46a35a']]) { S.ln([[x, 0.72, 17], [x, 0.76, 4.4]], '#5b636b', 0.35); S.ln([[x + 0.08, 0.72, 17], [x + 0.08, 0.76, 4.4]], '#5b636b', 0.35); S.b(x - 0.01, 0.74, x + 0.09, 0.79, 3.6, 0.9, [0, 0, 30]); S.ln([[x, 0.79, 4], [x + 0.08, 0.79, 4]], c, 0.6); }
    if (mid) { S.bench(0.62, 0.92); S.bench(0.14, 0.92); S.shrub(0.93, 0.5, 0.8); }
    S.crowd([[0.6, 0.46], [0.24, 0.5], [0.9, 0.62], [0.42, 0.9]]);
  },
  solar({ g, P, S, box, fine, mid, shadow }) {
    S.rect(0.04, 0.04, 1.96, 1.96, hsl(88, 20, 48));
    S.rect(0.94, 0.06, 1.0, 1.94, hsl(34, 14, 62));
    if (mid) S.fence([[0.06, 1.94], [0.06, 0.06], [1.94, 0.06]], 4, '#9aa4ac');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      const x0 = 0.12 + c * 0.9, x1 = x0 + 0.8, y0 = 0.1 + r * 0.62, y1 = y0 + 0.5, F = (u, v, d = 0) => P(x0 + (x1 - x0) * u, y1 + (y0 - y1) * v, 2 + 8 * v + d);
      shadow([x0, y0, x1, y1, 9]);
      S.wall([[x0 + 0.03, y0 + 0.12, 0], [x1 + 0.02, y0 + 0.12, 0], [x1 + 0.02, y1 + 0.05, 0], [x0 + 0.03, y1 + 0.05, 0]], 'rgba(10,18,14,0.32)');
      for (const u of [0.1, 0.5, 0.9]) S.ln([[x0 + 0.8 * u, y0 + 0.06, 0], [x0 + 0.8 * u, y0 + 0.06, 9]], '#8b949c', 0.8);
      const q = [F(0, 0), F(1, 0), F(1, 1), F(0, 1)], gl = g.createLinearGradient(q[3][0], q[3][1], q[1][0], q[1][1]);
      gl.addColorStop(0, '#5a86bd'); gl.addColorStop(0.3, '#1f3f74'); gl.addColorStop(0.62, '#122a55'); gl.addColorStop(1, '#25508c');
      poly(g, q, gl);
      if (fine) { g.strokeStyle = 'rgba(150,190,240,0.26)'; g.lineWidth = 0.18; g.beginPath(); for (let k = 1; k < 24; k++) { const a = F(k / 24, 0), b = F(k / 24, 1); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } for (let k = 1; k < 12; k++) { const a = F(0, k / 12), b = F(1, k / 12); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); }
      g.strokeStyle = 'rgba(222,232,242,0.8)'; g.lineWidth = 0.55; g.beginPath();
      for (let k = 0; k <= 6; k++) { const a = F(k / 6, 0), b = F(k / 6, 1); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
      for (let k = 0; k <= 2; k++) { const a = F(0, k / 2), b = F(1, k / 2); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
      if (mid) { poly(g, [F(0.18 + c * 0.2, 0), F(0.3 + c * 0.2, 0), F(0.52 + c * 0.2, 1), F(0.4 + c * 0.2, 1)], 'rgba(255,255,255,0.13)'); poly(g, [F(0.34 + c * 0.2, 0), F(0.37 + c * 0.2, 0), F(0.59 + c * 0.2, 1), F(0.56 + c * 0.2, 1)], 'rgba(255,255,255,0.13)'); }
      poly(g, [q[0], q[1], [q[1][0], q[1][1] + 1], [q[0][0], q[0][1] + 1]], '#c3ccd4');
    }
    box(g, P, 1.62, 1.55, 1.9, 1.85, 0, 8, [0, 0, 82]);
    S.wall([[1.66, 1.852, 1], [1.76, 1.852, 1], [1.76, 1.852, 6.4], [1.66, 1.852, 6.4]], '#5f6b75');
    if (mid) { for (let z = 2; z < 6; z += 1) S.ln([[1.79, 1.852, z], [1.87, 1.852, z]], 'rgba(0,0,0,0.4)', 0.4); S.wall([[1.902, 1.76, 3], [1.902, 1.66, 3], [1.902, 1.66, 5.4], [1.902, 1.76, 5.4]], '#f2c020'); }
  },
  wind({ S, mid }, out) {
    S.rect(0.12, 0.12, 0.88, 0.88, hsl(96, 34, 44)); S.rect(0.3, 0.3, 0.7, 0.7, hsl(36, 8, 70)); S.rect(0.44, 0.7, 0.56, 0.96, hsl(36, 14, 66));
    S.turbine(0.5, 0.5, 58, 2.3, null); out.hub = [0.5, 0.5, 59.5]; out.blade = 1;
    if (mid) { S.b(0.62, 0.58, 0.72, 0.68, 0, 4, [140, 10, 62]); S.shrub(0.2, 0.7, 0.8); S.shrub(0.78, 0.24, 0.9); }
  },
  windfarm({ S, tree, mid }) {
    S.rect(0.04, 0.04, 1.96, 1.96, hsl(100, 40, 48));
    const c = hsl(36, 20, 66); S.s([[0.45, 0.4], [0.55, 0.4], [1.0, 1.42], [0.9, 1.46]], c); S.s([[0.9, 1.42], [1.0, 1.42], [1.0, 1.96], [0.9, 1.96]], c); S.s([[1.0, 1.45], [1.45, 0.72], [1.52, 0.76], [1.0, 1.56]], c);
    if (mid) { S.fence([[0.08, 1.92], [0.08, 0.08], [1.92, 0.08]], 3.6); S.shrub(0.24, 0.9); S.shrub(1.1, 0.3); }
    S.turbine(0.5, 0.45, 50, 2, 0.5); S.turbine(1.5, 0.7, 50, 2, 1.3);
    tree(0.3, 1.4, 0.7, 0); if (mid) { S.b(1.08, 1.6, 1.3, 1.76, 0, 5, [140, 12, 60]); S.shrub(1.7, 1.2); }
    S.turbine(0.95, 1.5, 50, 2, 2.1); tree(1.72, 1.68, 0.75, 1);
  },
  tower: waterTower(30, 13, 16, 0.5, true),
  watertank: waterTower(24, 14, 24, 0.7, false),
  pump({ g, P, S, box, cyl, fine, mid }) {
    S.rect(0.06, 0.06, 0.94, 0.94, hsl(36, 8, 66)); if (mid) S.fence([[0.08, 0.92], [0.08, 0.08], [0.92, 0.08]], 4, '#8d979f');
    S.shade(0.55, 0.55, 26, 13, 0.25);
    box(g, P, 0.2, 0.2, 0.72, 0.66, 0, 12, [200, 22, 78]); S.b(0.185, 0.185, 0.735, 0.675, 12, 1.4, [205, 30, 52]);
    S.wall([[0.27, 0.662, 0], [0.37, 0.662, 0], [0.37, 0.662, 7.6], [0.27, 0.662, 7.6]], '#3a5a78');
    for (const x of [0.44, 0.57]) { S.wall([[x, 0.662, 5], [x + 0.09, 0.662, 5], [x + 0.09, 0.662, 9], [x, 0.662, 9]], '#5c7e94'); }
    if (mid) for (let z = 3.5; z < 9; z += 1.1) S.ln([[0.722, 0.56, z], [0.722, 0.32, z]], 'rgba(20,40,60,0.45)', 0.5);
    cyl(g, P, 0.42, 0.4, 13.4, 5, 7, [205, 55, 55]); S.b(0.56, 0.3, 0.66, 0.4, 13.4, 3, [210, 6, 70]);
    // 굵은 송수관과 밸브
    const pipe = (pts, w) => { S.ln(pts, '#1f4f7c', w); S.ln(pts.map(([x, y, z]) => [x, y, z + w * 0.18]), '#3f86c4', w * 0.6); S.ln(pts.map(([x, y, z]) => [x, y, z + w * 0.3]), 'rgba(220,240,255,0.6)', w * 0.16); };
    pipe([[0.86, 0.24, 3], [0.86, 0.8, 3], [0.2, 0.8, 3]], 3.6); pipe([[0.5, 0.67, 3.5], [0.5, 0.8, 3]], 2.8);
    for (const [x, y] of [[0.3, 0.8], [0.68, 0.8], [0.86, 0.5]]) { const [a, b] = P(x, y, 3); ell(g, a, b, 1.1, 2.5, '#173b5e'); if (mid) { line(g, [[a, b - 2], [a, b - 5]], '#7b858d', 0.6); g.strokeStyle = '#d8412f'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(a, b - 5.2, 1.9, 0.9, 0, 0, TAU); g.stroke(); } }
  },
  coal({ g, P, S, box, cyl, windows, fine, mid }, out) {
    S.rect(0.05, 0.05, 1.95, 1.95, hsl(30, 6, 52)); S.rect(0.06, 0.06, 1.0, 0.86, hsl(28, 8, 30));
    for (const [cx, cy, a, h] of [[0.32, 0.34, 15, 10], [0.66, 0.5, 16, 12]]) { // 석탄 더미
      const [x, y] = P(cx, cy), r = rng(cx, cy), n = fine ? 420 : mid ? 160 : 70; S.shade(cx, cy, a * 1.3);
      poly(g, [[x - a, y], [x - a * 0.6, y - h * 0.55], [x - 1, y - h], [x + a * 0.5, y - h * 0.6], [x + a, y], [x + a * 0.6, y + a * 0.32], [x - a * 0.5, y + a * 0.34]], '#26262a');
      for (let k = 0; k < n; k++) { const t = r(), u = (r() * 2 - 1) * a * (1 - t * 0.9), v = y + a * 0.3 * (1 - Math.abs(u) / a) * (1 - t) - t * h * 0.95; const q = fine ? 0.6 : 1; ell(g, x + u, v, q, q * 0.75, hsl(230, 6, 14 + r() * 14 + (u < 0 ? 10 : 0))); }
    }
    box(g, P, 0.2, 0.95, 1.35, 1.85, 0, 30, [12, 28, 38]); windows(g, P, 0.2, 0.95, 1.35, 1.85, 6, 20, 5, 2, 'rgba(255,200,90,0.75)', 'rgba(230,170,70,0.7)');
    S.wall([[0.72, 0.5, 9], [0.8, 0.5, 9], [0.8, 1.12, 36], [0.72, 1.12, 36]], '#6d757c'); S.wall([[0.8, 0.5, 9], [0.8, 0.5, 5], [0.8, 1.12, 32], [0.8, 1.12, 36]], '#4a5157'); // 컨베이어
    box(g, P, 0.3, 1.1, 0.8, 1.4, 30, 8, [0, 0, 45]); if (mid) { S.b(0.95, 1.1, 1.2, 1.3, 30, 4, [210, 6, 60]); S.b(0.95, 1.45, 1.2, 1.65, 30, 4, [210, 6, 60]); }
    S.wall([[0.5, 1.852, 0], [0.74, 1.852, 0], [0.74, 1.852, 9], [0.5, 1.852, 9]], '#3c3530');
    S.shade(1.6, 0.5, 15); cyl(g, P, 1.6, 0.5, 0, 8, 78, [0, 0, 82], 4); S.shade(1.65, 1.15, 13); cyl(g, P, 1.65, 1.15, 0, 7, 64, [0, 0, 82], 3);
    out.emit.push([1.6, 0.5, 80], [1.65, 1.15, 66]);
  },
  nuclear({ g, P, S, box, cyl, windows, shadow, mid, fine }, out) {
    S.rect(0.04, 0.04, 2.96, 2.96, hsl(40, 6, 62)); S.rect(1.55, 0.1, 1.72, 2.9, hsl(220, 5, 42)); if (mid) S.fence([[0.06, 2.94], [0.06, 0.06], [2.94, 0.06]], 5, '#98a2aa');
    S.shade(0.85, 0.85, 36, 18, 0.35); cyl(g, P, 0.85, 0.85, 0, 22, 34, [40, 10, 82]); S.dome(0.85, 0.85, 34, 22, 24, [40, 8, 80], 10); shadow([0.4, 0.4, 1.3, 1.3, 56]);
    if (mid) { cyl(g, P, 1.32, 1.32, 0, 6, 16, [205, 10, 78]); S.b(0.2, 1.35, 1.0, 1.7, 0, 13, [205, 12, 70]); }
    box(g, P, 0.15, 1.9, 1.5, 2.8, 0, 26, [205, 14, 76]); windows(g, P, 0.15, 1.9, 1.5, 2.8, 6, 14, 6, 1, 'rgba(70,110,150,0.8)', 'rgba(55,90,125,0.8)', 0.7, 0.6);
    for (let k = 0; k < 4; k++) S.b(0.3 + k * 0.29, 2.1, 0.48 + k * 0.29, 2.5, 26, 4, [205, 8, 68]);
    for (const [cx, cy] of [[2.2, 0.85], [2.2, 1.85]]) { // 쌍곡선 냉각탑
      const prof = []; for (let k = 0; k <= 16; k++) { const t = k / 16; prof.push([t * 80, 15.5 + 8.5 * Math.pow(Math.abs(t - 0.72) / 0.72, 1.7)]); }
      S.shade(cx, cy, 34, 17, 0.35); S.lathe(cx, cy, prof, [210, 6, 82], 1); shadow([cx - 0.4, cy - 0.4, cx + 0.4, cy + 0.4, 80]); out.emit.push([cx, cy, 86]);
    }
    if (mid) { S.b(1.9, 2.45, 2.8, 2.8, 0, 6, [30, 8, 66]); for (let k = 0; k < 4; k++) S.b(2.0 + k * 0.2, 2.55, 2.08 + k * 0.2, 2.68, 6, 5, [140, 8, 58]); }
  },
  fusion({ g, P, S, box, cyl, windows, shadow, mid, fine }) {
    S.rect(0.04, 0.04, 2.96, 2.96, hsl(215, 8, 62)); S.shade(1.5, 1.2, 56, 28, 0.35);
    cyl(g, P, 1.5, 1.2, 0, 40, 9, [215, 10, 62]); if (mid) for (let k = 0; k < 9; k++) { const t = (k / 8) * Math.PI, [x, y] = P(1.5, 1.2); const u = x + Math.cos(t) * 40, v = y + Math.sin(t) * 20; line(g, [[u, v], [u, v - 9]], 'rgba(20,30,50,0.3)', 0.5); }
    const [cx, cy] = P(1.5, 1.2, 20), ring = (w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.ellipse(cx, cy, 34, 16.5, 0, 0, TAU); g.stroke(); };
    // 도넛 모양 진공 용기 + 초전도 코일
    ring(15, hsl(255, 26, 28)); ring(12.5, hsl(258, 38, 42)); g.save(); g.translate(0, -2); ring(6, hsl(256, 46, 62)); ring(2, hsl(250, 60, 82)); g.restore();
    for (let k = 0, n = mid ? 16 : 10; k < n; k++) { const t = (k / n) * TAU + 0.1, x = cx + Math.cos(t) * 34, y = cy + Math.sin(t) * 16.5; g.strokeStyle = '#8f99a8'; g.lineWidth = 2.2; g.beginPath(); g.ellipse(x, y, 2 + Math.abs(Math.cos(t)) * 7, 8.4, 0, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 0.5; g.beginPath(); g.ellipse(x - 0.5, y - 0.4, 2 + Math.abs(Math.cos(t)) * 7, 8.4, 0, Math.PI, Math.PI * 1.7); g.stroke(); }
    const gl = g.createRadialGradient(cx, cy, 0, cx, cy, 22); gl.addColorStop(0, 'rgba(235,255,255,0.95)'); gl.addColorStop(0.25, 'rgba(110,240,255,0.75)'); gl.addColorStop(1, 'rgba(70,190,255,0)'); g.save(); g.translate(0, cy * 0.5); g.scale(1, 0.5); g.fillStyle = gl; g.fillRect(cx - 22, cy - 22, 44, 44); g.restore();
    ring(1.1, hsl(185, 95, 78, 0.9)); cyl(g, P, 1.5, 1.2, 16, 5, 20, [210, 12, 74]); shadow([0.8, 0.5, 2.2, 1.9, 20]);
    box(g, P, 0.15, 2.0, 1.2, 2.85, 0, 18, [210, 15, 82]); windows(g, P, 0.15, 2.0, 1.2, 2.85, 3, 12, 5, 2, 'rgba(120,190,220,0.85)', 'rgba(90,150,190,0.85)', 0.7, 0.6);
    box(g, P, 2.0, 2.1, 2.85, 2.85, 0, 14, [210, 15, 78]); windows(g, P, 2.0, 2.1, 2.85, 2.85, 3, 8, 4, 1, 'rgba(120,190,220,0.85)', 'rgba(90,150,190,0.85)', 0.8, 0.6);
    if (mid) { for (const x of [1.4, 1.62, 1.84]) cyl(g, P, x, 2.6, 0, 4, 11, [200, 10, 84]); for (let k = 0; k < 3; k++) S.b(2.15 + k * 0.22, 2.3, 2.27 + k * 0.22, 2.5, 14, 4, [205, 6, 68]); }
  },
  hydro({ g, P, S, box, windows, fine, mid }) {
    S.rect(0.04, 0.04, 1.96, 1.96, hsl(95, 22, 46)); S.rect(0.05, 0.05, 1.95, 0.7, hsl(204, 56, 42), 12);
    S.wall([[0.05, 0.7, 12], [1.95, 0.7, 12], [1.95, 0.7, 14], [0.05, 0.7, 14]], '#8d9298');
    box(g, P, 0.05, 0.7, 1.95, 1.0, 0, 22, [36, 5, 70]);
    S.rect(0.07, 0.75, 1.93, 0.95, hsl(220, 5, 46), 22); // 댐 위 도로
    for (const y of [0.72, 0.98]) S.ln([[0.05, y, 24], [1.95, y, 24]], '#d6dadd', 0.6);
    for (const x0 of [0.42, 0.78, 1.14, 1.5]) S.b(x0 - 0.05, 0.98, x0 + 0.01, 1.12, 0, 25, [36, 5, 74]); // 수문 기둥
    const r = rng(1, 2, 3);
    for (const x0 of [0.44, 0.8, 1.16]) { // 여수로 물줄기
      const a = P(x0, 1.02, 18), b = P(x0, 1.2, 0), q = g.createLinearGradient(0, a[1], 0, b[1]); q.addColorStop(0, '#5fa3c4'); q.addColorStop(0.5, '#bfe2f0'); q.addColorStop(1, '#ffffff');
      S.wall([[x0, 1.02, 17], [x0 + 0.27, 1.02, 17], [x0 + 0.27, 1.2, 0], [x0, 1.2, 0]], q);
      if (mid) for (let k = 0, n = fine ? 26 : 10; k < n; k++) { const u = x0 + r() * 0.27; S.ln([[u, 1.02, 17], [u, 1.2, 0]], r() < 0.6 ? 'rgba(255,255,255,0.55)' : 'rgba(40,110,150,0.3)', fine ? 0.3 : 0.6); }
      S.wall([[x0 - 0.01, 1.02, 17], [x0 + 0.28, 1.02, 17], [x0 + 0.28, 1.02, 21], [x0 - 0.01, 1.02, 21]], '#c14f3c');
    }
    S.rect(0.05, 1.2, 1.95, 1.95, hsl(200, 50, 48));
    for (let k = 0, n = fine ? 190 : mid ? 80 : 36; k < n; k++) { const [x, y] = P(0.4 + r() * 1.1, 1.18 + r() * r() * 0.4); ell(g, x, y, 1 + r() * 2, 0.6 + r() * 0.8, `rgba(255,255,255,${0.25 + r() * 0.4})`); } // 물거품
    box(g, P, 0.12, 1.45, 0.92, 1.88, 0, 18, [210, 18, 74]); windows(g, P, 0.12, 1.45, 0.92, 1.88, 5, 10, 5, 1, 'rgba(90,150,190,0.85)', 'rgba(70,120,160,0.85)', 0.6, 0.8); S.b(0.1, 1.43, 0.94, 1.9, 18, 1.4, [205, 28, 48]);
    S.rect(1.3, 1.42, 1.92, 1.92, hsl(36, 6, 66), 1); // 변전 설비
    for (let k = 0; k < 3; k++) { S.b(1.38 + k * 0.17, 1.56, 1.49 + k * 0.17, 1.72, 1, 6, [140, 8, 58]); for (const d of [0.03, 0.08]) S.ln([[1.38 + k * 0.17 + d, 1.64, 7], [1.38 + k * 0.17 + d, 1.64, 11]], '#a5673f', 0.9); }
    if (mid) { S.ln([[1.34, 1.8, 0], [1.34, 1.8, 24]], '#9aa3ab', 0.9); S.ln([[1.86, 1.8, 0], [1.86, 1.8, 24]], '#9aa3ab', 0.9); S.ln([[1.34, 1.8, 23], [1.86, 1.8, 23]], '#9aa3ab', 0.9); }
  },
  stadium({ g, P, S, bits, lamp, shadow, fine, mid, type }) {
    const ball = type === 'baseball', [cx, cy] = P(1.5, 1.5), rx = 78, ry = 39, H = 22, hu = ball ? 24 : 210;
    S.rect(0.04, 0.04, 2.96, 2.96, hsl(38, 10, 68)); if (mid) for (const [x, y] of [[0.12, 0.6], [0.6, 0.12], [2.4, 0.12], [2.88, 0.6], [0.12, 2.4], [0.6, 2.88], [2.88, 2.4], [2.4, 2.88]]) S.shrub(x, y);
    const mast = (x, y) => {
      const [lx, ly] = P(x, y); line(g, [[lx, ly], [lx, ly - 52]], '#7a848e', 1.8); line(g, [[lx - 0.4, ly], [lx - 0.4, ly - 52]], 'rgba(255,255,255,0.5)', 0.5);
      poly(g, [[lx - 6, ly - 58], [lx + 6, ly - 58], [lx + 5.4, ly - 51], [lx - 5.4, ly - 51]], '#4a525a');
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const q = [[lx - 5 + c * 2.1, ly - 57.4 + r * 2.1], [lx - 3.5 + c * 2.1, ly - 57.4 + r * 2.1], [lx - 3.5 + c * 2.1, ly - 55.9 + r * 2.1], [lx - 5 + c * 2.1, ly - 55.9 + r * 2.1]]; poly(g, q, '#fffbe0'); lamp(q); }
    };
    mast(0.2, 0.2); S.shade(1.5, 1.56, 92, 46, 0.4);
    const E = (k, z, st, w) => { g.strokeStyle = st; g.lineWidth = w; g.beginPath(); g.ellipse(cx, cy - z, rx * k, ry * k, 0, 0, TAU); g.stroke(); };
    // 외벽: 유리 띠 + 콘크리트 기둥
    const wall = g.createLinearGradient(cx - rx, 0, cx + rx, 0); wall.addColorStop(0, hsl(hu, 14, 66)); wall.addColorStop(0.3, hsl(hu, 14, 78)); wall.addColorStop(0.65, hsl(hu, 14, 58)); wall.addColorStop(1, hsl(hu, 16, 36));
    const band = (z0, z1, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(cx, cy - z0, rx, ry, 0, 0, Math.PI); g.ellipse(cx, cy - z1, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill(); };
    band(0, H, wall); const gl = g.createLinearGradient(cx - rx, 0, cx + rx, 0); gl.addColorStop(0, '#6f93ad'); gl.addColorStop(0.35, '#a9c8da'); gl.addColorStop(1, '#1e2f3f'); band(1, 7, gl); band(9.5, 14.5, gl);
    const n = fine ? 64 : mid ? 40 : 26; for (let k = 0; k <= n; k++) {
      const t = (k / n) * Math.PI, x = cx + Math.cos(t) * rx, y = cy + Math.sin(t) * ry, dark = Math.cos(t); line(g, [[x, y], [x, y - H]], hsl(hu, 10, 74 - dark * 22), fine ? 0.8 : 1.3);
      if (k < n && k % 2) { const t2 = ((k + 1) / n) * Math.PI, q = [[x, y - 9.8], [cx + Math.cos(t2) * rx, cy + Math.sin(t2) * ry - 9.8], [cx + Math.cos(t2) * rx, cy + Math.sin(t2) * ry - 14.2], [x, y - 14.2]]; lamp(q); }
    }
    // 관중석: 안쪽으로 내려가는 단
    const seats = ball ? [[210, 45, 40], [210, 40, 50]] : [[4, 58, 46], [0, 0, 84]], rows = fine ? 13 : mid ? 9 : 6, r = rng(type.length, 9);
    ell(g, cx, cy - H, rx, ry, hsl(hu, 10, 60));
    for (let k = 0; k < rows; k++) { const t = k / rows, s = 0.9 - t * 0.28, z = H - 1 - t * 12, c = seats[k % 3 === 2 ? 1 : 0]; ell(g, cx, cy - z, rx * s, ry * s, hsl(c[0], c[1], c[2] - 12 + t * 8)); E(s, z, 'rgba(0,0,0,0.25)', 0.35);
      if (mid) for (let j = 0, m = fine ? 170 : 70; j < m; j++) { const u = r() * TAU, v = s - 0.012; g.fillStyle = hsl(r() * 360, 45, 40 + r() * 45); g.fillRect(cx + Math.cos(u) * rx * v, cy - z + Math.sin(u) * ry * v - 0.9, fine ? 0.8 : 1.1, fine ? 0.9 : 1.2); } }
    if (mid) { g.strokeStyle = 'rgba(235,235,230,0.55)'; g.lineWidth = 0.7; g.beginPath(); for (let k = 0; k < 20; k++) { const u = (k / 20) * TAU + 0.08; g.moveTo(cx + Math.cos(u) * rx * 0.9, cy - H + 1 + Math.sin(u) * ry * 0.9); g.lineTo(cx + Math.cos(u) * rx * 0.63, cy - 10 + Math.sin(u) * ry * 0.63); } g.stroke(); } // 통로
    // 그라운드
    const fz = 9, fy = cy - fz; g.save(); g.beginPath(); g.ellipse(cx, fy, rx * 0.62, ry * 0.62, 0, 0, TAU); g.clip();
    g.fillStyle = hsl(108, 40, 34); g.fillRect(cx - rx, fy - ry, rx * 2, ry * 2);
    const F = (x, y) => P(x, y, fz), seg = (pts, w = 0.7) => line(g, pts.map(([x, y]) => F(x, y)), 'rgba(255,255,255,0.88)', w);
    for (let k = 0; k < 14; k++) if (k & 1) { const x = 0.55 + k * 0.136; poly(g, [F(x, 0.5), F(x + 0.136, 0.5), F(x + 0.136, 2.5), F(x, 2.5)], 'rgba(196,232,130,0.2)'); }
    const ring = (x, y, q, w = 0.7) => { const pts = []; for (let k = 0; k <= 28; k++) pts.push([x + Math.cos((k / 28) * TAU) * q, y + Math.sin((k / 28) * TAU) * q]); seg(pts, w); };
    if (ball) { // 홈플레이트가 앞쪽인 내야
      const hx = 1.98, hy = 1.98, b = 0.42; poly(g, [F(hx + 0.08, hy + 0.08), F(hx - 0.62, hy + 0.08), F(hx - 0.62, hy - 0.4), F(hx - 0.4, hy - 0.62), F(hx + 0.08, hy - 0.62)], '#b5794c');
      poly(g, [F(hx - 0.06, hy - 0.06), F(hx - b, hy - 0.06), F(hx - b, hy - b), F(hx - 0.06, hy - b)], hsl(106, 42, 37));
      seg([[hx, hy], [hx - 1.6, hy]]); seg([[hx, hy], [hx, hy - 1.6]]); const [mx, my] = F(hx - b / 2, hy - b / 2); ell(g, mx, my, 3.2, 1.6, '#b5794c');
      for (const [x, y] of [[hx, hy], [hx - b, hy], [hx - b, hy - b], [hx, hy - b]]) { const [u, v] = F(x, y); ell(g, u, v, 1.3, 0.8, '#fff'); }
    } else {
      const x0 = 0.86, x1 = 2.14, y0 = 1.08, y1 = 1.92; seg([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]); seg([[1.5, y0], [1.5, y1]]); ring(1.5, 1.5, 0.16);
      for (const [a, b] of [[x0, x0 + 0.2], [x1, x1 - 0.2]]) { seg([[a, 1.24], [b, 1.24], [b, 1.76], [a, 1.76]]); S.ln([[a, 1.42, fz], [a, 1.42, fz + 3], [a, 1.58, fz + 3], [a, 1.58, fz]], '#fff', 0.8); }
      if (fine) for (let k = 0; k < 22; k++) { const [u, v] = F(x0 + 0.05 + r() * (x1 - x0 - 0.1), y0 + 0.05 + r() * (y1 - y0 - 0.1)); g.fillStyle = k & 1 ? '#d8352c' : '#f4f6f8'; g.fillRect(u - 0.4, v - 2.2, 0.8, 1.4); g.fillStyle = '#20262c'; g.fillRect(u - 0.3, v - 0.9, 0.6, 0.9); }
    }
    g.restore();
    // 지붕 고리 (막 구조 + 살)
    const rg = g.createLinearGradient(cx - rx, cy - H - ry, cx + rx, cy - H + ry); rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.5, '#e3e9ee'); rg.addColorStop(1, '#a4b0bb');
    g.beginPath(); g.ellipse(cx, cy - H - 1.5, rx * 1.015, ry * 1.015, 0, 0, TAU); g.ellipse(cx, cy - H - 3.5, rx * 0.84, ry * 0.84, 0, 0, TAU, true); g.fillStyle = rg; g.fill('evenodd');
    g.strokeStyle = 'rgba(70,86,100,0.4)'; g.lineWidth = fine ? 0.4 : 0.7; g.beginPath(); for (let k = 0, m = fine ? 72 : 36; k < m; k++) { const u = (k / m) * TAU; g.moveTo(cx + Math.cos(u) * rx, cy - H - 1.5 + Math.sin(u) * ry); g.lineTo(cx + Math.cos(u) * rx * 0.84, cy - H - 3.5 + Math.sin(u) * ry * 0.84); } g.stroke();
    E(0.84, H + 3.5, 'rgba(40,52,64,0.7)', 0.8); E(1.015, H + 1.5, 'rgba(255,255,255,0.7)', 0.6);
    // 전광판
    poly(g, [[cx - 11, cy - H - ry - 11], [cx + 11, cy - H - ry - 11], [cx + 11, cy - H - ry], [cx - 11, cy - H - ry]], '#252b31'); { const q = [[cx - 10, cy - H - ry - 10], [cx + 10, cy - H - ry - 10], [cx + 10, cy - H - ry - 1.4], [cx - 10, cy - H - ry - 1.4]]; poly(g, q, ball ? '#1d4f38' : '#1f4c86'); lamp(q); g.fillStyle = '#ffe58a'; g.font = 'bold 5px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ball ? '5 : 3' : '2 : 1', cx, cy - H - ry - 5.6); }
    mast(2.8, 0.2); mast(0.2, 2.8); mast(2.8, 2.8); shadow([0.2, 0.2, 2.8, 2.8, 22]);
    S.crowd([[0.1, 2.7], [0.25, 2.9], [2.75, 0.1], [2.9, 0.25], [2.9, 2.7], [2.75, 2.92], [2.92, 2.86]]);
  },
  themepark({ g, P, S, tree, box, lamp, shadow, fine, mid }) {
    S.rect(0.04, 0.04, 2.96, 2.96, hsl(103, 42, 46)); const pv = hsl(36, 30, 76); S.rect(0.08, 1.42, 2.92, 1.66, pv); S.rect(1.4, 1.6, 1.62, 2.94, pv); S.pond(0.85, 0.95, 0.75, 0.75, pv);
    if (mid) { S.flowers(0.2, 1.7, 1.0, 1.78, 1); S.flowers(1.75, 1.3, 2.7, 1.38, 2); }
    tree(0.2, 0.3, 0.8, 0); tree(1.5, 0.3, 0.8, 1); if (mid) { tree(1.6, 0.8, 0.7, 0); S.hedge(0.08, 0.05, 2.9, 0.09, 3); }
    // 관람차
    const [fx, fy] = P(0.8, 0.8, 35), R = 31, [gx, gy] = P(0.8, 0.8); S.shade(0.8, 0.85, 34, 13, 0.32);
    g.lineCap = 'round'; for (const d of [-14, 14]) { line(g, [[fx + 1.5, fy], [gx + d + 2, gy + 2]], '#4d5964', 2.4); line(g, [[fx, fy], [gx + d, gy]], '#8d9aa6', 1.6); } g.lineCap = 'butt';
    const circ = (q, c, w, dx = 0) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(fx + dx, fy, q, 0, TAU); g.stroke(); };
    circ(R, '#8593a3', 1, 1.6); circ(R, '#f4f7fa', 1.3); circ(R - 3, '#cfd8e2', 0.6); circ(R * 0.5, '#cfd8e2', 0.7);
    const ns = fine ? 32 : 16; g.strokeStyle = 'rgba(226,233,240,0.85)'; g.lineWidth = 0.4; g.beginPath(); for (let k = 0; k < ns; k++) { const t = (k / ns) * TAU; g.moveTo(fx, fy); g.lineTo(fx + Math.cos(t) * R, fy + Math.sin(t) * R); if (mid) { const t2 = t + TAU / ns / 2; g.moveTo(fx + Math.cos(t) * R, fy + Math.sin(t) * R); g.lineTo(fx + Math.cos(t2) * (R - 3), fy + Math.sin(t2) * (R - 3)); } } g.stroke();
    ell(g, fx, fy, 3, 3, '#e84a5f'); ell(g, fx - 0.8, fy - 0.8, 1.1, 1.1, '#ffc2cb');
    const gc = ['#ff5f7f', '#ffc53d', '#3cc3d6', '#7ccf83', '#a884e0', '#ff9048']; for (let k = 0; k < 12; k++) { const t = (k / 12) * TAU + 0.26, x = fx + Math.cos(t) * R, y = fy + Math.sin(t) * R; g.fillStyle = gc[k % 6]; g.beginPath(); g.roundRect(x - 2.6, y, 5.2, 5.4, 1.5); g.fill(); const q = [[x - 2, y + 1.2], [x + 2, y + 1.2], [x + 2, y + 3.2], [x - 2, y + 3.2]]; poly(g, q, '#dff2fb'); lamp(q); line(g, [[x - 2.9, y], [x + 2.9, y]], 'rgba(255,255,255,0.8)', 0.7); }
    // 줄무늬 천막 / 회전목마
    const tent = (tx, ty, r, wh, rh, c1, c2, open) => {
      const [x, y] = P(tx, ty), n = fine ? 16 : 10; S.shade(tx, ty, r * 1.4);
      for (let k = 0; k < n; k++) { const t0 = (k / n) * Math.PI, t1 = ((k + 1) / n) * Math.PI, p0 = [x + Math.cos(t0) * r, y + Math.sin(t0) * r / 2], p1 = [x + Math.cos(t1) * r, y + Math.sin(t1) * r / 2], c = k & 1 ? c1 : c2;
        if (!open) poly(g, [p0, p1, [p1[0], p1[1] - wh], [p0[0], p0[1] - wh]], c); else if (k & 1) { line(g, [p0, [p0[0], p0[1] - wh]], '#f2d38a', 0.8); const m = (t0 + t1) / 2, hx = x + Math.cos(m) * r * 0.75, hy = y + Math.sin(m) * r * 0.37 - 3; ell(g, hx, hy, 1.7, 1, ['#fff', '#c98d56', '#e8d7be'][k % 3]); g.fillStyle = '#8a5a34'; g.fillRect(hx + 1, hy - 2, 0.9, 1.8); } }
      for (let k = 0; k < n; k++) { const t0 = (k / n) * Math.PI, t1 = ((k + 1) / n) * Math.PI; poly(g, [[x + Math.cos(t0) * r * 1.12, y + Math.sin(t0) * r * 0.56 - wh], [x + Math.cos(t1) * r * 1.12, y + Math.sin(t1) * r * 0.56 - wh], [x, y - wh - rh]], k & 1 ? c1 : c2); }
      const sh = g.createLinearGradient(x - r, 0, x + r, 0); sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(20,0,30,0.4)'); g.fillStyle = sh; g.beginPath(); g.moveTo(x - r * 1.12, y - wh); g.ellipse(x, y - wh, r * 1.12, r * 0.56, 0, Math.PI, 0, true); g.lineTo(x, y - wh - rh); g.closePath(); g.fill();
      line(g, [[x, y - wh - rh], [x, y - wh - rh - 5]], '#6b7380', 0.6); poly(g, [[x, y - wh - rh - 5], [x + 4.5, y - wh - rh - 3.8], [x, y - wh - rh - 2.6]], '#ffd166');
    };
    tent(2.3, 0.72, 17, 9, 20, '#e84a5f', '#fff4dc', false); tent(0.72, 2.3, 14, 9, 10, '#4a7fd0', '#ffe39a', true);
    // 롤러코스터: 부드러운 선로 + 침목 + 지지대
    if (mid) { for (const [x, h] of [[1.7, 350], [1.86, 44]]) { S.b(x, 1.72, x + 0.12, 1.82, 0, 5, [h, 60, 62]); S.b(x - 0.02, 1.7, x + 0.14, 1.85, 5, 1.4, [0, 0, 94]); } }
    const rail = [], M = fine ? 130 : 70; for (let k = 0; k <= M; k++) { const t = (k / M) * TAU; rail.push([2.28 + Math.cos(t) * 0.52, 2.3 + Math.sin(t) * 0.48, 15 + 11 * Math.sin(t * 2 + 0.7) + 5 * Math.sin(t * 3)]); }
    S.shade(2.28, 2.3, 34, 17, 0.25);
    for (let k = 0; k < M; k += fine ? 5 : 6) { const [x, y, z] = rail[k]; S.ln([[x, y, 0], [x, y, z]], '#eef2f5', fine ? 0.6 : 0.9); if (mid && z > 14) S.ln([[x, y, z * 0.5], [rail[(k + 5) % M][0], rail[(k + 5) % M][1], 0]], 'rgba(230,236,240,0.6)', 0.35); }
    for (const [d, c, w] of [[-1, '#7e2331', 1.8], [0.4, '#e84a5f', 1.4], [1.6, '#ff9dab', 0.5]]) S.ln(rail.map(([x, y, z]) => [x, y, z + d]), c, w);
    for (let k = 0; k < 5; k++) { const [x, y, z] = rail[((M * 0.32) | 0) + k * (fine ? 3 : 2)]; const [u, v] = P(x, y, z + 2); g.fillStyle = k ? '#2b6cc4' : '#ffc53d'; g.fillRect(u - 1.7, v - 2.6, 3.4, 2.8); if (fine) ell(g, u, v - 3.2, 0.7, 0.7, '#e0b08a'); }
    if (mid) { S.lampPost(1.36, 1.9); S.lampPost(1.36, 2.6); S.lampPost(1.9, 1.7); tree(0.3, 2.8, 0.8, 0); }
    S.b(1.36, 2.88, 1.41, 2.93, 0, 14, [44, 70, 58]); S.b(1.61, 2.88, 1.66, 2.93, 0, 14, [44, 70, 58]); S.b(1.33, 2.88, 1.69, 2.93, 14, 5, [350, 62, 54]); // 정문
    S.crowd([[0.4, 1.5], [0.7, 1.58], [1.1, 1.52], [1.5, 1.5], [1.52, 1.8], [1.48, 2.1], [1.55, 2.4], [1.45, 2.7], [1.9, 1.56], [2.3, 1.52], [2.6, 1.6], [2.7, 1.5], [0.3, 1.62]]);
    shadow([0.6, 0.6, 1.0, 1.0, 64]);
  },
  cemetery({ g, P, S, tree, box, roof, windows, w, h, fine, mid }) {
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, hsl(104, 36, 42)); const c = hsl(38, 18, 72); S.rect(w / 2 - 0.12, 0.08, w / 2 + 0.12, h - 0.06, c); S.rect(0.9, 0.42, w / 2, 0.58, c); if (mid) S.rect(0.12, h * 0.56, w - 0.12, h * 0.56 + 0.1, c);
    if (mid) { S.hedge(0.06, 0.05, w - 0.06, 0.1, 3.4); S.hedge(0.05, 0.1, 0.1, h - 0.06, 3.4); }
    box(g, P, 0.2, 0.2, 0.8, 0.7, 0, 14, [35, 14, 84]); windows(g, P, 0.2, 0.2, 0.8, 0.7, 2, 11, 3, 1, 'rgba(90,120,170,0.85)', 'rgba(70,95,140,0.85)', 0.3, 0.8); roof(g, P, 0.15, 0.15, 0.85, 0.75, 14, 8, [215, 12, 40], true);
    S.b(0.68, 0.38, 0.8, 0.52, 18, 9, [35, 12, 82]); S.ln([[0.74, 0.45, 27], [0.74, 0.45, 34]], '#e9c766', 0.9); S.ln([[0.7, 0.45, 32], [0.78, 0.45, 32]], '#e9c766', 0.9);
    const r = rng(w, h, 5);
    for (let j = 1; j < h * 4 - 2; j++) for (let i = 0; i < w * 4 - 1; i++) {
      const x = 0.24 + i * 0.25, y = 0.5 + j * 0.25; if (Math.abs(x - w / 2) < 0.2 || Math.abs(y - h * 0.56 - 0.05) < 0.13 || (x < 1.05 && y < 0.95) || y > h - 0.16 || x > w - 0.14 || (!mid && (i + j) & 1) || r() < 0.12) continue;
      if (Math.hypot(x - w + 0.4, y - h + 0.4) < 0.25 || Math.hypot(x - 0.4, y - h + 0.4) < 0.25) continue;
      const l = 66 + r() * 20, [a, b] = P(x, y), q = fine ? 1 : 1.15; ell(g, a + 1.4, b + 0.4, 3, 1.3, 'rgba(10,20,8,0.3)');
      g.save(); g.transform(1, 0.5, 0, 1, a, b); g.fillStyle = hsl(214, 5, l - 24); g.beginPath(); g.moveTo(-0.9 * q, 0); g.lineTo(2.7 * q, 0); g.lineTo(2.7 * q, -3.6 * q); g.arc(0.9 * q, -3.6 * q, 1.8 * q, 0, Math.PI, true); g.closePath(); g.fill(); g.translate(-0.8, 0.8); g.fillStyle = hsl(214, 6, l); g.fill(); if (fine) { g.fillStyle = 'rgba(40,46,54,0.5)'; g.fillRect(-0.1, -3.6, 2, 0.3); g.fillRect(0.2, -2.7, 1.4, 0.3); } g.restore();
      if (mid && r() < 0.4) { const f = FLOWER[(r() * 6) | 0]; ell(g, a - 0.6, b + 1.2, 0.9, 0.6, hsl(f[0], f[1], f[2])); }
    }
    tree(w - 0.35, 0.35, 1, 0); if (mid) { S.lampPost(w / 2 + 0.18, h * 0.3); S.lampPost(w / 2 - 0.18, h * 0.8); S.bench(w / 2 + 0.16, h * 0.7, false); }
    tree(0.4, h - 0.4, 0.9, 0); tree(w - 0.4, h - 0.4, 1, 1); S.crowd([[w / 2, h * 0.4], [w / 2 + 0.05, h * 0.75], [w / 2 - 0.05, h * 0.77]]);
  },
  monument({ g, P, S, tree, box, w, h, fine, mid }, out) {
    const X = w / 2, Y = h / 2, [x, y] = P(X, Y); S.rect(0.04, 0.04, w - 0.04, h - 0.04, hsl(40, 14, 72));
    g.save(); path(g, [P(0.05, 0.05), P(w - 0.05, 0.05), P(w - 0.05, h - 0.05), P(0.05, h - 0.05)]); g.clip();
    for (const [r, c] of [[w * 14.5, 'rgba(120,96,70,0.35)'], [w * 13.8, 'rgba(244,238,226,0.7)'], [w * 12, 'rgba(120,96,70,0.22)']]) ell(g, x, y, r * 1.6, r * 0.8, c);
    g.restore();
    for (const [a, b] of [[0.1, 0.1], [w - 0.5, 0.1], [0.1, h - 0.5]]) { S.rect(a, b, a + 0.4, b + 0.4, GRASS); if (mid) S.flowers(a + 0.05, b + 0.3, a + 0.35, b + 0.36, 0); }
    tree(0.3, 0.3, 0.9, 1); if (mid) { S.lampPost(0.62, 0.3); S.lampPost(0.3, 0.62); tree(w - 0.3, 0.28, 0.75, 0); tree(0.28, h - 0.3, 0.75, 0); }
    for (let k = 0; k < 5; k++) { const d = 0.6 - k * 0.05; S.b(X - d, Y - d, X + d, Y + d, k * 1.5, 1.5, [40, 8, 80 + k]); }
    box(g, P, X - 0.3, Y - 0.3, X + 0.3, Y + 0.3, 7.5, 9, [40, 8, 84]); S.b(X - 0.33, Y - 0.33, X + 0.33, Y + 0.33, 16.5, 1.4, [40, 8, 90]);
    S.wall([[X - 0.2, Y + 0.302, 9], [X + 0.2, Y + 0.302, 9], [X + 0.2, Y + 0.302, 15], [X - 0.2, Y + 0.302, 15]], '#8a6a3a'); if (fine) for (let k = 0; k < 4; k++) S.ln([[X - 0.16, Y + 0.303, 10.2 + k * 1.2], [X + 0.16, Y + 0.303, 10.2 + k * 1.2]], '#e2c98f', 0.35);
    // 위로 갈수록 가늘어지는 오벨리스크
    const z0 = 17.9, z1 = 82, a = 0.17, b = 0.105, V = (ux, uy, t) => { const d = a + (b - a) * t; return P(X + ux * d, Y + uy * d, z0 + (z1 - z0) * t); };
    const face = (u0, u1, c0, c1) => { const q = [V(...u0, 0), V(...u1, 0), V(...u1, 1), V(...u0, 1)], gr = g.createLinearGradient(0, q[2][1], 0, q[0][1]); gr.addColorStop(0, c0); gr.addColorStop(1, c1); poly(g, q, gr); };
    face([-1, 1], [1, 1], '#fbf7ee', '#ddd4c2'); face([1, 1], [1, -1], '#cfc6b6', '#a99f8e');
    if (mid) { g.strokeStyle = 'rgba(80,66,48,0.28)'; g.lineWidth = 0.35; g.beginPath(); for (let k = 1, n = fine ? 14 : 8; k < n; k++) for (const q of [[V(-1, 1, k / n), V(1, 1, k / n)], [V(1, 1, k / n), V(1, -1, k / n)]]) { g.moveTo(q[0][0], q[0][1]); g.lineTo(q[1][0], q[1][1]); } g.stroke(); }
    const tp = P(X, Y, z1 + 12); poly(g, [V(-1, 1, 1), V(1, 1, 1), tp], '#f3cf6a'); poly(g, [V(1, 1, 1), V(1, -1, 1), tp], '#a87a24'); S.K.shadow([X - 0.14, Y - 0.14, X + 0.14, Y + 0.14, 92]);
    S.crowd([[X + 0.75, Y + 0.1], [X + 0.68, Y + 0.3], [X - 0.2, Y + 0.75], [X + 0.2, Y + 0.8]]);
    S.rect(w - 0.5, h - 0.5, w - 0.1, h - 0.1, GRASS); tree(w - 0.3, h - 0.3, 0.8, 0); if (mid) { S.bench(w - 0.24, h * 0.4, false); S.bench(w * 0.36, h - 0.2); }
    out.light = [X, Y, 40];
  },
  garden({ g, P, S, tree, w, h, a, fine, mid }) {
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, hsl(a.hue ?? 108, 46, 43)); const c = hsl(38, 30, 74);
    // 구불구불한 산책로
    const cv = [], n = 30; for (let k = 0; k <= n; k++) { const t = k / n; cv.push([0.06 + t * (w - 0.12), h * 0.84 - t * h * 0.22 + Math.sin(t * 6.5) * 0.12]); } S.s([...cv.map(([x, y]) => [x, y - 0.07]), ...cv.slice().reverse().map(([x, y]) => [x, y + 0.07])], c);
    const px = w * 0.42, py = h * 0.45, spots = [];
    if (a.pond) {
      S.pond(px, py, w * 0.36, h * 0.33, c); S.pond(px, py, w * 0.31, h * 0.28, hsl(203, 56, 50)); const [x, y] = P(px, py), r = rng(3, w);
      if (mid) for (let k = 0; k < (fine ? 26 : 12); k++) { const t = 2.2 + r() * 1.6, d = 0.6 + r() * 0.3, u = x + Math.cos(t) * w * 9.9 * d, v = y + Math.sin(t) * h * 4.5 * d; ell(g, u, v, 1.5, 0.75, hsl(110, 38, 36)); if (k % 4 === 0) ell(g, u, v - 0.6, 0.7, 0.5, '#ffc4d8'); } // 연잎
      for (const [dx, dy] of [[6, 4], [10, 1], [-4, 7]]) { ell(g, x + dx, y + dy, 1.9, 0.9, '#fff'); ell(g, x + dx + 1.6, y + dy - 1.6, 0.7, 0.7, '#fff'); g.fillStyle = '#f0a020'; g.fillRect(x + dx + 2.1, y + dy - 1.7, 0.8, 0.4); }
      S.b(px - 0.05, py + 0.12, px + 0.05, h * 0.76, 0.6, 1, [28, 34, 46]); if (mid) S.fence([[px + 0.05, py + 0.12], [px + 0.05, h * 0.76]], 3); // 나무 데크
    }
    for (let i = 0; i < (a.trees || 8) * (mid ? 1.7 : 1.2); i++) { const x = 0.25 + ((i * 0.73) % 1) * (w - 0.5), y = 0.22 + ((i * 0.41 + 0.13 * i * i) % 1) * (h - 0.44); if (a.pond && Math.hypot((x - px) / (w * 0.36), (y - py) / (h * 0.36)) < 0.8) continue; const t = (x - 0.06) / (w - 0.12), wy = h * 0.84 - t * h * 0.22 + Math.sin(t * 6.5) * 0.12; if (Math.abs(y - wy) < 0.13 || (!a.pond && Math.hypot(x - w * 0.5, y - h * 0.4) < 0.42)) continue; spots.push([x, y, 0.8 + (i % 4) * 0.1, i % 3 === 1 ? 1 : 0]); }
    if (!a.pond) { // 수목원: 유리 온실
      spots.push([w * 0.5, h * 0.42, 0, 9]);
    }
    spots.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    if (mid) { S.flowers(0.15, h - 0.24, 0.75, h - 0.14, 0); S.flowers(w - 0.7, h - 0.5, w - 0.2, h - 0.38, 2); }
    if (mid) { S.bench(0.5, h * 0.7); S.bench(w * 0.8, h * 0.56); }
    S.crowd([[0.4, h * 0.8], [w * 0.5, h * 0.74], [w * 0.66, h * 0.62], [w * 0.7, h * 0.64], [w * 0.9, h * 0.6]]);
    for (const [x, y, s, k] of spots) {
      if (k !== 9) { tree(x, y, s, k); continue; }
      S.shade(x, y, 34, 17); S.b(x - 0.32, y - 0.26, x + 0.32, y + 0.26, 0, 7, [160, 18, 76]); S.K.windows(g, P, x - 0.32, y - 0.26, x + 0.32, y + 0.26, 0.5, 6, 6, 1, 'rgba(160,215,215,0.85)', 'rgba(120,175,180,0.85)', 0.85, 0.9); S.dome(x, y, 7, 15, 15, [168, 26, 68], 10); S.K.shadow([x - 0.3, y - 0.25, x + 0.3, y + 0.25, 16]);
    }
    if (mid) { S.lampPost(w * 0.25, h * 0.92); S.lampPost(w * 0.8, h * 0.8); for (let k = 0; k < 6; k++) S.shrub(0.2 + k * (w - 0.4) / 5, h - 0.09, 0.8); }
  },
  golf({ g, P, S, tree, box, roof, windows, fine, mid }) {
    S.rect(0.04, 0.04, 2.96, 2.96, hsl(104, 46, 34));
    const fw = [[0.25, 0.75], [0.8, 0.55], [1.5, 0.62], [2.2, 0.7], [2.85, 0.75], [2.94, 1.1], [2.85, 1.5], [2.2, 1.62], [1.6, 1.42], [1.0, 1.4], [0.45, 1.3], [0.2, 1.05]], sm = []; for (let k = 0; k < fw.length; k++) for (let j = 0; j < 6; j++) { const p = (q) => fw[(k + q + fw.length) % fw.length], t = j / 6, f = (i) => 0.5 * (2 * p(0)[i] + (p(1)[i] - p(-1)[i]) * t + (2 * p(-1)[i] - 5 * p(0)[i] + 4 * p(1)[i] - p(2)[i]) * t * t + (3 * p(0)[i] - p(-1)[i] - 3 * p(1)[i] + p(2)[i]) * t ** 3); sm.push([f(0), f(1)]); }
    S.s(sm, hsl(94, 52, 47)); g.save(); path(g, sm.map(([x, y]) => P(x, y))); g.clip(); for (let k = 0; k < 24; k++) if (k & 1) S.wall([[k * 0.125, 0, 0], [k * 0.125 + 0.125, 0, 0], [k * 0.125 + 0.125, 2, 0], [k * 0.125, 2, 0]], 'rgba(214,240,140,0.17)'); g.restore(); // 깎은 줄무늬
    if (mid) S.s([[1.0, 1.55], [1.06, 1.5], [1.9, 1.72], [2.6, 1.62], [2.62, 1.68], [1.9, 1.8]], hsl(40, 14, 70)); // 카트 도로
    S.pond(1.6, 2.15, 0.55, 0.4, hsl(203, 56, 48));
    for (const [x, y, r] of [[0.9, 1.0, 0.2], [2.25, 1.38, 0.22], [2.35, 0.88, 0.16], [1.55, 0.78, 0.13]]) { const [u, v] = P(x, y); if (mid) ell(g, u, v - 0.5, r * 32 + 1.4, r * 13 + 1, hsl(98, 44, 32)); S.pond(x, y, r, r * 0.8, hsl(42, 50, 76)); }
    S.pond(2.68, 1.12, 0.3, 0.26, hsl(100, 56, 54)); const [px, py] = P(2.7, 1.1); ell(g, px, py, 1, 0.5, '#22301a'); line(g, [[px, py], [px, py - 22]], '#f4f4f4', 0.9); poly(g, [[px, py - 22], [px + 9, py - 19.6], [px, py - 16]], '#e53935'); poly(g, [[px, py - 19], [px + 9, py - 19.6], [px, py - 16]], '#b71c1c');
    for (const [x, y, s, k] of [[0.35, 0.3, 1, 0], [0.75, 0.24, 0.85, 1], [1.2, 0.3, 1, 0], [1.75, 0.22, 0.9, 0], [2.2, 0.32, 0.8, 1], [2.6, 0.3, 1, 1], [0.24, 1.7, 0.85, 0], [1.0, 1.75, 0.9, 0]].slice(0, mid ? 8 : 6)) tree(x, y, s, k);
    box(g, P, 0.2, 2.2, 0.85, 2.75, 0, 12, [28, 30, 82]); windows(g, P, 0.2, 2.2, 0.85, 2.75, 1, 10, 4, 1, 'rgba(120,180,210,0.85)', 'rgba(90,140,170,0.85)', 0.7, 0.65); roof(g, P, 0.15, 2.15, 0.9, 2.8, 12, 7, [10, 45, 40], true); S.rect(0.9, 2.2, 1.12, 2.8, hsl(36, 26, 72));
    const cart = (x, y) => { S.shade(x + 0.05, y + 0.04, 5); S.b(x, y, x + 0.14, y + 0.08, 0.8, 2, [0, 0, 94]); for (const d of [0.02, 0.12]) S.ln([[x + d, y + 0.07, 2.8], [x + d, y + 0.07, 5.4]], '#4a5157', 0.4); S.b(x, y, x + 0.14, y + 0.08, 5.4, 0.7, [210, 40, 50]); }; cart(1.0, 2.3); if (mid) { cart(1.0, 2.46); cart(1.9, 1.7); S.flowers(0.24, 2.82, 0.84, 2.9, 1); }
    tree(2.45, 2.2, 0.9, 1); tree(2.7, 2.5, 1, 0); if (mid) { tree(2.2, 2.7, 0.85, 0); tree(1.5, 2.78, 0.8, 1); }
    S.crowd([[2.55, 1.18], [2.62, 1.26], [1.3, 1.1]]);
  },
  zoo({ g, P, S, tree, box, roof, windows, fine, mid }) {
    const G = hsl(106, 44, 44); S.rect(0.04, 0.04, 2.96, 2.96, G); const c = hsl(38, 28, 74); S.rect(1.36, 0.06, 1.64, 2.94, c); S.rect(0.06, 1.62, 1.4, 1.84, c); S.rect(1.6, 1.46, 2.94, 1.62, c);
    const pen = (x0, y0, x1, y1, col) => { S.rect(x0, y0, x1, y1, col); S.fence([[x0, y1], [x0, y0], [x1, y0]], 5); return () => S.fence([[x1, y0], [x1, y1], [x0, y1]], 5); };
    const leg = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y - h, w, h); };
    let close = pen(0.12, 0.12, 1.28, 1.5, hsl(108, 38, 46)); // 홍학 연못
    S.pond(0.66, 0.78, 0.5, 0.36, hsl(200, 52, 50)); for (const [x, y] of [[0.4, 0.8], [0.56, 0.68], [0.7, 0.9], [0.85, 0.74], [0.6, 1.0]]) { const [a, b] = P(x, y); line(g, [[a, b], [a, b - 4]], '#e08a7a', 0.4); ell(g, a, b - 5, 2, 1.3, '#ff8fa3'); g.strokeStyle = '#ff8fa3'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(a + 1.5, b - 5.4); g.quadraticCurveTo(a + 3.2, b - 7, a + 1.8, b - 8.6); g.stroke(); g.fillStyle = '#30252a'; g.fillRect(a + 2, b - 9, 0.9, 0.7); }
    tree(0.3, 0.34, 0.85, 0); tree(1.1, 0.35, 0.85, 1); close();
    close = pen(1.72, 0.12, 2.88, 1.36, hsl(52, 40, 58)); // 기린·얼룩말 초원
    const giraffe = (x, y, f = 1) => { const [a, b] = P(x, y), r = rng(x, y), C = '#e3b257'; S.shade(x, y, 9); g.save(); g.translate(a, b); g.scale(f, 1); for (const d of [-4.5, -3, 2.4, 4]) leg(d, 0, 1, 8, '#c99a45'); ell(g, 0, -9.5, 5.6, 3, C); poly(g, [[3, -11], [5.4, -9], [8, -22], [6.3, -23]], C); poly(g, [[6, -23.4], [8, -24], [11, -22.4], [10.4, -21.2], [7, -21.4]], C); line(g, [[7, -24], [7, -26]], '#7a5a36', 0.5); line(g, [[-5.4, -10], [-6.6, -6]], '#7a5a36', 0.5); g.fillStyle = '#9a6a2c'; for (let k = 0; k < (fine ? 16 : 8); k++) { const t = r(); if (t < 0.6) g.fillRect(-4.4 + r() * 8.4, -11.4 + r() * 3.4, 1.2, 0.9); else { const v = r(); g.fillRect(4 + v * 2.8, -11 - v * 10, 0.9, 1.1); } } g.restore(); };
    const zebra = (x, y) => { const [a, b] = P(x, y); S.shade(x, y, 7); for (const d of [-3.4, -2.2, 1.8, 3]) leg(a + d, b, 0.8, 4, '#e8e8e4'); ell(g, a, b - 5, 4.2, 2.1, '#f6f6f2'); poly(g, [[a + 2.4, b - 6.4], [a + 4, b - 5], [a + 6.8, b - 8.4], [a + 5, b - 9.6]], '#f6f6f2'); g.strokeStyle = '#26262a'; g.lineWidth = 0.55; g.beginPath(); for (let k = -3; k < 4; k++) { g.moveTo(a + k * 1.1, b - 6.8); g.lineTo(a + k * 1.1 + 0.3, b - 3.4); } g.moveTo(a + 3.4, b - 7.8); g.lineTo(a + 4.8, b - 6.8); g.stroke(); };
    tree(2.7, 0.32, 0.9, 0); giraffe(2.1, 0.5); giraffe(2.52, 0.76, -1); zebra(2.0, 0.98); zebra(2.45, 1.16); close();
    S.crowd([[1.5, 0.5], [1.44, 0.8], [1.56, 1.1], [1.48, 1.7], [1.55, 2.1], [1.46, 2.4], [1.0, 1.72], [2.2, 1.54]]);
    close = pen(1.72, 1.7, 2.88, 2.88, hsl(34, 36, 62)); S.pond(2.58, 2.0, 0.24, 0.17, hsl(200, 50, 46));
    const elephant = (x, y, q) => { const [a, b] = P(x, y); S.shade(x, y, 14 * q); g.save(); g.translate(a, b); g.scale(q, q); for (const d of [-6.5, -4, 2.5, 5]) leg(d, 0.4, 2.6, 7, '#767d87'); const c = g.createRadialGradient(-3, -13, 1, 0, -9, 13); c.addColorStop(0, '#b9c0c8'); c.addColorStop(1, '#767d87'); ell(g, 0, -9.5, 9.4, 6, c); ell(g, 9, -12, 4.2, 4.2, '#a2a9b2'); ell(g, 6.8, -12, 2.8, 3.8, '#8b929c'); g.strokeStyle = '#959ca6'; g.lineWidth = 1.9; g.beginPath(); g.moveTo(12.2, -11.4); g.quadraticCurveTo(14.6, -6, 12.6, -1.6); g.stroke(); line(g, [[11.4, -8.8], [14.6, -7.6]], '#fff8e6', 0.8); g.fillStyle = '#23272c'; g.fillRect(10.6, -13.4, 0.8, 0.8); g.restore(); };
    if (mid) S.shrub(1.84, 1.84); elephant(2.12, 2.2, 1); if (mid) elephant(2.45, 2.5, 0.62); if (mid) { S.b(1.8, 2.6, 1.98, 2.76, 0, 3, [30, 12, 56]); } close();
    box(g, P, 0.2, 2.2, 0.9, 2.8, 0, 14, [20, 50, 58]); windows(g, P, 0.2, 2.2, 0.9, 2.8, 2, 10, 4, 1, 'rgba(120,180,200,0.85)', 'rgba(90,140,160,0.85)', 0.55, 0.6); roof(g, P, 0.15, 2.15, 0.95, 2.85, 14, 7, [150, 35, 34], true);
    tree(0.3, 1.98, 0.8, 0); tree(1.12, 2.05, 0.9, 0); tree(1.15, 2.7, 0.9, 1);
    if (mid) { S.flowers(0.94, 2.3, 1.0, 2.8, 3); S.lampPost(1.34, 1.56); S.lampPost(1.68, 1.66); S.bench(1.3, 2.3, false); for (const [x, y] of [[1.33, 0.9], [1.68, 0.9]]) { S.ln([[x, y, 0], [x, y, 5]], '#6b4a2b', 0.7); S.b(x - 0.05, y - 0.01, x + 0.05, y, 4, 3, [36, 44, 62]); } }
    S.b(1.32, 2.9, 1.36, 2.94, 0, 13, [28, 36, 44]); S.b(1.64, 2.9, 1.68, 2.94, 0, 13, [28, 36, 44]); S.b(1.29, 2.9, 1.71, 2.94, 13, 4.6, [140, 38, 38]);
  },
  radar({ g, P, S, box, cyl, windows, shadow, fine, mid }, out) {
    S.rect(0.04, 0.04, 1.96, 1.96, hsl(92, 26, 46)); S.rect(0.12, 1.0, 1.9, 1.16, hsl(220, 5, 44)); S.pond(1.3, 1.25, 0.72, 0.72, hsl(40, 6, 66)); if (mid) S.fence([[0.06, 1.94], [0.06, 0.06], [1.94, 0.06]], 5, '#98a2aa');
    box(g, P, 0.2, 0.2, 0.9, 0.9, 0, 10, [210, 6, 74]); windows(g, P, 0.2, 0.2, 0.9, 0.9, 2, 7, 4, 1, 'rgba(110,160,190,0.85)', 'rgba(80,120,150,0.85)', 0.7, 0.6);
    cyl(g, P, 0.55, 0.55, 10, 1.8, 10, [0, 0, 66]); // 접시 안테나
    { const [x, y] = P(0.55, 0.55, 26), c = g.createRadialGradient(x - 3, y - 2, 0, x, y, 12); c.addColorStop(0, '#aeb7c1'); c.addColorStop(0.7, '#dfe5ea'); c.addColorStop(1, '#ffffff'); g.save(); g.translate(x, y); g.rotate(-0.5); ell(g, 0.8, 1.6, 11, 5, '#7b858f'); g.restore(); ell(g, x, y, 11, 5, c, -0.5); if (mid) { g.strokeStyle = 'rgba(60,74,88,0.4)'; g.lineWidth = 0.3; for (const k of [0.35, 0.7]) { g.beginPath(); g.ellipse(x, y, 11 * k, 5 * k, -0.5, 0, TAU); g.stroke(); } } line(g, [[x - 7, y + 3], [x - 5, y - 9], [x + 7, y - 4]], '#6b757f', 0.7); ell(g, x - 5, y - 9, 1.3, 1.3, '#d8412f'); }
    S.shade(1.3, 1.25, 25, 12, 0.35); cyl(g, P, 1.3, 1.25, 0, 14, 11, [0, 0, 86]);
    { const [x, y] = P(1.3, 1.25, 23), R = 15.5, c = g.createRadialGradient(x - 6, y - 7, 1, x, y, R * 1.2); c.addColorStop(0, '#ffffff'); c.addColorStop(0.55, '#e3e8ed'); c.addColorStop(1, '#98a4b0'); ell(g, x, y, R, R, c); if (mid) { g.save(); g.beginPath(); g.arc(x, y, R, 0, TAU); g.clip(); g.strokeStyle = 'rgba(80,96,112,0.34)'; g.lineWidth = 0.35; const n = fine ? 7 : 5; g.beginPath(); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const F = (u, v) => { const X = (u + v * 0.5) / n, Y = (v * 0.866) / n, d = Math.hypot(X, Y); if (d > 1) return null; const s = d ? Math.sin(d * 1.5) / d : 1; return [x + X * R * s, y + Y * R * s]; }; const p = F(i, j); if (!p) continue; for (const q of [F(i + 1, j), F(i, j + 1), F(i + 1, j - 1)]) if (q) { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); } } g.stroke(); g.restore(); } } // 삼각 패널 레이돔
    shadow([1.0, 0.95, 1.6, 1.55, 38]); out.light = [1.3, 1.25, 40]; if (mid) { S.b(0.3, 1.4, 0.7, 1.6, 0, 6, [90, 12, 54]); S.shrub(0.3, 1.8); S.shrub(1.75, 0.3); }
  },
};

// 다리 달린 급수탑: 콘크리트 기초 → 가새 → 리벳 띠 두른 탱크 → 지붕
function waterTower(z, r, th, taper, cone) {
  return ({ g, P, S, cyl, fine, mid, shadow }) => {
    S.rect(0.08, 0.08, 0.92, 0.92, hsl(36, 8, 66)); S.shade(0.5, 0.5, 20, 10, 0.34);
    const f = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]], A = (k, t) => { const [x, y] = f[k % 4], q = 1 + (taper - 1) * t; return [0.5 + (x - 0.5) * q, 0.5 + (y - 0.5) * q, z * t]; };
    for (const [x, y] of f) S.b(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0, 1.4, [36, 6, 72]);
    for (const k of [0, 1, 3, 2]) { S.ln([A(k, 0), A(k, 1)], '#4d5660', 1.9); S.ln([A(k, 0), A(k, 1)], '#96a1ac', 0.8); }
    for (const t of [0, 0.5]) for (let k = 0; k < 4; k++) { S.ln([A(k, t + 0.5), A(k + 1, t + 0.5)], '#6b7681', 0.7); if (mid) { S.ln([A(k, t), A(k + 1, t + 0.5)], '#7f8a95', 0.4); S.ln([A(k + 1, t), A(k, t + 0.5)], '#7f8a95', 0.4); } }
    S.ln([[0.5, 0.5, 0], [0.5, 0.5, z]], '#5d8fb5', 2.2); S.ln([[0.49, 0.5, 0], [0.49, 0.5, z]], '#b4d4ea', 0.6);
    const [x, y] = P(0.5, 0.5, z); cyl(g, P, 0.5, 0.5, z, r, th, [205, 50, 60]);
    g.strokeStyle = 'rgba(16,50,84,0.34)'; g.lineWidth = 0.45; for (let q = 0; q <= th; q += th / 4) { g.beginPath(); g.ellipse(x, y - q, r, r / 2, 0, 0, Math.PI); g.stroke(); }
    if (mid) { g.beginPath(); for (let k = 1; k < 8; k++) { const t = (k / 8) * Math.PI, u = x + Math.cos(t) * r, v = y + Math.sin(t) * r / 2; g.moveTo(u, v); g.lineTo(u, v - th); } g.stroke(); }
    // 난간 통로
    g.strokeStyle = '#d7dde2'; g.lineWidth = 0.5; for (const q of [0, 2.6]) { g.beginPath(); g.ellipse(x, y - q, r + 1.8, r / 2 + 0.9, 0, 0, Math.PI); g.stroke(); } g.beginPath(); for (let k = 0; k <= 12; k++) { const t = (k / 12) * Math.PI, u = x + Math.cos(t) * (r + 1.8), v = y + Math.sin(t) * (r / 2 + 0.9); g.moveTo(u, v); g.lineTo(u, v - 2.6); } g.stroke();
    // 지붕
    const ty = y - th, hh = cone ? 9 : 5, q = g.createLinearGradient(x - r, 0, x + r, 0); q.addColorStop(0, hsl(205, 42, 74)); q.addColorStop(0.35, hsl(205, 44, 82)); q.addColorStop(1, hsl(205, 46, 46));
    g.fillStyle = q; g.beginPath(); if (cone) { g.moveTo(x - r - 0.8, ty); g.lineTo(x, ty - hh - 2); g.lineTo(x + r + 0.8, ty); } else g.ellipse(x, ty, r, hh + r / 2, 0, Math.PI, 0); g.ellipse(x, ty, r + (cone ? 0.8 : 0), r / 2, 0, 0, Math.PI); g.closePath(); g.fill();
    if (mid && cone) { g.strokeStyle = 'rgba(20,56,90,0.28)'; g.lineWidth = 0.35; g.beginPath(); for (let k = 1; k < 9; k++) { const t = (k / 9) * Math.PI; g.moveTo(x, ty - hh - 2); g.lineTo(x + Math.cos(t) * r, ty + Math.sin(t) * r / 2); } g.stroke(); }
    if (mid) { const u = x - r * 0.62, v = y + r * 0.39; for (const d of [-0.7, 0.7]) line(g, [[u + d, v + z], [u + d, v - th]], '#e3e8ec', 0.35); g.strokeStyle = '#e3e8ec'; g.lineWidth = 0.3; g.beginPath(); for (let k = 0; k < z + th; k += 1.8) { g.moveTo(u - 0.7, v + z - k); g.lineTo(u + 0.7, v + z - k); } g.stroke(); S.shrub(0.15, 0.85, 0.8); S.shrub(0.86, 0.18, 0.8); }
    if (fine) { ell(g, x, y - th * 0.5 + r * 0.42, 3.6, 3.6, 'rgba(255,255,255,0.85)'); g.beginPath(); g.moveTo(x, y - th * 0.5 + r * 0.42 - 2.6); g.quadraticCurveTo(x + 3.2, y - th * 0.5 + r * 0.42 + 1.4, x, y - th * 0.5 + r * 0.42 + 2.2); g.quadraticCurveTo(x - 3.2, y - th * 0.5 + r * 0.42 + 1.4, x, y - th * 0.5 + r * 0.42 - 2.6); g.fillStyle = '#2f7fb8'; g.fill(); }
    shadow([0.3, 0.3, 0.7, 0.7, z + th]);
  };
}
function K_roof(S, x0, y0, x1, y1, z, rh, c) { S.K.bits(() => S.K.roof(S.g, S.P, x0, y0, x1, y1, z, rh, c, true)); }

// ───────── 공항·항구에 더하는 소품 (detail 3 이상) ─────────
// 원래 그림 위에 얹으므로 빈 땅이나 화면 앞쪽에만 놓는다
export function extras(K, g, P, kind, w, h, a) {
  if (K.D < 3) return;
  const S = props(K, g, P), fine = K.D >= 6, mid = K.D >= 4, tree = (x, y, s, k) => K.tree(g, P, x, y, s, k);
  const truck = (x, y, c, cab = [210, 8, 84]) => { S.shade(x + 0.12, y + 0.05, 7); S.b(x, y, x + 0.18, y + 0.1, 1, 4.4, c); S.b(x + 0.19, y + 0.005, x + 0.26, y + 0.095, 1, 3.2, cab); for (const d of [0.04, 0.14, 0.23]) { const [u, v] = P(x + d, y + 0.105, 0.9); ell(g, u, v, 0.8, 1, '#1b1e22'); } S.wall([[x + 0.262, y + 0.02, 2.6], [x + 0.262, y + 0.08, 2.6], [x + 0.262, y + 0.08, 3.9], [x + 0.262, y + 0.02, 3.9]], '#33475a'); };
  if (kind === 'airport') {
    const sm = !!a.small, tx1 = w * (sm ? 0.6 : 0.68), ay = sm ? 0.95 : 1.1, th = sm ? 14.5 : 19.5, n = sm ? 5 : 11;
    for (let k = 0; k < n; k++) { const x = 0.5 + (k * (tx1 - 0.7)) / n; S.wall([[x, 0.3, th], [x + 0.12, 0.3, th], [x + 0.12, ay - 0.15, th], [x, ay - 0.15, th]], k & 1 ? '#8fb4ca' : '#a9cadb'); S.ln([[x, 0.3, th], [x, ay - 0.15, th]], '#eef4f7', 0.5); } // 천창
    if (mid) { for (let k = 0; k < (sm ? 2 : 5); k++) truck(0.95 + k * ((tx1 - 1.0) / (sm ? 2 : 5)), ay + 0.24, k & 1 ? [44, 70, 56] : [210, 50, 48]); }
    const px0 = tx1 + 0.3, px1 = w - (sm ? 1.2 : 1.7), cs = [0, 210, 45, 140, 0, 220];
    if (mid) for (let r = 0; r < 2; r++) for (let x = px0 + 0.08, k = 0; x < px1 - 0.1; x += 0.16, k++) if ((k * 5 + r * 3) % 7 > 1) S.b(x, 0.27 + r * 0.32, x + 0.08, 0.44 + r * 0.32, 0.5, 2.2, [cs[(k + r) % 6], k % 4 ? 50 : 4, k % 4 ? 48 : 82]);
    for (const [x, y] of [[w - 0.35, 0.35], [w - 0.4, 1.15], [w - 0.75, 1.3]]) tree(x, y, 0.8, 0);
    if (mid) for (let x = 0.7; x < w - 0.3; x += 1.1) S.shrub(x, h - 0.07, 0.8);
  } else if (kind === 'port' || kind === 'megaport') {
    const big = !!a.big; if (mid) { for (let k = 0; k < (big ? 4 : 1); k++) truck(0.5 + k * 0.95, h - 0.56, [[205, 60, 44], [8, 60, 46], [42, 70, 50], [140, 40, 38]][k]); for (let x = 0.4; x < w; x += big ? 1.3 : 1.1) S.lampPost(x, h - 0.2, 16); }
    const col = big ? '#c2592a' : '#c98f1d', H0 = big ? 52 : 34; // 크레인 가새·운전실
    for (const cx of big ? [3.9, 4.7, 5.5] : [2.45]) { for (let k = 0; k < 3; k++) { const z0 = (H0 * k) / 3, z1 = (H0 * (k + 1)) / 3; S.ln([[cx, h - 0.91, z0], [cx, h - 0.37, z1]], col, 0.7); if (mid) S.ln([[cx, h - 0.37, z0], [cx, h - 0.91, z1]], col, 0.7); } S.b(cx - 0.07, h - 0.62, cx + 0.07, h - 0.5, H0 - 5, 4.5, [205, 24, 72]); }
    if (fine) { S.person(1.3, h - 0.3, 1); S.person(1.9, h - 0.26, 2); S.person(0.6, h - 0.28, 3); }
  }
}

// ───────── 상자형 시설 꾸미기 (detail 4 이상) ─────────
// 본체를 그린 뒤 앞쪽 두 면에 현관·화단·가로등을 놓는다. m: 본체와 대지 경계 사이 여백, H: 본체 높이
export function dress(K, g, P, w, h, m, H, hue, seedKey, signed = false) {
  if (K.D < 4) return;
  const S = props(K, g, P), r = rng(w, h, H, seedKey), y = h - m, x = w - m, fine = K.D >= 6, c = w / 2, dw = Math.min(0.16, w * 0.1), dh = signed ? Math.max(3.4, Math.min(8, H * 0.3 - 1.2)) : Math.min(8, H * 0.5); // 간판 글자를 가리지 않게
  // 현관: 유리문 + 차양 + 계단
  const door = [[c - dw, y + 0.004, 0], [c + dw, y + 0.004, 0], [c + dw, y + 0.004, dh], [c - dw, y + 0.004, dh]], a = P(c, y, dh), b = P(c, y, 0), q = g.createLinearGradient(0, a[1], 0, b[1]); q.addColorStop(0, '#a9c6d6'); q.addColorStop(1, '#2c3c49');
  S.wall(door, q); K.lamp(door.map((p) => P(...p))); S.ln([[c, y + 0.005, 0], [c, y + 0.005, dh]], 'rgba(240,244,246,0.8)', 0.5);
  S.b(c - dw - 0.04, y, c + dw + 0.04, y + 0.07, dh, 1, [hue, 14, 46]); S.b(c - dw - 0.02, y, c + dw + 0.02, y + 0.06, 0, 0.7, [36, 6, 78]);
  const L = w > 1 ? 2 : 1;
  for (const [u0, u1] of [[m, c - dw - 0.07], [c + dw + 0.07, x]]) { if (u1 - u0 < 0.08) continue; S.hedge(u0, y + 0.03, u1, y + 0.075, 2); if (fine) for (let k = 0, n = Math.round((u1 - u0) * 9); k < n; k++) { const f = FLOWER[(r() * 6) | 0], [px, py] = P(u0 + r() * (u1 - u0), y + 0.05, 2.4); ell(g, px, py, 0.6, 0.45, hsl(f[0], f[1], f[2])); } }
  S.hedge(x + 0.03, m, x + 0.075, y - 0.02, 2);
  for (let k = 0; k < L; k++) S.lampPost(m + 0.02 + k * (w - 2 * m - 0.04), y + 0.09, 9);
  if (fine) { S.person(c + dw + 0.02, y + 0.09, 1); if (w > 1) { S.person(c - dw - 0.1, y + 0.1, 2); S.person(w * 0.8, y + 0.1, 3); } }
}

// 반구 지붕 하나 (박물관·시청 등)
export function domeCap(K, g, P, x, y, z, a, b, c) { props(K, g, P).dome(x, y, z, a, b, c, 10); }

// 낮은 지붕 위 환기 장치 (detail 4 이상)
export function roofKit(K, g, P, w, h, m, H) {
  if (K.D < 4) return;
  const S = props(K, g, P), r = rng(w, h, H, 3), n = Math.max(1, Math.round(w * h * 0.7));
  for (let k = 0; k < n; k++) { const x = m + 0.1 + r() * (w - 2 * m - 0.34), y = m + 0.08 + ((k + r() * 0.5) / n) * (h - 2 * m - 0.3); S.b(x, y, x + 0.16, y + 0.12, H, 2.6, [210, 5, 72]); const [a, b] = P(x + 0.08, y + 0.06, H + 2.6); ell(g, a, b, 2.1, 1.05, '#59636c'); if (K.D >= 6) { line(g, [[a - 1.8, b], [a + 1.8, b]], '#aab3bb', 0.3); line(g, [[a, b - 0.9], [a, b + 0.9]], '#aab3bb', 0.3); } }
}
