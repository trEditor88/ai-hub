// 도로 위 차량 그림: 승용차·택시·버스·트럭·경찰차·소방차·구급차.
// 차체는 방향·색·밝기·배율별로 한 번만 그려 두고(스프라이트) 찍는다. 경광등·사다리처럼 움직이는 것은 emergency.js 가 덧그린다.
import { TW, TH } from './config.js';
import { hsl } from './sprites.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];

// 실제 도로의 색 비율에 가깝게: 흰색·회색·검정이 대부분이고 유채색은 일부
export const PAINT = [[210, 6, 90], [210, 5, 86], [215, 6, 70], [215, 6, 56], [220, 8, 38], [220, 10, 17], [220, 8, 22], [0, 0, 92], [212, 48, 34], [355, 62, 38], [205, 30, 46], [32, 16, 60], [150, 18, 28], [0, 0, 78], [24, 55, 45]];
// 낮은 품질(중·하·최하)은 작은 그림에서도 구별되도록 밝고 또렷한 색
const VIVID = [[0, 62, 52], [28, 72, 54], [48, 75, 55], [140, 45, 44], [188, 55, 46], [212, 62, 52], [265, 40, 54], [330, 50, 54], [0, 0, 92], [0, 0, 78], [215, 8, 58], [220, 10, 26]];
const WHITE = [210, 8, 92], GLASS = [208, 24, 20], DARK = [220, 8, 20], STEEL = [212, 8, 68], RED = [2, 78, 42];

// L 반길이 · W 반너비(타일) · h 높이(px) · paint 고를 수 있는 색
export const TYPES = {
  sedan:     { L: 0.125, W: 0.052, h: 4.4 },
  suv:       { L: 0.13,  W: 0.056, h: 5.3 },
  hatch:     { L: 0.105, W: 0.05,  h: 4.6 },
  sports:    { L: 0.13,  W: 0.054, h: 3.5, paint: [[355, 80, 44], [48, 88, 52], [212, 75, 42], [220, 10, 16], [18, 85, 50]] },
  pickup:    { L: 0.15,  W: 0.056, h: 5, paint: [[210, 6, 88], [220, 8, 26], [355, 60, 38], [212, 45, 34], [32, 16, 56]] },
  taxi:      { L: 0.127, W: 0.052, h: 5.4, paint: [[24, 82, 50], [210, 6, 82], [24, 82, 50], [46, 90, 54]] },
  police:    { L: 0.13,  W: 0.054, h: 5.4, paint: [WHITE] },
  van:       { L: 0.15,  W: 0.06,  h: 6.6, paint: [[210, 6, 92], [220, 8, 24], [210, 6, 74], [212, 40, 32]] },
  bus:       { L: 0.285, W: 0.07,  h: 9.4, paint: [[214, 70, 42], [138, 52, 36], [2, 72, 44], [214, 70, 42], [138, 52, 36], [46, 88, 52]] },
  coach:     { L: 0.29,  W: 0.07,  h: 9.8, paint: [[355, 66, 42], [214, 62, 40], [28, 82, 50], [270, 34, 44]] },
  box:       { L: 0.2,   W: 0.062, h: 8, paint: [[0, 0, 91], [39, 67, 55], [212, 30, 56], [150, 34, 38], [22, 78, 52]] },
  dump:      { L: 0.2,   W: 0.066, h: 7.4, paint: [[42, 84, 50], [210, 50, 40], [24, 76, 46]] },
  tanker:    { L: 0.23,  W: 0.064, h: 7.8, paint: [[210, 6, 84], [2, 62, 44], [210, 6, 74]] },
  mixer:     { L: 0.205, W: 0.066, h: 9.2, paint: [[210, 6, 84], [46, 72, 54], [205, 32, 52]] },
  semi:      { L: 0.31,  W: 0.066, h: 9.2, paint: [[8, 62, 42], [212, 58, 38], [28, 74, 48], [150, 40, 32], [210, 5, 80], [195, 45, 40]] },
  garbage:   { L: 0.195, W: 0.066, h: 8, paint: [[132, 42, 36]] },
  ambulance: { L: 0.175, W: 0.064, h: 8, paint: [WHITE] },
  pump:      { L: 0.225, W: 0.068, h: 8.4, paint: [RED] },
  ladder:    { L: 0.285, W: 0.07,  h: 7.6, paint: [RED] },
};
const KEYS = Object.keys(TYPES);
KEYS.forEach((k, n) => { TYPES[k].id = n; });

// 나타나는 비율. 화물 통행이 많은 도로에서는 트럭 표를 쓴다
const mix = (o) => { const a = []; let s = 0; for (const k in o) a.push([k, (s += o[k])]); return (r) => { for (const [k, e] of a) if (r * s <= e) return k; return a[0][0]; }; };
const CIVIL = mix({ sedan: 32, suv: 17, hatch: 12, taxi: 10, bus: 8, van: 7, pickup: 5, sports: 4, coach: 2.5, police: 1.5, garbage: 1 });
const FREIGHT = mix({ box: 38, semi: 19, dump: 14, tanker: 11, mixer: 10, van: 8 });
export const pickVehicle = (truck) => (truck ? FREIGHT : CIVIL)(Math.random());

// ───────── 차체 그리기 ─────────
// 차 모양. 2D(아래 paint)와 3D(v3d_cars.js)가 같은 정의를 쓴다: k 의 box·skin·end 를 각자 그림이나 삼각형으로 바꾼다
export { GLASS };
export function build(name, c, { box, skin, end, chain, windows, flat, fore }) {
  const { L, W } = TYPES[name];
  // 승용차: 차체 + 유리칸 [뒤끝, 앞끝(반길이 비율), 차체 높이, 지붕 높이]
  const car = (ca, cb, h0, h1, roof = c) => {
    box(-L, L, W, 0.7, h0, c, { a: L * 0.03, b: L * 0.04, i: W * 0.06, gloss: 0.2 });
    box(L * ca, L * cb, W * 0.9, h0, h0 + h1, GLASS, { a: L * 0.14, b: L * 0.22, i: W * 0.16, top: roof, gloss: 0.26 });
  };
  // 트럭 운전석: 앞유리가 있는 상자
  const cab = (f0, h, q, w = W * 0.95) => () => {
    box(f0, L, w, 0.8, h, q, { b: L * 0.04, i: 0.003 });
    skin(f0 + (L - f0) * 0.35, L - 0.012, w - 0.002, h * 0.55, h * 0.88, GLASS);
    end(L - 0.004, w * 0.86, h * 0.52, h * 0.9, GLASS, true);
  };
  switch (name) {
    case 'sedan': car(-0.72, 0.48, 2.5, 1.9); break;
    case 'suv': car(-0.92, 0.5, 3, 2.3); break;
    case 'hatch': car(-0.9, 0.55, 2.6, 2); break;
    case 'sports': car(-0.62, 0.3, 2, 1.4); if (!fore) box(-L, -L * 0.88, W * 0.92, 2.6, 3, DARK); break;
    case 'taxi': car(-0.72, 0.48, 2.5, 1.9); skin(-L * 0.8, L * 0.8, W, 1.3, 1.9, [46, 90, 60]); box(-0.02, 0.012, 0.024, 4.4, 5.4, [50, 95, 70]); break;
    case 'police': car(-0.72, 0.48, 2.6, 1.9, WHITE); skin(-L * 0.9, L * 0.9, W, 1.1, 2, [218, 78, 40]); skin(-L * 0.9, L * 0.9, W, 2, 2.3, [50, 92, 56]); box(-0.022, 0.008, 0.038, 4.5, 5.3, [218, 70, 48]); break;
    case 'pickup':
      box(-L, L, W, 0.7, 2.9, c, { b: L * 0.04, i: 0.003, gloss: 0.18 });
      chain(() => flat(-L * 0.92, -L * 0.1, W * 0.78, 2.95, DARK),
        () => box(-L * 0.06, L * 0.6, W * 0.92, 2.9, 5, GLASS, { a: L * 0.06, b: L * 0.2, i: W * 0.14, top: c }));
      break;
    case 'van':
      box(-L, L, W, 0.8, 3.4, c, { b: L * 0.05 }); box(-L, L * 0.93, W, 3.4, 6.6, c, { a: 0.004, b: L * 0.28, i: W * 0.12, gloss: 0.2 });
      skin(-L * 0.86, L * 0.62, W * 0.97, 3.9, 5.6, GLASS); end(L * 0.8, W * 0.8, 3.7, 5.8, GLASS, true); end(-L - 0.001, W * 0.78, 3.9, 5.6, GLASS, false);
      break;
    case 'bus': case 'coach': {
      const co = name === 'coach', body = co ? WHITE : c, h = co ? 8.8 : 8.4;
      box(-L, L, W, 0.9, h, body, { a: 0.004, b: 0.01, i: 0.004, top: co ? WHITE : [c[0], c[1] * 0.5, c[2] + 26], gloss: 0.16 });
      windows(-L + 0.02, L - 0.035, W, co ? 4.6 : 4.2, h - 1.1, co ? 6 : 7);
      if (co) { skin(-L, L, W, 2.2, 3.7, c); skin(-L, L, W, 1.6, 1.9, c); } else { skin(-L, L, W, 0.9, 1.7, [c[0], c[1], c[2] - 14]); for (const f of [-0.02, L - 0.075]) skin(f, f + 0.045, W + 0.0005, 1.3, h - 1.3, GLASS); }
      end(L - 0.003, W * 0.88, 3.6, h - 1.4, GLASS, true); end(L - 0.001, W * 0.6, h - 1.1, h - 0.3, [50, 90, 62], true); end(-L - 0.001, W * 0.8, 4.8, h - 1, GLASS, false);
      box(-L * 0.55, -L * 0.1, W * 0.6, h, h + 1, [210, 6, 80], { a: 0.01, b: 0.01, i: 0.006 });
      if (!co) box(L * 0.2, L * 0.45, W * 0.5, h, h + 0.7, [210, 6, 76]);
      break;
    }
    case 'box': chain(() => { box(-L, L * 0.42, W, 1.2, 8, c, { gloss: 0.16 }); skin(-L * 0.9, L * 0.34, W, 3.4, 4.4, [c[0], c[1], c[2] > 70 ? c[2] - 34 : c[2] + 26]); end(-L - 0.001, 0.003, 1.4, 7.6, DARK, false); }, cab(L * 0.5, 5.6, WHITE)); break;
    case 'garbage': chain(() => { box(-L, L * 0.44, W, 1.2, 8, c, { a: L * 0.2, gloss: 0.12 }); skin(-L * 0.7, L * 0.34, W, 4, 4.8, WHITE); skin(-L * 0.98, -L * 0.8, W, 1.4, 4.6, DARK); }, cab(L * 0.52, 5.8, WHITE)); break;
    case 'dump': chain(() => {
      box(-L * 0.96, L * 0.4, W * 0.8, 1.2, 2.6, DARK); box(-L, L * 0.42, W * 0.86, 2.6, 6.8, c, { i: -W * 0.14, a: -0.006, top: [c[0], c[1], c[2] - 8] });
      for (const f of [-0.6, -0.2, 0.18]) skin(L * f, L * f + 0.008, W * 0.94, 2.8, 6.4, [c[0], c[1], c[2] - 16]);
      box(-L * 0.9, L * 0.34, W * 0.86, 6.6, 7.8, [30, 34, 32], { a: L * 0.3, b: L * 0.3, i: W * 0.5 });
    }, cab(L * 0.5, 6, c)); break;
    case 'tanker': chain(() => {
      box(-L * 0.96, L * 0.42, W * 0.6, 1.2, 2.4, DARK);
      box(-L, L * 0.48, W * 0.6, 2.2, 4.6, c, { i: -W * 0.4 }); box(-L, L * 0.48, W, 4.6, 6, c); box(-L, L * 0.48, W, 6, 7.5, c, { i: W * 0.5, gloss: 0.34 });
      skin(-L, L * 0.48, W, 4.7, 5.5, [c[0] > 100 ? 212 : 0, c[0] > 100 ? 70 : 0, c[0] > 100 ? 42 : 92]); box(-L * 0.35, -L * 0.15, W * 0.26, 7.5, 8.2, STEEL);
    }, cab(L * 0.56, 5.8, c[0] > 100 ? WHITE : c)); break;
    case 'mixer': chain(() => {
      box(-L * 0.98, L * 0.42, W * 0.8, 1.2, 2.6, DARK);
      box(-L * 0.95, -L * 0.3, W * 0.52, 3.2, 8.8, c, { a: 0.004, b: 0.02, i: W * 0.08 }); box(-L * 0.5, L * 0.12, W * 0.94, 2.8, 8.6, c, { a: 0.026, b: 0.02, i: W * 0.34, gloss: 0.26 }); box(L * 0.1, L * 0.44, W * 0.7, 2.8, 6.4, c, { b: 0.02, i: W * 0.2 });
      skin(-L * 0.34, -L * 0.2, W * 0.9, 3.4, 7.2, [2, 66, 44]); skin(-L * 0.04, L * 0.08, W * 0.9, 3.4, 7.2, [2, 66, 44]);
    }, cab(L * 0.52, 5.8, WHITE)); break;
    case 'semi': chain(() => {
      box(-L * 0.98, L * 0.5, W * 0.7, 1.2, 2.2, DARK); box(-L, L * 0.52, W, 2.2, 9.2, c, { gloss: 0.14 });
      for (let k = 0; k < 11; k++) { const f = -L * 0.95 + k * L * 0.135; skin(f, f + 0.005, W, 2.5, 8.9, [c[0], c[1], c[2] - 11]); }
      skin(-L * 0.3, L * 0.16, W + 0.0005, 5, 7, c[2] > 70 ? [212, 60, 40] : WHITE); end(-L - 0.001, 0.003, 2.4, 9, DARK, false);
    }, cab(L * 0.6, 7, c[2] > 70 ? [212, 60, 38] : WHITE)); break;
    case 'ambulance':
      box(-L, L * 0.98, W, 0.9, 3.2, c, { b: L * 0.02 });
      chain(() => { box(-L, L * 0.44, W, 3.2, 7.4, c, { a: 0.004, i: 0.005, gloss: 0.2 });
        skin(-L * 0.62, -L * 0.34, W, 4.7, 5.5, [2, 82, 46]); skin(-L * 0.52, -L * 0.44, W, 3.8, 6.4, [2, 82, 46]); skin(-L * 0.12, L * 0.32, W, 4.5, 6.3, GLASS); end(-L - 0.001, W * 0.74, 4.4, 6.4, GLASS, false); },
        () => { box(L * 0.44, L * 0.86, W * 0.97, 3.2, 6.6, c, { b: L * 0.2, i: W * 0.1 }); skin(L * 0.5, L * 0.72, W * 0.94, 3.8, 5.6, GLASS); end(L * 0.78, W * 0.8, 3.5, 6, GLASS, true); });
      skin(-L, L * 0.96, W, 1.9, 2.9, [14, 88, 48]); skin(-L, L * 0.96, W, 1.4, 1.7, [50, 92, 54]);
      box(L * 0.2, L * 0.38, W * 0.8, 7.4, 8.1, DARK);
      break;
    case 'pump': chain(() => {
      box(-L, L * 0.36, W, 1, 7.4, c, { gloss: 0.14, top: [2, 60, 36] }); windows(-L * 0.92, L * 0.3, W, 3.6, 6.7, 3); // 셔터
      for (let k = 0; k < 3; k++) { const s = L * 1.22 / 3; skin(-L * 0.92 + s * k + s * 0.1, -L * 0.92 + s * (k + 1) - s * 0.1, W + 0.0005, 3.7, 6.6, STEEL); }
      skin(-L, L * 0.36, W, 2.1, 3, WHITE); box(-L * 0.75, L * 0.1, W * 0.62, 7.4, 8, STEEL); box(-L * 0.42, -L * 0.24, W * 0.3, 8, 9.2, DARK);
      end(-L - 0.001, W * 0.7, 2.4, 6.4, STEEL, false);
    }, () => { cab(L * 0.38, 7.2, c, W)(); skin(L * 0.38, L, W, 2.1, 3, WHITE); end(L + 0.001, W, 2.1, 2.9, WHITE, true); box(L * 0.56, L * 0.7, W * 0.84, 7.2, 8, DARK); }); break;
    case 'ladder': chain(() => {
      box(-L, L * 0.46, W, 1, 5, c, { gloss: 0.12, top: [2, 56, 34] });
      for (let k = 0; k < 4; k++) { const s = L * 1.36 / 4; skin(-L * 0.94 + s * k + s * 0.1, -L * 0.94 + s * (k + 1) - s * 0.1, W, 3.1, 4.6, STEEL); }
      skin(-L, L * 0.46, W, 1.9, 2.6, WHITE); box(-L * 0.62, -L * 0.3, W * 0.6, 5, 6.4, DARK, { i: W * 0.1 }); // 사다리 회전대
    }, () => { cab(L * 0.52, 7, c, W)(); skin(L * 0.52, L, W, 1.9, 2.6, WHITE); end(L + 0.001, W, 1.9, 2.7, WHITE, true); box(L * 0.68, L * 0.8, W * 0.84, 7, 7.7, DARK); }); break;
  }
}

function paint(g, hx, hy, name, c, lf, day) {
  const { L, W } = TYPES[name];
  const at = (f, r, z) => iso(hx * f - hy * r, hy * f + hx * r, z);
  const path = (p) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let k = 1; k < p.length; k++) g.lineTo(p[k][0], p[k][1]); g.closePath(); g.fill(); };
  const col = (q, d = 0) => hsl(q[0], q[1], Math.max(0, Math.min(100, (q[2] + (q === GLASS ? d * 0.7 : d)) * lf)));
  // 옆면 밝기: 화면 왼쪽(+y)을 보는 면이 밝고 오른쪽(+x)을 보는 면이 어둡다 (건물과 같은 빛)
  const shade = (nx, ny) => (ny - nx) / Math.hypot(nx, ny) * 8 - 5;
  // 상자. o: a·b=윗면이 뒤·앞에서 들어간 길이, i=윗면이 옆에서 들어간 폭, top=윗면 색, gloss=윗면 반사
  const box = (f0, f1, w, z0, z1, q, o = {}) => {
    const w1 = w - (o.i || 0), bot = [[f0, -w], [f1, -w], [f1, w], [f0, w]], e0 = f0 + (o.a || 0), e1 = f1 - (o.b || 0), top = [[e0, -w1], [e1, -w1], [e1, w1], [e0, w1]];
    for (let k = 0; k < 4; k++) {
      const a = bot[k], b = bot[(k + 1) % 4], a1 = top[k], b1 = top[(k + 1) % 4], nf = b[1] - a[1], nr = a[0] - b[0], nx = hx * nf - hy * nr, ny = hy * nf + hx * nr;
      if (nx + ny <= 0.0001) continue;
      g.fillStyle = col(q, shade(nx, ny));
      path([at(a[0], a[1], z0), at(b[0], b[1], z0), at(b1[0], b1[1], z1), at(a1[0], a1[1], z1)]);
    }
    g.fillStyle = col(o.top || q, 8); path(top.map((t) => at(t[0], t[1], z1)));
    if (o.gloss) { g.fillStyle = `rgba(255,255,255,${o.gloss * day})`; path([at(e0, -w1, z1), at(e1, -w1, z1), at(e1, -w1 * 0.2, z1), at(e0, -w1 * 0.2, z1)]); }
  };
  const sg = hx - hy >= 0 ? 1 : -1, sideOn = Math.abs(hx - hy) > 0.04, fore = hx + hy > 0;
  // 보이는 옆면에 붙이는 그림(창·줄무늬), 앞면·뒷면에 붙이는 그림
  const skin = (f0, f1, w, z0, z1, q) => { if (!sideOn) return; const r = (w + 0.001) * sg; g.fillStyle = col(q, shade(-hy * sg, hx * sg)); path([at(f0, r, z0), at(f1, r, z0), at(f1, r, z1), at(f0, r, z1)]); };
  const end = (f, w, z0, z1, q, front) => { if (front !== fore || Math.abs(hx + hy) < 0.04) return; const s = front ? 1 : -1; g.fillStyle = col(q, shade(hx * s, hy * s)); path([at(f, -w, z0), at(f, w, z0), at(f, w, z1), at(f, -w, z1)]); };
  // 뒤에서 앞으로 이어지는 덩어리는 화면에서 먼 것부터
  const chain = (...parts) => { if (!fore) parts.reverse(); for (const p of parts) p(); };
  const windows = (f0, f1, w, z0, z1, n) => { for (let k = 0; k < n; k++) { const s = (f1 - f0) / n; skin(f0 + s * k + s * 0.07, f0 + s * (k + 1) - s * 0.07, w, z0, z1, GLASS); } };

  g.fillStyle = 'rgba(8,10,16,0.45)';
  path([at(-L - 0.008, -W - 0.008, 0), at(L + 0.008, -W - 0.008, 0), at(L + 0.008, W + 0.008, 0), at(-L - 0.008, W + 0.008, 0)]);
  const big = L > 0.17, wheel = big ? 1.5 : 1.2;
  g.fillStyle = hsl(220, 8, 9 * lf + 3);
  for (const f of L > 0.27 ? [-0.72, -0.5, 0.66] : big ? [-0.62, 0.62] : [-0.6, 0.6]) for (const r of [-W, W]) { const q = at(L * f, r, 0.9); g.beginPath(); g.ellipse(q[0], q[1], wheel, wheel * 1.08, 0, 0, TAU); g.fill(); }

  const flat = (f0, f1, w, z, q) => { g.fillStyle = col(q); path([at(f0, -w, z), at(f1, -w, z), at(f1, w, z), at(f0, w, z)]); };
  build(name, c, { box, skin, end, chain, windows, flat, fore });

  // 등화류
  const z = big ? 2 : 1.55, f = fore ? L : -L;
  g.fillStyle = fore ? '#fff6dc' : '#e0281c';
  for (const r of [-W * 0.7, W * 0.7]) { const q = at(f, r, z); g.fillRect(q[0] - 0.45, q[1] - 0.35, 0.9, 0.7); }
}

// ───────── 찍기 ─────────
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
const MAX = 1500;

// c: { type, look, … }, p: { x, y, hx, hy }. 그린 뒤 c 에 앞뒤 등 자리를 적어 둔다(밤 불빛용)
export function drawVehicle(R, g, c, p, Lt, vivid = false) {
  const T = TYPES[c.type], { hx, hy } = p, [bx, by] = iso(p.x, p.y), V = R.view, K = vivid ? 1.15 : 1;
  c.front = null;
  if (V && (bx < V.x0 - 40 || bx > V.x1 + 40 || by < V.y0 - 30 || by > V.y1 + 40)) return false; // 화면 밖
  const L = T.L * K, W = T.W * K, h = T.h * K, m = Lt.mul, lf = (m[0] + m[1] + m[2]) / 765;
  // 그림자 (해를 따라 계속 바뀌므로 매번 그린다)
  if (Lt.shadowA > 0.02) {
    const s = h * Lt.k, ox = Lt.dir[0] * s, oy = Lt.dir[1] * s, box = (o) => {
      const q = (f, r) => iso(p.x + hx * f - hy * r + ox * o, p.y + hy * f + hx * r + oy * o), a = q(-L, -W), b = q(L, -W), d = q(L, W), e = q(-L, W);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fill();
    };
    g.fillStyle = `rgba(14,22,44,${Lt.shadowA * 0.75})`; box(0); if (h > 6) box(0.5); box(1);
  }
  const day = (1 - Lt.night) * (1 - R.wx.cloud * 0.6), list = T.paint || (vivid ? VIVID : PAINT), n = c.look % list.length;
  const dirN = Math.round(Math.atan2(hy, hx) / TAU * 48 + 48) % 48, lq = Math.round(lf * 14), dq = Math.round(day * 5), sc = Math.min(8, Math.ceil(R.dpr * R.cam.z * K * 2) / 2);
  const key = (((((dirN * 16 + lq) * 8 + dq) * 32 + sc * 2) * 32 + T.id) * 16 + n) * 2 + (vivid ? 1 : 0);
  const cache = (R.carCache ||= new Map());
  let sp = cache.get(key);
  if (!sp) {
    if (cache.size > MAX) cache.clear();
    const e = T.L + T.W + 0.02, w = e * HW + 2, up = e * HH + T.h + 3, dn = e * HH + 2, a = dirN / 48 * TAU;
    const cv = mk(Math.ceil(w * 2 * sc), Math.ceil((up + dn) * sc)), cg = cv.getContext('2d');
    cg.setTransform(sc, 0, 0, sc, w * sc, up * sc);
    paint(cg, Math.cos(a), Math.sin(a), c.type, list[n], lq / 14, dq / 5);
    cache.set(key, sp = { cv, w, up, cw: cv.width / sc, ch: cv.height / sc });
  }
  g.drawImage(sp.cv, bx - sp.w * K, by - sp.up * K, sp.cw * K, sp.ch * K);
  const at = (f, z) => iso(p.x + hx * f, p.y + hy * f, z);
  c.front = at(L, 1.6); c.back = at(-L, 1.8); c.hx = hx; c.hy = hy; c.px = p.x; c.py = p.y; c.L = L;
  return true;
}
