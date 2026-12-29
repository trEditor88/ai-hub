// 건물/나무 스프라이트를 오프스크린 캔버스에 한 번 그려 캐시
// 그래픽 품질(detail)에 따라 음영·유리 반사·재질 질감이 더해지고, 밤에는 창문이 켜진 야간판을 따로 만든다
import { TW, TH, BUILDINGS } from './config.js';
import { mulberry32 } from './world.js';
import { textures } from './gfx.js';
import { material, glassPanes, treeUltra, ultraZone, ZONE_MAXH } from './sprites_ultra.js';
import { surf, pool, facility, extras, dress, domeCap, roofKit } from './sprites_facility.js';
import { corpHeight, signCap } from './sprites_corp.js';
import { civicHeight } from './sprites_civic.js';
import { zoneLot, lotHeight, siteDraw } from './sprites_zone.js';
import { CAP } from './cap3d.js';
import { drawRuin, ruinKey, ruinHeight } from './sprites_ruin.js';

let SCALE = 2;      // 스프라이트 해상도 배율
let DETAIL = 1;     // 1=기본 2=음영·반사 3=질감·난간·창틀 4=층 띠·옥상 설비·창 색 변화
const cache = new Map();
let rec = null;     // 지금 그리는 스프라이트의 상자(그림자용)·창문(야간 조명용) 기록
let ups = null;     // 눈이 앉는 윗면과 그것을 가리는 벽을 그린 순서대로 적은 목록 (울트라, snow.js)
let pat = null;     // 지금 그리는 스프라이트 캔버스용 질감 패턴

// 밤 색조(곱하기). 렌더러가 지면에 쓰는 값과 같아야 건물과 땅의 밝기가 맞는다
export const NIGHT_TINT = [74, 88, 138];

// 3D 보기: fn 안에서 부른 zoneSprite·buildingSprite·treeSprite 가 그림 대신 도형 목록({ prims, emit })을 돌려준다.
// 모양이 가장 풍부한 디테일 6 기준으로 받아 적고, 2D 스프라이트 캐시와 품질 설정은 건드리지 않는다
export function capture3d(fn) {
  const keep = [SCALE, DETAIL];
  SCALE = 1; DETAIL = 6; CAP.on = true;
  try { return fn(); } finally { [SCALE, DETAIL] = keep; CAP.on = false; }
}

export function setSpriteQuality(scale, detail) {
  if (scale === SCALE && detail === DETAIL) return;
  SCALE = scale; DETAIL = detail;
  cache.clear();
}

export const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;

function poly(g, pts, fill) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

// 면에 콘크리트 질감을 soft-light로 입힌다 (detail 3)
function grain(g, pts, alpha = 0.55) {
  if (!pat) return;
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = alpha;
  poly(g, pts, pat);
  g.restore();
}

function vgrad(g, yTop, yBot, cTop, cBot) {
  const grd = g.createLinearGradient(0, yTop, 0, yBot);
  grd.addColorStop(0, cTop);
  grd.addColorStop(1, cBot);
  return grd;
}

// 상자: 바닥 사각형 (x0,y0)-(x1,y1), 높이 z0~z0+h, 색 [hue,sat,light]
function box(g, P, x0, y0, x1, y1, z0, h, [hu, sa, li], topL = 10) {
  if (P.o) return box(g, P.o, y0, x0, y1, x1, z0, h, [hu, sa, li], topL); // 옆으로 돌려 세운 건물 (make 의 flip)
  const top = z0 + h;
  if (CAP.on) { CAP.box(x0, y0, x1, y1, z0, h, [hu, sa, li], topL); roofUnits(g, P, x0, y0, x1, y1, z0, h, top, topL); return; }
  if (rec) rec.boxes.push([x0, y0, x1, y1, z0 + h]);
  // 프로 이상: 화면 앞쪽 세로 모서리를 둥글게 깎는다 (e = 모서리 반경, 타일 단위).
  // 모서리는 바닥면 위의 1/4 원을 꺾은선으로 근사 → 같은 점 목록으로 벽·옥상·층 띠를 모두 그릴 수 있다
  let e = DETAIL >= 5 && h >= 6 ? Math.min(DETAIL >= 6 ? 0.035 : 0.07, (x1 - x0) * 0.2, (y1 - y0) * 0.2) : 0;
  if (e < 0.008) e = 0;
  const arc = (z) => {
    if (!e) return [P(x1, y1, z)];
    const out = [];
    for (let k = 0; k <= 6; k++) { const a = (Math.PI / 2) * (1 - k / 6); out.push(P(x1 - e + e * Math.cos(a), y1 - e + e * Math.sin(a), z)); }
    return out; // (x1-e, y1) → (x1, y1-e)
  };
  const front = (z) => [P(x0, y1, z), ...arc(z), P(x1, y0, z)];
  const L = [P(x0, y1, z0), P(x1 - e, y1, z0), P(x1 - e, y1, top), P(x0, y1, top)];
  const R = [P(x1, y1 - e, z0), P(x1, y0, z0), P(x1, y0, top), P(x1, y1 - e, top)];
  const T = [P(x0, y0, top), P(x1, y0, top), ...arc(top).reverse(), P(x0, y1, top)];
  if (ups) ups.push({ up: -1, q: [P(x0, y1, z0), ...arc(z0), P(x1, y0, z0), P(x1, y0, top), P(x0, y0, top), P(x0, y1, top)] }, { up: 0, q: T });
  if (DETAIL < 2) {
    poly(g, L, hsl(hu, sa, li));
    poly(g, R, hsl(hu, sa, li - 13));
    poly(g, T, hsl(hu, sa, li + topL));
    return;
  }
  // 벽: 위는 밝고 땅에 가까울수록 어두워짐(앰비언트 오클루전)
  const ao = z0 === 0 ? 8 : 3;
  const yT = P(x0, y1, top)[1], yB = P(x1, y1, z0)[1], yRT = P(x1, y0, top)[1];
  poly(g, L, vgrad(g, yT, yB, hsl(hu, sa, li + 4), hsl(hu, sa, li - ao)));
  poly(g, R, vgrad(g, yRT, yB, hsl(hu, sa, li - 11), hsl(hu, sa, li - 13 - ao)));
  if (e) {
    // 둥근 모서리 띠: 왼쪽 벽 색 → 빛 받는 능선 → 오른쪽 벽 색으로 가로 그러데이션
    const a0 = arc(z0), a1 = arc(top).reverse();
    const xa = a0[0][0], xb = a0[a0.length - 1][0];
    const cg = g.createLinearGradient(xa, 0, xb, 0);
    cg.addColorStop(0, hsl(hu, sa, li + 1));
    cg.addColorStop(0.32, hsl(hu, sa, Math.min(96, li + 9)));
    cg.addColorStop(1, hsl(hu, sa, li - 12));
    poly(g, a0.concat(a1), cg);
    // 땅에 가까울수록 어둡게 (벽과 같은 접지 음영)
    poly(g, a0.concat(a1), vgrad(g, yT, yB, 'rgba(0,0,0,0)', `rgba(0,0,0,${ao / 100})`));
  }
  const fp = P(x1, y1, top);
  const tg = g.createLinearGradient(T[0][0], T[0][1], fp[0], fp[1]);
  tg.addColorStop(0, hsl(hu, sa, li + topL + 3));
  tg.addColorStop(1, hsl(hu, sa, li + topL - 3));
  poly(g, T, tg);
  if (DETAIL >= 3) {
    grain(g, L, DETAIL >= 6 ? 0.28 : 0.55); grain(g, R, DETAIL >= 6 ? 0.28 : 0.55); grain(g, T, 0.7);
    if (DETAIL >= 6 && h >= 5) material(g, P, x0, y0, x1, y1, z0, h, [hu, sa, li]);
    // 옥상 난간: 안쪽을 한 톤 낮춰 테두리가 보이게
    if (h >= 9 && topL > 0) {
      const e = Math.min(0.04, (x1 - x0) * 0.12);
      poly(g, [P(x0 + e, y0 + e, top), P(x1 - e, y0 + e, top), P(x1 - e, y1 - e, top), P(x0 + e, y1 - e, top)], hsl(hu, sa * 0.6, li + topL - 8));
      grain(g, [P(x0 + e, y0 + e, top), P(x1 - e, y0 + e, top), P(x1 - e, y1 - e, top), P(x0 + e, y1 - e, top)], 0.8);
    }
  }
  if (DETAIL >= 4 && h >= 16) {
    // 층 띠: 약 9px(한 층)마다 가는 수평선 — 고층 건물의 규모감
    g.strokeStyle = hsl(hu, sa, li - 26, 0.2); g.lineWidth = 0.4;
    g.beginPath();
    for (let z = z0 + 9; z < top - 3; z += 9) {
      const f = front(z);
      g.moveTo(f[0][0], f[0][1]); for (let k = 1; k < f.length; k++) g.lineTo(f[k][0], f[k][1]);
    }
    g.stroke();
  }
  roofUnits(g, P, x0, y0, x1, y1, z0, h, top, topL);
  // 모서리 하이라이트
  g.strokeStyle = hsl(hu, sa, Math.min(97, li + 24), 0.5);
  g.lineWidth = 0.5;
  g.beginPath();
  const ft = front(top);
  g.moveTo(ft[0][0], ft[0][1]); for (let k = 1; k < ft.length; k++) g.lineTo(ft[k][0], ft[k][1]);
  if (!e) { const c = P(x1, y1, z0); g.moveTo(c[0], c[1]); g.lineTo(fp[0], fp[1]); }
  g.stroke();
}

// 창문: 왼쪽 면(y=y1)과 오른쪽 면(x=x1)
// 옥상 설비: 실외기·환기탑 (좌표 해시로 위치 고정)
function roofUnits(g, P, x0, y0, x1, y1, z0, h, top, topL) {
  if (!(DETAIL >= 4 && h >= 20 && topL > 0 && x1 - x0 > 0.3 && y1 - y0 > 0.3)) return;
  const r = mulberry32(((x0 * 131 + y0 * 71 + h * 7 + z0) * 1000) | 0);
  const n = 1 + ((r() * 3) | 0);
  for (let k = 0; k < n; k++) {
    const sz = 0.05 + r() * 0.06;
    const ux = x0 + (x1 - x0 - sz) * (0.15 + r() * 0.7), uy = y0 + (y1 - y0 - sz) * (0.15 + r() * 0.7);
    box(g, P, ux, uy, ux + sz, uy + sz, top, 2 + r() * 4, [210, 6, 70 + r() * 14], 8);
  }
}

function windows(g, P, x0, y0, x1, y1, z0, h, cols, rows, colorL, colorR, wFrac = 0.5, hFrac = 0.45) {
  if (P.o) return windows(g, P.o, y0, x0, y1, x1, z0, h, cols, rows, colorL, colorR, wFrac, hFrac);
  if (CAP.on) { CAP.wins(x0, y0, x1, y1, z0, h, cols, rows, colorL, wFrac, hFrac); return; }
  const pad = (1 - wFrac) / 2, vpad = (1 - hFrac) / 2;
  const qL = [], qR = [];
  for (let r = 0; r < rows; r++) {
    const v0 = z0 + (h * (r + vpad)) / rows, v1 = z0 + (h * (r + 1 - vpad)) / rows;
    for (let c = 0; c < cols; c++) {
      const u0 = x0 + ((x1 - x0) * (c + pad)) / cols, u1 = x0 + ((x1 - x0) * (c + 1 - pad)) / cols;
      qL.push([P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)]);
      const w0 = y1 - ((y1 - y0) * (c + pad)) / cols, w1 = y1 - ((y1 - y0) * (c + 1 - pad)) / cols;
      qR.push([P(x1, w0, v0), P(x1, w1, v0), P(x1, w1, v1), P(x1, w0, v1)]);
    }
  }
  if (rec) for (const q of qL.concat(qR)) rec.wins.push(q);
  const path = (qs) => {
    g.beginPath();
    for (const q of qs) { g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); }
  };
  if (DETAIL >= 6 && cols * rows > 2) { glassPanes(g, path, qL, qR, P, x0, y0, x1, y1, z0, h); return; }
  path(qL); g.fillStyle = colorL; g.fill();
  path(qR); g.fillStyle = colorR; g.fill();
  if (DETAIL < 2) return;
  // 유리에 비친 하늘: 위쪽은 밝게, 아래로 갈수록 투명하게
  const yTop = P(x1, y1, z0 + h)[1] - (x1 - x0) * TH, yBot = P(x1, y1, z0)[1];
  const refl = g.createLinearGradient(0, yTop, 0, yBot);
  refl.addColorStop(0, 'rgba(225,240,255,0.42)');
  refl.addColorStop(0.55, 'rgba(200,225,250,0.12)');
  refl.addColorStop(1, 'rgba(0,10,25,0.12)');
  path(qL); g.fillStyle = refl; g.fill();
  path(qR); g.fillStyle = refl; g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1;
  if (DETAIL < 3) return;
  // 창마다 커튼·블라인드 차이 + 창틀
  const r = mulberry32(((x0 * 997 + z0 * 131 + h * 17) * 1000) | 0);
  for (const q of qL.concat(qR)) {
    const v = r();
    if (v < 0.22) poly(g, q, 'rgba(240,226,196,0.3)');
    else if (v < 0.36) poly(g, q, 'rgba(10,15,25,0.25)');
  }
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.35;
  path(qL); g.stroke(); path(qR); g.stroke();
  if (DETAIL < 4) return;
  // 창 가운데 멀리언(세로 창살) + 유리마다 조금씩 다른 색(로이 유리·틴팅)
  g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.3;
  g.beginPath();
  for (const q of qL.concat(qR)) {
    g.moveTo((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2);
    g.lineTo((q[3][0] + q[2][0]) / 2, (q[3][1] + q[2][1]) / 2);
  }
  g.stroke();
  for (const q of qL.concat(qR)) {
    const v = r();
    if (v < 0.12) poly(g, q, 'rgba(120,170,215,0.2)');
    else if (v < 0.2) poly(g, q, 'rgba(150,200,170,0.14)');
    else if (v < 0.26) poly(g, q, 'rgba(255,255,255,0.12)');
  }
  if (DETAIL < 5) return;
  // 프로: 창의 깊이 — 위쪽 안으로 들어간 그늘 + 아래쪽 밝은 창턱
  const edge = (qs, a, b, style, w) => {
    g.strokeStyle = style; g.lineWidth = w;
    g.beginPath();
    for (const q of qs) { g.moveTo(q[a][0], q[a][1]); g.lineTo(q[b][0], q[b][1]); }
    g.stroke();
  };
  const all = qL.concat(qR);
  edge(all, 3, 2, 'rgba(0,0,0,0.32)', 0.55);
  edge(all, 0, 1, 'rgba(255,255,255,0.4)', 0.45);
  if (DETAIL < 6) return;
  // 울트라: 유리면 전체를 가로지르는 하늘 반사 띠 (면마다 위치를 달리해 평면 유리가 아닌 실제 커튼월처럼)
  for (const [qs, off] of [[qL, 0.38], [qR, 0.62]]) {
    if (!qs.length) continue;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const q of qs) for (const p of q) { if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[1] > by1) by1 = p[1]; }
    const sg = g.createLinearGradient(bx0, by0, bx1, by1);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(Math.max(0, off - 0.12), 'rgba(255,255,255,0)');
    sg.addColorStop(off, 'rgba(235,245,255,0.3)');
    sg.addColorStop(Math.min(1, off + 0.05), 'rgba(255,255,255,0)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    path(qs); g.fillStyle = sg; g.fill();
  }
}

// 두 변 사이를 보간한 평행선(기와 줄)
function shingles(g, a0, a1, b0, b1, n) {
  if (DETAIL >= 4) { // 최상 이상: 촘촘한 기와 골 + 처마 그늘 + 용마루
    const L = (u, t) => [a0[0] + (a1[0] - a0[0]) * u + (b0[0] + (b1[0] - b0[0]) * u - a0[0] - (a1[0] - a0[0]) * u) * t, a0[1] + (a1[1] - a0[1]) * u + (b0[1] + (b1[1] - b0[1]) * u - a0[1] - (a1[1] - a0[1]) * u) * t];
    const len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), up = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), fine = DETAIL >= 6;
    const rows = Math.max(4, Math.round(up / (fine ? 1.6 : 2.4))), cols = Math.max(4, Math.round(len / (fine ? 1.8 : 3))), keep = [g.strokeStyle, g.lineWidth];
    const seg = (p, q) => { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); };
    g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = fine ? 0.34 : 0.45; g.beginPath(); for (let k = 1; k < rows; k++) seg(L(0, k / rows), L(1, k / rows)); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 0.28; g.beginPath();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const u = (c + (r & 1 ? 0.5 : 0)) / cols; if (u > 0) seg(L(u, r / rows), L(u, (r + 1) / rows)); }
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.36)'; g.lineWidth = 0.7; g.beginPath(); seg(L(0, 0), L(1, 0)); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineWidth = 0.8; g.beginPath(); seg(L(0, 1), L(1, 1)); g.stroke();
    [g.strokeStyle, g.lineWidth] = keep;
    return;
  }
  g.beginPath();
  for (let k = 1; k < n; k++) {
    const t = k / n;
    g.moveTo(a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t);
    g.lineTo(a1[0] + (b1[0] - a1[0]) * t, a1[1] + (b1[1] - a1[1]) * t);
  }
  g.stroke();
}

function roof(g, P, x0, y0, x1, y1, z, rh, [hu, sa, li], alongX) {
  if (P.o) return roof(g, P.o, y0, x0, y1, x1, z, rh, [hu, sa, li], !alongX);
  if (CAP.on) { CAP.roof(x0, y0, x1, y1, z, rh, [hu, sa, li], alongX); return; }
  if (rec) rec.boxes.push([x0, y0, x1, y1, z + rh * 0.6]);
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 0.5;
  if (ups) {
    const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2, q = (...a) => a.map((p) => P(...p));
    if (alongX) ups.push({ up: 0, q: q([x0, y0, z], [x1, y0, z], [x1, ym, z + rh], [x0, ym, z + rh]) }, { up: 0, q: q([x0, y1, z], [x1, y1, z], [x1, ym, z + rh], [x0, ym, z + rh]) }, { up: -1, q: q([x1, y0, z], [x1, y1, z], [x1, ym, z + rh]) });
    else ups.push({ up: 0, q: q([x0, y0, z], [x0, y1, z], [xm, y1, z + rh], [xm, y0, z + rh]) }, { up: 1, q: q([x1, y0, z], [x1, y1, z], [xm, y1, z + rh], [xm, y0, z + rh]) }, { up: -1, q: q([x0, y1, z], [x1, y1, z], [xm, y1, z + rh]) });
  }
  if (alongX) {
    const ym = (y0 + y1) / 2;
    poly(g, [P(x0, y0, z), P(x1, y0, z), P(x1, ym, z + rh), P(x0, ym, z + rh)], hsl(hu, sa, li + 8));
    poly(g, [P(x0, y1, z), P(x1, y1, z), P(x1, ym, z + rh), P(x0, ym, z + rh)], hsl(hu, sa, li));
    poly(g, [P(x1, y0, z), P(x1, y1, z), P(x1, ym, z + rh)], hsl(hu, sa - 10, li - 18));
    if (DETAIL >= 2) {
      shingles(g, P(x0, y1, z), P(x1, y1, z), P(x0, ym, z + rh), P(x1, ym, z + rh), 5);
      shingles(g, P(x0, y0, z), P(x1, y0, z), P(x0, ym, z + rh), P(x1, ym, z + rh), 5);
      if (DETAIL >= 3) {
        grain(g, [P(x0, y1, z), P(x1, y1, z), P(x1, ym, z + rh), P(x0, ym, z + rh)], 0.6);
        grain(g, [P(x0, y0, z), P(x1, y0, z), P(x1, ym, z + rh), P(x0, ym, z + rh)], 0.6);
      }
    }
  } else {
    const xm = (x0 + x1) / 2;
    poly(g, [P(x0, y0, z), P(x0, y1, z), P(xm, y1, z + rh), P(xm, y0, z + rh)], hsl(hu, sa, li + 8));
    poly(g, [P(x1, y0, z), P(x1, y1, z), P(xm, y1, z + rh), P(xm, y0, z + rh)], hsl(hu, sa, li - 12));
    poly(g, [P(x0, y1, z), P(x1, y1, z), P(xm, y1, z + rh)], hsl(hu, sa - 10, li - 4));
    if (DETAIL >= 2) {
      shingles(g, P(x0, y0, z), P(x0, y1, z), P(xm, y0, z + rh), P(xm, y1, z + rh), 5);
      shingles(g, P(x1, y0, z), P(x1, y1, z), P(xm, y0, z + rh), P(xm, y1, z + rh), 5);
      if (DETAIL >= 3) {
        grain(g, [P(x0, y0, z), P(x0, y1, z), P(xm, y1, z + rh), P(xm, y0, z + rh)], 0.6);
        grain(g, [P(x1, y0, z), P(x1, y1, z), P(xm, y1, z + rh), P(xm, y0, z + rh)], 0.6);
      }
    }
  }
}

export function cyl(g, P, px, py, z0, r, h, [hu, sa, li], stripes = 0) {
  if (P.o) return cyl(g, P.o, py, px, z0, r, h, [hu, sa, li], stripes);
  if (CAP.on) { CAP.cyl(px, py, z0, r, h, [hu, sa, li]); return; }
  if (rec) { const t = r / 46; rec.boxes.push([px - t, py - t, px + t, py + t, z0 + h]); }
  const [cx, cy] = P(px, py, z0);
  if (ups) {
    const arc = (y, a, b) => Array.from({ length: 13 }, (_, k) => { const t = a + (b - a) * k / 12; return [cx + Math.cos(t) * r, y + Math.sin(t) * r / 2]; });
    ups.push({ up: -1, q: [...arc(cy, 0, Math.PI), ...arc(cy - h, Math.PI, Math.PI * 2)] }, { up: 0, q: arc(cy - h, 0, Math.PI * 2) });
  }
  const grad = g.createLinearGradient(cx - r, 0, cx + r, 0);
  grad.addColorStop(0, hsl(hu, sa, li + 6));
  if (DETAIL >= 2) grad.addColorStop(0.35, hsl(hu, sa, li + 10));
  grad.addColorStop(1, hsl(hu, sa, li - 16));
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(cx, cy, r, r / 2, 0, 0, Math.PI);
  g.lineTo(cx - r, cy - h);
  g.lineTo(cx + r, cy - h);
  g.closePath();
  g.fill();
  if (stripes) {
    g.fillStyle = 'rgba(210,40,40,0.9)';
    for (let k = 0; k < stripes; k++) {
      const y = cy - h + 3 + k * 9;
      g.fillRect(cx - r, y, r * 2, 4);
    }
  }
  if (DETAIL >= 3 && h > 5) {
    // 접지 음영 + 판 이음(가로 띠) + 울트라는 용접선과 사다리
    const ring = (z) => { g.moveTo(cx + r, cy - z); g.ellipse(cx, cy - z, r, r / 2, 0, 0, Math.PI); };
    const ao = g.createLinearGradient(0, cy + r / 2, 0, cy - Math.min(h, 14)); ao.addColorStop(0, 'rgba(0,0,0,0.26)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ao; g.beginPath(); g.ellipse(cx, cy, r, r / 2, 0, 0, Math.PI); g.lineTo(cx - r, cy - h); g.ellipse(cx, cy - h, r, r / 2, 0, Math.PI, 0, true); g.closePath(); g.fill();
    g.strokeStyle = hsl(hu, sa, li - 34, 0.32); g.lineWidth = 0.4; g.beginPath();
    for (let z = DETAIL >= 6 ? 5 : 8; z < h - 2; z += DETAIL >= 6 ? 5 : 8) ring(z);
    g.stroke();
    if (DETAIL >= 4 && r >= 5) {
      g.lineWidth = 0.28; g.beginPath();
      for (let k = 1; k < 7; k++) { const t = (k / 7) * Math.PI, x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r / 2; g.moveTo(x, y); g.lineTo(x, y - h); }
      g.stroke();
      const lx = cx - r * 0.55, ly = cy + r * 0.41;
      g.strokeStyle = 'rgba(240,244,247,0.85)'; g.lineWidth = 0.35; g.beginPath();
      for (const d of [-0.8, 0.8]) { g.moveTo(lx + d, ly); g.lineTo(lx + d, ly - h); }
      for (let z = 1.5; z < h; z += 1.7) { g.moveTo(lx - 0.8, ly - z); g.lineTo(lx + 0.8, ly - z); }
      g.stroke();
    }
  }
  g.fillStyle = hsl(hu, sa, li + 12);
  g.beginPath(); g.ellipse(cx, cy - h, r, r / 2, 0, 0, Math.PI * 2); g.fill();
  if (DETAIL >= 2) {
    g.fillStyle = hsl(hu, sa, li - 25, 0.8);
    g.beginPath(); g.ellipse(cx, cy - h, r * 0.7, r * 0.35, 0, 0, Math.PI * 2); g.fill();
  }
}

// 시설 안의 나무: 프로·울트라는 길가 나무와 같은 잎 단위 그림을 쓴다 (위치로 수종을 고른다)
const LEAFY = [0, 2, 3, 4, 7, 8, 10, 12, 15];
function facTree(g, P, px, py, s, kind) {
  if (CAP.on) { const q = CAP.find([P(px, py, 0)]); if (q) CAP.tree(q[0][0], q[0][1], s, kind, [108, 34, 26], q[0][2]); return; }
  if (DETAIL < 6) { tree(g, P, px, py, s, kind); return; }
  const [cx, cy] = P(px, py, 0), sh = g.createRadialGradient(cx, cy, 0, cx, cy, 9 * s);
  g.save(); g.translate(0, cy * 0.5); g.scale(1, 0.5);
  sh.addColorStop(0, 'rgba(8,22,10,0.5)'); sh.addColorStop(1, 'rgba(8,22,10,0)');
  g.fillStyle = sh; g.fillRect(cx - 9 * s, cy - 9 * s, 18 * s, 18 * s); g.restore();
  const n = (px * 173 + py * 311) | 0;
  // 잎 수백 장을 나무마다 다시 그리지 않도록 수종별로 한 번만 그려 두고 찍는다 (나무가 많은 수목원에서 첫 표시가 끊기지 않게)
  const v = kind === 1 ? 1 + 4 * (n % 4) : LEAFY[n % LEAFY.length], key = `leaf${v}`;
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = 28 * SCALE; c.height = 34 * SCALE;
    const t = c.getContext('2d'); t.scale(SCALE, SCALE);
    treeUltra(t, () => [14, 32], 0, 0, 1, v);
    cache.set(key, c);
  }
  g.drawImage(c, cx - 14 * s, cy - 32 * s, 28 * s, 34 * s);
  if (ups) ups.push({ img: c, x: cx - 14 * s, y: cy - 32 * s, w: 28 * s, h: 34 * s });
}

function tree(g, P, px, py, s, kind, hueShift = 0) {
  if (CAP.on) { CAP.tree(px, py, s, kind, [108 + hueShift, 34, 26]); return; }
  const [cx, cy] = P(px, py, 0);
  if (DETAIL < 2) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath(); g.ellipse(cx, cy, 7 * s, 3.5 * s, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6b4a2b';
    g.fillRect(cx - 1.2 * s, cy - 8 * s, 2.4 * s, 8 * s);
    if (kind === 0) {
      const cols = [hsl(110 + hueShift, 40, 30), hsl(105 + hueShift, 42, 38), hsl(100 + hueShift, 45, 46)];
      [[0, -14, 8], [-3, -12, 6], [3, -17, 5.5]].forEach(([ox, oy, r], k) => {
        g.fillStyle = cols[k]; g.beginPath(); g.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2); g.fill();
      });
    } else {
      for (let k = 0; k < 3; k++) {
        g.fillStyle = hsl(140 + hueShift, 35, 24 + k * 6);
        const by = cy - 5 * s - k * 6 * s, w = (8 - k * 2) * s;
        g.beginPath(); g.moveTo(cx - w, by); g.lineTo(cx + w, by); g.lineTo(cx, by - 12 * s); g.closePath(); g.fill();
      }
    }
    return;
  }
  // 고품질: 햇빛 반대쪽(화면 오른쪽)으로 늘어진 그림자 + 잎 덩어리 음영
  // 울트라(detail 6)는 렌더러가 해 방향에 맞춰 그림자를 매 순간 다시 드리우므로 고정 그림자를 굽지 않는다
  if (DETAIL < 6) {
    const sh = g.createRadialGradient(cx + 5 * s, cy - 1.5 * s, 0, cx + 5 * s, cy - 1.5 * s, 10 * s);
    sh.addColorStop(0, 'rgba(8,22,12,0.42)'); sh.addColorStop(1, 'rgba(8,22,12,0)');
    g.fillStyle = sh;
    g.beginPath(); g.ellipse(cx + 5 * s, cy - 1.5 * s, 10 * s, 4 * s, -0.3, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#5a3d22'; g.fillRect(cx - 1.2 * s, cy - 9 * s, 2.4 * s, 9 * s);
  g.fillStyle = '#3d2914'; g.fillRect(cx, cy - 9 * s, 1.2 * s, 9 * s);
  const r = mulberry32(((px * 1000 + py * 77 + s * 13) * 1000) | 0);
  if (kind === 0) {
    const h0 = 104 + hueShift;
    g.fillStyle = hsl(h0 + 6, 42, 20);
    g.beginPath(); g.ellipse(cx + 0.5 * s, cy - 13.5 * s, 8.5 * s, 7.5 * s, 0, 0, Math.PI * 2); g.fill();
    const blobs = [];
    for (let k = 0, nb = DETAIL >= 5 ? 44 : DETAIL >= 4 ? 30 : 18; k < nb; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const ox = Math.cos(a) * d * 6.5, oy = Math.sin(a) * d * 5.5 - 1;
      blobs.push([ox, oy, 2.4 + r() * 2.2, 0.5 - ox / 13 - oy / 11 + (r() - 0.5) * 0.2]);
    }
    blobs.sort((p, q) => p[3] - q[3]);
    for (const [ox, oy, rr, lit] of blobs) {
      g.fillStyle = hsl(h0 - lit * 10, 40 + lit * 10, 22 + lit * 26);
      g.beginPath(); g.arc(cx + ox * s, cy + (oy - 13.5) * s, rr * s, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(230,255,200,0.35)';
    for (let k = 0; k < 6; k++) g.fillRect(cx + (-5 + r() * 6) * s, cy + (-19 + r() * 6) * s, 0.8 * s, 0.8 * s);
  } else {
    for (let k = 0; k < 4; k++) {
      const by = cy - 4 * s - k * 5 * s, w = (8.5 - k * 2) * s, tip = by - 10 * s;
      g.fillStyle = hsl(145 + hueShift, 34, 26 + k * 4);
      g.beginPath(); g.moveTo(cx - w, by); g.lineTo(cx, by + 1.5 * s); g.lineTo(cx, tip); g.closePath(); g.fill();
      g.fillStyle = hsl(150 + hueShift, 38, 14 + k * 3);
      g.beginPath(); g.moveTo(cx + w, by); g.lineTo(cx, by + 1.5 * s); g.lineTo(cx, tip); g.closePath(); g.fill();
    }
  }
}

const hashStr = (s) => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return h >>> 0; };

// 점이 볼록 다각형 안에 있는지 (꼭짓점 방향은 어느 쪽이든 된다)
function inside([x, y], q) {
  let s = 0;
  for (let k = 0; k < q.length; k++) {
    const a = q[k], b = q[(k + 1) % q.length], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (Math.abs(c) < 1e-6) continue;
    if (s && c > 0 !== s > 0) return false;
    s = c;
  }
  return s !== 0;
}
const mid = (q) => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length];
const shrink = (q) => { const m = mid(q); return q.map((p) => [m[0] + (p[0] - m[0]) * 0.96, m[1] + (p[1] - m[1]) * 0.96]); };
// 나중에 그린 덩어리·간판에 가려진 창과 빛나는 면을 야간 목록에서 뺀다 (가려진 불빛이 벽을 뚫고 비치지 않게)
function hideLights(poly) {
  if (!rec) return;
  const A = shrink(poly), pa = [...A, mid(A)];
  for (let k = 0; k < A.length; k++) { const b = A[(k + 1) % A.length]; pa.push([(A[k][0] + b[0]) / 2, (A[k][1] + b[1]) / 2]); }
  const open = (q) => { const B = shrink(q); return !B.some((p) => inside(p, A)) && !inside(mid(B), A) && !pa.some((p) => inside(p, B)); };
  rec.wins = rec.wins.filter(open); rec.glow = rec.glow.filter(open);
}

// flip: 앞면(+y)이 오른쪽(+x)을 보게 세운다 — 그리기 코드는 그대로 두고 x·y 를 맞바꾼 P 를 넘긴다.
// 상자·창·지붕은 P.o(원래 P)로 되돌려 그려 왼쪽은 밝고 오른쪽은 어두운 빛이 그대로다
let flipped = false;
const SPOTS_OF = ['hub', 'light', 'beacon', 'fountain'];
function make(key, w, h, maxH, draw, flip = false) {
  if (CAP.on) { // 3D 보기: 그림 대신 도형 목록을 돌려준다 (cap3d.js)
    const keep = [rec, ups, pat];
    rec = { boxes: [], wins: [], glow: [] }; ups = null; pat = null;
    try { return { key, w, h, ...CAP.run(draw) }; } finally { [rec, ups, pat] = keep; }
  }
  if (cache.has(key)) return cache.get(key);
  const cw = ((w + h) * TW) / 2, ch = ((w + h) * TH) / 2 + maxH;
  const c = document.createElement('canvas');
  c.width = Math.ceil(cw * SCALE); c.height = Math.ceil(ch * SCALE);
  const g = c.getContext('2d');
  g.scale(SCALE, SCALE);
  pat = null;
  if (DETAIL >= 3) {
    pat = g.createPattern(textures().ground, 'repeat');
    pat.setTransform(new DOMMatrix().scaleSelf(1 / SCALE, 1 / SCALE));
  }
  const ox = ((flip ? w : h) * TW) / 2, oy = maxH;
  const P0 = (px, py, z = 0) => [((px - py) * TW) / 2 + ox, ((px + py) * TH) / 2 - z + oy];
  const P = flip ? (px, py, z = 0) => P0(py, px, z) : P0;
  if (flip) P.o = P0;
  rec = { boxes: [], wins: [], glow: [] };
  ups = DETAIL >= 6 ? [] : null;
  flipped = flip;
  const extra = draw(g, P) || {};
  flipped = false;
  if (flip) { // 연기·불빛 자리도 같이 돌린다
    const t = ([x, y, z]) => [y, x, z];
    if (extra.emit) extra.emit = extra.emit.map(t);
    for (const k of SPOTS_OF) if (extra[k]) extra[k] = t(extra[k]);
  }
  const sp = { key, w: flip ? h : w, h: flip ? w : h, canvas: c, ox, oy, cw, ch, scale: SCALE, boxes: rec.boxes, wins: rec.wins, glow: rec.glow, ups, ...extra };
  rec = null; pat = null; ups = null;
  cache.set(key, sp);
  return sp;
}

function greyed(key, base) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = base.canvas.width; c.height = base.canvas.height;
  const g = c.getContext('2d');
  g.filter = 'grayscale(0.9) brightness(0.7) sepia(0.25)';
  g.drawImage(base.canvas, 0, 0);
  const sp = { ...base, key, canvas: c, wins: [], glow: [], night: null, night1: null, night2: null };
  cache.set(key, sp);
  return sp;
}

// 야간판: 원본에 밤 색조를 곱하고, 기록해 둔 창문 중 일부를 따뜻한 불빛으로 켠다
// lit(울트라): 0=저녁 1=깊은 밤(드문드문) 2=정전(모두 꺼짐)
export function nightSprite(sp, lit = 0) {
  const slot = lit === 0 ? 'night' : lit === 1 ? 'night1' : 'night2';
  if (sp[slot]) return sp[slot];
  const c = document.createElement('canvas');
  c.width = sp.canvas.width; c.height = sp.canvas.height;
  const g = c.getContext('2d');
  g.drawImage(sp.canvas, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgb(${NIGHT_TINT})`;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(sp.canvas, 0, 0);
  g.globalCompositeOperation = 'source-over';
  if (lit < 2 && sp.wins && sp.wins.length) {
    g.setTransform(sp.scale, 0, 0, sp.scale, 0, 0);
    const r = mulberry32(hashStr(sp.key));
    // 울트라: 창이 촘촘한 유리 건물은 창마다의 빛 번짐이 겹겹이 쌓여 하얗게 뭉치므로 번짐을 줄이고 켜진 비율도 낮춘다
    const fine = DETAIL >= 6, dense = fine && sp.wins.length > 150;
    g.shadowColor = fine ? `rgba(255,180,90,${dense ? 0.12 : 0.4})` : 'rgba(255,180,80,0.85)';
    g.shadowBlur = (fine ? 1.6 : 3) * sp.scale;
    const share = fine ? (lit ? 0.13 : 0.46) * (dense ? 0.7 : 1) : 0.58;
    for (const q of sp.wins) {
      if (r() > share) continue;
      const warm = r();
      if (DETAIL >= 6) { // 방마다 전등 색온도와 밝기가 다르다: 전구색 → 주백색 → 주광색
        const k = r(), bright = (dense ? 36 : 44) + warm * 28;
        poly(g, q, k < 0.55 ? hsl(30 + warm * 12, 78, bright) : k < 0.82 ? hsl(44, 55, bright + 8) : hsl(206, 34, bright + 8));
        continue;
      }
      if (DETAIL >= 4 && r() < 0.3) poly(g, q, hsl(205, 35 + warm * 20, 78 + r() * 10)); // LED 백색광
      else poly(g, q, hsl(34 + warm * 16, 95 - warm * 25, 60 + r() * 16));
    }
  }
  // 간판·전광판·조명 띠는 밤에도 제 색으로 빛난다 (정전이면 꺼짐)
  if (lit < 2 && sp.glow && sp.glow.length) {
    g.save();
    g.setTransform(sp.scale, 0, 0, sp.scale, 0, 0);
    g.shadowBlur = 0;
    g.beginPath();
    for (const q of sp.glow) { g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); }
    g.clip();
    g.globalAlpha = 0.85;
    g.drawImage(sp.canvas, 0, 0, sp.canvas.width / sp.scale, sp.canvas.height / sp.scale);
    g.restore();
  }
  return (sp[slot] = { canvas: c });
}

// 나무 스프라이트 v에 그려진 나무들의 (타일 안 위치 x, y, 크기) — treeSprite 와 같은 난수 순서로 계산
const SPOTS = new Map();
export function treeSpots(v) {
  let s = SPOTS.get(v);
  if (s) return s;
  const r = mulberry32(v * 977 + 13);
  s = [];
  for (let k = 0, n = v % 3 === 0 ? 2 : 1; k < n; k++) { const px = 0.3 + r() * 0.4, py = 0.3 + r() * 0.4, sc = 0.8 + r() * 0.35; r(); s.push([px, py, sc]); }
  SPOTS.set(v, s);
  return s;
}

export function treeSprite(v) {
  return make(`tree${v}`, 1, 1, 34, (g, P) => {
    const r = mulberry32(v * 977 + 13);
    const n = v % 3 === 0 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const px = 0.3 + r() * 0.4, py = 0.3 + r() * 0.4, sc = 0.8 + r() * 0.35, hs = (r() - 0.5) * 16;
      if (DETAIL >= 6) treeUltra(g, P, px, py, sc, v);
      else tree(g, P, px, py, sc, v % 4 === 1 ? 1 : 0, hs);
    }
  });
}

const WALLS = [[40, 45, 84], [205, 35, 80], [0, 40, 86], [150, 28, 80], [50, 60, 80], [25, 30, 70]];
const ROOFS = [[5, 55, 45], [22, 45, 36], [210, 18, 42], [150, 22, 34], [0, 35, 32]];

// 울트라 건물이 쓰는 도형 묶음. bits: 그 안에서 그린 상자는 그림자 목록에 넣지 않는다, lamp: 밤에 켜질 창 등록
const KIT = { get D() { return DETAIL; }, up(q) { if (ups) ups.push({ up: 0, q }); }, grain, tree: facTree, shadow(b) { if (rec) rec.boxes.push(flipped ? [b[1], b[0], b[3], b[2], b[4]] : b); }, box, windows, roof, cyl, bits(fn) { const keep = rec; rec = null; fn(); rec = keep; }, lamp(q) { if (CAP.on) CAP.lamp(q); else if (rec) rec.wins.push(q); }, glow(q) { if (rec) rec.glow.push(q); }, hide: hideLights };

// 구역 건물 (zone 1/2/3, level 1..3)
// w×h: 필지 크기(앞면 +y 기준으로 세우기 전), face: 길을 보는 쪽 0=+y 1=+x 2=-y 3=-x (world.js frontOf)
export function zoneSprite(zone, level, variant, abandoned, w = 1, h = 1, face = 0) {
  const flip = !CAP.on && (face & 1) === 1, lot = w > 1 || h > 1 || variant >= 10; if (face & 1) [w, h] = [h, w];
  const key = `z${zone}-${level}-${variant}${w + h > 2 ? `-${w}x${h}` : ''}${flip ? '/r' : ''}`;
  const base = make(key, w, h, lot ? lotHeight(zone, level, w, h) : DETAIL >= 6 ? ZONE_MAXH[level] : 150, (g, P) => {
    if (lot) return zoneLot(KIT, g, P, zone, level, variant, w, h);
    if (DETAIL >= 6) return ultraZone(KIT, g, P, zone, level, variant);
    const r = mulberry32(variant * 7919 + level * 131 + zone * 17);
    const lit = 'rgba(40,52,70,0.9)';
    const litR = 'rgba(30,40,55,0.9)';
    const out = { emit: [] };
    if (zone === 1) {
      if (level === 1) {
        const m = 0.2 + r() * 0.06, h = 10 + r() * 4;
        const wall = WALLS[(r() * WALLS.length) | 0], rf = ROOFS[(r() * ROOFS.length) | 0];
        box(g, P, m, m, 1 - m, 1 - m, 0, h, wall);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h, 2, 1, lit, litR);
        roof(g, P, m - 0.03, m - 0.03, 1 - m + 0.03, 1 - m + 0.03, h, 9 + r() * 4, rf, r() < 0.5);
      } else if (level === 2) {
        const m = 0.13, h = 28 + r() * 12;
        const wall = [[18, 40, 55], [35, 30, 70], [200, 15, 72], [10, 30, 62]][(r() * 4) | 0];
        box(g, P, m, m, 1 - m, 1 - m, 0, h, wall);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h, 3, Math.floor(h / 9), lit, litR);
        box(g, P, 0.35, 0.35, 0.6, 0.6, h, 5, [0, 0, 70]);
      } else {
        const m = 0.12, h = 62 + r() * 32;
        const wall = [[210, 20, 70], [30, 25, 75], [190, 25, 60], [0, 0, 80]][(r() * 4) | 0];
        box(g, P, m, m, 1 - m, 1 - m, 0, h, wall);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h, 3, Math.floor(h / 8), lit, litR, 0.55, 0.5);
        box(g, P, 0.3, 0.3, 0.7, 0.7, h, 6, [wall[0], wall[1], wall[2] - 10]);
        const [ax, ay] = P(0.5, 0.5, h + 6);
        g.strokeStyle = '#888'; g.lineWidth = 1; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - 14); g.stroke();
        g.fillStyle = '#ff4040'; g.fillRect(ax - 1, ay - 15, 2, 2);
      }
    } else if (zone === 2) {
      const hue = (r() * 360) | 0;
      if (level === 1) {
        const m = 0.14, h = 14 + r() * 4;
        box(g, P, m, m, 1 - m, 1 - m, 0, h, [35, 15, 82]);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h * 0.7, 2, 1, 'rgba(120,190,230,0.9)', 'rgba(90,150,190,0.9)', 0.8, 0.7);
        // 차양
        poly(g, [P(m, 1 - m, h * 0.72), P(1 - m, 1 - m, h * 0.72), P(1 - m, 1 - m + 0.08, h * 0.55), P(m, 1 - m + 0.08, h * 0.55)], hsl(hue, 65, 55));
        box(g, P, 0.3, 0.42, 0.7, 0.52, h, 7, [hue, 60, 50]);
      } else if (level === 2) {
        const m = 0.12, h = 34 + r() * 14;
        box(g, P, m, m, 1 - m, 1 - m, 0, h, [205, 22, 58]);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h, 1, Math.floor(h / 7), 'rgba(160,215,245,0.85)', 'rgba(110,165,200,0.85)', 0.94, 0.55);
        box(g, P, 0.25, 0.25, 0.45, 0.45, h, 4, [0, 0, 65]);
        box(g, P, 0.55, 0.5, 0.75, 0.7, h, 4, [0, 0, 60]);
        box(g, P, m, 1 - m - 0.02, 1 - m, 1 - m, 2, 6, [hue, 60, 50], 0);
      } else {
        const m = 0.1, h = 84 + r() * 40;
        const tint = [[195, 35, 45], [210, 25, 40], [170, 25, 42]][(r() * 3) | 0];
        box(g, P, m, m, 1 - m, 1 - m, 0, h * 0.72, tint);
        windows(g, P, m, m, 1 - m, 1 - m, 0, h * 0.72, 4, Math.floor(h / 7), 'rgba(170,225,250,0.55)', 'rgba(120,180,215,0.55)', 0.7, 0.6);
        box(g, P, 0.22, 0.22, 0.78, 0.78, h * 0.72, h * 0.28, [tint[0], tint[1], tint[2] + 6]);
        windows(g, P, 0.22, 0.22, 0.78, 0.78, h * 0.72, h * 0.28, 3, Math.floor(h / 20), 'rgba(170,225,250,0.55)', 'rgba(120,180,215,0.55)', 0.7, 0.6);
        const [ax, ay] = P(0.5, 0.5, h);
        g.strokeStyle = '#aaa'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - 20); g.stroke();
      }
    } else {
      const wallHue = 28 + r() * 20;
      if (level === 1) {
        const m = 0.1, h = 12 + r() * 4;
        box(g, P, m, m, 1 - m, 1 - m, 0, h, [wallHue, 14, 62]);
        for (let k = 0; k < 3; k++) {
          const a = m + (k * (1 - 2 * m)) / 3, b = a + (1 - 2 * m) / 3;
          poly(g, [P(a, m, h), P(a, 1 - m, h), P(b, 1 - m, h + 6), P(b, m, h + 6)], hsl(200, 10, 55));
          poly(g, [P(b, m, h), P(b, 1 - m, h), P(b, 1 - m, h + 6), P(b, m, h + 6)], hsl(200, 25, 70));
        }
        box(g, P, m + 0.1, 1 - m - 0.01, m + 0.35, 1 - m, 0, h * 0.6, [0, 0, 30], 0);
      } else if (level === 2) {
        const m = 0.08, h = 20 + r() * 6;
        box(g, P, m, m, 1 - m, 1 - m, 0, h, [wallHue, 12, 52]);
        windows(g, P, m, m, 1 - m, 1 - m, h * 0.55, h * 0.4, 4, 1, 'rgba(50,60,70,0.8)', 'rgba(40,48,58,0.8)');
        cyl(g, P, 0.3, 0.3, h, 4, 28, [10, 20, 45], 2);
        cyl(g, P, 0.55, 0.3, h, 4, 22, [10, 20, 45], 1);
        out.emit.push([0.3, 0.3, h + 28], [0.55, 0.3, h + 22]);
      } else {
        const m = 0.06, h = 26;
        box(g, P, m, m, 0.62, 1 - m, 0, h, [wallHue, 10, 48]);
        windows(g, P, m, m, 0.62, 1 - m, h * 0.6, h * 0.3, 3, 1, 'rgba(50,60,70,0.8)', 'rgba(40,48,58,0.8)');
        cyl(g, P, 0.8, 0.3, 0, 7, 22, [200, 10, 75]);
        cyl(g, P, 0.8, 0.72, 0, 7, 22, [200, 10, 75]);
        cyl(g, P, 0.25, 0.25, h, 4.5, 44, [5, 25, 42], 3);
        out.emit.push([0.25, 0.25, h + 44]);
      }
    }
    return out;
  }, flip);
  return abandoned ? greyed(key + 'ab', base) : base;
}

// 짓는 중인 모습 (sprites_zone.js siteDraw). full 은 다 지었을 때의 스프라이트 — 큰 덩어리의 자리와 높이만 쓴다
// full: 돌리지 않은 다 지은 모습 (3D 에서는 원형 메시의 boxes 를 넘긴다)
export function siteSprite(full, stage, face = 0) {
  const { w, h } = full, top = topBox(full.boxes), flip = !CAP.on && (face & 1) === 1;
  return make(`${full.key}#${stage}${flip ? '/r' : ''}`, w, h, Math.min(top, 220) + 40, (g, P) => { siteDraw(KIT, g, P, w, h, full.boxes, stage); return { emit: [] }; }, flip);
}
const topBox = (l) => l.reduce((m, b) => Math.max(m, b[4]), 0);
// 공사 모습을 보여 줄 만한 건물인지: 공원처럼 낮고 트인 것은 짓자마자 다 된 모습이다
export const buildable = (sp) => topBox(sp.boxes) >= 9;

// 무너진 건물 (sprites_ruin.js)
export function ruinSprite(r) { return make(ruinKey(r), r.w, r.h, ruinHeight(r), (g, P) => drawRuin(KIT, g, P, r)); }

// 배치형 건물
// 벽면 간판: y=고정 평면(왼쪽 면)에 x0~x1 범위로 붙인다. oval이면 삼성 로고처럼 타원형
function sign(g, P, x0, x1, y, z, hp, text, { bg = '#1428a0', fg = '#fff', oval = false } = {}) {
  if (CAP.on) { signCap((p, c) => poly(g, p, c), (u, v) => P(x0 + (x1 - x0) * u, y, v), z, hp, x1 - x0, text, bg, fg); return; }
  if (P.o) [x0, x1] = [x1, x0];
  const a = P(x0, y, z), b = P(x1, y, z), Wd = 100;
  g.save();
  g.transform((b[0] - a[0]) / Wd, (b[1] - a[1]) / Wd, 0, 1, a[0], a[1]);
  g.fillStyle = bg;
  g.beginPath();
  if (oval) g.ellipse(Wd / 2, -hp / 2, Wd / 2, hp / 2, 0, 0, Math.PI * 2); else g.rect(0, -hp, Wd, hp);
  g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${hp * 0.5}px Arial, "Noto Sans KR", sans-serif`;
  g.fillText(text, Wd / 2, -hp / 2 + 0.5, Wd * 0.86);
  if (DETAIL >= 3) {
    // 위쪽 광택 + 테두리 (글자 위에 옅게)
    const gl = g.createLinearGradient(0, -hp, 0, 0); gl.addColorStop(0, 'rgba(255,255,255,0.3)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.04)'); gl.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.beginPath(); if (oval) g.ellipse(Wd / 2, -hp / 2, Wd / 2, hp / 2, 0, 0, Math.PI * 2); else g.rect(0, -hp, Wd, hp);
    g.fillStyle = gl; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.6; g.stroke();
  }
  g.restore();
}

// 대지 바닥판
function pad(g, P, w, h, color) {
  surf(KIT, g, P, [[0.04, 0.04], [w - 0.04, 0.04], [w - 0.04, h - 0.04], [0.04, h - 0.04]], color);
}

// 타일 평면 위의 타원 (반지름은 타일 단위)
function groundEllipse(g, P, cx, cy, rx, ry, z, fill) {
  const [sx, sy] = P(cx, cy, z);
  pool(KIT, g, sx, sy, rx * 32, ry * 16, fill);
}

// 깃대와 깃발 (국가 기관·대사관) — 특정 실제 국기가 아닌 게임 고유 문양
function flag(g, P, x, y, z0, hp = 30) {
  const [bx, by] = P(x, y, z0);
  g.strokeStyle = '#e4e8ee'; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - hp); g.stroke();
  const grd = g.createLinearGradient(bx, 0, bx + 13, 0);
  grd.addColorStop(0, '#4fc3f7'); grd.addColorStop(1, '#7c9cff');
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(bx, by - hp); g.quadraticCurveTo(bx + 7, by - hp - 1.5, bx + 13, by - hp + 0.5); g.lineTo(bx + 13, by - hp + 8.5); g.quadraticCurveTo(bx + 7, by - hp + 6.5, bx, by - hp + 8); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(bx + 6.5, by - hp + 4.2, 2, 0, Math.PI * 2); g.fill();
  KIT.shadow([x - 0.02, y - 0.02, x + 0.02, y + 0.02, z0 + hp]);
}

// 바닥 위 다각형 (타일 좌표)
function ground(g, P, pts, fill, z = 0) { surf(KIT, g, P, pts, fill, z); }

// 지면 위 작은 비행기 실루엣 (along: x축 방향)
function jet(g, P, cx, cy, s = 1, col = '#9aa3ad', fighter = false) {
  if (DETAIL >= 3 && fighter) { // 전투기: 삼각 날개·쌍 꼬리날개·조종석 덮개
    const F = (a, b, z) => P(cx + a * s, cy + b * s, z), q = (pts, z, c) => poly(g, pts.map(([a, b]) => F(a, b, z)), c);
    const body = [[-0.24, -0.05], [0.12, -0.045], [0.34, 0], [0.12, 0.045], [-0.24, 0.05]], wing = [[0.1, 0], [-0.12, -0.2], [-0.2, -0.2], [-0.18, 0], [-0.2, 0.2], [-0.12, 0.2]];
    q(wing.map(([a, b]) => [a + 0.04, b + 0.05]), 0, 'rgba(0,0,0,0.3)'); q(wing, 2.6, col); q([[0.1, 0], [-0.12, 0.2], [-0.2, 0.2], [-0.18, 0]], 2.6, 'rgba(0,0,0,0.16)');
    q([[-0.2, 0], [-0.3, -0.1], [-0.3, 0.1]], 2.8, col); q(body.map(([a, b]) => [a, b + 0.012]), 2.4, '#5c666f'); q(body, 3.6, col); q([[-0.24, 0], [0.34, 0], [0.12, 0.045], [-0.24, 0.05]], 3.6, 'rgba(0,0,0,0.15)');
    const c = F(0.12, 0, 4.2); g.fillStyle = '#22384c'; g.beginPath(); g.ellipse(c[0], c[1], 2.4 * s, 1 * s, 0.46, 0, Math.PI * 2); g.fill();
    for (const b of [-0.045, 0.045]) poly(g, [F(-0.26, b, 3.6), F(-0.13, b, 3.6), F(-0.23, b, 9), F(-0.29, b, 9)], b < 0 ? '#8a949d' : '#6c767f');
    return;
  }
  if (DETAIL >= 3) {
    const F = (a, b, z) => P(cx + a * s, cy + b * s, z), q = (pts, z, c) => poly(g, pts.map(([a, b]) => F(a, b, z)), c);
    const wing = [[-0.02, -0.21], [0.03, -0.21], [0.1, -0.03], [0.1, 0.03], [0.03, 0.21], [-0.02, 0.21], [-0.05, 0.03], [-0.05, -0.03]], tail = [[-0.27, -0.09], [-0.23, -0.09], [-0.18, 0], [-0.23, 0.09], [-0.27, 0.09], [-0.25, 0]];
    q(wing.map(([a, b]) => [a + 0.05, b + 0.06]), 0, 'rgba(0,0,0,0.26)'); q([[-0.22, 0.03], [0.32, 0.03], [0.32, 0.09], [-0.22, 0.09]], 0, 'rgba(0,0,0,0.24)');
    q(wing, 3, col); q(tail, 4, col);
    const e = (b, z) => { const u = F(0.1, b, z), v = F(0.0, b, z); g.lineCap = 'round'; g.strokeStyle = '#59636d'; g.lineWidth = 2.1 * s; g.beginPath(); g.moveTo(u[0], u[1]); g.lineTo(v[0], v[1]); g.stroke(); g.lineCap = 'butt'; };
    if (DETAIL >= 4) { e(-0.1, 2); }
    // 동체: 아래 그늘 → 본체 → 등 쪽 하이라이트를 굵기를 줄여 겹쳐 둥글게 보이게
    const a0 = F(-0.26, 0, 4), a1 = F(0.28, 0, 4); g.lineCap = 'round';
    for (const [w, c, dy] of [[4.4, 'rgba(40,50,60,0.75)', 0.7], [3.8, col, 0], [1.5, 'rgba(255,255,255,0.75)', -0.8]]) { g.strokeStyle = c; g.lineWidth = w * s; g.beginPath(); g.moveTo(a0[0], a0[1] + dy * s); g.lineTo(a1[0], a1[1] + dy * s); g.stroke(); }
    g.lineCap = 'butt';
    if (DETAIL >= 4) {
      e(0.1, 2); g.strokeStyle = 'rgba(30,48,66,0.8)'; g.lineWidth = 0.55 * s; g.setLineDash([0.7, 0.7]); g.beginPath(); g.moveTo(a0[0] + 4 * s, a0[1] + 2.2 * s); g.lineTo(a1[0] - 2 * s, a1[1] - 0.8 * s); g.stroke(); g.setLineDash([]);
      const c0 = F(0.29, 0, 4.8); g.fillStyle = '#22303d'; g.beginPath(); g.ellipse(c0[0], c0[1], 1.3 * s, 0.8 * s, 0.46, 0, Math.PI * 2); g.fill();
    }
    poly(g, [F(-0.27, 0, 5), F(-0.16, 0, 5), F(-0.24, 0, 12), F(-0.29, 0, 12)], '#3f6fa8'); // 수직 꼬리날개
    return;
  }
  const q = (pts) => ground(g, P, pts.map(([a, b]) => [cx + a * s, cy + b * s]), col, 1.5);
  q([[-0.26, -0.025], [0.24, -0.025], [0.3, 0], [0.24, 0.025], [-0.26, 0.025]]);  // 동체
  q([[-0.02, -0.2], [0.08, -0.03], [0.08, 0.03], [-0.02, 0.2], [-0.08, 0.2], [-0.04, 0.03], [-0.04, -0.03], [-0.08, -0.2]]); // 주익
  q([[-0.26, -0.08], [-0.2, -0.02], [-0.2, 0.02], [-0.26, 0.08], [-0.29, 0.08], [-0.27, 0], [-0.29, -0.08]]); // 꼬리날개
}

// 선체 (x축 방향, 뱃머리가 +x)
function hull(g, P, x0, x1, cy, wd, z, hh, col, deck) {
  const L = [[x0, cy - wd], [x1 - wd * 2, cy - wd], [x1, cy], [x1 - wd * 2, cy + wd], [x0, cy + wd]];
  // 옆면(화면 앞쪽 = +y)과 갑판
  poly(g, [P(x0, cy + wd, z), P(x1 - wd * 2, cy + wd, z), P(x1, cy, z), P(x1, cy, z + hh), P(x1 - wd * 2, cy + wd, z + hh), P(x0, cy + wd, z + hh)], col);
  poly(g, L.map(([a, b]) => P(a, b, z + hh)), deck);
  if (DETAIL >= 3) {
    const S = [[x0, cy + wd], [x1 - wd * 2, cy + wd], [x1, cy]], ln = (dz, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); S.forEach(([a, b], k) => { const q = P(a, b, z + dz); if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); };
    ln(0.3, 'rgba(236,248,255,0.75)', 0.9); if (hh > 3) ln(1.2, '#7c2a24', 1); ln(hh, 'rgba(255,255,255,0.45)', 0.4); // 물결·흘수선·갑판 모서리
    if (DETAIL >= 4 && hh > 3) { ln(hh + 1.8, 'rgba(232,238,242,0.8)', 0.35); g.beginPath(); for (let x = x0; x < x1 - wd * 2; x += 0.08) { const a = P(x, cy + wd, z + hh), b = P(x, cy + wd, z + hh + 1.8); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); }
  }
  KIT.shadow([x0, cy - wd, x1, cy + wd, z + hh]);
}

// 정의(def.art)만으로 그리는 범용 건물: 블록형 · 플랜트형 · 특수형
function artDraw(g, P, def, out) {
  const a = def.art, w = def.w, h = def.h, m = 0.12;
  const hue = a.hue ?? 210, sat = a.sat ?? 10, li = a.li ?? 80;
  switch (a.k) {
    case 'block': {
      pad(g, P, w, h, hsl(40, 6, 62));
      const H = a.h || 30, wz = a.wz ?? 4;
      box(g, P, m, m, w - m, h - m, 0, H, [hue, sat, li]);
      const cols = Math.max(2, Math.round((w - 2 * m) * 3));
      windows(g, P, m, m, w - m, h - m, wz, H - wz - 3, cols, a.rows || Math.max(2, Math.floor(H / 9)), 'rgba(150,205,240,0.82)', 'rgba(110,165,205,0.82)', 0.62, 0.6);
      const cx = w / 2, cy = h / 2;
      if (!a.top && !a.cross && H < 40) roofKit(KIT, g, P, w, h, m, H);
      if (a.top === 'unit') box(g, P, w * 0.32, h * 0.32, w * 0.68, h * 0.68, H, 6, [200, 8, 76]);
      else if (a.top === 'gable') roof(g, P, m, m, w - m, h - m, H, 10, [10, 45, 38], true);
      else if (a.top === 'tower') { box(g, P, w * 0.62, h * 0.18, w * 0.84, h * 0.4, H, 22, [hue, sat, li - 6]); out.light = [cx, cy, H + 24]; }
      else if (a.top === 'antenna') { cyl(g, P, cx, cy, H, 1.6, 44, [0, 0, 70]); const [ax, ay] = P(cx, cy, H + 44); g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(ax, ay, 2.2, 0, Math.PI * 2); g.fill(); }
      else if (a.top === 'dome') {
        box(g, P, w * 0.3, h * 0.3, w * 0.7, h * 0.7, H, 6, [hue, sat, li - 4]);
        if (DETAIL >= 3) domeCap(KIT, g, P, cx, cy, H + 6, w * 12, w * 13, [170, 30, 50]);
        else { const [dx, dy] = P(cx, cy, H + 6); g.fillStyle = hsl(170, 35, 52); g.beginPath(); g.ellipse(dx, dy, w * 12, w * 13, 0, Math.PI, 0); g.fill(); }
      }
      if (a.cross) {
        poly(g, [P(cx - 0.12, h * 0.25, H), P(cx + 0.12, h * 0.25, H), P(cx + 0.12, h * 0.75, H), P(cx - 0.12, h * 0.75, H)], '#e53935');
        poly(g, [P(w * 0.25, cy - 0.12, H), P(w * 0.75, cy - 0.12, H), P(w * 0.75, cy + 0.12, H), P(w * 0.25, cy + 0.12, H)], '#e53935');
      }
      if (a.stack) { cyl(g, P, w - 0.3, 0.3, H, 4.5, a.stack, [0, 0, 82], 3); out.emit.push([w - 0.3, 0.3, H + a.stack + 2]); }
      if (a.sign) sign(g, P, m + 0.05, w - m - 0.05, h - m, H * 0.3, a.hp || 9, a.sign, { bg: a.signBg || '#1428a0', fg: a.signFg || '#fff', oval: !!a.oval });
      if (a.light) out.light = out.light || [cx, cy, H + 8];
      if (a.flag) flag(g, P, w - m - 0.06, h - m - 0.06, H, 26);
      dress(KIT, g, P, w, h, m, H, hue, sat, !!a.sign);
      break;
    }
    case 'apt': {
      // 아파트: 잔디 단지 위에 동(棟)을 세우고, 레벨이 오를수록 층수(높이)가 늘어난다
      const lv = a.lv || 1, H = (a.h || 20) + (a.hl || 10) * (lv - 1);
      pad(g, P, w, h, hsl(100, 28, 50));
      const towers = (a.towers || [[m, m, w - m, h - m]]).slice().sort((p, q) => p[0] + p[1] - q[0] - q[1]);
      for (const [x0, y0, x1, y1] of towers) {
        box(g, P, x0, y0, x1, y1, 0, H, [hue, sat, li]);
        const cols = Math.max(2, Math.round(Math.max(x1 - x0, y1 - y0) * 4));
        windows(g, P, x0, y0, x1, y1, 3, H - 6, cols, Math.max(2, Math.floor(H / 7)), 'rgba(255,236,190,0.85)', 'rgba(225,205,165,0.85)', 0.6, 0.55);
        if (a.top === 'gable') roof(g, P, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, H, 8, [a.rh ?? 12, 45, 40], x1 - x0 >= y1 - y0);
        else box(g, P, x0, y0, x1, y1, H, 3, [a.rh ?? hue, a.rs ?? 45, a.rl ?? 52]); // 옥상 띠 (단지 상징색)
      }
      if (a.trees) for (const [tx, ty] of a.trees) facTree(g, P, tx, ty, 0.8, 0);
      if (a.sign) sign(g, P, m + 0.05, w - m - 0.05, h - m, 8, a.hp || 7, a.sign, { bg: a.signBg || '#2e7d32', fg: '#fff', oval: false });
      break;
    }
    case 'gov': {
      // 국가 기관: 앞마당 잔디·진입로 + 본관(기둥 현관) + 지붕(기와/돔) + 날개동 + 깃발
      pad(g, P, w, h, hsl(40, 12, 72));
      const fy = h * 0.6;
      ground(g, P, [[0.08, fy + 0.1], [w - 0.08, fy + 0.1], [w - 0.08, h - 0.08], [0.08, h - 0.08]], hsl(105, 45, 44));
      ground(g, P, [[w / 2 - 0.16, fy], [w / 2 + 0.16, fy], [w / 2 + 0.16, h - 0.05], [w / 2 - 0.16, h - 0.05]], hsl(40, 18, 80));
      const Hb = a.h || (w >= 3 ? 26 : 22), wall = [a.hue ?? 40, a.sat ?? 12, li];
      if (a.wings) {
        box(g, P, 0.12, 0.2, w * 0.3, fy - 0.05, 0, Hb * 0.7, wall);
        windows(g, P, 0.12, 0.2, w * 0.3, fy - 0.05, 4, Hb * 0.7 - 8, 2, 2, 'rgba(150,200,235,0.8)', 'rgba(115,160,200,0.8)', 0.55, 0.55);
        box(g, P, w * 0.7, 0.2, w - 0.12, fy - 0.05, 0, Hb * 0.7, wall);
        windows(g, P, w * 0.7, 0.2, w - 0.12, fy - 0.05, 4, Hb * 0.7 - 8, 2, 2, 'rgba(150,200,235,0.8)', 'rgba(115,160,200,0.8)', 0.55, 0.55);
      }
      const bx0 = a.wings ? w * 0.28 : 0.15, bx1 = a.wings ? w * 0.72 : w - 0.15;
      box(g, P, bx0, 0.15, bx1, fy, 0, Hb, wall);
      windows(g, P, bx0, 0.15, bx1, fy, 5, Hb - 9, Math.max(3, Math.round((bx1 - bx0) * 4)), 2, 'rgba(150,200,235,0.82)', 'rgba(115,160,200,0.82)', 0.5, 0.55);
      if (a.columns || a.wings) {
        // 현관 기둥과 박공
        const n = Math.max(4, Math.round((bx1 - bx0) * 5));
        for (let k = 0; k < n; k++) {
          const x = bx0 + 0.08 + (k * (bx1 - bx0 - 0.2)) / (n - 1);
          box(g, P, x, fy + 0.04, x + 0.045, fy + 0.09, 0, Hb - 4, [40, 8, 95], 4);
        }
        box(g, P, bx0 + 0.02, fy - 0.02, bx1 - 0.02, fy + 0.12, Hb - 4, 4, [40, 8, 92], 6);
        poly(g, [P(bx0 + 0.02, fy + 0.12, Hb), P(bx1 - 0.02, fy + 0.12, Hb), P((bx0 + bx1) / 2, fy + 0.12, Hb + 9)], hsl(40, 8, 90));
      }
      if (a.roof) roof(g, P, bx0 - 0.04, 0.11, bx1 + 0.04, fy + 0.02, Hb, 13, a.roof, true);
      if (a.dome) {
        const cx = (bx0 + bx1) / 2, cy = fy / 2 + 0.05;
        cyl(g, P, cx, cy, Hb, 16, 8, [40, 8, 90]);
        const [dx, dy] = P(cx, cy, Hb + 8);
        const dg = g.createRadialGradient(dx - 5, dy - 12, 2, dx, dy - 6, 20);
        dg.addColorStop(0, hsl(a.dome[0], a.dome[1], a.dome[2] + 22)); dg.addColorStop(1, hsl(a.dome[0], a.dome[1], a.dome[2] - 8));
        g.fillStyle = dg; g.beginPath(); g.ellipse(dx, dy, 16, 17, 0, Math.PI, 0); g.fill();
        KIT.shadow([cx - 0.35, cy - 0.35, cx + 0.35, cy + 0.35, Hb + 25]);
      }
      if (a.flag) flag(g, P, w / 2 + 0.02, h - 0.3, 0, 34);
      out.light = a.flag ? null : out.light;
      break;
    }
    case 'airbase': {
      // 공군 기지 6×3: 뒤쪽 격납고·관제탑, 앞쪽 활주로(중앙선·활주로 끝 표시), 계류장의 전투기
      pad(g, P, w, h, hsl(90, 18, 52));
      ground(g, P, [[0.1, 1.95], [w - 0.1, 1.95], [w - 0.1, 2.75], [0.1, 2.75]], hsl(220, 6, 30));
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1; g.setLineDash([6, 5]);
      { const a0 = P(0.5, 2.35), a1 = P(w - 0.5, 2.35); g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.stroke(); }
      g.setLineDash([]);
      for (const ex of [0.2, w - 0.42]) for (let k = 0; k < 5; k++) ground(g, P, [[ex, 2.02 + k * 0.14], [ex + 0.22, 2.02 + k * 0.14], [ex + 0.22, 2.08 + k * 0.14], [ex, 2.08 + k * 0.14]], 'rgba(255,255,255,0.8)', 0.3);
      ground(g, P, [[0.4, 1.25], [w - 0.4, 1.25], [w - 0.4, 1.9], [0.4, 1.9]], hsl(220, 5, 46));         // 계류장
      ground(g, P, [[2.6, 1.85], [2.85, 1.85], [2.85, 2.0], [2.6, 2.0]], hsl(220, 5, 40));                // 유도로
      for (let k = 0; k < 3; k++) {
        const x0 = 0.3 + k * 1.25;
        box(g, P, x0, 0.18, x0 + 1.05, 1.05, 0, 12, [95, 10, 58]);
        roof(g, P, x0, 0.18, x0 + 1.05, 1.05, 12, 9, [95, 12, 50], true);
        poly(g, [P(x0 + 0.15, 1.05, 0), P(x0 + 0.9, 1.05, 0), P(x0 + 0.9, 1.05, 10), P(x0 + 0.15, 1.05, 10)], 'rgba(30,34,40,0.9)');
      }
      // 관제탑
      cyl(g, P, 4.85, 0.6, 0, 5, 30, [0, 0, 84]);
      box(g, P, 4.68, 0.43, 5.02, 0.77, 30, 7, [200, 30, 40], 4);
      box(g, P, 4.66, 0.41, 5.04, 0.79, 37, 2, [0, 0, 88]);
      out.light = [4.85, 0.6, 42];
      for (let k = 0; k < 5; k++) jet(g, P, 0.85 + k * 0.95, 1.58, 1, k % 2 ? '#8e979f' : '#a3abb3', true);
      break;
    }
    case 'airport': {
      // 민간 공항: 앞쪽 활주로(render.js 비행기와 같은 중심선), 유도로, 계류장의 여객기, 뒤쪽 유리 터미널·탑승교·관제탑·주차장
      const sm = !!a.small;
      pad(g, P, w, h, hsl(95, 22, 50));
      const ry = h - (sm ? 0.65 : 0.75), rw = sm ? 0.26 : 0.32;
      ground(g, P, [[0.12, ry - rw], [w - 0.12, ry - rw], [w - 0.12, ry + rw], [0.12, ry + rw]], hsl(220, 6, 27));
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.setLineDash([7, 6]);
      { const a0 = P(0.7, ry), a1 = P(w - 0.7, ry); g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.stroke(); }
      g.setLineDash([]);
      for (const ex of [0.2, w - 0.46]) for (let k = 0; k < 6; k++) {
        const y0 = ry - rw + 0.05 + k * (rw * 2 - 0.1) / 6;
        ground(g, P, [[ex, y0], [ex + 0.26, y0], [ex + 0.26, y0 + 0.04], [ex, y0 + 0.04]], 'rgba(255,255,255,0.85)', 0.3);
      }
      // 활주로 가장자리 등 (점)
      for (let x = 0.3; x < w - 0.2; x += 0.5) for (const yy of [ry - rw, ry + rw]) { const [lx, ly] = P(x, yy, 0.5); g.fillStyle = '#ffe9a8'; g.fillRect(lx - 0.6, ly - 0.6, 1.2, 1.2); }
      const ty = ry - rw - (sm ? 0.28 : 0.36);
      ground(g, P, [[0.4, ty - 0.1], [w - 0.4, ty - 0.1], [w - 0.4, ty + 0.1], [0.4, ty + 0.1]], hsl(220, 5, 38));   // 유도로
      g.strokeStyle = 'rgba(240,200,60,0.85)'; g.lineWidth = 0.8;
      { const a0 = P(0.45, ty), a1 = P(w - 0.45, ty); g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.stroke(); }
      for (const cx of [1.2, w - 1.4]) ground(g, P, [[cx, ty + 0.08], [cx + 0.2, ty + 0.08], [cx + 0.2, ry - rw], [cx, ry - rw]], hsl(220, 5, 38));
      const ay0 = sm ? 1.0 : 1.15, ay1 = ty - 0.14;
      ground(g, P, [[0.3, ay0], [w * (sm ? 0.62 : 0.7), ay0], [w * (sm ? 0.62 : 0.7), ay1], [0.3, ay1]], hsl(215, 6, 62)); // 계류장
      // 터미널 (유리 커튼월 + 지붕 슬래브)
      const tx1 = w * (sm ? 0.6 : 0.68), th = sm ? 12 : 17;
      box(g, P, 0.35, 0.2, tx1, ay0 - 0.05, 0, th, [205, 22, 70]);
      windows(g, P, 0.35, 0.2, tx1, ay0 - 0.05, 2, th - 4, Math.round((tx1 - 0.35) * 5), 2, 'rgba(120,190,235,0.9)', 'rgba(90,150,200,0.9)', 0.86, 0.8);
      box(g, P, 0.28, 0.14, tx1 + 0.07, ay0 + 0.02, th, 2.5, [210, 10, 88], 8);
      // 탑승교와 여객기
      const nGate = sm ? 3 : 6;
      for (let k = 0; k < nGate; k++) {
        const gx = 0.75 + k * ((tx1 - 1.0) / Math.max(1, nGate - 1));
        box(g, P, gx - 0.04, ay0 - 0.05, gx + 0.04, ay0 + 0.32, 4, 3, [210, 8, 70], 4);
        jet(g, P, gx + 0.05, ay0 + 0.62, sm ? 0.85 : 1.15, k % 3 === 2 ? '#d9dee4' : '#eef1f4');
      }
      // 관제탑
      const cxT = w - (sm ? 0.75 : 1.1), cyT = sm ? 0.55 : 0.6, tH = sm ? 26 : 38;
      cyl(g, P, cxT, cyT, 0, sm ? 4 : 5, tH, [0, 0, 86]);
      box(g, P, cxT - 0.2, cyT - 0.2, cxT + 0.2, cyT + 0.2, tH, 7, [195, 40, 38], 4);
      box(g, P, cxT - 0.22, cyT - 0.22, cxT + 0.22, cyT + 0.22, tH + 7, 2, [0, 0, 90]);
      out.light = [cxT, cyT, tH + 12];
      // 주차장
      const px0 = tx1 + 0.25, px1 = w - (sm ? 1.2 : 1.7);
      if (px1 - px0 > 0.4) {
        ground(g, P, [[px0, 0.2], [px1, 0.2], [px1, ay0 - 0.1], [px0, ay0 - 0.1]], hsl(220, 4, 44));
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.6; g.beginPath();
        for (let x = px0 + 0.1; x < px1; x += 0.16) { const a0 = P(x, 0.25), a1 = P(x, 0.5); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); }
        g.stroke();
      }
      break;
    }
    case 'port': case 'megaport': {
      // 항구: 뒤쪽 창고·여객 청사, 컨테이너 야적장, 앞·옆 안벽의 크레인 (배는 movers.js 가 바다에 그린다)
      const big = !!a.big;
      pad(g, P, w, h, hsl(215, 6, 58));
      ground(g, P, [[0.08, h - 0.4], [w - 0.08, h - 0.4], [w - 0.08, h - 0.08], [0.08, h - 0.08]], hsl(40, 8, 72)); // 안벽
      for (let x = 0.3; x < w - 0.15; x += 0.42) box(g, P, x, h - 0.17, x + 0.08, h - 0.11, 0, 3, [45, 80, 50], 4); // 계선주
      const th = big ? 18 : 12, tw = big ? 1.9 : 1.2;
      box(g, P, 0.15, 0.15, tw, 0.85, 0, th, [205, 24, 74]);
      windows(g, P, 0.15, 0.15, tw, 0.85, 2, th - 4, Math.round(tw * 5), 3, 'rgba(120,190,235,0.9)', 'rgba(90,150,200,0.9)', 0.85, 0.8);
      roof(g, P, 0.15, 0.15, tw, 0.85, th, big ? 8 : 6, [205, 30, 46], true);
      // 컨테이너 야적장
      const rows = big ? 3 : 1, cols = big ? 7 : 3, x0 = big ? 0.25 : 0.2, y0 = big ? 1.05 : 0.98;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = x0 + c * 0.52, y = y0 + r * 0.34, n = 1 + ((c * 7 + r * 5) % (big ? 4 : 3));
        for (let k = 0; k < n; k++) box(g, P, x, y, x + 0.42, y + 0.19, k * 5, 4.6, [[8, 65, 48], [205, 60, 44], [42, 75, 52], [140, 40, 40]][(c + r * 2 + k) % 4], 8);
      }
      if (big) { box(g, P, 2.2, 0.15, 3.5, 0.75, 0, 14, [30, 14, 66]); roof(g, P, 2.2, 0.15, 3.5, 0.75, 14, 7, [30, 18, 44], true); }
      // 안벽 크레인
      for (const cx of big ? [3.9, 4.7, 5.5] : [2.45]) {
        const H0 = big ? 52 : 34;
        for (const cy of [h - 0.95, h - 0.4]) box(g, P, cx - 0.035, cy, cx + 0.035, cy + 0.07, 0, H0, [big ? 14 : 40, 75, 50], 6);
        box(g, P, cx - 0.06, h - 1.05, cx + 0.06, h - 0.05, H0, 4, [big ? 14 : 40, 75, 54], 6);
        const a0 = P(cx, h - 0.15, H0), a1 = P(cx, h - 0.15, H0 * 0.45);
        g.strokeStyle = 'rgba(40,40,40,0.8)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.stroke();
      }
      out.light = [w - 0.3, 0.3, big ? 40 : 30];
      cyl(g, P, w - 0.3, 0.3, 0, big ? 4 : 3, big ? 36 : 26, [0, 0, 86]); // 등대
      box(g, P, w - 0.4, 0.2, w - 0.2, 0.4, big ? 36 : 26, 5, [4, 70, 50], 6);
      break;
    }
    case 'navalbase': {
      // 해군 기지 4×3: 안벽과 부두 사이의 물길, 정박한 구축함·잠수함, 크레인과 창고
      pad(g, P, w, h, hsl(210, 6, 58));
      for (const [y0, y1] of [[0.95, 1.35], [1.95, 2.35]]) ground(g, P, [[0.6, y0], [w - 0.06, y0], [w - 0.06, y1], [0.6, y1]], hsl(206, 55, 36));
      hull(g, P, 0.85, 3.7, 1.15, 0.13, 0, 5, hsl(210, 8, 52), hsl(210, 6, 62));
      box(g, P, 1.9, 1.06, 2.5, 1.24, 5, 9, [210, 6, 70]); box(g, P, 2.05, 1.1, 2.3, 1.2, 14, 7, [210, 6, 74]);
      cyl(g, P, 2.2, 1.15, 21, 1.2, 9, [0, 0, 60]);
      box(g, P, 1.2, 1.09, 1.5, 1.21, 5, 3, [210, 6, 60]);
      hull(g, P, 1.0, 3.3, 2.15, 0.1, 0, 3, hsl(220, 10, 18), hsl(220, 8, 24));                // 잠수함
      box(g, P, 2.1, 2.11, 2.35, 2.19, 3, 7, [220, 10, 20]);
      box(g, P, 0.12, 0.12, 1.3, 0.75, 0, 16, [210, 10, 70]);
      roof(g, P, 0.12, 0.12, 1.3, 0.75, 16, 7, [210, 12, 48], true);
      box(g, P, 1.5, 0.15, 2.2, 0.7, 0, 12, [30, 12, 66]);
      // 크레인
      g.strokeStyle = '#e8a33a'; g.lineWidth = 1.6;
      for (const cx of [2.8, 3.5]) {
        const b0 = P(cx, 0.6, 0), t0 = P(cx, 0.6, 46), t1 = P(cx, 1.6, 46);
        g.beginPath(); g.moveTo(b0[0], b0[1]); g.lineTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.stroke();
        KIT.shadow([cx - 0.04, 0.56, cx + 0.04, 0.64, 46]);
      }
      flag(g, P, 0.3, h - 0.2, 0, 30);
      break;
    }
    case 'armybase': {
      // 육군 기지 4×4: 철책, 막사 3동, 연병장, 정비창과 전차, 헬기장, 감시탑
      pad(g, P, w, h, hsl(80, 22, 46));
      ground(g, P, [[1.9, 1.9], [3.85, 1.9], [3.85, 3.85], [1.9, 3.85]], hsl(40, 20, 64));      // 연병장/정비창
      g.strokeStyle = 'rgba(40,40,30,0.7)'; g.lineWidth = 0.8;
      { const c = [P(0.06, 0.06), P(w - 0.06, 0.06), P(w - 0.06, h - 0.06), P(0.06, h - 0.06)]; g.beginPath(); g.moveTo(c[0][0], c[0][1]); for (const q of c.slice(1)) g.lineTo(q[0], q[1]); g.closePath(); g.stroke(); }
      for (let k = 0; k < 3; k++) {
        const y0 = 0.25 + k * 0.55;
        box(g, P, 0.25, y0, 1.7, y0 + 0.38, 0, 10, [80, 14, 62]);
        roof(g, P, 0.25, y0, 1.7, y0 + 0.38, 10, 6, [10, 30, 34], true);
      }
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        const x = 2.1 + c * 0.42, y = 2.25 + r * 0.7;
        box(g, P, x, y, x + 0.3, y + 0.18, 0, 4, [75, 25, 34], 6);
        box(g, P, x + 0.08, y + 0.03, x + 0.2, y + 0.15, 4, 3, [75, 25, 30], 6);
        const t0 = P(x + 0.14, y + 0.09, 5.5), t1 = P(x + 0.42, y + 0.09, 5.5);
        g.strokeStyle = hsl(75, 25, 22); g.lineWidth = 0.9; g.beginPath(); g.moveTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.stroke();
      }
      groundEllipse(g, P, 1.0, 3.0, 0.5, 0.5, 0.2, hsl(0, 0, 58));
      { const [hx, hy] = P(1.0, 3.0, 0.4); g.fillStyle = '#fff'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', hx, hy); }
      box(g, P, 3.55, 0.2, 3.75, 0.4, 0, 22, [80, 12, 50]);
      box(g, P, 3.5, 0.15, 3.8, 0.45, 22, 5, [80, 12, 58]);
      flag(g, P, 1.85, 1.85, 0, 30);
      break;
    }
    case 'silo': {
      // 미사일 기지 3×3: 사일로 뚜껑 6개(일부 개방), 이동식 발사대, 지휘 벙커, 레이더
      pad(g, P, w, h, hsl(70, 12, 50));
      g.strokeStyle = 'rgba(40,40,30,0.7)'; g.lineWidth = 0.8;
      { const c = [P(0.06, 0.06), P(w - 0.06, 0.06), P(w - 0.06, h - 0.06), P(0.06, h - 0.06)]; g.beginPath(); g.moveTo(c[0][0], c[0][1]); for (const q of c.slice(1)) g.lineTo(q[0], q[1]); g.closePath(); g.stroke(); }
      for (let k = 0; k < 6; k++) {
        const cx = 0.55 + (k % 3) * 0.9, cy = 0.55 + Math.floor(k / 3) * 0.85;
        groundEllipse(g, P, cx, cy, 0.3, 0.3, 0, hsl(0, 0, 62));
        groundEllipse(g, P, cx, cy, 0.22, 0.22, 0.5, k === 1 || k === 5 ? hsl(0, 0, 12) : hsl(0, 0, 48));
        if (k === 1) { const [mx, my] = P(cx, cy, 0); g.fillStyle = '#eef0f2'; g.fillRect(mx - 2.5, my - 22, 5, 22); g.fillStyle = '#c62828'; g.beginPath(); g.moveTo(mx - 2.5, my - 22); g.lineTo(mx, my - 28); g.lineTo(mx + 2.5, my - 22); g.fill(); KIT.shadow([cx - 0.04, cy - 0.04, cx + 0.04, cy + 0.04, 28]); }
      }
      // 이동식 발사대(TEL)
      box(g, P, 0.3, 2.3, 1.5, 2.6, 0, 5, [75, 20, 32], 6);
      box(g, P, 0.45, 2.36, 1.45, 2.54, 5, 4, [75, 10, 60], 6);
      box(g, P, 1.8, 2.0, 2.7, 2.75, 0, 8, [70, 8, 56]);
      { const [dx, dy] = P(2.25, 2.37, 8); g.fillStyle = hsl(70, 6, 62); g.beginPath(); g.ellipse(dx, dy, 12, 9, 0, Math.PI, 0); g.fill(); }
      out.light = [2.25, 2.37, 16];
      break;
    }
    case 'radar': {
      // 레이더 기지 2×2: 흰 레이돔 + 접시 안테나
      pad(g, P, w, h, hsl(90, 14, 56));
      box(g, P, 0.2, 0.2, 0.9, 0.9, 0, 10, [210, 6, 74]);
      cyl(g, P, 1.3, 1.25, 0, 14, 12, [0, 0, 86]);
      { const [dx, dy] = P(1.3, 1.25, 12); const dg = g.createRadialGradient(dx - 6, dy - 16, 2, dx, dy - 8, 20); dg.addColorStop(0, '#ffffff'); dg.addColorStop(1, '#c9ced6'); g.fillStyle = dg; g.beginPath(); g.ellipse(dx, dy, 14, 22, 0, Math.PI, 0); g.fill(); KIT.shadow([1.0, 0.95, 1.6, 1.55, 34]); }
      cyl(g, P, 0.55, 0.55, 10, 1.5, 12, [0, 0, 60]);
      { const [ax, ay] = P(0.55, 0.55, 26); g.fillStyle = hsl(0, 0, 88); g.beginPath(); g.ellipse(ax, ay, 10, 4, -0.5, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.6; g.stroke(); }
      out.light = [1.3, 1.25, 36];
      break;
    }
    case 'plant': {
      pad(g, P, w, h, hsl(30, 5, 52));
      const tn = a.tanks || 0, sn = a.stacks || 0, sh = a.h || 20;
      for (let k = 0; k < tn; k++) {
        const px = tn > 1 ? 0.4 + (k * (w - 0.8)) / (tn - 1) : w / 2;
        cyl(g, P, px, 0.42, 0, 9, a.th || 16, [hue, sat, li]);
        const [tx, ty] = P(px, 0.42, a.th || 16); g.fillStyle = hsl(hue, sat, li + 10); g.beginPath(); g.ellipse(tx, ty, 9, 4.5, 0, 0, Math.PI * 2); g.fill();
      }
      box(g, P, m, h * 0.42, w - m, h - m, 0, sh, [a.sh ?? 20, a.ss ?? 12, a.sl ?? 68]);
      windows(g, P, m, h * 0.42, w - m, h - m, 5, sh - 9, Math.round((w - 2 * m) * 3), 1, 'rgba(255,215,120,0.7)', 'rgba(230,190,95,0.7)', 0.6, 0.5);
      const n = Math.max(2, Math.round((w - 2 * m) / 0.6));
      for (let k = 0; k < n; k++) roof(g, P, m + (k * (w - 2 * m)) / n, h * 0.42, m + ((k + 1) * (w - 2 * m)) / n, h - m, sh, 7, [10, 22, 46], false);
      for (let k = 0; k < sn; k++) {
        const px = w - 0.3 - k * 0.5, hh = 58 + k * 8;
        cyl(g, P, px, h * 0.4, 0, 5.5, hh, a.dark ? [10, 30, 40] : [0, 0, 84], 3);
        out.emit.push([px, h * 0.4, hh + 2]);
      }
      if (a.sign) sign(g, P, m + 0.1, w - m - 0.1, h - m, sh * 0.3, 10, a.sign, { oval: true });
      break;
    }
    case 'watertank': {
      pad(g, P, 1, 1, hsl(30, 5, 58));
      g.strokeStyle = '#6b7380'; g.lineWidth = 2;
      for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]]) { const p0 = P(x, y, 0), p1 = P(0.5 + (x - 0.5) * 0.7, 0.5 + (y - 0.5) * 0.7, 22); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); }
      cyl(g, P, 0.5, 0.5, 22, 14, 26, [205, 60, 62]);
      const [tx, ty] = P(0.5, 0.5, 48); g.fillStyle = hsl(205, 55, 76); g.beginPath(); g.ellipse(tx, ty, 14, 7, 0, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'windfarm': {
      pad(g, P, 2, 2, hsl(100, 40, 52));
      let s = 5;
      for (const [x, y] of [[0.5, 0.45], [1.5, 0.7], [0.95, 1.5]]) {
        const [bx, by] = P(x, y, 0); const th = 50;
        g.strokeStyle = '#eef'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - th); g.stroke();
        g.strokeStyle = '#f4f4f8'; g.lineWidth = 2;
        const a0 = (s = (s * 7 + 3) % 11) * 0.6;
        g.beginPath(); for (let k = 0; k < 3; k++) { const an = a0 + (k * Math.PI * 2) / 3; g.moveTo(bx, by - th); g.lineTo(bx + Math.cos(an) * 19, by - th + Math.sin(an) * 17); } g.stroke();
        g.fillStyle = '#ccd'; g.beginPath(); g.arc(bx, by - th, 2.2, 0, Math.PI * 2); g.fill();
        KIT.shadow([x - 0.03, y - 0.03, x + 0.03, y + 0.03, th]);
      }
      break;
    }
    case 'hydro': {
      pad(g, P, 2, 2, hsl(95, 12, 58));
      poly(g, [P(0.05, 0.05, 1), P(1.95, 0.05, 1), P(1.95, 0.7, 1), P(0.05, 0.7, 1)], hsl(205, 60, 52));
      box(g, P, 0.05, 0.7, 1.95, 1.1, 0, 22, [0, 0, 70]);
      poly(g, [P(0.5, 1.1, 22), P(0.9, 1.1, 22), P(0.9, 1.1, 0), P(0.5, 1.1, 0)], 'rgba(160,215,245,0.9)');
      poly(g, [P(1.1, 1.1, 22), P(1.5, 1.1, 22), P(1.5, 1.1, 0), P(1.1, 1.1, 0)], 'rgba(160,215,245,0.9)');
      poly(g, [P(0.05, 1.12, 1), P(1.95, 1.12, 1), P(1.95, 1.95, 1), P(0.05, 1.95, 1)], hsl(205, 55, 60));
      box(g, P, 0.3, 1.35, 1.0, 1.85, 1, 18, [210, 22, 72]);
      box(g, P, 1.35, 1.35, 1.75, 1.7, 1, 10, [210, 15, 80]);
      break;
    }
    case 'fusion': {
      pad(g, P, 3, 3, hsl(215, 8, 60));
      box(g, P, 0.15, 2.0, 1.2, 2.85, 0, 18, [210, 15, 82]);
      box(g, P, 2.0, 2.1, 2.85, 2.85, 0, 14, [210, 15, 78]);
      cyl(g, P, 1.5, 1.2, 0, 26, 18, [220, 15, 55]);
      const [cx, cy] = P(1.5, 1.2, 20);
      g.lineWidth = 12; g.strokeStyle = hsl(265, 55, 48); g.beginPath(); g.ellipse(cx, cy, 36, 17, 0, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 4; g.strokeStyle = hsl(185, 95, 72); g.beginPath(); g.ellipse(cx, cy, 36, 17, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = hsl(185, 100, 82, 0.7); g.beginPath(); g.ellipse(cx, cy, 10, 5, 0, 0, Math.PI * 2); g.fill();
      KIT.shadow([0.8, 0.5, 2.2, 1.9, 20]);
      break;
    }
    case 'stadium': {
      pad(g, P, 3, 3, hsl(40, 8, 64));
      const [cx, cy] = P(1.5, 1.5, 0), rx = 78, ry = 39, H = 22;
      g.fillStyle = hsl(210, 10, 60);
      g.beginPath(); g.moveTo(cx - rx, cy - H); g.lineTo(cx - rx, cy); g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true); g.lineTo(cx + rx, cy - H); g.closePath(); g.fill();
      g.fillStyle = hsl(210, 12, 80); g.beginPath(); g.ellipse(cx, cy - H, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = hsl(210, 10, 52); g.beginPath(); g.ellipse(cx, cy - H + 3, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = hsl(112, 55, 40); g.beginPath(); g.ellipse(cx, cy - H * 0.55, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1;
      g.beginPath(); g.ellipse(cx, cy - H * 0.55, rx * 0.3, ry * 0.3, 0, 0, Math.PI * 2); g.moveTo(cx, cy - H * 0.55 - ry * 0.62); g.lineTo(cx, cy - H * 0.55 + ry * 0.62); g.stroke();
      for (const [x, y] of [[0.2, 0.2], [2.8, 0.2], [0.2, 2.8], [2.8, 2.8]]) { const [lx, ly] = P(x, y, 0); g.strokeStyle = '#8a93a0'; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly - 50); g.stroke(); g.fillStyle = '#fff6c8'; g.fillRect(lx - 5, ly - 54, 10, 4); }
      KIT.shadow([0.2, 0.2, 2.8, 2.8, 22]);
      break;
    }
    case 'themepark': {
      pad(g, P, 3, 3, hsl(105, 42, 50));
      poly(g, [P(0.1, 1.45), P(2.9, 1.45), P(2.9, 1.65), P(0.1, 1.65)], hsl(40, 28, 78));
      // 관람차
      const [fx, fy] = P(0.8, 0.8, 34), R = 30;
      g.strokeStyle = '#d8dde8'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(fx, fy, R, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(fx, fy, R * 0.55, 0, Math.PI * 2); g.stroke();
      g.beginPath(); for (let k = 0; k < 8; k++) { const an = (k * Math.PI) / 4; g.moveTo(fx, fy); g.lineTo(fx + Math.cos(an) * R, fy + Math.sin(an) * R); } g.stroke();
      const gc = ['#ff6b8a', '#ffd166', '#4dd0e1', '#a5d6a7'];
      for (let k = 0; k < 8; k++) { const an = (k * Math.PI) / 4 + 0.3; g.fillStyle = gc[k % 4]; g.fillRect(fx + Math.cos(an) * R - 3, fy + Math.sin(an) * R - 2, 6, 5); }
      g.strokeStyle = '#6b7380'; g.lineWidth = 2; const [gx, gy] = P(0.8, 0.8, 0);
      g.beginPath(); g.moveTo(fx, fy); g.lineTo(gx - 14, gy); g.moveTo(fx, fy); g.lineTo(gx + 14, gy); g.stroke();
      // 롤러코스터
      const pts = [P(1.3, 2.4, 6), P(1.7, 2.0, 34), P(2.1, 2.5, 10), P(2.5, 2.0, 30), P(2.85, 2.6, 6)];
      g.strokeStyle = '#e84a5f'; g.lineWidth = 3; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) g.quadraticCurveTo((pts[k - 1][0] + pts[k][0]) / 2, Math.min(pts[k - 1][1], pts[k][1]) - 10, pts[k][0], pts[k][1]);
      g.stroke();
      // 천막
      const [tx, ty] = P(2.3, 0.7, 0);
      g.fillStyle = '#ffd166'; g.beginPath(); g.moveTo(tx - 16, ty - 8); g.lineTo(tx, ty - 34); g.lineTo(tx + 16, ty - 8); g.closePath(); g.fill();
      g.fillStyle = '#e84a5f'; g.beginPath(); g.moveTo(tx - 6, ty - 8); g.lineTo(tx, ty - 34); g.lineTo(tx + 6, ty - 8); g.closePath(); g.fill();
      facTree(g, P, 0.3, 2.5, 0.9, 0); facTree(g, P, 1.0, 1.1, 0.8, 1);
      KIT.shadow([0.6, 0.6, 1.0, 1.0, 64]);
      break;
    }
    case 'cemetery': { // 공원묘지: 잔디 + 비석 격자 + 예배당
      pad(g, P, w, h, hsl(105, 38, 46));
      poly(g, [P(w / 2 - 0.12, 0.1), P(w / 2 + 0.12, 0.1), P(w / 2 + 0.12, h - 0.1), P(w / 2 - 0.12, h - 0.1)], hsl(40, 20, 76));
      for (let i = 0; i < w * 2 - 1; i++) for (let j = 1; j < h * 2 - 1; j++) {
        const x = 0.3 + i * 0.5, y = 0.5 + j * 0.5;
        if (Math.abs(x - w / 2) < 0.3 || (i + j) % 3 === 0) continue;
        box(g, P, x, y, x + 0.14, y + 0.07, 0, 5, [210, 6, 80]);
      }
      box(g, P, 0.2, 0.2, 0.8, 0.7, 0, 14, [35, 14, 84]); roof(g, P, 0.15, 0.15, 0.85, 0.75, 14, 8, [215, 12, 40], true);
      facTree(g, P, w - 0.4, 0.4, 1, 0); facTree(g, P, w - 0.4, h - 0.4, 1, 1); facTree(g, P, 0.4, h - 0.4, 0.9, 0);
      break;
    }
    case 'monument': { // 기념탑: 계단식 기단 + 오벨리스크
      pad(g, P, w, h, hsl(40, 12, 72));
      groundEllipse(g, P, w / 2, h / 2, w * 0.4, h * 0.4, 0.4, hsl(40, 8, 82));
      box(g, P, w / 2 - 0.55, h / 2 - 0.55, w / 2 + 0.55, h / 2 + 0.55, 0, 6, [40, 8, 80]);
      box(g, P, w / 2 - 0.38, h / 2 - 0.38, w / 2 + 0.38, h / 2 + 0.38, 6, 8, [40, 8, 86]);
      box(g, P, w / 2 - 0.16, h / 2 - 0.16, w / 2 + 0.16, h / 2 + 0.16, 14, 70, [40, 6, 92]);
      const [tx, ty] = P(w / 2, h / 2, 84); g.fillStyle = '#d8b24a'; g.beginPath(); g.moveTo(tx - 5, ty); g.lineTo(tx, ty - 12); g.lineTo(tx + 5, ty); g.fill();
      facTree(g, P, 0.3, 0.3, 0.9, 1); facTree(g, P, w - 0.3, h - 0.3, 0.9, 0);
      out.light = [w / 2, h / 2, 40];
      break;
    }
    case 'garden': { // 호수공원·수목원: 잔디 + 연못 + 산책로 + 나무
      pad(g, P, w, h, hsl(a.hue ?? 112, 48, 46));
      if (a.pond) groundEllipse(g, P, w * 0.42, h * 0.5, w * 0.28, h * 0.25, 0.5, hsl(205, 62, 58));
      poly(g, [P(0.1, h - 0.45), P(w - 0.1, h * 0.55), P(w - 0.1, h * 0.55 + 0.2), P(0.1, h - 0.25)], hsl(38, 30, 76));
      for (let i = 0; i < (a.trees || 8); i++) {
        const x = 0.35 + ((i * 0.73) % 1) * (w - 0.7), y = 0.3 + ((i * 0.41 + 0.13 * i * i) % 1) * (h - 0.8);
        if (a.pond && Math.hypot((x - w * 0.42) / (w * 0.3), (y - h * 0.5) / (h * 0.27)) < 1) continue;
        facTree(g, P, x, y, 0.9 + (i % 3) * 0.1, i % 2);
      }
      break;
    }
    case 'golf': {
      pad(g, P, 3, 3, hsl(100, 55, 40));
      poly(g, [P(0.3, 0.6), P(2.9, 0.9), P(2.9, 1.5), P(0.3, 1.2)], hsl(95, 62, 52));
      groundEllipse(g, P, 1.6, 2.0, 0.55, 0.4, 0.5, hsl(205, 60, 55));
      groundEllipse(g, P, 0.9, 1.0, 0.2, 0.15, 0.6, hsl(42, 55, 78));
      groundEllipse(g, P, 2.3, 1.35, 0.22, 0.16, 0.6, hsl(42, 55, 78));
      groundEllipse(g, P, 2.7, 1.1, 0.28, 0.2, 0.7, hsl(100, 70, 60));
      const [px, py] = P(2.7, 1.1, 0); g.strokeStyle = '#eee'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 22); g.stroke();
      g.fillStyle = '#e53935'; g.beginPath(); g.moveTo(px, py - 22); g.lineTo(px + 9, py - 19); g.lineTo(px, py - 16); g.fill();
      box(g, P, 0.2, 2.2, 0.85, 2.75, 0, 12, [28, 30, 82]);
      roof(g, P, 0.15, 2.15, 0.9, 2.8, 12, 7, [10, 45, 40], true);
      facTree(g, P, 1.2, 0.3, 1, 0); facTree(g, P, 2.6, 0.3, 1, 1); facTree(g, P, 2.7, 2.5, 1, 0); facTree(g, P, 1.0, 1.7, 0.9, 0);
      break;
    }
    case 'zoo': {
      pad(g, P, 3, 3, hsl(108, 45, 48));
      poly(g, [P(1.35, 0.1), P(1.65, 0.1), P(1.65, 2.9), P(1.35, 2.9)], hsl(40, 28, 78));
      groundEllipse(g, P, 0.7, 0.8, 0.5, 0.35, 0.5, hsl(205, 55, 56));
      groundEllipse(g, P, 2.3, 2.2, 0.5, 0.35, 0.5, hsl(35, 45, 62));
      g.strokeStyle = '#7a5a36'; g.lineWidth = 1.4;
      for (const [x0, y0, x1, y1] of [[0.1, 0.1, 1.3, 1.5], [1.7, 1.7, 2.9, 2.9], [1.7, 0.1, 2.9, 1.4]]) {
        const q = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]; g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); g.stroke();
      }
      { // 기린·코끼리
        const [gx, gy] = P(2.3, 0.8, 0); g.fillStyle = '#e6b84a'; g.fillRect(gx - 2, gy - 22, 4, 20); g.fillRect(gx - 7, gy - 8, 14, 6); g.fillStyle = '#7a5a36'; g.fillRect(gx - 1, gy - 20, 1.5, 3);
        const [ex, ey] = P(2.3, 2.2, 0); g.fillStyle = '#8c929c'; g.beginPath(); g.ellipse(ex, ey - 7, 11, 7, 0, 0, Math.PI * 2); g.fill(); g.fillRect(ex + 8, ey - 9, 3, 9);
      }
      box(g, P, 0.2, 2.2, 0.9, 2.8, 0, 14, [20, 55, 56]);
      roof(g, P, 0.15, 2.15, 0.95, 2.85, 14, 7, [150, 35, 34], true);
      facTree(g, P, 1.0, 2.0, 1, 0); facTree(g, P, 2.6, 1.6, 0.9, 1); facTree(g, P, 0.5, 1.6, 0.9, 0); facTree(g, P, 1.2, 0.3, 1, 0);
      break;
    }
  }
}

// 건물 크기·스프라이트 높이 (대형 건물은 캔버스를 더 높게 잡는다)
const SPRITE_H = { nuclear: 190, semi: 150, hq: 230, phone: 120, univ: 120 };

export function buildingSprite(type, burnt, level = 1, face = 0) {
  const flip = !CAP.on && (face & 1) === 1;
  let def = BUILDINGS[type];
  let art = def.art, key = `b-${type}`;
  // 아파트는 레벨마다 다른 스프라이트(층수)를 쓴다
  if (art && art.k === 'apt') { art = { ...art, lv: level }; def = { ...def, art }; key += `-${level}`; }
  const mh = (civicHeight(type, level) || corpHeight(type)) || SPRITE_H[type] || (art ? (art.k === 'block' ? (art.h || 30) + (art.stack || 0) + (art.top === 'antenna' ? 50 : 40)
    : art.k === 'apt' ? (art.h || 20) + (art.hl || 10) * (level - 1) + 30 : 130) : 130);
  if (flip) key += '/r';
  const base = make(key, def.w, def.h, mh, (g, P) => {
    const out = { emit: [] };
    if (facility(KIT, g, P, type, def, out)) return out;
    switch (type) {
      case 'playground': {
        pad(g, P, 1, 1, hsl(38, 45, 72));
        box(g, P, 0.08, 0.08, 0.5, 0.4, 0, 14, [8, 70, 55]);   // 미끄럼틀 탑
        box(g, P, 0.5, 0.12, 0.92, 0.2, 0, 4, [30, 80, 60]);   // 미끄럼틀 면
        box(g, P, 0.12, 0.62, 0.9, 0.7, 0, 16, [210, 60, 55]); // 그네 프레임
        box(g, P, 0.3, 0.64, 0.36, 0.68, 4, 14, [0, 0, 30]);
        box(g, P, 0.62, 0.64, 0.68, 0.68, 4, 14, [0, 0, 30]);
        break;
      }
      case 'solar': {
        pad(g, P, 2, 2, hsl(95, 12, 58));
        for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
          const x0 = 0.12 + c * 0.9, x1 = x0 + 0.8, y0 = 0.1 + r * 0.62, y1 = y0 + 0.5;
          KIT.shadow([x0, y0, x1, y1, 9]);
          const q = [P(x0, y1, 2), P(x1, y1, 2), P(x1, y0, 10), P(x0, y0, 10)];
          poly(g, q, hsl(218, 62, 26));
          g.strokeStyle = 'rgba(170,200,255,0.55)'; g.lineWidth = 0.5;
          g.beginPath();
          for (let k = 1; k < 4; k++) { const t = k / 4; g.moveTo(q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t); g.lineTo(q[3][0] + (q[2][0] - q[3][0]) * t, q[3][1] + (q[2][1] - q[3][1]) * t); }
          for (let k = 1; k < 3; k++) { const t = k / 3; g.moveTo(q[0][0] + (q[3][0] - q[0][0]) * t, q[0][1] + (q[3][1] - q[0][1]) * t); g.lineTo(q[1][0] + (q[2][0] - q[1][0]) * t, q[1][1] + (q[2][1] - q[1][1]) * t); }
          g.stroke();
          poly(g, [q[0], q[1], [q[1][0], q[1][1] + 2], [q[0][0], q[0][1] + 2]], hsl(210, 10, 70));
        }
        box(g, P, 1.62, 1.55, 1.9, 1.85, 0, 8, [0, 0, 82]);
        break;
      }
      case 'gas': {
        pad(g, P, 2, 2, hsl(30, 6, 56));
        cyl(g, P, 0.45, 0.4, 0, 9, 14, [200, 12, 80]);
        box(g, P, 0.15, 0.9, 1.45, 1.75, 0, 22, [210, 14, 78]);
        windows(g, P, 0.15, 0.9, 1.45, 1.75, 5, 12, 5, 1, 'rgba(70,110,150,0.8)', 'rgba(55,90,125,0.8)', 0.7, 0.6);
        cyl(g, P, 1.65, 0.45, 0, 7, 62, [0, 0, 84], 3);
        cyl(g, P, 1.7, 1.1, 0, 6, 54, [0, 0, 84], 3);
        cyl(g, P, 1.7, 1.65, 0, 7, 18, [15, 55, 50]);
        out.emit.push([1.65, 0.45, 64], [1.7, 1.1, 56]);
        break;
      }
      case 'nuclear': {
        pad(g, P, 3, 3, hsl(40, 6, 60));
        // 터빈 건물
        box(g, P, 0.15, 1.9, 1.5, 2.8, 0, 26, [205, 14, 76]);
        windows(g, P, 0.15, 1.9, 1.5, 2.8, 6, 14, 6, 1, 'rgba(70,110,150,0.8)', 'rgba(55,90,125,0.8)', 0.7, 0.6);
        // 원자로 격납 건물(원통 + 돔)
        cyl(g, P, 0.85, 0.85, 0, 22, 44, [40, 10, 82]);
        { const [dx, dy] = P(0.85, 0.85, 44); g.fillStyle = hsl(40, 10, 88); g.beginPath(); g.ellipse(dx, dy, 22, 11, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = hsl(40, 10, 94); g.beginPath(); g.ellipse(dx, dy - 4, 15, 8, 0, 0, Math.PI * 2); g.fill(); }
        // 냉각탑 2기
        for (const [cx, cy] of [[2.2, 0.85], [2.2, 1.85]]) {
          cyl(g, P, cx, cy, 0, 20, 38, [210, 8, 82]);
          cyl(g, P, cx, cy, 38, 16, 38, [210, 8, 84]);
          cyl(g, P, cx, cy, 76, 18, 5, [210, 8, 78]);
          out.emit.push([cx, cy, 86]);
        }
        break;
      }
      case 'factory': {
        pad(g, P, 2, 2, hsl(30, 5, 52));
        cyl(g, P, 0.4, 0.4, 0, 6, 66, [10, 35, 40], 3);
        box(g, P, 0.15, 0.85, 1.85, 1.85, 0, 20, [18, 22, 62]);
        windows(g, P, 0.15, 0.85, 1.85, 1.85, 6, 9, 7, 1, 'rgba(255,215,120,0.75)', 'rgba(230,190,95,0.75)', 0.6, 0.5);
        for (let k = 0; k < 3; k++) roof(g, P, 0.15 + k * 0.57, 0.85, 0.15 + (k + 1) * 0.57, 1.85, 20, 8, [10, 25, 46], false);
        // 컨테이너
        box(g, P, 1.2, 0.15, 1.55, 0.45, 0, 7, [10, 55, 48]);
        box(g, P, 1.6, 0.15, 1.95, 0.45, 0, 7, [215, 50, 48]);
        out.emit.push([0.4, 0.4, 68]);
        break;
      }
      case 'mall': {
        pad(g, P, 2, 2, hsl(220, 5, 40));
        // 주차선
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.8;
        for (let k = 0; k < 7; k++) { const a = P(0.15 + k * 0.25, 0.1), b = P(0.15 + k * 0.25, 0.7); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
        box(g, P, 0.1, 0.75, 1.9, 1.9, 0, 24, [28, 30, 80]);
        windows(g, P, 0.1, 0.75, 1.9, 1.9, 4, 14, 8, 1, 'rgba(160,215,245,0.85)', 'rgba(120,175,205,0.85)', 0.8, 0.8);
        box(g, P, 0.1, 1.86, 1.9, 1.96, 18, 5, [350, 65, 52], 0);
        sign(g, P, 0.55, 1.45, 1.96, 34, 9, 'MALL', { bg: '#e84a5f' });
        box(g, P, 0.75, 0.75, 1.25, 1.9, 24, 8, [28, 25, 70]);
        break;
      }
      case 'phone': {
        pad(g, P, 3, 2, hsl(215, 6, 62));
        box(g, P, 0.15, 0.1, 1.15, 0.75, 0, 14, [210, 10, 84]);
        box(g, P, 0.15, 0.85, 2.85, 1.9, 0, 30, [210, 8, 92]);
        windows(g, P, 0.15, 0.85, 2.85, 1.9, 6, 18, 6, 1, 'rgba(60,110,190,0.85)', 'rgba(45,85,160,0.85)', 0.82, 0.8);
        sign(g, P, 0.7, 2.3, 1.9, 29, 12, 'SAMSUNG', { oval: true });
        // 옥상 대형 스마트폰 광고판
        box(g, P, 2.2, 1.35, 2.65, 1.43, 30, 26, [220, 10, 16]);
        poly(g, [P(2.25, 1.43, 33), P(2.6, 1.43, 33), P(2.6, 1.43, 52), P(2.25, 1.43, 52)], hsl(205, 75, 56));
        poly(g, [P(2.25, 1.43, 44), P(2.6, 1.43, 44), P(2.6, 1.43, 52), P(2.25, 1.43, 52)], hsl(190, 80, 68));
        out.light = [1.5, 1.4, 30];
        break;
      }
      case 'semi': {
        pad(g, P, 3, 3, hsl(210, 6, 64));
        // 가스 저장 탱크 + 배기탑
        cyl(g, P, 0.5, 0.45, 0, 11, 16, [210, 10, 88]);
        cyl(g, P, 1.2, 0.4, 0, 8, 12, [210, 10, 88]);
        cyl(g, P, 2.6, 0.5, 0, 7, 70, [210, 20, 84], 3);
        out.emit.push([2.6, 0.5, 72]);
        // 클린룸 본동
        box(g, P, 0.15, 1.0, 2.85, 2.85, 0, 28, [205, 10, 92]);
        poly(g, [P(0.15, 2.85, 12), P(2.85, 2.85, 12), P(2.85, 2.85, 17), P(0.15, 2.85, 17)], '#1428a0');
        poly(g, [P(2.85, 2.85, 12), P(2.85, 1.0, 12), P(2.85, 1.0, 17), P(2.85, 2.85, 17)], '#0f1f80');
        windows(g, P, 0.15, 1.0, 2.85, 2.85, 20, 7, 10, 1, 'rgba(60,110,190,0.8)', 'rgba(45,85,160,0.8)', 0.6, 0.6);
        // 옥상 공조 설비
        for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) box(g, P, 0.4 + c * 0.6, 1.25 + r * 0.7, 0.8 + c * 0.6, 1.65 + r * 0.7, 28, 6, [200, 8, 78]);
        // 웨이퍼 모양 원판
        { const [wx, wy] = P(2.45, 2.35, 28.5); g.fillStyle = hsl(215, 15, 70); g.beginPath(); g.ellipse(wx, wy, 14, 7, 0, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(30,50,120,0.55)'; g.lineWidth = 0.5;
          for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(wx + k * 5, wy - 6); g.lineTo(wx + k * 5, wy + 6); g.stroke(); g.beginPath(); g.moveTo(wx - 13, wy + k * 2.4); g.lineTo(wx + 13, wy + k * 2.4); g.stroke(); } }
        sign(g, P, 0.6, 2.4, 2.85, 27, 13, 'SAMSUNG', { oval: true });
        break;
      }
      case 'hq': {
        pad(g, P, 2, 2, hsl(40, 15, 68));
        box(g, P, 0.05, 0.05, 1.95, 1.95, 0, 10, [210, 10, 86]);
        box(g, P, 0.12, 0.12, 0.88, 0.88, 10, 130, [212, 38, 50]);
        windows(g, P, 0.12, 0.12, 0.88, 0.88, 10, 130, 3, 16, 'rgba(170,215,245,0.6)', 'rgba(120,170,205,0.6)', 0.78, 0.55);
        box(g, P, 1.1, 1.1, 1.88, 1.88, 10, 98, [210, 34, 56]);
        windows(g, P, 1.1, 1.1, 1.88, 1.88, 10, 98, 3, 12, 'rgba(170,215,245,0.6)', 'rgba(120,170,205,0.6)', 0.78, 0.55);
        box(g, P, 1.05, 0.2, 1.4, 0.55, 10, 40, [205, 12, 82]);
        sign(g, P, 0.3, 1.7, 1.95, 9, 9, 'SAMSUNG', { oval: true });
        out.light = [0.5, 0.5, 144];
        break;
      }
      case 'univ': {
        pad(g, P, 3, 3, hsl(105, 38, 50));
        // 중앙 길
        ground(g, P, [[1.35, 0.08], [1.65, 0.08], [1.65, 1.95], [1.35, 1.95]], hsl(40, 28, 78));
        facTree(g, P, 0.45, 0.45, 1, 0); facTree(g, P, 0.45, 1.2, 1, 1); facTree(g, P, 2.5, 0.45, 1, 0); facTree(g, P, 2.55, 1.2, 1, 0);
        box(g, P, 0.15, 1.95, 2.85, 2.85, 0, 24, [10, 42, 62]);
        windows(g, P, 0.15, 1.95, 2.85, 2.85, 4, 16, 9, 2, 'rgba(255,240,205,0.8)', 'rgba(225,210,180,0.8)', 0.55, 0.6);
        box(g, P, 1.1, 2.0, 1.9, 2.8, 24, 18, [10, 38, 66]);
        roof(g, P, 1.05, 1.95, 1.95, 2.85, 42, 14, [195, 30, 38], true);
        { const [fx, fy] = P(1.5, 2.9, 30); g.fillStyle = '#fff'; g.beginPath(); g.arc(fx, fy, 4, 0, Math.PI * 2); g.fill(); }
        break;
      }
      case 'coal': {
        poly(g, [P(0.05, 0.05), P(1.95, 0.05), P(1.95, 1.95), P(0.05, 1.95)], hsl(30, 6, 55));
        // 석탄 더미
        const [px, py] = P(0.45, 0.45);
        g.fillStyle = '#2b2b2b'; g.beginPath(); g.ellipse(px, py - 3, 14, 7, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#3a3a3a'; g.beginPath(); g.ellipse(px - 2, py - 6, 9, 4.5, 0, 0, Math.PI * 2); g.fill();
        box(g, P, 0.2, 0.95, 1.35, 1.85, 0, 30, [12, 28, 38]);
        windows(g, P, 0.2, 0.95, 1.35, 1.85, 6, 20, 5, 2, 'rgba(255,200,90,0.75)', 'rgba(230,170,70,0.7)');
        box(g, P, 0.3, 1.1, 0.8, 1.4, 30, 8, [0, 0, 45]);
        cyl(g, P, 1.6, 0.5, 0, 8, 78, [0, 0, 82], 4);
        cyl(g, P, 1.65, 1.15, 0, 7, 64, [0, 0, 82], 3);
        out.emit.push([1.6, 0.5, 80], [1.65, 1.15, 66]);
        break;
      }
      case 'wind': {
        poly(g, [P(0.3, 0.3), P(0.7, 0.3), P(0.7, 0.7), P(0.3, 0.7)], hsl(0, 0, 70));
        const [bx, by] = P(0.5, 0.5, 0);
        g.strokeStyle = '#eef'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 58); g.stroke();
        g.strokeStyle = '#bbc'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx + 1, by); g.lineTo(bx + 1, by - 58); g.stroke();
        g.fillStyle = '#f4f4f8'; g.fillRect(bx - 4, by - 62, 8, 5);
        out.hub = [0.5, 0.5, 60];
        KIT.shadow([0.47, 0.47, 0.53, 0.53, 60]);
        break;
      }
      case 'pump': {
        box(g, P, 0.22, 0.22, 0.78, 0.78, 0, 12, [200, 25, 78]);
        box(g, P, 0.22, 0.6, 0.78, 0.66, 4, 3, [205, 70, 50], 0);
        cyl(g, P, 0.42, 0.42, 12, 5, 8, [205, 60, 55]);
        break;
      }
      case 'tower': {
        g.strokeStyle = '#6b7380'; g.lineWidth = 2;
        const tops = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
        for (const [x, y] of tops) { const a = P(x, y, 0), b = P(0.5 + (x - 0.5) * 0.5, 0.5 + (y - 0.5) * 0.5, 32); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
        cyl(g, P, 0.5, 0.5, 30, 13, 16, [205, 60, 58]);
        const [tx, ty] = P(0.5, 0.5, 46);
        g.fillStyle = hsl(205, 50, 70); g.beginPath(); g.moveTo(tx - 13, ty); g.lineTo(tx, ty - 9); g.lineTo(tx + 13, ty); g.closePath(); g.fill();
        break;
      }
      case 'police': {
        if (DETAIL >= 3) pad(g, P, 1, 1, hsl(38, 8, 66));
        box(g, P, 0.12, 0.12, 0.88, 0.88, 0, 20, [222, 45, 52]);
        windows(g, P, 0.12, 0.12, 0.88, 0.88, 0, 20, 3, 2, 'rgba(210,230,255,0.85)', 'rgba(170,195,230,0.85)');
        box(g, P, 0.12, 0.86, 0.88, 0.88, 14, 4, [0, 0, 95], 0);
        if (DETAIL >= 4) sign(g, P, 0.2, 0.8, 0.885, 14.3, 3.6, 'POLICE', { bg: '#17356e' });
        dress(KIT, g, P, 1, 1, 0.12, 20, 222, 1);
        out.light = [0.5, 0.5, 22];
        break;
      }
      case 'fire': {
        if (DETAIL >= 3) pad(g, P, 1, 1, hsl(38, 8, 66));
        box(g, P, 0.12, 0.12, 0.88, 0.88, 0, 20, [4, 62, 46]);
        box(g, P, 0.18, 0.18, 0.38, 0.38, 20, 16, [4, 50, 40]);
        // 차고 문
        for (let k = 0; k < 2; k++) {
          const a = 0.2 + k * 0.34, b = a + 0.26;
          poly(g, [P(a, 0.88, 0), P(b, 0.88, 0), P(b, 0.88, 12), P(a, 0.88, 12)], 'rgba(40,30,30,0.85)');
          if (DETAIL >= 3) { // 셔터 골과 창, 앞마당 정지선
            for (let z = 1.5; z < 12; z += DETAIL >= 6 ? 1.2 : 2.4) poly(g, [P(a, 0.881, z), P(b, 0.881, z), P(b, 0.881, z + 0.5), P(a, 0.881, z + 0.5)], 'rgba(214,220,226,0.55)');
            if (DETAIL >= 4) for (let j = 0; j < 3; j++) { const x = a + 0.02 + j * 0.08, q = [P(x, 0.882, 7), P(x + 0.06, 0.882, 7), P(x + 0.06, 0.882, 9.6), P(x, 0.882, 9.6)]; poly(g, q, '#ffe2a0'); if (rec) rec.wins.push(q); }
            poly(g, [P(a, 0.92), P(b, 0.92), P(b, 0.945), P(a, 0.945)], '#f2c84b');
          }
        }
        windows(g, P, 0.12, 0.12, 0.88, 0.88, 12, 8, 3, 1, 'rgba(255,240,200,0.7)', 'rgba(230,215,180,0.85)');
        out.light = [0.5, 0.6, 22];
        break;
      }
      case 'clinic': {
        if (DETAIL >= 3) pad(g, P, 1, 1, hsl(38, 8, 66));
        box(g, P, 0.1, 0.1, 0.9, 0.9, 0, 28, [0, 0, 90]);
        windows(g, P, 0.1, 0.1, 0.9, 0.9, 0, 28, 3, 3, 'rgba(120,190,220,0.85)', 'rgba(90,160,195,0.85)');
        poly(g, [P(0.42, 0.22, 28), P(0.58, 0.22, 28), P(0.58, 0.78, 28), P(0.42, 0.78, 28)], '#e53935');
        poly(g, [P(0.22, 0.42, 28), P(0.78, 0.42, 28), P(0.78, 0.58, 28), P(0.22, 0.58, 28)], '#e53935');
        dress(KIT, g, P, 1, 1, 0.1, 18, 0, 2);
        break;
      }
      case 'school': {
        if (DETAIL >= 3) pad(g, P, 1, 1, hsl(38, 8, 66));
        box(g, P, 0.08, 0.15, 0.92, 0.85, 0, 18, [18, 48, 48]);
        windows(g, P, 0.08, 0.15, 0.92, 0.85, 0, 18, 4, 2, 'rgba(255,245,220,0.85)', 'rgba(230,220,195,0.85)');
        box(g, P, 0.4, 0.4, 0.62, 0.62, 18, 14, [18, 40, 58]);
        roof(g, P, 0.38, 0.38, 0.64, 0.64, 32, 8, [210, 20, 35], true);
        const [cx, cy] = P(0.62, 0.51, 26);
        g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - 2, cy, 3, 0, Math.PI * 2); g.fill();
        if (DETAIL >= 3) { g.strokeStyle = '#20262c'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(cx - 2, cy); g.lineTo(cx - 2, cy - 2.2); g.moveTo(cx - 2, cy); g.lineTo(cx - 0.4, cy + 0.6); g.stroke(); }
        dress(KIT, g, P, 1, 1, 0.13, 15, 18, 3);
        break;
      }
      case 'park': {
        poly(g, [P(0.05, 0.05), P(0.95, 0.05), P(0.95, 0.95), P(0.05, 0.95)], hsl(105, 50, 46));
        poly(g, [P(0.45, 0.05), P(0.55, 0.05), P(0.55, 0.95), P(0.45, 0.95)], hsl(40, 35, 75));
        poly(g, [P(0.05, 0.45), P(0.95, 0.45), P(0.95, 0.55), P(0.05, 0.55)], hsl(40, 35, 75));
        const fl = ['#ff6b8a', '#ffd166', '#c792ea'];
        for (let k = 0; k < 10; k++) { const [x, y] = P(0.1 + ((k * 37) % 30) / 100, 0.65 + ((k * 13) % 28) / 100); g.fillStyle = fl[k % 3]; g.fillRect(x, y, 2, 2); }
        facTree(g, P, 0.25, 0.25, 0.85, 0); facTree(g, P, 0.75, 0.75, 0.9, 0); facTree(g, P, 0.75, 0.22, 0.7, 1);
        break;
      }
      case 'plaza': {
        poly(g, [P(0.05, 0.05), P(1.95, 0.05), P(1.95, 1.95), P(0.05, 1.95)], hsl(38, 25, 72));
        for (const [x, y] of [[0.15, 0.15], [1.45, 0.15], [0.15, 1.45], [1.45, 1.45]]) {
          poly(g, [P(x, y), P(x + 0.4, y), P(x + 0.4, y + 0.4), P(x, y + 0.4)], hsl(105, 50, 44));
        }
        const [fx, fy] = P(1, 1);
        g.fillStyle = hsl(0, 0, 80); g.beginPath(); g.ellipse(fx, fy, 26, 13, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = hsl(200, 70, 55); g.beginPath(); g.ellipse(fx, fy, 22, 11, 0, 0, Math.PI * 2); g.fill();
        facTree(g, P, 0.35, 0.35, 1, 0); facTree(g, P, 1.65, 0.35, 1, 0); facTree(g, P, 0.35, 1.65, 1, 0); facTree(g, P, 1.65, 1.65, 1, 1);
        out.fountain = [1, 1, 0];
        break;
      }
      default:
        if (art) { artDraw(g, P, def, out); extras(KIT, g, P, art.k, def.w, def.h, art); }
    }
    return out;
  }, flip);
  return burnt ? greyed(`${key}ab`, base) : base;
}
