// 미사일·공습·폭발 연출과 반란 부대 그림. 시뮬레이션 값은 바꾸지 않고, 명중한 순간 넘겨받은 onHit 을 부를 뿐이다.
// 입자는 시작할 때 한 번 그려 둔 뭉게구름 스프라이트를 확대·회전해 찍는다 (매 프레임 그라데이션을 만들지 않는다)
import { TYPES } from './mutiny.js';
import { TW, TH, TERRAIN, W } from './config.js';
import { drawPlaneHD, kit } from './movers_art.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);

// ───────── 스프라이트 ─────────
let ART = null;
function art() {
  if (ART) return ART;
  const S = 128, make = (draw) => { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d')); return c; };
  // 작은 덩어리 수십 개를 뒤(아래)에서 앞(위)으로 겹쳐 뭉게뭉게한 결을 만든다. tone(높이 0~1, 난수) → [밝은 색, 어두운 색]
  const puff = (tone, n = 46) => make((g) => {
    const blobs = Array.from({ length: n }, () => { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 36; return [64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(11, 23)]; }).sort((a, b) => b[1] - a[1]);
    for (const [x, y, r] of blobs) {
      const [hi, lo] = tone(1 - (y - 24) / 80, Math.random()), q = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
      q.addColorStop(0, `rgba(${hi},0.95)`); q.addColorStop(0.55, `rgba(${lo},0.75)`); q.addColorStop(1, `rgba(${lo},0)`);
      g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  });
  const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * clamp(t, 0, 1)));
  const set = (tone) => [0, 1, 2].map(() => puff(tone));
  const radial = (stops) => make((g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, S, S); });
  ART = {
    fire: set((h, r) => { const c = r < 0.22 ? [255, 246, 190] : r < 0.5 ? [255, 202, 84] : r < 0.8 ? [255, 142, 34] : [226, 84, 18]; return [c, mix(c, [150, 34, 8], 0.62)]; }),
    smoke: set((h, r) => { const v = 34 + h * 46 + r * 20; return [[v + 26, v + 22, v + 20], [v * 0.62, v * 0.58, v * 0.56]]; }),
    ash: set((h, r) => { const v = 104 + h * 62 + r * 26; return [[v + 22, v + 18, v + 12], [v * 0.74, v * 0.7, v * 0.66]]; }),
    dust: set((h, r) => { const c = mix([122, 98, 70], [214, 188, 148], h * 0.7 + r * 0.3); return [mix(c, [255, 240, 214], 0.25), mix(c, [84, 64, 44], 0.45)]; }),
    mist: set((h, r) => { const c = mix([150, 190, 212], [244, 251, 255], h * 0.6 + r * 0.4); return [c, mix(c, [120, 170, 200], 0.4)]; }),
    white: set((h, r) => { const v = 196 + h * 34 + r * 20; return [[v, v, v + 4], [v * 0.8, v * 0.81, v * 0.84]]; }),
    glow: radial([[0, 'rgba(255,250,224,1)'], [0.18, 'rgba(255,214,128,0.8)'], [0.45, 'rgba(255,138,42,0.32)'], [1, 'rgba(255,90,20,0)']]),
    flash: radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,248,226,0.75)'], [1, 'rgba(255,226,170,0)']]),
    scorch: make((g) => {
      const q = g.createRadialGradient(64, 64, 4, 64, 64, 46);
      q.addColorStop(0, 'rgba(14,11,9,0.95)'); q.addColorStop(0.45, 'rgba(26,20,16,0.8)'); q.addColorStop(0.75, 'rgba(44,34,26,0.4)'); q.addColorStop(1, 'rgba(50,40,30,0)');
      g.fillStyle = q; g.fillRect(0, 0, S, S);
      for (let k = 0; k < 44; k++) { // 사방으로 튄 그을음 줄기
        const a = Math.random() * TAU, r0 = rnd(12, 30), r1 = rnd(40, 63), w = rnd(0.02, 0.07);
        g.fillStyle = `rgba(24,18,14,${rnd(0.15, 0.45)})`; g.beginPath(); g.moveTo(64 + Math.cos(a - w) * r0, 64 + Math.sin(a - w) * r0); g.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); g.lineTo(64 + Math.cos(a + w) * r0, 64 + Math.sin(a + w) * r0); g.fill();
      }
      for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, d = rnd(6, 34), v = rnd(60, 110); g.fillStyle = `rgba(${v},${v * 0.86},${v * 0.72},0.55)`; g.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rnd(1, 3), rnd(1, 2.4)); }
    }),
  };
  return ART;
}

export class Strikes {
  constructor(R) { this.R = R; this.t = 0; this.reset(); }

  reset() {
    this.missiles = []; this.planes = []; this.parts = []; this.sparks = []; this.rings = []; this.lights = []; this.marks = []; this.tracers = []; this.vents = [];
    this.shake = 0; this.flash = 0;
  }
  get busy() { return this.missiles.length + this.planes.length + this.parts.length + this.sparks.length + this.rings.length + this.lights.length + this.tracers.length > 0; }
  get rate() { const d = this.R.q.detail; return d >= 6 ? 1.25 : d >= 3 ? 1 : d >= 2 ? 0.75 : this.R.q.particles < 200 ? 0.35 : 0.55; } // 품질별 입자 수
  count(n) { return Math.max(2, Math.round(n * this.rate)); }

  // ───────── 발사 ─────────
  // 기지의 세워 둔 발사관(1.42, 0.52)에서 떠서 포물선으로 떨어진다
  launch(base, tx, ty, type, onHit) {
    const x0 = base.x + base.w * 0.473, y0 = base.y + base.h * 0.173, x1 = tx + 0.5, y1 = ty + 0.5, d = Math.hypot(x1 - x0, y1 - y0);
    this.missiles.push({ x0, y0, x1, y1, t: -0.5, T: Math.min(6.5, 2.6 + d * 0.05) * (type.boom === 1.5 ? 0.6 : type.nuke ? 1.15 : 1), top: clamp(d * 13, 190, 620), nuke: type.nuke, k: type.nuke ? 1.6 : 0.75 + type.boom * 0.25, area: type, base: base.id, onHit, sx: null });
    const [x, y] = iso(x0, y0, 4);
    for (let k = 0; k < this.count(26); k++) { const a = Math.random() * TAU, v = rnd(20, 80); this.puff('white', x, y, Math.cos(a) * v, Math.sin(a) * v * 0.45 - rnd(0, 12), { r: rnd(5, 10), gr: rnd(9, 17), max: rnd(1.6, 3.4), drag: 2, delay: rnd(0, 0.9), a: 0.8 }); }
    this.lights.push({ x, y, r: 90, t: 0, max: 1.5 });
  }
  flying(id) { return this.missiles.some((m) => m.base === id); }

  // 해리어 공습: 화면 왼쪽에서 들어와 목표 위에서 폭탄을 떨어뜨리고 지나간다
  airstrike(tx, ty, onHit) {
    for (const k of [0, 1]) this.planes.push({ x: tx + 0.5, y: ty + 0.5 + (k ? 0.9 : 0), t: -k * 0.45, T: 5, drop: k === 0, onHit });
  }

  // 반란군 전투기: 반대쪽에서 들어온다. onHit 가 true 를 돌려주면 격추
  raid(tx, ty, onHit) { this.planes.push({ x: tx, y: ty, t: 0, T: 5, drop: true, onHit, rebel: true }); }

  at(m, t) {
    const u = clamp(t / m.T, 0, 1), p = Math.pow(u, 1.75);
    return [m.x0 + (m.x1 - m.x0) * p, m.y0 + (m.y1 - m.y0) * p, 5 * (1 - u) + m.top * 4 * u * (1 - u)];
  }

  // ───────── 입자 ─────────
  puff(kind, x, y, vx, vy, o) {
    if (this.parts.length > 1300) this.parts.shift();
    this.parts.push({ kind, x, y, vx, vy, t: -(o.delay || 0), max: o.max, r: o.r, gr: o.gr || 0, drag: o.drag || 0, g: o.g || 0, a: o.a ?? 1, rot: Math.random() * TAU, vr: rnd(-0.5, 0.5), v: (Math.random() * 3) | 0, fire: !!o.fire, floor: o.floor });
  }

  // 폭발. size 1 = 미사일, 0.2~0.5 = 포탄·폭탄. water: 물기둥
  boom(tx, ty, size = 1, water = false, land = true) {
    const S = size, [x, y] = iso(tx, ty), n = (k) => this.count(k * Math.sqrt(S)), big = S > 0.8;
    this.lights.push({ x, y, r: 330 * S, t: 0, max: 1.9 * Math.sqrt(S) });
    this.lights.push({ x, y: y - 26 * S, r: 200 * S, t: 0, max: 0.32, hot: true });
    this.rings.push({ x, y, r: 185 * S, t: 0, max: 0.75, w: 13 * S, c: water ? '226,244,255' : '255,238,206' });
    if (big) {
      this.rings.push({ x, y, r: 280 * S, t: -0.08, max: 1.3, w: 5, c: '255,255,255' });
      this.rings.push({ x, y: y - 10, r: 150 * S, t: 0, max: 0.4, dome: true });
      this.shake = 1; this.flash = water ? 0.5 : 0.8;
    } else if (S > 0.4) this.shake = Math.max(this.shake, 0.3);
    if (land) this.marks.push({ x, y, r: (water ? 0 : 104) * S, rot: Math.random() * TAU, t: 0, max: big ? 60 : 25 });
    if (this.marks.length > 24) this.marks.shift();
    const q = Math.sqrt(S);
    if (!water || !big) {
      // 화구: 사방으로 터졌다가 공기 저항에 멈추며 부푼다
      for (let k = 0; k < n(26); k++) { const a = Math.random() * TAU, v = rnd(20, 165) * q; this.puff('smoke', x + rnd(-6, 6) * S, y - rnd(0, 14) * S, Math.cos(a) * v, Math.sin(a) * v * 0.62 - rnd(20, 70) * q, { fire: true, r: rnd(13, 25) * S, gr: rnd(17, 30) * S, max: rnd(1.1, 2.1) * q, drag: 3.1 }); }
      if (big) {
        // 버섯구름: 기둥이 올라가고 머리가 옆으로 말려 퍼진다
        for (let k = 0; k < n(24); k++) this.puff('smoke', x + rnd(-9, 9), y - rnd(0, 8), rnd(-7, 7) * q, -rnd(58, 128) * q, { fire: true, r: rnd(11, 18) * S, gr: rnd(5, 9) * S, max: rnd(2.6, 4.2), drag: 0.55, delay: rnd(0.02, 0.85) });
        for (let k = 0; k < n(30); k++) { const a = Math.random() * TAU; this.puff('smoke', x + Math.cos(a) * 12, y - 20 + Math.sin(a) * 6, Math.cos(a) * rnd(12, 62) * q, Math.sin(a) * 14 - rnd(104, 142) * q, { fire: true, r: rnd(19, 30) * S, gr: rnd(9, 15) * S, max: rnd(3.4, 5.4), drag: 0.82, delay: rnd(0.05, 0.3) }); }
        this.vents.push({ x, y, t: 0, max: 9, next: 0.8, k: S }); // 오래 남는 연기 기둥
      }
    }
    if (water) {
      // 물속 섬광 → 왕관처럼 벌어지는 물보라 → 굵은 물기둥 → 수면을 훑는 물안개
      if (big) for (let k = 0; k < n(20); k++) { const a = Math.random() * TAU, v = rnd(20, 120); this.puff('mist', x, y - 6, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 50, { fire: true, r: rnd(14, 24), gr: 34, max: rnd(0.55, 1), drag: 3 }); }
      for (let k = 0; k < n(44); k++) { const a = (k / n(44)) * TAU + rnd(-0.1, 0.1), v = rnd(62, 104) * q; this.puff('mist', x + Math.cos(a) * 16 * S, y + Math.sin(a) * 8 * S, Math.cos(a) * v, Math.sin(a) * v * 0.5 - rnd(110, 190) * q, { r: rnd(9, 15) * S, gr: rnd(14, 22) * S, max: rnd(1.2, 1.9), g: 235 * q, a: 0.85, floor: y + Math.sin(a) * 40 * S + 6 }); }
      for (let k = 0; k < n(76); k++) { const e = Math.sqrt(Math.random()); this.puff('mist', x + rnd(-20, 20) * S, y - rnd(0, 8), rnd(-1, 1) * (12 + 40 * (1 - e)) * q, -(45 + 215 * e * e) * q, { r: rnd(12, 21) * S * (1.4 - e * 0.7), gr: rnd(11, 18) * S, max: rnd(1.9, 3.1), g: 172 * q, delay: rnd(0, 0.3), a: 0.95, floor: y + rnd(0, 10) }); }
      for (let k = 0; k < n(34); k++) { const a = (k / n(34)) * TAU, v = rnd(110, 210) * q; this.puff('mist', x, y, Math.cos(a) * v, Math.sin(a) * v * 0.5 - 6, { r: rnd(9, 15) * S, gr: rnd(17, 27) * S, max: rnd(1.6, 2.9), drag: 2.3, a: 0.6, delay: rnd(0, 0.25) }); }
      for (let k = 0; k < 4; k++) this.rings.push({ x, y, r: (130 + k * 50) * S, t: -0.18 * k - 0.1, max: 2.6, w: 3.4 * S, c: '232,248,255', soft: true });
    }
    // 땅을 훑는 먼지 고리
    if (land && !water) for (let k = 0; k < n(34); k++) { const a = (k / n(34)) * TAU + rnd(-0.1, 0.1), v = rnd(130, 235) * q; this.puff('dust', x + Math.cos(a) * 10 * S, y + Math.sin(a) * 5 * S, Math.cos(a) * v, Math.sin(a) * v * 0.5 - rnd(0, 8), { r: rnd(7, 13) * S, gr: rnd(12, 21) * S, max: rnd(1.5, 3) * q, drag: 2.5, a: 0.75 }); }
    // 파편과 불티
    for (let k = 0; k < n(34); k++) { const a = rnd(Math.PI * 1.08, Math.PI * 1.92), v = rnd(90, 330) * q; this.sparks.push({ x, y: y - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 330 * q, t: 0, max: rnd(0.8, 1.8), w: rnd(1, 2.6) * q * (water ? 0.55 : 1), hot: !water, floor: y + rnd(-18, 46) * S, trail: big && !water && k % 3 === 0 }); }
    if (!water) for (let k = 0; k < n(44); k++) this.sparks.push({ x: x + rnd(-24, 24) * S, y: y - rnd(0, 34) * S, vx: rnd(-46, 46) * q, vy: -rnd(24, 116) * q, g: -6, t: -rnd(0, 0.9), max: rnd(1.4, 3.4) * q, w: rnd(0.7, 1.5), ember: true });
  }

  // 핵폭발: 섬광 → 부푸는 화구 → 충격파와 먼지 폭풍 → 천천히 솟는 거대한 버섯구름
  nuke(tx, ty, water = false) {
    const [x, y] = iso(tx, ty), n = (k) => this.count(k), sm = water ? 'ash' : 'smoke', dust = water ? 'mist' : 'dust';
    this.flash = 2.8; this.shake = 1.25; this.long = true;
    this.lights.push({ x, y, r: 1500, t: 0, max: 5.5 }, { x, y: y - 60, r: 820, t: 0, max: 0.9, hot: true });
    this.rings.push({ x, y, r: 1120, t: 0, max: 2.6, w: 34, c: water ? '226,244,255' : '255,236,204' }, { x, y, r: 1300, t: -0.35, max: 3.4, w: 12, c: '255,255,255' }, { x, y: y - 20, r: 560, t: 0, max: 0.9, dome: true });
    this.marks.push({ x, y, r: water ? 0 : 520, rot: Math.random() * TAU, t: 0, max: 120 });
    const ring = (k, f) => { const m = n(k); for (let i = 0; i < m; i++) f((i / m) * TAU + rnd(-0.08, 0.08)); };
    // 땅을 휩쓰는 먼지 폭풍 (가장 먼저 그려 구름 아래에 깔린다)
    ring(80, (a) => { const v = rnd(430, 760); this.puff(dust, x + Math.cos(a) * 40, y + Math.sin(a) * 20, Math.cos(a) * v, Math.sin(a) * v * 0.5 - rnd(0, 16), { r: rnd(28, 48), gr: rnd(24, 40), max: rnd(3, 5.4), drag: 1.15, a: 0.8 }); });
    ring(46, (a) => { const v = rnd(120, 330); this.puff(dust, x, y, Math.cos(a) * v, Math.sin(a) * v * 0.5 - 20, { r: rnd(36, 60), gr: rnd(20, 34), max: rnd(4, 7), drag: 1, a: 0.85, delay: rnd(0.1, 0.7) }); });
    for (let k = 0; k < n(54); k++) { const a = Math.random() * TAU, v = rnd(30, 330); this.puff(sm, x + rnd(-20, 20), y - rnd(0, 50), Math.cos(a) * v, Math.sin(a) * v * 0.6 - rnd(60, 180), { fire: true, r: rnd(44, 80), gr: rnd(36, 66), max: rnd(2, 3.6), drag: 2.3 }); }
    for (let k = 0; k < n(96); k++) { const e = Math.random(); this.puff(sm, x + rnd(-34, 34) * (1.5 - e), y - rnd(0, 20), rnd(-12, 12), -rnd(105, 275), { fire: true, r: rnd(30, 50), gr: rnd(8, 15), max: rnd(5, 8.5), drag: 0.42, delay: rnd(0.1, 3.4) }); } // 기둥
    ring(26, (a) => this.puff('white', x + Math.cos(a) * 60, y - 60 + Math.sin(a) * 26, Math.cos(a) * rnd(90, 130), Math.sin(a) * 40 - rnd(105, 125), { r: rnd(20, 32), gr: rnd(14, 22), max: rnd(2.6, 4), drag: 0.6, a: 0.7, delay: rnd(0.7, 1.1) })); // 허리에 맺히는 구름 고리
    for (let k = 0; k < n(120); k++) { const a = Math.random() * TAU, e = Math.sqrt(Math.random()); this.puff(sm, x + Math.cos(a) * 30, y - 50 + Math.sin(a) * 14, Math.cos(a) * e * 128, Math.sin(a) * e * 40 - rnd(225, 290) + e * 26, { fire: true, r: rnd(50, 86), gr: rnd(14, 24), max: rnd(6.5, 11), drag: 0.52, delay: rnd(0.1, 0.8) }); } // 갓
    for (let k = 0; k < n(70); k++) { const a = rnd(Math.PI * 1.05, Math.PI * 1.95), v = rnd(240, 820); this.sparks.push({ x, y: y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, t: 0, max: rnd(1.4, 3.2), w: rnd(2, 4.6), hot: !water, floor: y + rnd(-60, 170), trail: k % 2 === 0 }); }
    for (let k = 0; k < n(140); k++) this.sparks.push({ x: x + rnd(-260, 260), y: y - rnd(-60, 200), vx: rnd(-60, 60), vy: -rnd(24, 130), g: -6, t: -rnd(0.4, 3.5), max: rnd(2.4, 5), w: rnd(1.2, 2.8), ember: true });
    this.vents.push({ x, y, t: 0, max: 16, next: 3, k: 3 });
  }

  // 부대 사격: 짧은 예광탄
  tracer(a, b, heavy, rebel) {
    const [x0, y0] = iso(a.x + a.ax * 0.24, a.y + a.ay * 0.24, heavy ? 6 : 5), [x1, y1] = iso(b.x + rnd(-0.12, 0.12), b.y + rnd(-0.12, 0.12), 4);
    if (this.tracers.length < 60) this.tracers.push({ x0, y0, x1, y1, t: 0, max: heavy ? 0.16 : 0.12, heavy, rebel });
    if (heavy) { this.boom(b.x + rnd(-0.2, 0.2), b.y + rnd(-0.2, 0.2), 0.12, false, false); this.puff('white', x0, y0, rnd(-6, 6), -8, { r: 2.4, gr: 7, max: 0.8, a: 0.6 }); }
  }

  // ───────── 갱신 ─────────
  update(dt) {
    this.t += dt;
    if (!this.busy && !this.marks.length && !this.vents.length) { this.shake = this.flash = 0; return; }
    this.shake = Math.max(0, this.shake - dt * (this.long ? 0.42 : 1.5)); this.flash = Math.max(0, this.flash - dt * (this.flash > 1 ? 3.4 : this.long ? 1 : 3.4)); if (!this.shake) this.long = false;
    for (const m of this.missiles.slice()) {
      const was = m.t; m.t += dt;
      if (m.t < 0) continue;
      const [x, y, z] = this.at(m, m.t), [sx, sy] = iso(x, y, z);
      if (m.sx === null) { m.sx = sx; m.sy = sy; }
      // 지나온 길을 따라 일정한 간격으로 연기를 남긴다 (프레임 수와 무관하게 끊기지 않는다)
      const d = Math.hypot(sx - m.sx, sy - m.sy), k = Math.min(40, Math.ceil(d / 6));
      for (let i = 0; i < k; i++) { const u = (i + Math.random()) / k; this.puff('white', m.sx + (sx - m.sx) * u, m.sy + (sy - m.sy) * u, rnd(-4, 4), rnd(-3, 5), { r: rnd(3, 4.6), gr: rnd(4, 7), max: rnd(1.2, 2.2), a: 0.7, delay: 0.03 }); }
      if (d > 0.05) m.a = Math.atan2(sy - m.sy, sx - m.sx);
      m.sx = sx; m.sy = sy; m.z = z;
      if (was < m.T && m.t >= m.T) { this.missiles.splice(this.missiles.indexOf(m), 1); m.onHit(); }
    }
    for (const p of this.planes) {
      const was = p.t; p.t += dt;
      if (p.drop && was < p.T / 2 && p.t >= p.T / 2 && p.onHit() === true && p.rebel) { // 공중에서 격추
        const [x, y] = iso(p.x, p.y, 74); p.t = p.T;
        for (let k = 0; k < this.count(18); k++) { const a = Math.random() * TAU, v = rnd(20, 110); this.puff('smoke', x, y, Math.cos(a) * v, Math.sin(a) * v * 0.6, { fire: true, r: rnd(6, 12), gr: rnd(8, 14), max: rnd(0.8, 1.6), drag: 3 }); }
      }
    }
    this.planes = this.planes.filter((p) => p.t < p.T);
    const keep = (list) => { let n = 0; for (const p of list) { p.t += dt; if (p.t < p.max) list[n++] = p; } list.length = n; };
    keep(this.parts); keep(this.sparks); keep(this.rings); keep(this.lights); keep(this.marks); keep(this.tracers); keep(this.vents);
    for (const p of this.parts) {
      if (p.t < 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += (p.vx + Math.min(p.t, 3) * 3.5) * dt; p.y += p.vy * dt; p.r += p.gr * dt * (1 - 0.6 * p.t / p.max); p.rot += p.vr * dt;
      if (p.floor !== undefined && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy = 0; p.g = 0; }
    }
    for (const p of this.sparks) {
      if (p.t < 0) continue;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.ember) { p.vx += Math.sin(this.t * 6 + p.max * 30) * 40 * dt; continue; }
      if (p.trail && Math.random() < dt * 26) this.puff('ash', p.x, p.y, 0, -4, { r: 1.8, gr: 5, max: 0.9, a: 0.6 });
      if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.25; p.vx *= 0.4; }
    }
    for (const v of this.vents) {
      if (v.t < v.next) continue;
      v.next = v.t + 0.13 / this.rate;
      const u = v.t / v.max, K = v.k || 1;
      this.puff('smoke', v.x + rnd(-11, 11) * K, v.y - rnd(0, 6), rnd(-3, 5), -rnd(24, 42) * (1 - u * 0.4) * Math.sqrt(K), { fire: u < 0.35 && Math.random() < 0.6, r: rnd(7, 11) * (1 - u * 0.4) * K, gr: rnd(6, 10) * Math.sqrt(K), max: rnd(2.4, 4.2), a: 0.8 * (1 - u * 0.7) });
    }
  }

  // ───────── 그리기 ─────────
  // 지면: 그을린 자국과 착탄 예고 표시 (건물보다 먼저)
  drawGround(g, v) {
    const A = this.marks.length ? art() : null;
    for (const m of this.marks) {
      if (!m.r || m.x + m.r < v.x0 || m.x - m.r > v.x1 || m.y + m.r < v.y0 || m.y - m.r > v.y1) continue;
      g.save(); g.globalAlpha = Math.min(1, m.t * 5) * (1 - smooth(0.75, 1, m.t / m.max)) * 0.85;
      g.translate(m.x, m.y); g.scale(1, 0.5); g.rotate(m.rot); g.drawImage(A.scorch, -m.r, -m.r, m.r * 2, m.r * 2); g.restore();
    }
    for (const m of this.missiles) {
      if (m.area.square) this.square(g, m.x1 - 0.5, m.y1 - 0.5, m.area.burn, `rgba(255,150,30,${0.5 + 0.35 * Math.sin(this.t * 9)})`, 0.07);
      const u = clamp(m.t / m.T, 0, 1), [x, y] = iso(m.x1, m.y1), r = 26 + (1 - u) * 60, on = Math.sin(this.t * (8 + u * 22)) > -0.3;
      g.save(); g.translate(x, y); g.scale(1, 0.5);
      g.strokeStyle = `rgba(255,70,48,${on ? 0.95 : 0.4})`; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
      g.rotate(this.t * 1.6); g.lineWidth = 3.4; g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * TAU / 4; g.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); g.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2); } g.stroke();
      g.restore();
      if (u > 0.55) { // 떨어지는 탄두의 그림자
        const q = (u - 0.55) / 0.45; g.fillStyle = `rgba(0,0,0,${0.35 * q})`; g.beginPath(); g.ellipse(x, y, 16 - 9 * q, 8 - 4.5 * q, 0, 0, TAU); g.fill();
      }
    }
  }

  // 건물 위: 미사일·연기·불·충격파
  draw(g, v, Lt) {
    if (!this.busy) return;
    const A = art(), night = Lt.night, out = (p, r) => p.x + r < v.x0 || p.x - r > v.x1 || p.y + r < v.y0 || p.y - r > v.y1;
    const base = g.getTransform(), stamp = (img, x, y, r, rot) => { // 회전 스프라이트: save/restore 없이 변환만 바꾼다
      const c = Math.cos(rot) * r / 64, s = Math.sin(rot) * r / 64;
      g.setTransform(base.a * c, base.d * s, -base.a * s, base.d * c, base.a * x + base.e, base.d * y + base.f);
      g.drawImage(img, -64, -64);
    };
    g.save();
    // 땅과 주변을 비추는 빛
    g.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      if (out(l, l.r)) continue;
      const u = l.t / l.max; g.globalAlpha = (1 - u) * (1 - u) * (l.hot ? 1 : 0.5 + night * 0.35);
      const r = l.r * (l.hot ? 0.6 + u * 0.7 : 1);
      g.drawImage(l.hot ? A.flash : A.glow, l.x - r, l.y - r * (l.hot ? 1 : 0.55), r * 2, r * (l.hot ? 2 : 1.1));
    }
    g.globalCompositeOperation = 'source-over';
    for (const r of this.rings) {
      if (r.t < 0 || out(r, r.r)) continue;
      const u = r.t / r.max, e = 1 - (1 - u) ** (r.soft ? 1.6 : 2.6), R = Math.max(1, r.r * e), a = 1 - u;
      if (r.dome) { // 순간적으로 맺히는 응결 구름 돔
        g.globalAlpha = a * 0.5; const q = g.createRadialGradient(r.x, r.y, R * 0.6, r.x, r.y, R); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.88, 'rgba(255,255,255,0.7)'); q.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = q; g.beginPath(); g.ellipse(r.x, r.y, R, R * 0.8, 0, Math.PI, TAU); g.ellipse(r.x, r.y, R, R * 0.5, 0, 0, Math.PI); g.fill(); continue;
      }
      g.globalAlpha = a; g.strokeStyle = `rgba(${r.c},0.3)`; g.lineWidth = r.w * (1.6 + u); g.beginPath(); g.ellipse(r.x, r.y, R, R * 0.5, 0, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(${r.c},0.85)`; g.lineWidth = Math.max(0.8, r.w * 0.35 * a); g.beginPath(); g.ellipse(r.x, r.y, R, R * 0.5, 0, 0, TAU); g.stroke();
    }
    // 연기 → 그 위에 불의 결 → 가산 혼합으로 뜨거운 속
    const dim = 1 - night * 0.5;
    for (const p of this.parts) {
      if (p.t < 0 || out(p, p.r)) continue;
      const u = p.t / p.max, fade = 1 - smooth(0.45, 1, u);
      const a = p.a * fade * (p.fire ? smooth(0.1, 0.34, u) : Math.min(1, p.t * 9)) * (p.kind === 'smoke' ? 0.9 : dim);
      if (a > 0.01) { g.globalAlpha = a; stamp(A[p.kind][p.v], p.x, p.y, p.r, p.rot); }
      if (p.fire && u < 0.5) { g.globalAlpha = p.a * (1 - smooth(0.16, 0.5, u)); stamp(A.fire[p.v], p.x, p.y, p.r * 0.98, p.rot); }
    }
    g.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      if (!p.fire || p.t < 0 || out(p, p.r)) continue;
      const u = p.t / p.max;
      if (u > 0.3) continue;
      g.globalAlpha = (1 - u / 0.3) * 0.15; stamp(A.glow, p.x, p.y, p.r * 1.2, 0);
    }
    g.setTransform(base);
    g.lineCap = 'round';
    for (const p of this.sparks) {
      if (p.t < 0 || out(p, 20)) continue;
      const u = p.t / p.max;
      if (p.ember) { g.globalAlpha = (1 - u) * (0.65 + 0.35 * Math.sin(this.t * 24 + p.max * 40)); g.fillStyle = u < 0.5 ? '#ffc766' : '#ff7a2c'; g.beginPath(); g.arc(p.x, p.y, p.w * (1 - u * 0.5), 0, TAU); g.fill(); continue; }
      g.globalAlpha = 1 - u * u; g.lineWidth = p.w;
      g.strokeStyle = p.hot ? (u < 0.25 ? '#fff0b8' : u < 0.6 ? '#ffa23c' : '#a63a12') : 'rgba(214,240,255,0.9)';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); g.stroke();
    }
    for (const k of this.tracers) {
      const u = k.t / k.max, h = Math.min(1, u * 1.6), t0 = Math.max(0, h - 0.4);
      g.globalAlpha = 1 - u * 0.4; g.strokeStyle = k.rebel ? '#ff8a5c' : '#bfe8ff'; g.lineWidth = k.heavy ? 1.8 : 0.9;
      g.beginPath(); g.moveTo(k.x0 + (k.x1 - k.x0) * t0, k.y0 + (k.y1 - k.y0) * t0); g.lineTo(k.x0 + (k.x1 - k.x0) * h, k.y0 + (k.y1 - k.y0) * h); g.stroke();
      const r = k.heavy ? 9 : 4; g.globalAlpha = 1 - u; g.drawImage(A.glow, k.x0 - r, k.y0 - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (const m of this.missiles) if (m.sx !== null && m.t >= 0) this.drawMissile(g, m, A, Lt);
    this.drawPlanes(g, Lt, A);
    g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawMissile(g, m, A, Lt) {
    const lf = 0.45 + 0.55 * (Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765, c = (r, q, b) => `rgb(${r * lf | 0},${q * lf | 0},${b * lf | 0})`;
    g.save(); g.translate(m.sx, m.sy); g.scale(m.k, m.k);
    g.globalCompositeOperation = 'lighter';
    const f = 0.85 + 0.15 * Math.sin(this.t * 70), a = m.a ?? -Math.PI / 2;
    g.rotate(a);
    g.drawImage(A.glow, -52 * f, -17, 48 * f, 34); g.drawImage(A.flash, -28 * f, -7, 22 * f, 14);
    g.globalCompositeOperation = 'source-over';
    const q = g.createLinearGradient(0, -3.2, 0, 3.2);
    if (Math.cos(a) >= 0) { q.addColorStop(0, c(255, 255, 255)); q.addColorStop(0.45, c(214, 220, 226)); q.addColorStop(1, c(110, 118, 128)); } else { q.addColorStop(1, c(255, 255, 255)); q.addColorStop(0.55, c(214, 220, 226)); q.addColorStop(0, c(110, 118, 128)); }
    g.fillStyle = c(92, 100, 110); g.beginPath(); g.moveTo(-13, 0); g.lineTo(-17, -7); g.lineTo(-11, -6.4); g.lineTo(-5, -2.6); g.lineTo(-5, 2.6); g.lineTo(-11, 6.4); g.lineTo(-17, 7); g.closePath(); g.fill(); // 날개
    g.fillStyle = q; g.fillRect(-14, -3, 21, 6);
    const mark = m.nuke ? c(250, 196, 28) : c(206, 44, 38);
    g.fillStyle = mark; g.beginPath(); g.moveTo(7, -3); g.quadraticCurveTo(14, -2.4, 17, 0); g.quadraticCurveTo(14, 2.4, 7, 3); g.fill();
    g.fillStyle = mark; g.fillRect(-8, -3, 2.2, 6); g.fillStyle = c(40, 46, 54); g.fillRect(-15.5, -2.4, 2, 4.8); g.fillRect(3, -3, 0.8, 6);
    g.restore();
  }

  drawPlanes(g, Lt) {
    if (!this.planes.length) return;
    const lf = 0.4 + 0.6 * (Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765;
    for (const p of this.planes) {
      if (p.t < 0) continue;
      const u = p.t - p.T / 2, dir = p.rebel ? -1 : 1, x = p.x + u * 7.2 * dir, z = 74 + u * u * 5, [sx, sy] = iso(x, p.y);
      g.globalAlpha = 0.22; g.fillStyle = '#0b1420'; g.beginPath(); g.ellipse(sx, sy, 15, 6, 0.46, 0, TAU); g.fill();
      g.globalAlpha = clamp(Math.min(p.t, p.T - p.t) * 2.5, 0, 1);
      if (p.rebel) { g.strokeStyle = 'rgba(255,72,52,0.95)'; g.lineWidth = 2; g.beginPath(); g.ellipse(sx, sy - z, 24, 12, 0, 0, TAU); g.stroke(); }
      drawPlaneHD(g, { x, y: p.y, z, hx: dir, hy: 0, s: 1.35, type: 'vtol', model: 'harrier', pitch: u * 0.8, thrust: 1 }, lf, this.t, true);
      if (p.drop && u < 0 && u > -0.62) { // 떨어지는 폭탄
        const q = 1 + u / 0.62, [bx, by] = iso(p.x + u * 7.2 * dir * (1 - q * 0.3), p.y, 74 * (1 - q * q)); g.globalAlpha = 1; g.fillStyle = '#39433a'; g.beginPath(); g.ellipse(bx, by, 4.2, 1.7, 0.5 + q * 0.7, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  // 화면 전체가 하얘지는 섬광 (후처리 앞)
  drawFlash(g, v) {
    if (this.flash <= 0.01 || this.calm) return;
    g.globalAlpha = this.long ? Math.min(1, this.flash) * 0.96 : this.flash * 0.55; g.fillStyle = '#fff6e2'; g.fillRect(v.x0, v.y0, v.w, v.h); g.globalAlpha = 1;
  }
  // 흔들림: 카메라 대신 캔버스를 옮긴다 → 지면 캐시를 다시 그리지 않는다
  shakeCanvas(cv) {
    const s = this.calm ? 0 : this.shake;
    if (s > 0.01) { const k = Math.min(1, s * s) * 9; cv.style.transform = `translate(${(Math.sin(this.t * 71) * k).toFixed(1)}px,${(Math.cos(this.t * 57) * k * 0.7).toFixed(1)}px)`; this.shaken = true; }
    else if (this.shaken) { cv.style.transform = ''; this.shaken = false; }
  }
  get calm() { return this._rm ? this._rm.matches : (this._rm = matchMedia('(prefers-reduced-motion: reduce)')).matches; }

  // ───────── 반란군·진압군 ─────────
  unitsByTile(m) {
    this.crowd = !!m && m.units.length > 60;
    const at = new Map();
    if (m) for (const u of m.units) { const i = Math.floor(u.y) * W + Math.floor(u.x), a = at.get(i); if (a) a.push(u); else at.set(i, [u]); }
    return at;
  }
  drawUnit(g, u, Lt) {
    if (this.crowd) this.stamp(g, u, Lt); else this.paintUnit(g, u, Lt);
  }
  // 대부대: 모양이 같은 부대는 한 번 그려 둔 그림을 찍어 낸다 (종류·진영·방향 8개·걸음 2장·밝기)
  stamp(g, u, Lt) {
    const oct = (x, y) => (Math.round(Math.atan2(y, x) / (TAU / 8)) + 8) % 8;
    const hd = oct(u.hx, u.hy), aim = u.k === 'aa' ? 0 : oct(u.ax ?? u.hx, u.ay ?? u.hy), step = u.mv ? 1 + (((this.t * 3.5 + u.id) | 0) & 1) : 0;
    const lit = Math.round((Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765 * 6), key = `${u.s}${u.k}${hd}${aim}${step}${lit}`;
    const cache = this.stamps || (this.stamps = new Map());
    let cv = cache.get(key);
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = 144; cv.height = 126;
      const c = cv.getContext('2d'), [ox, oy] = iso(0, 0), t = this.t, v = lit / 6 * 255;
      c.scale(3, 3); c.translate(24 - ox, 30 - oy);
      this.t = step * 0.14;
      this.paintUnit(c, { x: 0, y: 0, s: u.s, k: u.k, id: 0, mv: step ? 1 : 0, hx: Math.cos(hd * TAU / 8), hy: Math.sin(hd * TAU / 8), ax: Math.cos(aim * TAU / 8), ay: Math.sin(aim * TAU / 8) }, { mul: [v, v, v] });
      this.t = t;
      cache.set(key, cv);
    }
    const [sx, sy] = iso(u.x, u.y);
    g.drawImage(cv, sx - 24, sy - 30, 48, 42);
  }
  paintUnit(g, u, Lt) {
    const lf = 0.35 + 0.65 * (Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765, reb = u.s === 0, [sx, sy] = iso(u.x, u.y), tint = reb ? '235,64,48' : '64,150,255';
    g.lineCap = 'round';
    g.fillStyle = `rgba(${tint},0.22)`; g.strokeStyle = `rgba(${tint},0.85)`; g.lineWidth = 1; g.beginPath(); g.ellipse(sx, sy, 12, 6, 0, 0, TAU); g.fill(); g.stroke();
    if (u.k === 'tank') {
      const K = kit(g, { x: u.x, y: u.y, z: 0, hx: u.hx, hy: u.hy }, 0.72, lf), c = reb ? [30, 26, 34] : [96, 18, 34], dark = [40, 6, 16];
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(sx + 2, sy + 1, 10, 4.6, 0, 0, TAU); g.fill();
      for (const r of [-0.115, 0.115]) K.prism([[-0.24, r - 0.035], [0.24, r - 0.035], [0.24, r + 0.035], [-0.24, r + 0.035]], 0, 3.4, dark, [40, 6, 26]);
      K.taper(K.quad(-0.24, 0.25, 0.115), 0.9, 1.6, 5.4, c, [c[0], c[1], c[2] + 10]);
      const T = kit(g, { x: u.x, y: u.y, z: 0, hx: u.ax ?? u.hx, hy: u.ay ?? u.hy }, 0.72, lf), rec = (u.fl || 0) * 0.05; // 포탑은 적을 본다
      T.line([0.08, 0, 8.2], [0.42 - rec, 0, 8.8], 1.7, T.col(c, -8));
      T.taper([[-0.15, -0.085], [0.07, -0.085], [0.12, 0], [0.07, 0.085], [-0.15, 0.085]], 0.82, 5.6, 10, c, [c[0], c[1], c[2] + 14]);
      const q = T.at(-0.1, 0, 10); g.strokeStyle = T.col([0, 0, 30]); g.lineWidth = 0.6; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0], q[1] - 9); g.stroke();
      g.fillStyle = `rgb(${tint})`; g.beginPath(); g.moveTo(q[0], q[1] - 9); g.lineTo(q[0] + 6, q[1] - 7.4 + Math.sin(this.t * 7 + u.id)); g.lineTo(q[0], q[1] - 5.4); g.fill();
    } else if (u.k === 'aa') { // 대공 진지: 받침과 하늘을 향한 쌍열포
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(sx, sy, 8, 4, 0, 0, TAU); g.fill();
      g.fillStyle = `rgb(${70 * lf | 0},${92 * lf | 0},${70 * lf | 0})`; g.beginPath(); g.ellipse(sx, sy - 2, 6, 3.2, 0, 0, TAU); g.fill(); g.fillRect(sx - 2.5, sy - 7, 5, 5);
      g.strokeStyle = '#1b1e22'; g.lineWidth = 1.4; g.beginPath(); for (const o of [-1.6, 1.6]) { g.moveTo(sx + o, sy - 6); g.lineTo(sx + o + 4, sy - 15); } g.stroke();
    } else for (let k = 0; k < (this.crowd ? 2 : 4); k++) { // 보병 분대: 네 명 (대부대면 둘)
      const f = (k & 1 ? 0.09 : -0.07), r = (k & 2 ? 0.085 : -0.085) + (k & 1 ? 0.02 : 0), [x, y] = iso(u.x + u.hx * f - u.hy * r, u.y + u.hy * f + u.hx * r);
      const st = u.mv ? Math.sin(this.t * 11 + k * 1.9) * 1.3 : 0, col = reb ? [92, 74, 52] : [66, 84, 52], c = (m) => `rgb(${col.map((n) => n * m * lf | 0)})`, [ax, ay] = iso(u.ax ?? u.hx, u.ay ?? u.hy), al = Math.hypot(ax, ay) || 1;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x, y, 2, 1, 0, 0, TAU); g.fill();
      g.strokeStyle = c(0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x - 0.7 + st, y); g.moveTo(x, y - 3); g.lineTo(x + 0.7 - st, y); g.stroke();
      g.strokeStyle = c(1.05); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 3.2); g.lineTo(x, y - 5.4); g.stroke();
      g.strokeStyle = '#1b1e22'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y - 4.6); g.lineTo(x + ax / al * 4, y - 4.6 + ay / al * 4); g.stroke();
      g.fillStyle = reb ? `rgb(${200 * lf | 0},${52 * lf | 0},${42 * lf | 0})` : c(1.35); g.beginPath(); g.arc(x, y - 7, 1.35, 0, TAU); g.fill();
    }
    g.lineCap = 'butt';
  }
  // 체력 막대와 점거 표시 (항상 보이게 마지막에)
  drawFront(g, m, Lt) {
    if (!m) return;
    const [x, y] = iso(m.goal.x, m.goal.y), pulse = 1 + Math.sin(this.t * 4) * 0.04, r = 92 * pulse;
    g.save(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,72,52,0.35)'; g.beginPath(); g.ellipse(x, y, r, r / 2, 0, 0, TAU); g.stroke();
    if (m.grip > 0.5) { g.strokeStyle = 'rgba(255,72,52,0.95)'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y, r, r / 2, 0, -Math.PI / 2, -Math.PI / 2 + TAU * m.grip / 100); g.stroke(); }
    // 고층 건물에 가려진 부대도 알아볼 수 있게 반투명으로 한 번 더 그린다
    if (this.crowd) { // 대부대: 다시 그리는 대신 점으로 표시해 프레임을 지킨다
      for (const s of [0, 1]) { g.fillStyle = s ? 'rgba(95,180,255,0.7)' : 'rgba(255,90,68,0.7)'; g.beginPath(); for (const u of m.units) if (u.s === s) { const [px, py] = iso(u.x, u.y); g.rect(px - 2, py - 5, 4, 4); } g.fill(); }
    } else { g.globalAlpha = 0.5; for (const u of m.units) this.drawUnit(g, u, Lt); g.globalAlpha = 1; }
    for (const u of m.units) {
      if (this.crowd && u.hp >= TYPES[u.k].hp) continue; // 다친 부대만 체력 막대
      const [ux, uy] = iso(u.x, u.y), full = TYPES[u.k].hp, h = u.k === 'tank' ? 24 : 14;
      g.fillStyle = 'rgba(8,12,18,0.75)'; g.fillRect(ux - 9, uy - h, 18, 3); g.fillStyle = u.s ? '#5fb4ff' : '#ff5a44'; g.fillRect(ux - 8.5, uy - h + 0.5, 17 * clamp(u.hp / full, 0, 1), 2);
    }
    g.restore();
  }

  // (2r+1)×(2r+1) 칸 정사각형
  square(g, x, y, r, line, fill) {
    g.save(); g.beginPath(); for (const [a, b] of [[-r, -r], [r + 1, -r], [r + 1, r + 1], [-r, r + 1]]) { const q = iso(x + a, y + b); g.lineTo(q[0], q[1]); } g.closePath();
    g.fillStyle = `rgba(255,120,40,${fill})`; g.fill(); g.strokeStyle = line; g.lineWidth = 3; g.setLineDash([12, 8]); g.lineDashOffset = -this.t * 22; g.stroke(); g.restore();
  }

  // 조준경: 피해 범위와 날아갈 길
  drawAim(g, s) {
    const [x, y] = iso(s.x + 0.5, s.y + 0.5), c = s.ok ? s.color || '255,86,58' : '150,156,164', ring = (r, w, a) => { g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, r * TW / Math.SQRT2, r * TH / Math.SQRT2, 0, 0, TAU); g.stroke(); };
    g.save();
    if (s.square) this.square(g, s.x, s.y, s.r, `rgba(${c},0.95)`, 0.12);
    else { g.fillStyle = `rgba(${c},0.13)`; g.beginPath(); g.ellipse(x, y, s.r * TW / Math.SQRT2, s.r * TH / Math.SQRT2, 0, 0, TAU); g.fill();
    g.setLineDash([9, 6]); g.lineDashOffset = -this.t * 22; ring(s.r, 2.2, 0.95); g.setLineDash([]); } ring(s.core, 1.6, 0.9);
    g.strokeStyle = `rgba(${c},0.95)`; g.lineWidth = 1.8; g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * 7, y + b * 4); g.lineTo(x + a * 27, y + b * 15); } g.stroke();
    g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill();
    if (s.base) {
      const m = { x0: s.base.x + s.base.w * 0.473, y0: s.base.y + s.base.h * 0.173, x1: s.x + 0.5, y1: s.y + 0.5, T: 1 };
      m.top = clamp(Math.hypot(m.x1 - m.x0, m.y1 - m.y0) * 13, 190, 620);
      g.setLineDash([5, 8]); g.lineDashOffset = -this.t * 40; g.lineWidth = 2; g.strokeStyle = `rgba(${s.ok ? '255,214,120' : c},0.8)`; g.beginPath();
      for (let k = 0; k <= 40; k++) { const q = iso(...this.at(m, k / 40)); if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }
      g.stroke();
    }
    g.restore();
  }
}
export const isWater = (w, x, y) => w.inb(x, y) && w.terrain[w.idx(x, y)] === TERRAIN.WATER;
