// 객체 레이어 캐시: 움직이지 않는 객체(나무·건물·철도교)를 화면 크기 캔버스 한 장에 깊이 순서대로 그려 두고 다시 쓴다.
//  still: 정지 객체를 합친 그림. 카메라가 옮겨가면 밀어 쓰고, 건물이 바뀌면 그 둘레만 다시 그린다
//  move : 움직이는 것(차·기차·배·풍차·분수·불꽃)만 매 프레임 그린다. 그보다 앞에 있는 정지 객체를 source-atop 으로 덧그려 가린다
// source-atop 은 이미 칠해진 곳에만 얹히므로, 반투명 가장자리까지 '모두 깊이 순서대로 그린 화면'과 같은 식이 된다:
//   원래   O + (1-Oa)·(C + (1-Ca)·X)          O=앞 건물, C=차, X=그 뒤
//   여기선 [Ca·O + (1-Oa)·C] + (1-Ca)·[O + (1-Oa)·X]  → 같은 값
// 빛을 더하는 가로등·흔들리는 나무·땅안개가 있는 화면은 이렇게 나눌 수 없어 렌더러가 원래 방식으로 그린다
import { W, H, TW, TH } from './config.js';

const HW = TW / 2, HH = TH / 2;
const TREE = 0, BLD = 1, DECK = 2;
const CW = 16, CH = 8; // 가림 판정 격자 한 칸(월드 단위)
const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; };
const ORD = 1024;       // 그리는 순서 = 대각선 × ORD + x

// 스프라이트에서 그림이 시작되는 높이(위쪽 빈 부분의 크기, 스프라이트 단위). 낮은 집은 캔버스 위쪽이 비어 있어 이 값을 쓰면
// 덧그릴 건물이 크게 준다. 기록된 상자 중 가장 높은 것에서 여유(안테나·지붕·나무)를 뺀 값.
// 모든 건물 그림의 실제 픽셀과 견줘 확인한 필요 여유는 구역 건물 11.6, 시설 30 이다
function emptyTop(sp) {
  let m = 0;
  for (const b of sp.boxes) if (b[4] > m) m = b[4];
  return (sp.top0 = m ? Math.max(0, sp.oy - m - (sp.key[0] === 'z' ? 20 : 44)) : 0);
}

export class ObjCache {
  constructor(R) {
    this.R = R;
    this.still = mk(); this.sctx = this.still.getContext('2d');
    this.move = mk(); this.mctx = this.move.getContext('2d');
    this.reset();
  }

  reset() {
    this.key = this.seen = null; // key: still 에 그려진 상태, seen: 지난 프레임의 상태
    this.n = 0;
    this.ord = []; this.kind = []; this.ref = []; this.sp = []; this.lit = []; this.slot = [];
    this.bx = []; this.by = []; this.bw = []; this.bh = []; // 그림 위치(월드)
    this.dyn = [];
    this.painted = new Map(); // 자리(칸·종류) → 그려 둔 그림 { sp, lit, x, y, w, h }
  }

  // 안 쓰는 품질·화면으로 넘어갈 때 GPU 메모리를 돌려준다
  release() { this.reset(); this.still.width = this.still.height = this.move.width = this.move.height = 1; }

  // 보이는 정지 객체를 깊이 순서대로 모은다 (범위와 거르는 조건은 렌더러의 객체 패스와 같다)
  collect(v) {
    const R = this.R, w = R.world, [d0, d1, e0, e1] = R.visRange(v, 260, 6), decks = R._decks;
    let n = 0;
    const put = (d, x, i, kind, ref, sp, bx, by, bw, bh) => {
      this.ord[n] = d * ORD + x; this.kind[n] = kind; this.ref[n] = ref; this.sp[n] = sp; this.lit[n] = 0; this.slot[n] = i * 3 + kind;
      this.bx[n] = bx; this.by[n] = by; this.bw[n] = bw; this.bh[n] = bh; n++;
    };
    for (let d = d0; d <= d1; d++) {
      const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
      for (let x = xa; x <= xb; x++) {
        const y = d - x, i = y * W + x, sx = (x - y) * HW, sy = d * HH;
        if (w.tree[i] && sx + HW >= v.x0 && sx - HW <= v.x1 && sy + TH >= v.y0 && sy - 40 <= v.y1) {
          const sp = R.treeOf(x, y);
          put(d, x, i, TREE, null, sp, sx - sp.ox, sy - sp.oy, sp.cw, sp.ch);
        }
        const b = w.bld[i] || w.ruinAt[i];
        if (b && x === b.x + b.w - 1 && y === b.y + b.h - 1) {
          const sp = R.spriteOf(b);
          put(d, x, i, BLD, b, sp, (b.x - b.y) * HW - sp.ox, (b.x + b.y) * HH - sp.oy, sp.cw, sp.ch);
        }
        if (decks.size && decks.has(i) && sx + HW >= v.x0 - 40 && sx - HW <= v.x1 + 40 && sy + TH >= v.y0 - 30 && sy - 30 <= v.y1) {
          put(d, x, i, DECK, R.railMask(x, y) || 3, null, sx - HW - 12, sy - 24, TW + 24, TH + 48);
        }
      }
    }
    if (n < this.n) for (const a of [this.ord, this.kind, this.ref, this.sp, this.lit, this.slot, this.bx, this.by, this.bw, this.bh]) a.length = n;
    this.n = n;
  }

  drawStill(g, k, alpha) {
    const R = this.R, Lt = this.lt, kind = this.kind[k];
    if (kind === DECK) { const s = (this.slot[k] / 3) | 0; R.drawDeck(g, s % W, (s / W) | 0, this.ref[k], Lt); return; }
    if (kind === BLD) { g.globalAlpha = alpha; R.drawSprite(g, this.sp[k], this.lit[k], this.bx[k], this.by[k], Lt, alpha); g.globalAlpha = 1; }
    else R.drawSprite(g, this.sp[k], 0, this.bx[k], this.by[k], Lt, 1, true);
  }

  // still 의 구역(픽셀)을 지우고 걸치는 객체를 순서대로 다시 그린다
  paint(r, alpha) {
    const R = this.R, g = this.sctx, zd = R.cam.z * R.dpr, ox = R.offX, oy = R.offY;
    const x0 = (r[0] - ox) / zd - 1, y0 = (r[1] - oy) / zd - 1, x1 = (r[2] - ox) / zd + 1, y1 = (r[3] - oy) / zd + 1;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (r[0] > 0 || r[1] > 0 || r[2] < this.still.width || r[3] < this.still.height) { g.beginPath(); g.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); g.clip(); }
    g.clearRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    g.setTransform(zd, 0, 0, zd, ox, oy);
    const { bx, by, bw, bh } = this;
    for (let k = 0, n = this.n; k < n; k++) if (bx[k] < x1 && bx[k] + bw[k] > x0 && by[k] < y1 && by[k] + bh[k] > y0) this.drawStill(g, k, alpha);
    g.restore();
  }

  // still 을 지금 화면에 맞춘다. 아직 쓸 수 없으면(확대·축소 중) false → 렌더러가 원래 방식으로 그린다
  update(v, Lt, alpha) {
    const R = this.R, w = R.world, cw = R.canvas.width, ch = R.canvas.height, ox = R.offX, oy = R.offY;
    const view = `${R.cam.z}|${R.dpr}|${cw}|${ch}|${R.qName}|${alpha}`;
    const steady = view === this.seen;
    this.seen = view;
    if (!steady) { this.key = null; return false; }
    // 밤 색은 255단계로 그려지므로 그 눈금이 바뀔 때만 다시 그린다
    const key = `${view}|${Lt.night > 0.004 ? Math.max(1, Math.round(Lt.night * 255)) : 0}|${R.snowA}|${R.snowGen}`;
    const dx = ox - this.ox, dy = oy - this.oy, moved = dx !== 0 || dy !== 0;
    let all = key !== this.key || (moved && (Math.abs(dx) > cw * 0.6 || Math.abs(dy) > ch * 0.6));
    if (all) { this.key = key; this.lt = { ...Lt }; }
    if (this.still.width !== cw || this.still.height !== ch) { this.still.width = cw; this.still.height = ch; all = true; }
    if (this.move.width !== cw || this.move.height !== ch) { this.move.width = cw; this.move.height = ch; }
    const fresh = all || moved || this.ver !== w.version;
    if (fresh) { this.collect(v); this.ver = w.version; }
    const rects = [];
    if (moved && !all) {
      // 밀어 쓰기: move 캔버스에 옮겨 그린 뒤 두 장의 역할을 맞바꾼다 (move 는 이 다음에 지우고 새로 그린다)
      const g = this.mctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'copy';
      g.drawImage(this.still, dx, dy);
      g.globalCompositeOperation = 'source-over';
      [this.still, this.move, this.sctx, this.mctx] = [this.move, this.still, this.mctx, this.sctx];
      if (dx) rects.push(dx > 0 ? [0, 0, dx, ch] : [cw + dx, 0, cw, ch]);
      if (dy) rects.push(dy > 0 ? [0, 0, cw, dy] : [0, ch + dy, cw, ch]);
    }
    this.ox = ox; this.oy = oy;
    // 그려 둔 그림과 지금 그림이 다른 자리만 찾는다
    const zd = R.cam.z * R.dpr, old = this.painted, night = this.lt.night > 0.004;
    const add = (x, y, ww, hh) => {
      const r = [Math.max(0, Math.floor(x * zd + ox) - 2), Math.max(0, Math.floor(y * zd + oy) - 2), Math.min(cw, Math.ceil((x + ww) * zd + ox) + 2), Math.min(ch, Math.ceil((y + hh) * zd + oy) + 2)];
      if (r[2] <= r[0] || r[3] <= r[1]) return;
      for (const q of rects) if (r[0] >= q[0] && r[1] >= q[1] && r[2] <= q[2] && r[3] <= q[3]) return;
      rects.push(r);
    };
    const now = fresh ? new Map() : old, { kind, ref, slot, bx, by, bw, bh } = this;
    for (let k = 0, n = this.n; k < n; k++) {
      const isB = kind[k] === BLD;
      if (isB) {
        const b = ref[k], sp = R.spriteOf(b);
        if (sp !== this.sp[k]) { this.sp[k] = sp; bx[k] = (b.x - b.y) * HW - sp.ox; by[k] = (b.x + b.y) * HH - sp.oy; bw[k] = sp.cw; bh[k] = sp.ch; }
        if (night) this.lit[k] = R.litLevel(b, Lt);
      } else if (!fresh) continue;
      const p = old.get(slot[k]), id = kind[k] === DECK ? ref[k] : this.sp[k];
      if (p && p.id === id && p.lit === this.lit[k] && p.x === bx[k]) { if (fresh) now.set(slot[k], p); continue; }
      if (!all) { if (p) add(p.x, p.y, p.w, p.h); add(bx[k], by[k], bw[k], bh[k]); }
      now.set(slot[k], { id, lit: this.lit[k], x: bx[k], y: by[k], w: bw[k], h: bh[k] });
    }
    if (fresh && !all) for (const [s, p] of old) if (!now.has(s)) add(p.x, p.y, p.w, p.h);
    this.painted = now;
    let area = 0;
    for (const r of rects) area += (r[2] - r[0]) * (r[3] - r[1]);
    if (all || rects.length > 40 || area > cw * ch * 0.7) this.paint([0, 0, cw, ch], alpha);
    else for (const r of rects) this.paint(r, alpha);
    return true;
  }

  // 움직이는 것 하나 등록. (x0,y0)-(x1,y1): 그림이 닿을 수 있는 범위(월드), 화면 밖이면 버린다
  add(tx, ty, x0, y0, x1, y1, draw, a) {
    const v = this.R.view;
    if (x1 < v.x0 || x0 > v.x1 || y1 < v.y0 || y0 > v.y1) return;
    this.dyn.push({ o: (tx + ty) * ORD + tx, x0, y0, x1, y1, draw, a });
  }

  // still 과 움직이는 것들을 g 에 얹는다
  compose(g, alpha) {
    const R = this.R, v = R.view, dyn = this.dyn, zd = R.cam.z * R.dpr;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.still, 0, 0);
    if (dyn.length) {
      dyn.sort((a, b) => a.o - b.o);
      // 격자 칸마다 그곳에 닿는 움직이는 것 중 가장 뒤에 있는 순서를 적어 둔다 → 그보다 앞의 정지 객체만 덧그리면 된다
      const gw = Math.ceil(v.w / CW) + 1, gh = Math.ceil(v.h / CH) + 1, size = gw * gh;
      if (!this.grid || this.grid.length < size) this.grid = new Int32Array(size);
      const grid = this.grid.fill(0x7fffffff, 0, size);
      const cx = (x) => { const c = Math.floor((x - v.x0) / CW); return c < 0 ? 0 : c >= gw ? gw - 1 : c; };
      const cy = (y) => { const c = Math.floor((y - v.y0) / CH); return c < 0 ? 0 : c >= gh ? gh - 1 : c; };
      let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
      for (const d of dyn) {
        if (d.x0 < X0) X0 = d.x0; if (d.y0 < Y0) Y0 = d.y0; if (d.x1 > X1) X1 = d.x1; if (d.y1 > Y1) Y1 = d.y1;
        const a = cx(d.x0), b = cx(d.x1), e = cy(d.y1);
        for (let r = cy(d.y0); r <= e; r++) for (let c = a; c <= b; c++) if (grid[r * gw + c] > d.o) grid[r * gw + c] = d.o;
      }
      const px0 = Math.max(0, Math.floor(X0 * zd + R.offX)), py0 = Math.max(0, Math.floor(Y0 * zd + R.offY));
      const pw = Math.min(this.move.width, Math.ceil(X1 * zd + R.offX)) - px0, ph = Math.min(this.move.height, Math.ceil(Y1 * zd + R.offY)) - py0;
      if (pw > 0 && ph > 0) {
        const m = this.mctx, { ord, bx, by, bw, bh, sp } = this;
        m.setTransform(1, 0, 0, 1, 0, 0);
        m.globalAlpha = 1; m.globalCompositeOperation = 'source-over';
        m.clearRect(0, 0, this.move.width, this.move.height);
        m.setTransform(zd, 0, 0, zd, R.offX, R.offY);
        let q = 0, atop = false;
        const run = (lim) => { // 순서가 lim 보다 뒤(값이 작은)인 움직이는 것을 그린다
          if (atop) { m.globalCompositeOperation = 'source-over'; atop = false; }
          while (q < dyn.length && dyn[q].o < lim) { const d = dyn[q++]; d.draw(m, d.a); }
        };
        for (let k = 0, n = this.n; k < n; k++) {
          const o = ord[k];
          if (o <= dyn[0].o) continue;
          const s = sp[k];
          let y0 = by[k];
          const y1 = y0 + bh[k];
          if (s) y0 += s.top0 === undefined ? emptyTop(s) : s.top0;
          const x0 = bx[k], x1 = x0 + bw[k];
          if (x0 > X1 || x1 < X0 || y0 > Y1 || y1 < Y0) continue;
          const a = cx(x0), b = cx(x1), e = cy(y1);
          let hit = false;
          for (let r = cy(y0); r <= e && !hit; r++) for (let c = a; c <= b; c++) if (grid[r * gw + c] < o) { hit = true; break; }
          if (!hit) continue;
          if (q < dyn.length && dyn[q].o < o) run(o);
          if (!atop) { m.globalCompositeOperation = 'source-atop'; atop = true; }
          this.drawStill(m, k, alpha);
        }
        run(Infinity);
        g.drawImage(this.move, px0, py0, pw, ph, px0, py0, pw, ph);
      }
      dyn.length = 0;
    }
    g.restore();
  }
}
