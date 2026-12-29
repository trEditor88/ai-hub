// 군사 시설(공군·해군·육군 기지, 미사일 기지, 군부대)의 상(detail 3) 이상 그림. sprites_facility.js 의 facility()가 부른다.
// 세워 둔 전투기·군함은 움직이는 것과 같은 함수(movers_art.js)로 그려 모양이 서로 같다.
import { SHIPS, kit, drawPlaneHD, drawHeli, drawShipHD } from './movers_art.js';

const TAU = Math.PI * 2;
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const OLIVE = [82, 20, 33], SAND = [40, 24, 52], GRAY = [210, 7, 60], CONC = hsl(40, 5, 62), ASPH = hsl(220, 5, 34), LAWN = hsl(88, 26, 42);

// 군용 소품. c: facility() 가 넘기는 도구 묶음
function gear(c) {
  const { K, g, P, S, fine, mid } = c, proj = (x, y, z) => P(x, y, z);
  const at0 = (x, y, hx, hy) => { const m = Math.hypot(hx, hy); return { x, y, hx: hx / m, hy: hy / m }; };
  const veh = (x, y, hx, hy, s = 1) => { S.shade(x, y, 9 * s, 5 * s, 0.34); return kit(g, at0(x, y, hx, hy), s, 1, proj); };
  const wheels = (k, fs, r, rad = 1.5) => { for (const f of fs) { k.disc(f, r * k.near, rad * 0.95, rad, '#16191c', 1.05); k.disc(f, r * k.near, rad * 0.95, rad * 0.45, '#7d868d', 1.05); } };
  const M = {
    proj,
    men: (list) => { if (fine) list.forEach(([x, y], k) => S.person(x, y, k, true)); },
    jet: (x, y, model, s = 0.72, hx = 0, hy = 1) => { S.shade(x, y, 17 * s, 9 * s, 0.3); drawPlaneHD(g, { ...at0(x, y, hx, hy), z: 3.2 * s, s, type: 'jet', model, pitch: 0, gear: true }, 1, 0, mid, proj); g.lineCap = 'butt'; },
    heli: (x, y, hx, hy, s = 1, col = OLIVE, armed = true) => { S.shade(x, y, 13 * s, 6 * s, 0.34); drawHeli(g, { ...at0(x, y, hx, hy), z: 0, s }, 1, 0.2, proj, col, armed); },
    ship: (x, y, kind, s, dir = 1) => {
      const Sh = SHIPS[kind], sh = { kind, x, y, hx: dir, hy: 0, moving: false }, k = kit(g, sh, s, 1, proj), [u, v] = P(x, y);
      g.save(); g.globalAlpha = 0.3; k.poly([[-Sh.L / 2, -Sh.wd], [Sh.L * 0.3, -Sh.wd], [Sh.L / 2, 0.02], [Sh.L * 0.3, Sh.wd + 0.05], [-Sh.L / 2, Sh.wd + 0.05]].map(([f, r]) => k.at(f, r)), '#04101c'); g.restore();
      drawShipHD(g, sh, Sh, k, fine, 0.6, s, 0, proj); return [u, v];
    },
    // 전차 (kind: tank·spg·ifv·aa·mlrs)
    armor: (x, y, hx, hy, kind = 'tank', s = 1, col = OLIVE) => {
      const k = veh(x, y, hx, hy, s), { rect, taper, quad, line, disc, col: cc, near } = k, dk = [70, 8, 17];
      for (const r of [-near, near]) k.prism([[-0.19, 0.055 * r], [0.19, 0.055 * r], [0.21, 0.1 * r], [-0.2, 0.1 * r]], 0, 3, dk, [70, 8, 26]);
      wheels(k, fine ? [-0.16, -0.1, -0.04, 0.02, 0.08, 0.14] : [-0.14, -0.05, 0.04, 0.13], 0.101, 1.25 * s);
      taper(quad(-0.2, 0.22, 0.1), 0.92, 2.6, 5, col); line([-0.2, 0.1 * near, 3], [0.21, 0.1 * near, 3], 0.6, cc(col, 14));
      if (kind === 'tank' || kind === 'aa') {
        taper([[-0.13, -0.06], [0.07, -0.065], [0.12, -0.03], [0.12, 0.03], [0.07, 0.065], [-0.13, 0.06]], 0.86, 5, 8, col, [col[0], col[1], col[2] + 13]);
        if (kind === 'tank') { line([0.1, 0, 6.6], [0.36, 0, 7], 1.5 * s, cc(col, -14)); line([0.1, 0, 7], [0.36, 0, 7.4], 0.5 * s, cc(col, 20)); line([0.2, 0, 6.8], [0.25, 0, 6.9], 2.1 * s, cc(col, -8)); disc(-0.02, 0.025, 8.3, 1.4 * s, cc(col, -10)); if (mid) { line([-0.1, 0.04, 8], [-0.13, 0.04, 14], 0.35, '#2d3226'); line([-0.03, 0.03, 9.2], [0.06, 0.03, 9.6], 0.6, '#24281f'); } }
        else { for (const r of [-0.05, 0.05]) line([0.06, r, 7], [0.24, r, 13], 0.9 * s, cc(dk, 6)); disc(-0.08, 0, 11, 2.2 * s, cc(col, 26), 1); }
      } else if (kind === 'spg') { taper(quad(-0.18, 0.08, 0.085), 0.86, 5, 10.5, col); line([0.06, 0, 8.4], [0.42, 0, 15], 1.7 * s, cc(col, -14)); line([0.06, 0, 8.9], [0.42, 0, 15.5], 0.5 * s, cc(col, 20)); line([0.39, 0, 14.5], [0.44, 0, 15.4], 2.6 * s, cc(col, -18)); }
      else if (kind === 'ifv') { taper(quad(-0.09, 0.07, 0.05), 0.8, 5, 7.6, col); line([0.05, 0, 6.6], [0.2, 0, 6.9], 0.9 * s, cc(dk)); }
      else { // 다연장: 뒤로 들린 발사관 묶음
        rect(0.1, 0.21, 0.085, 5, 8.6, col); const a = (f, r, z) => [f, r, z + (f + 0.19) * 13];
        k.poly([k.at(...a(-0.19, 0.085 * near, 5)), k.at(...a(0.1, 0.085 * near, 5)), k.at(...a(0.1, 0.085 * near, 10)), k.at(...a(-0.19, 0.085 * near, 10))], cc(col, -6));
        k.poly([k.at(...a(-0.19, -0.085, 10)), k.at(...a(0.1, -0.085, 10)), k.at(...a(0.1, 0.085, 10)), k.at(...a(-0.19, 0.085, 10))], cc(col, 12));
        k.poly([k.at(...a(0.1, -0.085, 5)), k.at(...a(0.1, 0.085, 5)), k.at(...a(0.1, 0.085, 10)), k.at(...a(0.1, -0.085, 10))], cc(col, -14));
        for (const z of [6.4, 8.6]) for (const r of [-0.06, -0.02, 0.02, 0.06]) k.disc(...a(0.102, r, z), 0.8 * s, '#0f120d', 1);
      }
      if (fine) disc(0.14, 0.05 * near, 5, 0.7, cc([46, 60, 62]));
    },
    truck: (x, y, hx, hy, col = OLIVE, s = 1, cover = true) => {
      const k = veh(x, y, hx, hy, s), { rect, taper, quad, line, near } = k;
      rect(-0.2, 0.2, 0.05, 1.4, 2.4, [210, 5, 22]); wheels(k, [-0.15, -0.09, 0.13], 0.066, 1.5 * s);
      const cab = () => { taper(quad(0.09, 0.2, 0.062), 0.88, 2.2, 7.2, col); k.poly([k.at(0.105, 0.061 * near, 4.4), k.at(0.18, 0.061 * near, 4.4), k.at(0.175, 0.056 * near, 6.6), k.at(0.108, 0.056 * near, 6.6)], '#243849'); if (k.at(0.2, 0)[1] > k.at(0, 0)[1]) k.poly([k.at(0.2, -0.05, 4.6), k.at(0.2, 0.05, 4.6), k.at(0.196, 0.048, 6.8), k.at(0.196, -0.048, 6.8)], '#3d5a70'); };
      const box = () => { rect(-0.2, 0.07, 0.066, 2.2, cover ? 8.2 : 4, cover ? [col[0], col[1] + 4, col[2] + 5] : col); if (mid && cover) for (const f of [-0.14, -0.07, 0]) line([f, 0.066 * near, 2.4], [f, 0.066 * near, 8.2], 0.4, 'rgba(0,0,0,0.3)'); };
      if (k.at(0.2, 0)[1] > k.at(0, 0)[1]) { box(); cab(); } else { cab(); box(); }
    },
    // 원통 미사일을 세운다: 몸통·띠·탄두·날개
    rocket: (x, y, z, h, r, c = [210, 6, 88], tip = [2, 70, 44], fins = true) => {
      const [a, b0] = P(x, y), b = b0 - z, q = g.createLinearGradient(a - r, 0, a + r, 0);
      q.addColorStop(0, hsl(c[0], c[1], c[2] - 14)); q.addColorStop(0.32, hsl(c[0], c[1], c[2] + 8)); q.addColorStop(1, hsl(c[0], c[1], c[2] - 40));
      if (fins) for (const d of [-1, 1]) { g.fillStyle = hsl(c[0], c[1], d < 0 ? 46 : 28); g.beginPath(); g.moveTo(a + d * r, b - h * 0.2); g.lineTo(a + d * r * 2.1, b - 0.6); g.lineTo(a + d * r, b + 0.6); g.fill(); }
      const body = h * 0.74; g.fillStyle = q; g.beginPath(); g.moveTo(a - r, b - body); g.lineTo(a - r, b); g.ellipse(a, b, r, r / 2, 0, Math.PI, 0, true); g.lineTo(a + r, b - body); g.closePath(); g.fill();
      const nose = () => { g.beginPath(); g.moveTo(a - r, b - body); g.quadraticCurveTo(a - r * 0.9, b - h * 0.92, a, b - h); g.quadraticCurveTo(a + r * 0.9, b - h * 0.92, a + r, b - body); g.ellipse(a, b - body, r, r / 2, 0, 0, Math.PI); g.closePath(); };
      const n = g.createLinearGradient(a - r, 0, a + r, 0); n.addColorStop(0, hsl(tip[0], tip[1], tip[2])); n.addColorStop(0.32, hsl(tip[0], tip[1], tip[2] + 18)); n.addColorStop(1, hsl(tip[0], tip[1], tip[2] - 22)); g.fillStyle = n; nose(); g.fill();
      for (const [t, w] of [[0.24, 1.1], [0.5, 1.1], [0.72, 0.6]]) { g.strokeStyle = 'rgba(24,28,34,0.8)'; g.lineWidth = w; g.beginPath(); g.ellipse(a, b - h * t, r, r / 2, 0, 0, Math.PI); g.stroke(); }
      if (fine) { g.fillStyle = 'rgba(30,34,40,0.65)'; for (let k = 0; k < 4; k++) g.fillRect(a - r * 0.35, b - h * 0.45 + k * h * 0.045, r * 0.7, h * 0.022); g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 0.35; g.beginPath(); g.moveTo(a - r * 0.45, b - 1); g.lineTo(a - r * 0.45, b - body); g.stroke(); }
      K.shadow([x - 0.05, y - 0.05, x + 0.05, y + 0.05, z + h]);
    },
    // 이동식 발사 차량. up: 미사일을 세웠는가
    tel: (x, y, hx, hy, up, s = 1, col = OLIVE) => {
      const k = veh(x, y, hx, hy, s), { rect, taper, quad, line, tube, near } = k; S.shade(x, y, 26 * s, 11 * s, 0.28);
      rect(-0.52, 0.5, 0.075, 1.6, 4, col); wheels(k, [-0.44, -0.33, -0.22, 0.04, 0.15, 0.4], 0.086, 1.9 * s);
      const cab = () => { taper(quad(0.33, 0.5, 0.09), 0.9, 3, 9, col); k.poly([k.at(0.36, 0.088 * near, 5.8), k.at(0.47, 0.088 * near, 5.8), k.at(0.465, 0.083 * near, 8.2), k.at(0.365, 0.083 * near, 8.2)], '#243849'); };
      const ahead = k.at(0.5, 0)[1] > k.at(0, 0)[1]; if (!ahead) cab();
      rect(0.2, 0.31, 0.08, 4, 7, col);
      if (up) {
        for (const f of [-0.5, 0.1]) line([f, 0.1 * near, 4], [f, 0.17 * near, 0], 1.3, k.col(GRAY, -20));
        line([0.05, 0, 4], [-0.42, 0, 21], 1.6, k.col(GRAY, 4)); rect(-0.52, -0.4, 0.07, 4, 5.4, [210, 6, 36]);
        const w = [x - (hx * 0.46 * s) / Math.hypot(hx, hy), y - (hy * 0.46 * s) / Math.hypot(hx, hy)]; line([-0.4, 0.05, 5], [-0.4, 0.05, 27], 1.2, k.col(col, -6)); M.rocket(w[0], w[1], 5, 36 * s, 2.9 * s, [82, 12, 62], [2, 62, 42]);
      } else {
        for (const f of [-0.36, 0.05]) rect(f - 0.02, f + 0.02, 0.07, 4, 6.4, GRAY);
        tube([-0.5, 0, 8.4], [0.16, 0, 8.4], 5.4 * s, [82, 12, 60]); tube([0.16, 0, 8.4], [0.27, 0, 8.4], 3.6 * s, [2, 62, 44]); for (const f of [-0.3, 0]) line([f, 0, 5.8], [f, 0, 11.2], 1, k.col([82, 12, 34]));
      }
      if (ahead) cab();
    },
    // 지대공 발사기: 비스듬히 든 상자 넷
    sam: (x, y, hx, hy, s = 1, col = OLIVE) => {
      const k = veh(x, y, hx, hy, s), { at, poly, rect, line, near } = k; rect(-0.24, 0.24, 0.07, 1.6, 3.2, col); wheels(k, [-0.18, -0.09, 0.17], 0.08, 1.6 * s);
      for (const f of [-0.22, 0.2]) line([f, 0.07 * near, 2], [f, 0.15 * near, 0], 1, k.col(GRAY, -18));
      rect(-0.17, 0, 0.055, 3.2, 6, [210, 6, 34]); line([0.14, 0, 3], [0.08, 0, 10], 1.8, k.col(GRAY, -14));
      for (const r of [-near, near]) for (const z of [0, 5]) { // 상자 하나: 옆면 → 윗면 → 앞 뚜껑
        const u = (f, v, w) => at(f - w * 0.012, v, 4 + z + (f + 0.2) * 22 + w), a = near > 0 ? Math.max(0.005 * r, 0.08 * r) : Math.min(0.005 * r, 0.08 * r), b = near > 0 ? Math.min(0.005 * r, 0.08 * r) : Math.max(0.005 * r, 0.08 * r);
        poly([u(-0.2, a, 0), u(0.2, a, 0), u(0.2, a, 4.6), u(-0.2, a, 4.6)], k.col(col, 2)); poly([u(-0.2, a, 4.6), u(0.2, a, 4.6), u(0.2, b, 4.6), u(-0.2, b, 4.6)], k.col(col, 15)); poly([u(0.2, a, 0), u(0.2, b, 0), u(0.2, b, 4.6), u(0.2, a, 4.6)], k.col([44, 24, 66]));
        if (mid) { const q = u(0.2, (a + b) / 2, 2.3); g.fillStyle = '#b5432f'; g.beginPath(); g.arc(q[0], q[1], 0.8 * s, 0, TAU); g.fill(); for (const f of [-0.1, 0.08]) { const m = u(f, a, 0), n = u(f, a, 4.6); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(n[0], n[1]); g.stroke(); } }
      }
    },
    // 아치형 격납고: 문은 +y 쪽. inside(그리기)로 안을 채운다
    hangar: (x0, y0, x1, y1, wall, rise, c, label, open = 0.8) => {
      const cx = (x0 + x1) / 2, rx = (x1 - x0) / 2, N = fine ? 20 : 12, A = (t, q = 1) => [cx + Math.cos(t) * rx * q, (wall + Math.sin(t) * rise) * (q < 1 ? q + 0.02 : 1)];
      S.shade(cx, y1, rx * 46, rx * 20, 0.25);
      for (let k = 0; k < N; k++) { const t0 = Math.PI * (1 - k / N), t1 = Math.PI * (1 - (k + 1) / N), a = A(t0), b = A(t1), t = (t0 + t1) / 2, l = c[2] + 13 * Math.sin(t) - 15 * Math.cos(t) - 2; S.wall([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], hsl(c[0], c[1], l)); if (mid && k) S.ln([[a[0], y0, a[1]], [a[0], y1, a[1]]], 'rgba(0,0,0,0.13)', 0.4); }
      S.wall([[x1, y0, 0], [x1, y1, 0], [x1, y1, wall], [x1, y0, wall]], hsl(c[0], c[1], c[2] - 17));
      const face = (q) => { const o = [[cx - rx * q, y1, 0]]; for (let k = 0; k <= N; k++) { const a = A(Math.PI * (1 - k / N), q); o.push([a[0], y1, a[1]]); } o.push([cx + rx * q, y1, 0]); return o; };
      S.wall(face(1), hsl(c[0], c[1], c[2] + 9)); const top = P(cx, y1, wall + rise), bot = P(cx, y1, 0), q = g.createLinearGradient(0, top[1], 0, bot[1]); q.addColorStop(0, '#0d1115'); q.addColorStop(0.7, '#2c343b'); q.addColorStop(1, '#5a615f');
      const dw = rx * 0.82, dz = wall + rise * 0.5; S.wall([[cx - dw, y1, 0], [cx + dw, y1, 0], [cx + dw, y1, dz], [cx - dw, y1, dz]], q);
      if (mid) for (let k = 0; k < 4; k++) { const a = cx - dw * 0.7 + k * dw * 0.4, b = a + dw * 0.2; S.ln([[a, y1, dz - 1.4], [b, y1, dz - 1.4]], '#fff3c4', 0.7); K.lamp([P(a, y1, dz - 1.8), P(b, y1, dz - 1.8), P(b, y1, dz - 1), P(a, y1, dz - 1)]); } // 천장등
      const leaf = dw * (1 - open); for (const [a, b] of [[cx - dw, cx - dw + leaf], [cx + dw - leaf, cx + dw]]) { S.wall([[a, y1 + 0.004, 0], [b, y1 + 0.004, 0], [b, y1 + 0.004, dz], [a, y1 + 0.004, dz]], hsl(c[0], c[1], c[2] - 6)); if (mid) for (let u = a + 0.03; u < b; u += 0.035) S.ln([[u, y1 + 0.005, 0], [u, y1 + 0.005, dz]], 'rgba(0,0,0,0.2)', 0.35); }
      S.ln(face(1), hsl(c[0], c[1], c[2] + 22), 0.8);
      if (label) { const a = P(cx, y1, wall + rise * 0.74); g.save(); g.transform(1, 0.5, 0, 1, a[0], a[1]); g.font = 'bold 5px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = hsl(c[0], c[1], c[2] - 32); g.fillText(label, 0, 0); g.restore(); }
      K.shadow([x0, y0, x1, y1, wall + rise * 0.8]);
    },
    // 막사: 맞배지붕, 창 줄, 문
    barrack: (x0, y0, x1, y1, h, c, rf) => {
      c = c || [80, 12, 60]; S.K.box(g, P, x0, y0, x1, y1, 0, h, c); K.windows(g, P, x0, y0, x1, y1, h * 0.3, h * 0.55, Math.max(2, Math.round((x1 - x0) * 5)), 1, 'rgba(110,150,170,0.9)', 'rgba(80,115,135,0.9)', 0.5, 0.75);
      const m = (x0 + x1) / 2; S.wall([[m - 0.05, y1 + 0.003, 0], [m + 0.05, y1 + 0.003, 0], [m + 0.05, y1 + 0.003, h * 0.62], [m - 0.05, y1 + 0.003, h * 0.62]], '#3a4034'); if (mid) S.b(m - 0.08, y1, m + 0.08, y1 + 0.05, h * 0.66, 0.8, [80, 10, 44]);
      K.bits(() => K.roof(g, P, x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, h, 6, rf || [88, 14, 32], true));
      if (mid) for (const u of [0.25, 0.75]) S.b(x0 + (x1 - x0) * u, (y0 + y1) / 2 - 0.02, x0 + (x1 - x0) * u + 0.05, (y0 + y1) / 2 + 0.03, h + 4.6, 3, [210, 5, 58]);
    },
    // 감시탑
    tower: (x, y, h) => {
      S.shade(x, y, 10); for (const [a, b] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) S.ln([[x + a, y + b, 0], [x + a * 0.8, y + b * 0.8, h]], '#4d5648', 1.1);
      for (let z = 0; z < h - 2; z += h / 3) { S.ln([[x - 0.08, y + 0.08, z], [x + 0.07, y + 0.07, z + h / 3]], '#667060', 0.5); S.ln([[x + 0.08, y + 0.08, z], [x + 0.07, y - 0.07, z + h / 3]], '#667060', 0.5); }
      K.box(g, P, x - 0.11, y - 0.11, x + 0.11, y + 0.11, h, 3, [80, 14, 46]); for (const [a, b] of [[-0.1, 0.1], [0.1, 0.1], [0.1, -0.1]]) S.ln([[x + a, y + b, h + 3], [x + a, y + b, h + 7]], '#4d5648', 0.7);
      const w = [[x - 0.1, y + 0.1, h + 3], [x + 0.1, y + 0.1, h + 3], [x + 0.1, y + 0.1, h + 7], [x - 0.1, y + 0.1, h + 7]]; S.wall(w, 'rgba(120,170,190,0.7)'); K.lamp(w.map((q) => P(...q))); S.wall([[x + 0.1, y + 0.1, h + 3], [x + 0.1, y - 0.1, h + 3], [x + 0.1, y - 0.1, h + 7], [x + 0.1, y + 0.1, h + 7]], 'rgba(70,110,130,0.8)');
      K.bits(() => K.roof(g, P, x - 0.14, y - 0.14, x + 0.14, y + 0.14, h + 7, 4, [88, 16, 30], true));
    },
    bags: (x0, x1, y) => { for (let r = 0; r < 2; r++) for (let x = x0 + r * 0.03; x < x1 - r * 0.03; x += 0.065) S.b(x, y, x + 0.058, y + 0.045, r * 1.5, 1.5, [42, 26, 56 + r * 4], 6); },
    flag: (x, y, h = 32) => {
      const [a, b] = P(x, y); S.ln([[x, y, 0], [x, y, h]], '#e4e8ee', 1.1); const q = g.createLinearGradient(a, 0, a + 13, 0); q.addColorStop(0, '#4fc3f7'); q.addColorStop(0.5, '#a8ccff'); q.addColorStop(1, '#6c8cf0'); g.fillStyle = q;
      g.beginPath(); g.moveTo(a, b - h); g.quadraticCurveTo(a + 7, b - h - 2, a + 13, b - h + 0.5); g.lineTo(a + 13, b - h + 8.5); g.quadraticCurveTo(a + 7, b - h + 6, a, b - h + 8); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(a + 6.5, b - h + 4, 2, 0, TAU); g.fill();
    },
    // 순찰로가 있는 이중 철책의 뒤쪽/앞쪽
    back: (w, h) => S.fence([[0.06, h - 0.06], [0.06, 0.06], [w - 0.06, 0.06]], 5, '#8b958c'),
    front: (w, h) => S.fence([[w - 0.06, 0.06], [w - 0.06, h - 0.06], [0.06, h - 0.06]], 4.5, '#8b958c'),
    marks: (pts, c = 'rgba(245,205,70,0.9)', w = 0.8, dash) => { if (dash) g.setLineDash(dash); S.ln(pts, c, w); g.setLineDash([]); },
  };
  return M;
}
// 뒤에서 앞으로 그리도록 모아 두었다가 깊이 순으로 푼다
const queue = () => { const q = []; return { put: (d, fn) => q.push([d, fn]), flush: () => q.sort((a, b) => a[0] - b[0]).forEach((v) => v[1]()) }; };

export const MILITARY = {
  airbase(c, out) {
    const { g, P, S, K, tree, fine, mid, w, h, cyl, box } = c, G = gear(c);
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, LAWN); if (mid) G.back(w, h);
    S.rect(0.12, 0.8, w - 0.12, 1.92, CONC); S.rect(0.1, 1.95, w - 0.1, 2.75, hsl(220, 6, 27));
    for (const x of [0.4, 2.6, 5.2]) S.rect(x, 1.86, x + 0.24, 2.0, hsl(220, 5, 38)); // 유도로 이음
    // 활주로 표시: 끝 표시·중심선·가장자리선·접지대 바퀴 자국
    for (const ex of [0.18, w - 0.44]) for (let k = 0; k < 6; k++) S.wall([[ex, 2.02 + k * 0.115, 0], [ex + 0.26, 2.02 + k * 0.115, 0], [ex + 0.26, 2.065 + k * 0.115, 0], [ex, 2.065 + k * 0.115, 0]], 'rgba(255,255,255,0.88)');
    G.marks([[0.6, 2.35, 0], [w - 0.6, 2.35, 0]], 'rgba(255,255,255,0.9)', 1.1, [7, 5]); for (const y of [2.0, 2.7]) G.marks([[0.16, y, 0], [w - 0.16, y, 0]], 'rgba(255,255,255,0.7)', 0.6);
    if (mid) { for (let k = 0; k < 16; k++) S.ln([[0.55 + (k % 5) * 0.13, 2.24 + (k % 4) * 0.07, 0], [1.3 + (k % 7) * 0.12, 2.24 + (k % 4) * 0.07, 0]], 'rgba(0,0,0,0.2)', 0.8); for (const x of [0.95, w - 1.05]) for (const y of [2.17, 2.45]) S.wall([[x, y, 0], [x + 0.16, y, 0], [x + 0.16, y + 0.07, 0], [x, y + 0.07, 0]], 'rgba(255,255,255,0.8)'); }
    G.marks([[0.5, 1.7, 0], [w - 0.4, 1.7, 0]]); for (const x of [0.52, 5.32]) G.marks([[x, 1.7, 0], [x, 2.35, 0]]);
    // 격납고 셋 + 문 안쪽 주기선
    ['A1', 'A2', 'A3'].forEach((t, k) => G.hangar(0.22 + k * 1.22, 0.14, 1.32 + k * 1.22, 0.86, 6, 13, [[98, 12, 44], [205, 9, 58], [98, 12, 44]][k], t, [0.85, 0.5, 0.85][k]));
    // 관제탑: 가늘어지는 몸통 + 기울인 유리 + 안테나
    S.shade(4.85, 0.6, 16); box(g, P, 4.45, 0.3, 5.25, 0.72, 0, 9, [205, 10, 76]); K.windows(g, P, 4.45, 0.3, 5.25, 0.72, 2, 6, 6, 1, 'rgba(110,165,195,0.9)', 'rgba(80,125,155,0.9)', 0.7, 0.7);
    S.lathe(4.85, 0.52, [[9, 6], [20, 4.6], [31, 4.4], [34, 6.5]], [205, 6, 84]); { const [x, y] = P(4.85, 0.52, 34), q = g.createLinearGradient(x - 11, 0, x + 11, 0); q.addColorStop(0, '#8fc4d8'); q.addColorStop(0.4, '#3d6a80'); q.addColorStop(1, '#122530');
      g.fillStyle = q; g.beginPath(); g.moveTo(x - 7.5, y); g.lineTo(x - 10, y - 8); g.ellipse(x, y - 8, 10, 5, 0, Math.PI, 0, true); g.lineTo(x + 7.5, y); g.ellipse(x, y, 7.5, 3.75, 0, 0, Math.PI); g.fill(); K.lamp([[x - 9, y - 6], [x + 9, y - 6], [x + 7.5, y + 2], [x - 7.5, y + 2]]);
      g.strokeStyle = 'rgba(235,242,246,0.75)'; g.lineWidth = 0.5; g.beginPath(); for (let k = 0; k <= 8; k++) { const t = (k / 8) * Math.PI; g.moveTo(x + Math.cos(t) * 7.5, y + Math.sin(t) * 3.75); g.lineTo(x + Math.cos(t) * 10, y - 8 + Math.sin(t) * 5); } g.stroke(); }
    cyl(g, P, 4.85, 0.52, 42, 10.8, 2, [205, 6, 90]); S.ln([[4.85, 0.52, 44], [4.85, 0.52, 54]], '#c9483a', 0.8); S.ln([[4.77, 0.52, 44], [4.77, 0.52, 49]], '#dfe5e9', 0.5); K.shadow([4.7, 0.37, 5.0, 0.67, 46]); out.light = [4.85, 0.52, 55];
    for (const x of [5.45, 5.72]) { S.shade(x, 0.4, 9); cyl(g, P, x, 0.4, 0, 6.4, 9, [205, 5, 84]); if (mid) S.ln([[x - 0.1, 0.5, 0], [x - 0.02, 0.53, 9]], '#7c868e', 0.5); } // 연료 탱크
    tree(5.7, 0.78, 0.7, 1);
    // 주기장: 일곱 기종
    const kinds = [[0.95, 'f22'], [1.42, 'f35'], [1.88, 'f18'], [2.4, 'f14'], [2.95, 'a18'], [3.44, 'harrier'], [4.16, 'b2']];
    for (const [x, m] of kinds) { const d = m === 'b2' ? 0.42 : 0.22; G.marks([[x - d, 1.0, 0], [x - d, 1.6, 0], [x + d, 1.6, 0], [x + d, 1.0, 0]], 'rgba(245,248,250,0.55)', 0.5); G.marks([[x, 1.6, 0], [x, 1.7, 0]]); }
    for (const [x, m] of kinds) G.jet(x, 1.28, m, m === 'b2' ? 0.78 : 0.68);
    if (mid) { G.truck(5.0, 1.08, 1, 0, [44, 70, 52], 0.9); G.truck(5.5, 1.08, 1, 0, OLIVE, 0.9); for (let k = 0; k < 3; k++) { const x = 4.8 + k * 0.14; const t = kit(g, { x, y: 1.42, hx: 1, hy: 0 }, 1, 1, G.proj); t.tube([-0.05, 0, 2], [0.05, 0, 2], 1.8, [0, 0, 82]); } S.lampPost(4.55, 0.98, 14); S.lampPost(5.6, 1.5, 14); }
    for (let x = 0.3; x < w - 0.2; x += 0.45) for (const y of [1.965, 2.735]) { const [u, v] = P(x, y, 0.8); g.fillStyle = '#ffe9a8'; g.fillRect(u - 0.5, v - 0.5, 1, 1); K.lamp([[u - 0.6, v - 0.6], [u + 0.6, v - 0.6], [u + 0.6, v + 0.6], [u - 0.6, v + 0.6]]); }
    { const [x, y] = P(0.42, 2.86); S.ln([[0.42, 2.86, 0], [0.42, 2.86, 13]], '#d7dde2', 0.8); g.fillStyle = '#ee7a2c'; g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 8, y - 11); g.lineTo(x + 8, y - 9.6); g.lineTo(x, y - 9); g.fill(); g.fillStyle = '#fff'; g.fillRect(x + 2.6, y - 12.2, 2, 3); } // 풍향계
    if (fine) G.men([[1.25, 1.55], [1.3, 1.58], [2.4, 1.5], [3.55, 1.55], [3.6, 1.5], [4.62, 1.5]]);
    G.front(w, h);
  },
  navalbase(c) {
    const { g, P, S, K, box, fine, mid, w, h, tree } = c, G = gear(c);
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, CONC); if (mid) G.back(w, h);
    // 물길: 안벽 그늘 → 물 → 안벽 앞면
    for (const [y0, y1] of [[0.92, 1.4], [1.86, 2.34]]) {
      S.rect(0.55, y0, w - 0.05, y1, hsl(205, 54, 34)); S.wall([[0.55, y0, 0], [w - 0.05, y0, 0], [w - 0.05, y0 + 0.09, 0], [0.55, y0 + 0.09, 0]], 'rgba(4,14,26,0.5)');
      G.marks([[0.55, y0 - 0.03, 0], [w - 0.05, y0 - 0.03, 0]], 'rgba(245,205,70,0.95)', 1); G.marks([[0.55, y1 + 0.03, 0], [w - 0.05, y1 + 0.03, 0]], 'rgba(245,205,70,0.95)', 1);
      for (let x = 0.7; x < w - 0.1; x += 0.36) S.b(x, y0 - 0.075, x + 0.05, y0 - 0.04, 0, 2.2, [210, 6, 24]);
    }
    // 정비창(아치 지붕)·본부·창고
    G.hangar(0.14, 0.12, 1.16, 0.72, 9, 11, [208, 12, 52], '정비창', 0.6);
    box(g, P, 1.36, 0.14, 2.24, 0.6, 0, 20, [205, 8, 84]); K.windows(g, P, 1.36, 0.14, 2.24, 0.6, 3, 15, 7, 2, 'rgba(100,155,190,0.9)', 'rgba(70,115,150,0.9)', 0.7, 0.6); S.b(1.6, 0.24, 1.9, 0.46, 20, 5, [205, 8, 76]);
    S.ln([[1.75, 0.35, 25], [1.75, 0.35, 41]], '#dfe5ea', 1); S.ln([[1.66, 0.35, 35], [1.84, 0.35, 35]], '#dfe5ea', 0.7); if (mid) ['#e4b62c', '#d8412f', '#3b79c4', '#fff'].forEach((q, k) => S.wall([[1.76 + k * 0.03, 0.35, 34 - k * 3], [1.8 + k * 0.03, 0.35, 34 - k * 3], [1.8 + k * 0.03, 0.35, 31.6 - k * 3], [1.76 + k * 0.03, 0.35, 31.6 - k * 3]], q)); // 신호 깃발
    // 수직 다리 둘을 가진 갠트리 크레인
    const crane = (x) => {
      const Y0 = 0.52, Y1 = 0.84, H = 34, C = '#e29b34', D = '#a9691a'; S.shade(x, 0.7, 14);
      for (const y of [Y0, Y1]) { for (const d of [-0.1, 0.1]) { S.ln([[x + d, y, 0], [x + d * 0.6, y, H]], D, 1.9); S.ln([[x + d - 0.006, y, 0], [x + d * 0.6 - 0.006, y, H]], C, 1.1); } S.ln([[x - 0.09, y, 9], [x + 0.09, y, 9]], C, 1); if (mid) { S.ln([[x - 0.09, y, 9], [x + 0.07, y, 24]], C, 0.5); S.ln([[x + 0.09, y, 9], [x - 0.07, y, 24]], C, 0.5); } }
      for (const z of [H, H + 4]) S.ln([[x, 0.3, z], [x, 1.42, z]], z === H ? D : C, z === H ? 1.8 : 1.1); for (let k = 0; k < 9; k++) S.ln([[x, 0.3 + k * 0.124, H + (k % 2 ? 4 : 0)], [x, 0.424 + k * 0.124, H + (k % 2 ? 0 : 4)]], C, 0.6);
      S.ln([[x, Y1, H + 4], [x, Y1, H + 13], [x, 1.42, H + 4]], C, 0.7); S.ln([[x, Y1, H + 13], [x, 0.3, H + 4]], C, 0.7); S.b(x - 0.06, 0.3, x + 0.06, 0.42, H - 5, 5, [210, 6, 50]); S.b(x - 0.05, 0.92, x + 0.05, 1.02, H - 5, 4.6, [44, 72, 56]);
      S.ln([[x, 1.2, H], [x, 1.2, 21]], '#30363b', 0.5); S.b(x - 0.04, 1.17, x + 0.04, 1.23, 17, 4, [28, 34, 46]); K.shadow([x - 0.1, Y0, x + 0.1, Y1, H]);
    };
    crane(2.86); if (mid) { for (let k = 0; k < 6; k++) S.b(3.2 + (k % 3) * 0.17, 0.2 + ((k / 3) | 0) * 0.24, 3.35 + (k % 3) * 0.17, 0.38 + ((k / 3) | 0) * 0.24, 0, 5 + (k % 2) * 4, [[205, 40, 44], [82, 18, 40], [28, 36, 48]][k % 3]); }
    G.ship(1.62, 1.17, 'destroyer', 1.3); G.ship(3.3, 1.17, 'corvette', 1.15); crane(3.62);
    // 가운데 부두
    if (mid) { G.truck(0.95, 1.63, 1, 0); G.truck(2.1, 1.63, 1, 0, [210, 10, 46]); for (let k = 0; k < 3; k++) kit(g, { x: 2.75, y: 1.56 + k * 0.05, hx: 1, hy: 0 }, 1, 1, G.proj).tube([-0.2, 0, 1.6], [0.16, 0, 1.6], 2, [[150, 24, 34], [0, 0, 74], [150, 24, 34]][k]); for (const x of [0.7, 1.6, 3.4]) S.lampPost(x, 1.5, 13); } // 어뢰
    G.men([[1.3, 1.6], [1.38, 1.62], [2.45, 1.66], [3.1, 1.62]]);
    G.ship(1.45, 2.11, 'sub', 1.5); G.ship(2.72, 2.11, 'patrol', 1.05); G.ship(3.5, 2.11, 'patrol', 1.05);
    // 앞마당: 잔디, 닻 기념물, 지대함 미사일 차량, 국기
    S.rect(0.08, 2.46, 1.0, h - 0.08, LAWN); tree(0.2, 1.9, 0.75, 0); tree(0.24, 1.3, 0.75, 0); if (mid) S.flowers(0.42, 2.8, 0.9, 2.87, 1);
    { const [x, y] = P(0.68, 2.64, 2); S.b(0.58, 2.54, 0.78, 2.74, 0, 2, [36, 6, 74]); g.strokeStyle = '#2b3742'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 11); g.moveTo(x - 3, y - 9); g.lineTo(x + 3, y - 9); g.moveTo(x - 5, y - 4.5); g.quadraticCurveTo(x - 4, y, x, y); g.quadraticCurveTo(x + 4, y, x + 5, y - 4.5); g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(x, y - 12.4, 1.5, 0, TAU); g.stroke(); }
    G.flag(0.3, 2.62, 34); G.sam(1.5, 2.62, 1, 0, 0.95, [208, 10, 44]); G.sam(2.25, 2.62, 1, 0, 0.95, [208, 10, 44]);
    if (mid) { G.truck(2.95, 2.66, 1, 0); for (const x of [1.15, 2.62, 3.75]) S.lampPost(x, 2.5, 13); G.truck(3.4, 2.66, 1, 0, [208, 10, 44]); } G.men([[1.85, 2.84], [1.95, 2.86], [2.05, 2.84], [3.0, 2.86]]);
    if (fine) G.front(w, h);
  },
  armybase(c) {
    const { g, P, S, K, tree, fine, mid, w, h } = c, G = gear(c), q = queue();
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, LAWN); G.back(w, h);
    S.rect(1.78, 0.1, 1.98, h - 0.08, ASPH); S.rect(0.1, 1.98, w - 0.1, 2.14, ASPH); G.marks([[1.88, 0.2, 0], [1.88, h - 0.2, 0]], 'rgba(255,255,255,0.65)', 0.6, [4, 4]);
    S.rect(2.04, 2.2, w - 0.1, h - 0.1, hsl(42, 16, 60)); S.rect(2.06, 1.2, 3.4, 1.96, CONC);
    for (let k = 0; k < 6; k++) G.marks([[2.12 + k * 0.33, 2.3, 0], [2.12 + k * 0.33, 3.0, 0]], 'rgba(255,255,255,0.45)', 0.5);
    for (let k = 0; k < 3; k++) q.put(1 + k * 0.55, () => { G.barrack(0.24, 0.2 + k * 0.58, 1.6, 0.56 + k * 0.58, 11); });
    q.put(3.4, () => G.hangar(2.14, 0.3, 3.22, 1.14, 7, 13, [84, 16, 42], '정비대', 0.85)); q.put(4.3, () => { G.armor(2.68, 1.42, 0, 1, 'tank', 0.95); G.truck(3.2, 1.6, 0, 1); });
    q.put(4.2, () => G.tower(3.72, 0.34, 24));
    // 기갑 주차장: 앞뒤 두 줄
    [['tank', 2.28], ['tank', 2.61], ['tank', 2.94], ['ifv', 3.27], ['aa', 3.6]].forEach(([t, x], k) => q.put(x + 2.6, () => G.armor(x, 2.62, 0, 1, t, 1, k === 3 ? SAND : OLIVE)));
    [['spg', 2.28], ['spg', 2.62], ['mlrs', 2.98], ['mlrs', 3.32], ['tank', 3.64]].forEach(([t, x]) => q.put(x + 3.4, () => G.armor(x, 3.34, 0, 1, t, 1)));
    // 헬기장 둘
    for (const [x, y, armed] of [[1.24, 2.68, true], [0.62, 3.42, false]]) {
      S.pond(x, y, 0.38, 0.38, hsl(220, 5, 46)); const [a, b] = P(x, y); g.strokeStyle = '#f2c84b'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(a, b, 15, 7.5, 0, 0, TAU); g.stroke(); g.save(); g.transform(1, 0.5, 0, 1, a, b); g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText('H', 0, 0); g.restore();
      q.put(x + y, () => G.heli(x, y, 1, 0.35, armed ? 1.05 : 1.15, armed ? [84, 20, 28] : [84, 14, 40], armed));
    }
    q.put(3.7, () => G.flag(2.06, 1.7, 34)); q.put(4.1, () => { G.bags(1.12, 1.62, 2.24); if (mid) G.bags(2.1, 2.5, 3.74); });
    if (mid) { for (let k = 0; k < 2; k++) q.put(2.9 + k * 0.3, () => { K.bits(() => K.roof(g, P, 0.2, 2.3 + k * 0.32, 0.62, 2.54 + k * 0.32, 0, 8, [76, 22, 38], true)); }); q.put(5.6, () => G.truck(1.88, 3.3, 0, 1)); q.put(4.6, () => G.truck(1.88, 2.5, 0, 1)); q.put(3.05, () => { S.lampPost(1.72, 0.9, 12); }); q.put(4.95, () => S.lampPost(2.0, 2.2, 13)); }
    for (const [x, y, s] of [[3.5, 0.8, 0.8], [3.74, 1.2, 0.85], [3.6, 1.7, 0.8], [1.6, 3.7, 0.7]]) q.put(x + y, () => tree(x, y, s, x > 3.7 ? 1 : 0));
    q.flush(); if (fine) G.men([[2.2, 3.74], [2.3, 3.74], [2.4, 3.74], [2.5, 3.74], [2.6, 3.74], [2.25, 3.8], [2.35, 3.8], [2.45, 3.8], [2.55, 3.8], [1.5, 2.3], [1.4, 2.32]]);
    G.front(w, h);
  },
  silo(c, out) {
    const { g, P, S, K, fine, mid, w, h, tree } = c, G = gear(c), q = queue();
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, hsl(80, 20, 42)); G.back(w, h);
    S.rect(0.1, 1.78, w - 0.1, 1.96, ASPH); S.rect(0.12, 2.02, 2.0, h - 0.1, CONC); for (const x of [0.92, 1.8]) S.rect(x, 0.12, x + 0.16, 1.8, ASPH); G.marks([[0.16, 1.87, 0], [w - 0.16, 1.87, 0]], 'rgba(255,255,255,0.65)', 0.6, [4, 4]);
    // 발사관: 콘크리트 받침 → 빗금 테 → 뚜껑(닫힘) 또는 열린 뚜껑과 미사일
    const tube = (x, y, state) => {
      const [a, b] = P(x, y), E = (r, z, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(a, b - z, r, r / 2, 0, 0, TAU); g.fill(); }, wall = (r, z0, z1, c0, c1) => { const u = g.createLinearGradient(a - r, 0, a + r, 0); u.addColorStop(0, c0); u.addColorStop(1, c1); g.fillStyle = u; g.beginPath(); g.ellipse(a, b - z0, r, r / 2, 0, 0, Math.PI); g.ellipse(a, b - z1, r, r / 2, 0, Math.PI, 0, true); g.fill(); };
      S.b(x - 0.32, y - 0.32, x + 0.32, y + 0.32, 0, 1.4, [40, 5, 64], 8);
      if (mid) { g.lineWidth = 1.9; for (let k = 0; k < 20; k++) { g.strokeStyle = k & 1 ? '#24282b' : '#eab92c'; g.beginPath(); g.ellipse(a, b - 1.4, 11.6, 5.8, 0, (k / 20) * TAU, ((k + 1) / 20) * TAU); g.stroke(); } }
      wall(9.4, 1.4, 4, hsl(210, 6, 74), hsl(210, 8, 36)); E(9.4, 4, hsl(210, 6, 70));
      if (state === 'shut') {
        wall(8, 4, 6, hsl(84, 14, 54), hsl(84, 16, 24)); const u = g.createLinearGradient(a - 8, b - 10, a + 8, b); u.addColorStop(0, hsl(84, 13, 60)); u.addColorStop(1, hsl(84, 15, 36)); E(8, 6, u);
        g.strokeStyle = 'rgba(16,20,14,0.5)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(a - 8, b - 6); g.lineTo(a + 8, b - 6); g.stroke(); g.beginPath(); g.ellipse(a, b - 6, 5, 2.5, 0, 0, TAU); g.stroke();
        for (let k = 0; k < (fine ? 14 : 8); k++) { const t = (k / (fine ? 14 : 8)) * TAU; g.fillStyle = '#1f241d'; g.fillRect(a + Math.cos(t) * 6.7 - 0.4, b - 6 + Math.sin(t) * 3.35 - 0.3, 0.8, 0.6); }
        S.b(x - 0.27, y - 0.05, x - 0.18, y + 0.05, 1.4, 5.4, [210, 6, 42]); return;
      }
      // 뒤로 젖힌 뚜껑
      { const m = a - 11.5, n = b - 12; S.ln([[x - 0.26, y + 0.02, 2], [x - 0.2, y + 0.02, 9]], '#5b646b', 2); g.save(); g.translate(m, n); g.rotate(0.2); g.fillStyle = hsl(84, 15, 26); g.beginPath(); g.ellipse(-1.3, 0.4, 4.6, 8, 0, 0, TAU); g.fill(); g.fillStyle = hsl(84, 10, 56); g.beginPath(); g.ellipse(0, 0, 4.4, 7.8, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(20,24,18,0.5)'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0, 0, 2.8, 5, 0, 0, TAU); g.moveTo(-4, 0); g.lineTo(4, 0); g.stroke(); g.restore(); }
      E(7.4, 4, '#07090b'); g.strokeStyle = '#7e878e'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(a, b - 3.6, 6.8, 3.2, 0, Math.PI, TAU); g.stroke();
      g.save(); g.beginPath(); g.rect(a - 30, b - 90, 60, 86); g.ellipse(a, b - 4, 7.4, 3.7, 0, 0, TAU); g.clip(); // 발사관 입구 아래는 가린다
      if (state === 'up') G.rocket(x, y, 5, 40, 4.4, [210, 6, 88], [2, 72, 44], false); else G.rocket(x, y, -14, 30, 4.4, [84, 10, 66], [30, 10, 24], false);
      g.restore(); g.strokeStyle = hsl(210, 6, 80); g.lineWidth = 1; g.beginPath(); g.ellipse(a, b - 4, 8.4, 4.2, 0, 0.1, Math.PI - 0.1); g.stroke();
      if (state === 'up' && mid) for (let k = 0; k < 7; k++) { const u = a + (k - 3) * 3.2, v = b - 4 + Math.abs(k - 3) * -0.6 + 2, r = 3.4 + (k % 3), m = g.createRadialGradient(u, v, 0, u, v, r); m.addColorStop(0, 'rgba(255,255,255,0.45)'); m.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = m; g.fillRect(u - r, v - r, r * 2, r * 2); } // 냉각 증기
    };
    for (let k = 0; k < 6; k++) { const x = 0.52 + (k % 3) * 0.9, y = 0.52 + ((k / 3) | 0) * 0.82; q.put(x + y, () => tube(x, y, k === 1 ? 'up' : k === 5 ? 'half' : 'shut')); }
    // 앞줄: 세운 이동식 발사대, 눕힌 이동식 발사대, 지대공 발사기, 지휘 벙커
    q.put(3.1, () => G.tel(0.78, 2.26, 1, 0, true, 1)); q.put(3.55, () => G.tel(0.86, 2.66, 1, 0, false, 1)); q.put(3.95, () => G.sam(1.7, 2.24, 1, 0, 1)); q.put(4.35, () => G.sam(1.72, 2.68, 1, 0, 1));
    q.put(4.75, () => { // 흙을 덮은 지휘 벙커 + 레이돔
      const x0 = 2.1, x1 = 2.86, y0 = 2.06, y1 = 2.8; const k = kit(g, { x: 2.48, y: 2.43, hx: 1, hy: 0 }, 1, 1, G.proj); k.taper(k.quad(-0.38, 0.38, 0.36), 0.66, 0, 9, [84, 26, 34], [86, 28, 42]); K.shadow([x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, 9]);
      S.b(2.34, 2.62, 2.62, 2.8, 0, 7, [40, 5, 62]); S.wall([[2.4, 2.802, 0], [2.56, 2.802, 0], [2.56, 2.802, 5.4], [2.4, 2.802, 5.4]], '#39424a'); if (mid) { S.ln([[2.48, 2.803, 0], [2.48, 2.803, 5.4]], '#8b959d', 0.4); K.lamp([P(2.42, 2.803, 5.6), P(2.54, 2.803, 5.6), P(2.54, 2.803, 6.4), P(2.42, 2.803, 6.4)]); }
      S.dome(2.38, 2.34, 9, 7, 8, [205, 6, 84], 8); S.ln([[2.64, 2.36, 9], [2.64, 2.36, 30]], '#c9483a', 0.9); S.ln([[2.64, 2.36, 14], [2.64, 2.36, 19]], '#f4f6f8', 0.9); S.ln([[2.58, 2.36, 23], [2.7, 2.36, 23]], '#dfe5e9', 0.6);
    });
    if (mid) { q.put(3.3, () => S.lampPost(0.2, 1.98, 13)); q.put(3.9, () => S.lampPost(2.04, 1.99, 13)); q.put(4.62, () => G.truck(2.5, 1.87, 1, 0)); }
    q.put(2.95, () => tree(2.8, 0.14, 0.6, 1)); q.flush(); G.men([[1.28, 2.86], [1.34, 2.88], [2.7, 2.86]]); G.front(w, h); out.light = [2.64, 2.36, 31];
  },
  army(c, out) {
    const { g, P, S, K, box, tree, mid, fine, w, h } = c, G = gear(c), q = queue();
    S.rect(0.04, 0.04, w - 0.04, h - 0.04, LAWN); G.back(w, h); S.rect(0.12, 1.24, w - 0.1, 2.16, hsl(42, 18, 62)); S.rect(1.36, 2.16, 1.64, h - 0.05, ASPH);
    q.put(1, () => { box(g, P, 0.3, 0.2, 1.9, 0.78, 0, 18, [84, 12, 60]); K.windows(g, P, 0.3, 0.2, 1.9, 0.78, 2.5, 14, 10, 2, 'rgba(110,155,175,0.9)', 'rgba(80,118,138,0.9)', 0.55, 0.6); box(g, P, 0.92, 0.7, 1.28, 0.9, 0, 21, [84, 10, 68]); S.wall([[1.0, 0.903, 0], [1.2, 0.903, 0], [1.2, 0.903, 7], [1.0, 0.903, 7]], '#33413a'); const [x, y] = P(1.1, 0.903, 14); g.save(); g.transform(1, 0.5, 0, 1, x, y); g.fillStyle = '#e4b83a'; g.beginPath(); for (let k = 0; k < 10; k++) { const t = -Math.PI / 2 + (k / 10) * TAU, r = k & 1 ? 1.4 : 3.4; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); } g.fill(); g.restore(); });
    q.put(2.9, () => G.tower(2.7, 0.32, 24)); q.put(3.0, () => { S.ln([[2.2, 0.4, 0], [2.2, 0.4, 40]], '#c9483a', 1.1); for (let z = 5; z < 40; z += 10) S.ln([[2.2, 0.4, z], [2.2, 0.4, z + 5]], '#f1f4f6', 1.1); });
    q.put(3.2, () => G.barrack(2.06, 0.62, 2.8, 1.02, 10)); [['tank', 2.3], ['ifv', 2.62]].forEach(([t, x], k) => q.put(x + 1.6, () => G.armor(x, 1.6, 0, 1, t, 1, k ? SAND : OLIVE)));
    q.put(2, () => G.flag(0.36, 1.12, 34)); q.put(3.6, () => { for (let k = 0; k < 2; k++) K.bits(() => K.roof(g, P, 0.24 + k * 0.54, 2.32, 0.66 + k * 0.54, 2.66, 0, 9, [76, 22, 38], true)); });
    q.put(4.6, () => { G.truck(1.96, 2.4, 1, 0); G.truck(2.5, 2.4, 1, 0); if (mid) { G.bags(1.76, 2.7, 2.72); } }); if (mid) q.put(4, () => S.lampPost(1.74, 2.2, 13));
    q.put(3.05, () => tree(2.8, 1.16, 0.7, 0)); q.flush(); if (fine) for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) S.person(0.5 + k * 0.17, 1.5 + r * 0.17, 4, true); else if (mid) G.men([[1, 1.6]]);
    S.b(1.3, 2.84, 1.36, 2.9, 0, 10, [84, 12, 52]); S.b(1.64, 2.84, 1.7, 2.9, 0, 10, [84, 12, 52]); S.ln([[1.36, 2.87, 5], [1.64, 2.87, 5]], '#e8443a', 1); S.fence([[w - 0.06, 0.06], [w - 0.06, h - 0.06], [1.7, h - 0.06]], 4.5, '#8b958c'); S.fence([[1.3, h - 0.06], [0.06, h - 0.06]], 4.5, '#8b958c'); out.light = [2.2, 0.4, 41];
  },
};
