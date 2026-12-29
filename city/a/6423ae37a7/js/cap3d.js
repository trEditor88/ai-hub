// 3D 보기용 '받아 적기' — 스프라이트 그리기 코드를 그림 대신 도형 목록으로 받는다.
//
// 이 게임의 건물 그림은 전부 P(x, y, z) 라는 투영 함수를 거쳐 그려진다 (x·y = 타일, z = 높이 px).
// 즉 그림 코드가 이미 3D 좌표를 알고 있다. 그래서 그림을 새로 그리지 않고도 진짜 3D 모델을 얻을 수 있다:
//   1) P 가 돌려준 화면 좌표마다 원래의 3D 좌표를 적어 둔다 (pts)
//   2) 캔버스 대신 '가짜 붓'(RecCtx)을 넘긴다. 가짜 붓은 moveTo/lineTo/fill/stroke 로 들어온 화면 좌표를
//      1)의 표에서 되찾아 3D 다각형·선으로 적는다
//   3) 상자·지붕·원통·창문·나무처럼 뒷면까지 알아야 하는 덩어리는 그리기 함수가 직접 CAP.box(…) 등으로 알려 준다
// 결과(prims)는 view3d.js 가 삼각형으로 바꿔 GPU 에 올린다. 2D 그림에는 아무 영향이 없다 (CAP.on 일 때만 동작).

const HW = 32, HH = 16;
export const ZS = 39.19; // 높이 px → 타일 단위 (2:1 아이소 투영에서 1타일 높이 ≈ 39.19px)
export const RS = 45.25; // 반지름 px → 타일 단위 (바닥면 위의 길이)

// ───────── 색 문자열 → [r,g,b,a] (0..1, sRGB) ─────────
const colorCache = new Map();
let probe = null;
function hslRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360; s = Math.max(0, Math.min(1, s / 100)); l = Math.max(0, Math.min(1, l / 100));
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
export const hsl3 = (c, dl = 0) => hslRgb(c[0], c[1], c[2] + dl);
export function parseColor(str) {
  if (typeof str !== 'string') return null;
  let c = colorCache.get(str);
  if (c !== undefined) return c;
  let m;
  if ((m = /^hsla?\(\s*([-\d.]+)\s*,\s*([-\d.]+)%\s*,\s*([-\d.]+)%\s*(?:,\s*([-\d.]+)\s*)?\)$/.exec(str))) c = [...hslRgb(+m[1], +m[2], +m[3]), m[4] === undefined ? 1 : +m[4]];
  else if ((m = /^rgba?\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*(?:,\s*([-\d.]+)\s*)?\)$/.exec(str))) c = [+m[1] / 255, +m[2] / 255, +m[3] / 255, m[4] === undefined ? 1 : +m[4]];
  else if ((m = /^#([0-9a-f]{3,8})$/i.exec(str))) {
    const h = m[1], n = h.length <= 4 ? [...h].map((d) => parseInt(d + d, 16)) : h.match(/../g).map((d) => parseInt(d, 16));
    c = [n[0] / 255, n[1] / 255, n[2] / 255, n.length > 3 ? n[3] / 255 : 1];
  } else { // 색 이름 등: 브라우저에게 물어본다
    probe = probe || document.createElement('canvas').getContext('2d');
    probe.fillStyle = '#000'; probe.fillStyle = str;
    const s = probe.fillStyle;
    c = s === str ? null : parseColor(s);
  }
  colorCache.set(str, c);
  return c;
}

// 그러데이션: 색 정지점의 평균을 대표색으로 쓴다
class Grad {
  constructor() { this.n = 0; this.c = [0, 0, 0, 0]; }
  addColorStop(_, s) { const c = parseColor(s); if (!c) return; this.n++; for (let k = 0; k < 4; k++) this.c[k] += c[k]; }
  get rgba() { return this.n ? this.c.map((v) => v / this.n) : null; }
}
const styleColor = (s) => (s instanceof Grad ? s.rgba : parseColor(s));

// ───────── 가짜 붓 ─────────
// 화면 좌표로 들어온 점을 3D 로 되찾는 순서:
//   ① P 가 돌려준 점이면 표에서 그대로 찾는다
//   ② 표에 없으면, 같은 세로줄 바로 아래에 있는 아는 점 위로 '세운' 점으로 본다 (기둥·깃대·굴뚝처럼 [x, y - 높이] 로 그린 것)
//   ③ 그래도 없으면 아는 점에 세운 '간판' 면(2D 화면과 나란한 세로 면) 위에 놓는다. 아는 점보다 아래에 있는 점은 바닥에 눕힌다
// 어느 쪽이든 원래 2D 각도에서 보면 그림과 똑같은 자리에 온다.
const noop = () => {};
const TAU = Math.PI * 2;
const lift = (a, s, x, y) => { const dx = x - s[0], dy = s[1] - y; return dy >= 0 ? [a[0] + dx / 64, a[1] - dx / 64, a[2] + dy] : [a[0] + (dx / 32 - dy / 16) / 2, a[1] + (-dy / 16 - dx / 32) / 2, a[2]]; };
const isFull = (e) => Math.abs(Math.abs(e.a1 - e.a0) - TAU) < 0.02, isHalf = (e) => Math.abs(Math.abs(e.a1 - e.a0) - Math.PI) < 0.02;
const onGround = (e) => e.rx > 0.7 && Math.abs(e.ry / e.rx - 0.5) < 0.09 && Math.abs(e.rot) < 0.01; // 2:1 타원 = 바닥에 누운 원
function makeCtx(cap) {
  let st = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over', xf: false, clip: null };
  const stack = [];
  let subs = [], cur = null, ells = [];
  const exact = (x, y) => cap.pts.get(x + ',' + y);
  const one = (x, y) => exact(x, y) || (st.clip ? undefined : cap.above(x, y));
  const res = (s, loose) => {
    const out = s.map(([x, y]) => exact(x, y));
    if (out.every(Boolean) || st.clip) return out;
    const known = out.slice();
    for (let i = 0; i < s.length; i++) if (!out[i]) { // ② 같은 도형 안 → 전체
      let b = -1, bd = 400;
      for (let k = 0; k < s.length; k++) if (known[k] && s[k][0] === s[i][0] && s[k][1] > s[i][1] && s[k][1] - s[i][1] < bd) { b = k; bd = s[k][1] - s[i][1]; }
      out[i] = b >= 0 ? [known[b][0], known[b][1], known[b][2] + bd] : cap.above(s[i][0], s[i][1]);
    }
    if (out.every(Boolean)) return out;
    let k = out.findIndex(Boolean), a, as; // ③
    if (k >= 0) { a = out[k]; as = s[k]; } else { const f = loose && cap.anchor(s); if (!f) return out; as = f[0]; a = f[1]; }
    return out.map((q, i) => q || lift(a, as, s[i][0], s[i][1]));
  };
  // 타원 위의 점들 (바닥 원이면 바닥에 눕히고, 아니면 세운 면 위에)
  const ellPts = (e, c, n) => { const out = [], co = Math.cos(e.rot), si = Math.sin(e.rot), g = onGround(e);
    for (let k = 0; k < n; k++) { const t = (k / n) * TAU, u = Math.cos(t) * e.rx, v = Math.sin(t) * e.ry, dx = u * co - v * si, dy = u * si + v * co;
      out.push(g ? [c[0] + (dx / 32 + dy / 16) / 2, c[1] + (dy / 16 - dx / 32) / 2, c[2]] : [c[0] + dx / 64, c[1] - dx / 64, c[2] - dy]); }
    return out; };
  const live = () => !st.xf && st.globalCompositeOperation === 'source-over';
  const T = {
    canvas: { width: 1, height: 1 },
    save() { stack.push({ ...st }); },
    restore() { if (stack.length) st = stack.pop(); },
    beginPath() { subs = []; cur = null; ells = []; },
    moveTo(x, y) { cur = { s: [[x, y]], closed: false }; subs.push(cur); },
    lineTo(x, y) { if (!cur) T.moveTo(x, y); else cur.s.push([x, y]); },
    closePath() { if (cur) cur.closed = true; cur = null; },
    rect(x, y, w, h) { subs.push({ s: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }); cur = null; },
    roundRect(x, y, w, h) { T.rect(x, y, w, h); },
    quadraticCurveTo(cx, cy, x, y) { if (!cur) return T.moveTo(x, y); const [x0, y0] = cur.s[cur.s.length - 1]; for (let k = 1; k <= 4; k++) { const t = k / 4, u = 1 - t; cur.s.push([u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y]); } },
    bezierCurveTo(ax, ay, bx, by, x, y) { if (!cur) return T.moveTo(x, y); const [x0, y0] = cur.s[cur.s.length - 1]; for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; cur.s.push([a * x0 + b * ax + c * bx + d * x, a * y0 + b * ay + c * by + d * y]); } },
    ellipse(cx, cy, rx, ry, rot = 0, a0 = 0, a1 = TAU, ccw = false) { ells.push({ cx, cy, rx: Math.abs(rx), ry: Math.abs(ry), rot, a0, a1, ccw }); if (cur) cur.bad = true; },
    arc(cx, cy, r, a0, a1, ccw) { T.ellipse(cx, cy, r, r, 0, a0, a1, ccw); },
    arcTo() { if (cur) cur.bad = true; },
    // 좌표계를 바꾼 동안의 그림은 화면 좌표가 P 와 맞지 않는다 → 버린다
    translate() { st.xf = true; }, scale() { st.xf = true; }, rotate() { st.xf = true; }, transform() { st.xf = true; }, setTransform() { st.xf = true; },
    // 오려 내기: 바닥 원으로 오려 낸 뒤 칠하는 것(경기장 잔디 등)만 원판으로 받는다. 그 밖의 오려 내기 안에서는 표에 있는 점만 믿는다
    clip() { const e = ells.length === 1 && !subs.length && isFull(ells[0]) && onGround(ells[0]) ? ells[0] : null, p = e && one(e.cx, e.cy); st.clip = p ? { p, rx: e.rx, used: false } : 1; },
    fillRect(x, y, w, h) {
      if (!live()) return;
      const c = styleColor(st.fillStyle);
      if (!c || c[3] * st.globalAlpha < 0.5) return;
      if (st.clip) { if (st.clip !== 1 && !st.clip.used) { st.clip.used = true; cap.disc(st.clip.p, st.clip.rx, c, 0); } return; }
      if (Math.abs(w) < 1.6 || Math.abs(h) < 1.6) return;
      const p = res([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
      if (p.every(Boolean)) cap.poly(p, c);
    },
    fill(arg) {
      if (!live()) return;
      const c = styleColor(st.fillStyle);
      if (!c || c[3] * st.globalAlpha < 0.5) return;
      if (ells.length) { // 곡선이 든 경로: 원판 · 고리 · 원통 벽 · 공으로 알아볼 수 있는 것만
        const eo = arg === 'evenodd';
        if (arg && !eo) return;
        if (ells.every(isFull)) {
          if (eo) { if (ells.length === 2 && onGround(ells[0])) { const q = one(ells[0].cx, ells[0].cy); if (q) cap.disc(q, ells[0].rx, c, ells[1].rx); } return; }
          for (const e of ells) {
            const q = one(e.cx, e.cy);
            if (!q) continue;
            if (onGround(e)) cap.disc(q, e.rx, c, 0);
            else if (st.clip) continue;
            else if (e.rx < 9 && e.ry < 9) cap.ball(q, e.rx, e.ry, c);
            else cap.poly(ellPts(e, q, 16), c);
          }
        } else if (ells.length === 2 && isHalf(ells[0]) && isHalf(ells[1]) && Math.abs(ells[0].cx - ells[1].cx) < 0.01 && Math.abs(ells[0].rx - ells[1].rx) < 0.01 && onGround(ells[0])) {
          const lo = ells[0].cy >= ells[1].cy ? ells[0] : ells[1], h = Math.abs(ells[0].cy - ells[1].cy), q = one(lo.cx, lo.cy);
          if (q && h > 0.3) cap.tube(q, lo.rx, h, c);
        }
        return;
      }
      if (arg) return;
      for (const s of subs) { if (s.bad || s.s.length < 3) continue; const p = res(s.s, true); if (p.every(Boolean)) cap.poly(p, c); }
    },
    stroke(arg) {
      if (arg || !live() || st.lineWidth < 0.6) return;
      const c = styleColor(st.strokeStyle);
      if (!c || c[3] * st.globalAlpha < 0.45) return;
      for (const e of ells) { // 원 테두리 (관람차 바퀴, 난간 고리 …)
        if (!isFull(e) || e.rx < 4 || st.clip) continue;
        const q = one(e.cx, e.cy);
        if (!q) continue;
        const p = ellPts(e, q, e.rx > 20 ? 20 : 12);
        for (let k = 0; k < p.length; k++) cap.line(p[k], p[(k + 1) % p.length], st.lineWidth, c);
      }
      for (const s of subs) {
        if (s.bad) continue;
        const n = s.s.length, p = res(s.s, false);
        for (let k = 0; k + 1 < n + (s.closed ? 1 : 0); k++) { const a = p[k], b = p[(k + 1) % n]; if (a && b) cap.line(a, b, st.lineWidth, c); }
      }
    },
    createLinearGradient: () => new Grad(), createRadialGradient: () => new Grad(), createConicGradient: () => new Grad(),
    createPattern: () => ({ setTransform: noop }),
    measureText: (t) => ({ width: String(t).length * 5 }),
    getLineDash: () => [],
    getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
    getTransform: () => new DOMMatrix(),
  };
  return new Proxy(T, {
    get(t, k) { return k in t ? t[k] : k in st ? st[k] : noop; },
    set(_, k, v) { st[k] = v; return true; },
  });
}

// ───────── 받아 적는 곳 ─────────
export const CAP = {
  on: false, pts: null, prims: null, block: null, order: 0, byX: null, list: null, discs: null,

  // 그리기 함수 하나를 받아 적는다. draw(g, P) 는 스프라이트 코드가 넘기는 것과 같은 꼴
  run(draw) {
    this.pts = new Map(); this.prims = []; this.block = null; this.order = 0; this.byX = new Map(); this.list = []; this.discs = [];
    const pts = this.pts, byX = this.byX, list = this.list;
    const P = (px, py, z = 0) => {
      const a = [(px - py) * HW, (px + py) * HH - z], key = a[0] + ',' + a[1];
      if (!pts.has(key)) { const p = [px, py, z]; pts.set(key, p); list.push([a[0], a[1], p]); const col = byX.get(a[0]); if (col) col.push([a[1], p]); else byX.set(a[0], [[a[1], p]]); }
      return a;
    };
    const extra = draw(makeCtx(this), P) || {};
    this.closeBlock();
    const prims = this.prims;
    this.pts = this.prims = this.byX = this.list = this.discs = null;
    return { ...extra, prims, emit: extra.emit || [] };
  },
  // 같은 세로줄에서 바로 아래에 있는 아는 점 위로 세운다
  above(x, y) {
    const col = this.byX.get(x);
    if (!col) return undefined;
    let b = null, bd = 260;
    for (const [sy, p] of col) if (sy > y && sy - y < bd) { bd = sy - y; b = p; }
    return b ? [b[0], b[1], b[2] + bd] : undefined;
  },
  // 아는 점이 하나도 없는 작은 도형: 바로 아래 가까이에 있는 아는 점을 받침으로 삼는다
  anchor(s) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of s) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 - x0 > 40 || y1 - y0 > 60) return null;
    const mx = (x0 + x1) / 2;
    let best = null, bd = 70;
    for (const q of this.list) { if (q[0] < x0 - 3 || q[0] > x1 + 3 || q[1] < y1 - 1.5) continue; const d = q[1] - y1 + 0.6 * Math.abs(q[0] - mx); if (d < bd) { bd = d; best = q; } }
    return best ? [[best[0], best[1]], best[2]] : null;
  },
  // 바닥과 나란한 원판. 같은 중심에 더 낮고 더 작은 원판이 뒤따라 그려지면(경기장 관중석 단) 위 원판은 고리가 된다
  disc(p, r, c, ri = 0) {
    for (const d of this.discs) if (Math.abs(d.p[0] - p[0]) < 0.02 && Math.abs(d.p[1] - p[1]) < 0.02 && d.p[2] > p[2] + 0.4 && d.r > r && r > d.ri) { d.ri = r; d.drop = d.p[2] - p[2]; }
    const pr = { t: 'disc', p, r, ri, drop: 0, c: [c[0], c[1], c[2]], o: this.order++ };
    this.prims.push(pr); this.discs.push(pr);
  },
  tube(p, r, h, c) { this.prims.push({ t: 'cyl', px: p[0], py: p[1], z0: p[2], r: r + 0.02 * Math.min(this.order++, 30), h, c: [c[0], c[1], c[2]], open: 1 }); },
  ball(p, rx, ry, c) { this.prims.push({ t: 'ball', p, rx, ry, c: [c[0], c[1], c[2]] }); },
  // 화면 좌표 사각형(창문 등)을 3D 로 되찾는다
  find(q) { const out = q.map((p) => this.pts.get(p[0] + ',' + p[1])); return out.every(Boolean) ? out : null; },

  box(x0, y0, x1, y1, z0, h, c, topL = 10) { this.prims.push({ t: 'box', x0, y0, x1, y1, z0, h, c: hsl3(c), ct: hsl3(c, topL) }); this.order++; },
  roof(x0, y0, x1, y1, z, rh, c, alongX) { this.prims.push({ t: 'roof', x0, y0, x1, y1, z, rh, c: hsl3(c, 2), alongX }); },
  cyl(px, py, z0, r, h, c) { this.prims.push({ t: 'cyl', px, py, z0, r, h, c: hsl3(c) }); },
  wins(x0, y0, x1, y1, z0, h, cols, rows, cL, wFrac, hFrac) {
    if (cols < 1 || rows < 1 || h <= 0) return;
    this.prims.push({ t: 'wins', x0, y0, x1, y1, z0, h, cols, rows, c: (parseColor(cL) || [0.16, 0.2, 0.27]).slice(0, 3), wFrac, hFrac });
  },
  tree(px, py, s, kind, c, z = 0) { this.prims.push({ t: 'tree', px, py, z, s, kind, c: hsl3(c) }); },
  dome(cx, cy, z, a, b, c) { this.prims.push({ t: 'dome', cx, cy, z, a, b, c: hsl3(c) }); },
  lathe(cx, cy, prof, c) { this.prims.push({ t: 'lathe', cx, cy, prof, c: hsl3(c) }); },
  spin(x, y, z, r) { this.prims.push({ t: 'spin', x, y, z, r }); }, // 풍력 날개 (돌아간다)
  // 바닥면(잔디·포장·물): p = 3D 점 목록
  flat(p, color) { const c = parseColor(color); if (c && c[3] >= 0.5) this.poly(p, c); },
  poly(p, c) {
    const pr = { t: 'poly', p, c: [c[0], c[1], c[2]], o: this.order++ };
    this.prims.push(pr);
    if (this.block) this.block.items.push(pr);
  },
  line(a, b, w, c) { this.prims.push({ t: 'line', a, b, w, c: [c[0], c[1], c[2]] }); },
  lamp(q) { const p = this.find(q); if (!p) return; const pr = { t: 'lamp', p, o: this.order }; this.prims.push(pr); if (this.block) this.block.items.push(pr); },

  // 앞쪽 두 벽만 그리는 덩어리(기업 건물의 유리벽·외벽): 뒤쪽 두 벽은 앞 벽에 그려진 것을 거울처럼 옮겨 만든다
  back(x0, y0, x1, y1, z, h) { this.closeBlock(); this.block = { x0, y0, x1, y1, z, h, items: [] }; this.order = 0; },
  closeBlock() {
    const B = this.block;
    if (!B) return;
    this.block = null;
    const e = 1e-6, on = (v, w) => Math.abs(v - w) < e;
    for (const it of B.items) {
      if (it.p.some((q) => q[2] < B.z - e || q[2] > B.z + B.h + e)) continue;
      if (it.p.every((q) => on(q[1], B.y1))) this.prims.push({ ...it, p: it.p.map(([x, , z]) => [B.x0 + B.x1 - x, B.y0, z]), back: 1 });
      else if (it.p.every((q) => on(q[0], B.x1))) this.prims.push({ ...it, p: it.p.map(([, y, z]) => [B.x0, B.y0 + B.y1 - y, z]), back: 1 });
    }
  },
};
