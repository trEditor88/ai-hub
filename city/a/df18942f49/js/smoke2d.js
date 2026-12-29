// 2D 화면의 연기·김·먼지·불티와 건물 화재. 폭발(strikes.js)과 같은 결의 스프라이트를 회전·확대해 찍는다.
// 뿜는 양은 화면 갱신 횟수가 아니라 흐른 시간으로 정한다 (60Hz 와 144Hz 에서 같은 모습). 뿜는 곳이 많으면 저절로 성기게 뿜는다.
import { TW, TH } from './config.js';
import { art } from './strikes.js';
import { flameFrames, fireSpots, topOf, FRAMES, FW, FH } from './fx_art.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
const rnd = (a, b) => a + Math.random() * (b - a);
const RATE = 3.6; // 굴뚝 하나가 1초에 내는 덩이 수

export class Smoke {
  constructor() { this.clear(); }
  clear() { this.burn = this.lit = 0; this.list = []; this.dt = 0; this.want = 0; this.ease = 1; this.t = 0; }

  // 프레임 시작: cap = 품질별 입자 상한
  update(dt, cap, wind = 1) {
    this.t += dt; this.dt = dt; this.cap = cap;
    // 지난 프레임에 뿜고 싶어 한 양이 상한을 넘으면 그 비율만큼 줄인다
    const need = this.want * RATE * 4.2; this.ease += ((need > cap * 0.75 ? cap * 0.75 / need : 1) - this.ease) * 0.1; this.want = 0; this.lit = this.burn; this.burn = 0;
    const L = this.list; let n = 0;
    for (const p of L) {
      p.t += dt;
      if (p.t >= p.max) continue;
      if (p.t > 0) {
        const u = p.t / p.max, w = p.wind * wind;
        p.vx += (w - p.vx) * Math.min(1, dt * 0.9); p.vy *= Math.exp(-dt * p.drag); p.vy += p.g * dt;
        p.x += (p.vx + Math.sin(this.t * 1.7 + p.ph) * 2.2 * u) * dt; p.y += p.vy * dt; p.r += p.gr * dt * (1 - u * 0.55); p.rot += p.vr * dt;
        if (p.floor !== undefined && p.y > p.floor) { p.y = p.floor; p.vy = 0; }
      }
      L[n++] = p;
    }
    L.length = n;
  }
  // first: 불난 집과 발전소·공장 굴뚝은 솎지 않는다
  chance(rate, first) { if (first) return Math.random() < this.dt * rate; this.want += rate / RATE; return Math.random() < this.dt * rate * this.ease; }

  add(k, x, y, o) {
    if (this.list.length >= this.cap * (o.must ? 1.3 : 1)) return;
    this.list.push({ k, x, y, vx: o.vx || 0, vy: o.vy || 0, t: -(o.delay || 0), max: o.max, r: o.r, gr: o.gr, drag: o.drag ?? 0.32, g: o.g || 0, a: o.a ?? 1, wind: o.wind ?? rnd(8, 13), rot: Math.random() * TAU, vr: rnd(-0.35, 0.35), v: (Math.random() * 3) | 0, ph: Math.random() * TAU, floor: o.floor, hold: o.hold || 0 });
  }
  // 굴뚝·배기·김
  puff(x, y, dark, big = 1) {
    this.add(dark ? 'smoke' : 'white', x + rnd(-1, 1), y, { vx: rnd(1, 4), vy: -rnd(17, 25), r: rnd(2.4, 3.6) * big, gr: rnd(4.4, 6.4) * (0.6 + big * 0.4), max: rnd(3.2, 5) * (big < 0.6 ? 0.45 : 1), a: dark ? 0.85 : 0.6, hold: dark ? 1 : 0, must: dark || big > 1 });
  }
  // 건물이 무너지거나 헐린 자리의 먼지
  dust(x, y, w, h, kind) {
    const fall = kind === 'fall', n = Math.round((fall ? 15 : 7) * Math.sqrt(w * h)), low = this.cap < 300 ? 0.4 : 1;
    for (let k = 0; k < n * low; k++) {
      const a = Math.random() * TAU, px = x + w * rnd(0.15, 0.85), py = y + h * rnd(0.15, 0.85), [sx, sy] = iso(px, py, rnd(0, fall ? 14 : 3)), v = rnd(6, fall ? 30 : 15);
      this.add('dust', sx, sy, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - rnd(4, fall ? 20 : 9), r: rnd(5, 9), gr: rnd(8, 14) * (fall ? 1 : 0.6), max: rnd(1.3, fall ? 3.4 : 1.9), drag: 1.5, wind: rnd(3, 7), a: 0.72, delay: rnd(0, fall ? 0.35 : 0.1), must: true });
    }
  }

  // 불타는 건물에서 솟는 검은 연기와 불티
  blaze(b, sp, lv) {
    this.burn++; const few = Math.min(1, 16 / Math.max(1, this.lit)); // 한꺼번에 많이 타면 집집마다 조금씩
    const S = this.spots(b, sp);
    if (this.chance((7 + 3 * Math.min(4, b.w * b.h)) * (0.4 + 0.6 * lv) * few, true)) {
      const s = S[(Math.random() * S.length) | 0], [x, y] = iso(b.x + s.x, b.y + s.y, s.z + (s.wall ? 10 : 13));
      this.add('smoke', x, y, { vx: rnd(2, 6), vy: -rnd(28, 42), r: rnd(7, 10.5) * (s.wall ? 0.7 : 1), gr: rnd(6.5, 10), max: rnd(3, 5), a: 0.95, hold: 1, must: true });
    }
    if (this.chance(6 * lv * few, true)) { const s = S[(Math.random() * S.length) | 0], [x, y] = iso(b.x + s.x, b.y + s.y, s.z + 6); this.add('ember', x + rnd(-6, 6), y, { vx: rnd(-8, 12), vy: -rnd(24, 52), r: rnd(0.5, 1.1), gr: 0, max: rnd(0.8, 1.9), drag: 0.4, must: true }); }
  }
  spots(b, sp) { const k = b.seed % 64, m = sp.fs || (sp.fs = {}); return m[k] || (m[k] = fireSpots(sp.boxes, b.w, b.h, k)); }
  static top(sp) { return sp.ztop === undefined ? (sp.ztop = topOf(sp.boxes)) : sp.ztop; }

  // 불꽃: 지붕과 벽의 여러 자리에서 일렁인다. lv = 불길의 세기(물을 맞으면 낮아진다)
  flames(g, b, sp, lv, alpha, night) {
    const F = flameFrames(), A = art(), S = this.spots(b, sp), t = this.t, op = g.globalCompositeOperation, z = Smoke.top(sp), size = Math.min(1.7, 0.85 + 0.12 * (b.w + b.h));
    const [cx, cy] = iso(b.x + b.w / 2, b.y + b.h / 2, z * 0.6), R = (34 + 12 * (b.w + b.h)) * (0.94 + 0.06 * Math.sin(t * 17 + b.seed)) * (0.5 + 0.5 * lv);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.2 + 0.4 * night) * lv; g.drawImage(A.glow, cx - R, cy - R * 0.8, R * 2, R * 1.6);
    g.globalCompositeOperation = op;
    for (let k = 0; k < S.length; k++) {
      const s = S[k], [x, y] = iso(b.x + s.x, b.y + s.y, s.z), f = F[Math.floor(t * 21 + k * 7.3 + b.seed) % FRAMES], q = s.s * size * (0.3 + 0.7 * lv) * (0.93 + 0.07 * Math.sin(t * 9 + k * 2)), w = FW * 0.76 * q, h = FH * 0.4 * q;
      g.globalAlpha = alpha * 0.96;
      if (k & 1) g.drawImage(f, x - w / 2, y - h * 0.94, w, h); else { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(f, -w / 2, y - h * 0.94, w, h); g.restore(); }
    }
    g.globalAlpha = alpha;
  }

  draw(g, v, Lt) {
    if (!this.list.length) return;
    const A = art(), M = g.getTransform(), n = Lt.night;
    for (const p of this.list) {
      if (p.t < 0 || p.x + p.r < v.x0 || p.x - p.r > v.x1 || p.y + p.r < v.y0 || p.y - p.r > v.y1) continue;
      const u = p.t / p.max;
      if (p.k === 'ember') { g.setTransform(M); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - u; g.fillStyle = u < 0.4 ? '#ffd27a' : '#ff7a2c'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; continue; }
      const a = p.a * Math.min(1, u * 9) * (p.hold ? 1 - Math.max(0, (u - 0.25) / 0.75) ** 1.5 : (1 - u) ** 1.25), c = Math.cos(p.rot) * p.r / 64, s = Math.sin(p.rot) * p.r / 64;
      if (a < 0.012) continue;
      g.setTransform(M.a * c, M.d * s, -M.a * s, M.d * c, M.a * p.x + M.e, M.d * p.y + M.f);
      // 밤에는 밤빛에 잠긴 어두운 판을 겹쳐 하얗게 뜨지 않게 한다
      if (n < 0.98) { g.globalAlpha = a * (1 - n); g.drawImage(A[p.k][p.v], -64, -64, 128, 128); }
      if (n > 0.02) { g.globalAlpha = a * n; g.drawImage(A.dim[p.k][p.v], -64, -64, 128, 128); }
    }
    g.setTransform(M); g.globalAlpha = 1;
  }
}
