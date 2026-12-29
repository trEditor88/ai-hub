// 재질 지도(울트라): 화면의 어느 픽셀이 '건물·나무'인지, 어디가 윤곽인지를 셰이더에 알려 주는 반 해상도 그림
//  r=왼쪽 윤곽 g=오른쪽 윤곽 b=잎(빛이 비쳐 보이는 재질) a=높이가 있는 물체가 덮은 정도
// 그림마다 재질판을 한 번만 만들어 두고, 화면보다 넓게 그려 카메라가 그 안에서 움직이는 동안은 다시 그리지 않는다
import { W, H, TW, TH } from './config.js';

const HW = TW / 2, HH = TH / 2;
const EDGE = 1.3;     // 윤곽 두께(월드 단위)
const MARGIN = 0.22;  // 화면 밖으로 더 그려 두는 비율(한쪽)
const BAKE = 24;      // 한 번에 새로 만드는 재질판 수 (첫 화면에서 끊기지 않게 나눠 만든다)
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let tmp = null;

function bake(sp, tree, bw, bh) {
  const w = Math.max(1, Math.ceil(sp.cw)), h = Math.max(1, Math.ceil(sp.ch)), out = mk(w, h), g = out.getContext('2d');
  tmp ||= mk(1, 1);
  if (tmp.width < w || tmp.height < h) { tmp.width = Math.max(tmp.width, w); tmp.height = Math.max(tmp.height, h); }
  const t = tmp.getContext('2d');
  // 높이가 있는 부분만 남긴다: 대지 바닥(잔디·주차장)은 지면으로 친다
  const tall = new Path2D();
  if (!tree) {
    const P = (x, y, z) => [(x - y) * HW + sp.ox, (x + y) * HH - z + sp.oy];
    for (const [x0, y0, x1, y1, z] of sp.boxes) {
      if (z <= 6) continue;
      const q = [P(x0, y1, 0), P(x1, y1, 0), P(x1, y0, 0), P(x1, y0, z + 14), P(x0, y0, z + 14), P(x0, y1, z + 14)];
      tall.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 6; k++) tall.lineTo(q[k][0], q[k][1]);
      tall.closePath();
    }
  }
  const only = (c) => { if (tree) return; c.globalCompositeOperation = 'destination-in'; c.fillStyle = '#000'; c.fill(tall); };
  g.drawImage(sp.canvas, 0, 0, sp.cw, sp.ch);
  only(g);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = tree ? '#00f' : '#000'; g.fillRect(0, 0, w, h);
  for (const [dx, col] of [[EDGE, '#f00'], [-EDGE, '#0f0']]) {
    t.globalCompositeOperation = 'copy'; t.drawImage(sp.canvas, 0, 0, sp.cw, sp.ch);
    t.globalCompositeOperation = 'destination-out'; t.drawImage(sp.canvas, dx, EDGE * 0.6, sp.cw, sp.ch);
    if (!tree) { // 대지 테두리는 건물 윤곽이 아니다
      t.lineWidth = 3; t.strokeStyle = '#000'; t.beginPath();
      t.moveTo(sp.ox, sp.oy); t.lineTo(sp.ox + bw * HW, sp.oy + bw * HH); t.lineTo(sp.ox + (bw - bh) * HW, sp.oy + (bw + bh) * HH); t.lineTo(sp.ox - bh * HW, sp.oy + bh * HH); t.closePath(); t.stroke();
      only(t);
    }
    t.globalCompositeOperation = 'source-in'; t.fillStyle = col; t.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter'; g.drawImage(tmp, 0, 0, w, h, 0, 0, w, h);
  }
  return out;
}

export class MatMap {
  constructor(R) { this.R = R; this.cv = mk(1, 1); this.g = this.cv.getContext('2d'); this.ver = 0; this.key = null; this.box = null; }
  release() { this.cv.width = this.cv.height = 1; this.key = this.box = null; }

  // 지금 화면을 덮는 재질 지도를 준비한다. 멀리 축소하면 윤곽이 한 픽셀보다 얇아 쓰지 않는다
  update(v) {
    const R = this.R, w = R.world, z = R.cam.z, s = R.dpr * z / 2;
    if (z < 0.5) return null;
    const key = `${z},${R.dpr},${R.canvas.width},${R.canvas.height},${w.structVersion},${w.buildings.length},${Math.floor(R.time / 2)}`, b = this.box;
    if (!this.part && this.key === key && this.world === w && b && v.x0 >= b.x0 && v.y0 >= b.y0 && v.x1 <= b.x1 && v.y1 <= b.y1) return this;
    this.key = key; this.world = w; this.part = false; this.ver++;
    const V = this.box = { x0: v.x0 - v.w * MARGIN, x1: v.x1 + v.w * MARGIN, y0: v.y0 - v.h * MARGIN, y1: v.y1 + v.h * MARGIN };
    V.w = V.x1 - V.x0; V.h = V.y1 - V.y0;
    const cw = Math.ceil(V.w * s), ch = Math.ceil(V.h * s), g = this.g;
    if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
    g.setTransform(cw / V.w, 0, 0, ch / V.h, -V.x0 * cw / V.w, -V.y0 * ch / V.h);
    let left = BAKE;
    const put = (sp, tree, bw, bh, x, y) => {
      if (x > V.x1 || x + sp.cw < V.x0 || y > V.y1 || y + sp.ch < V.y0) return;
      if (!sp.mat) { if (left-- <= 0) { this.part = true; return; } sp.mat = bake(sp, tree, bw, bh); }
      g.drawImage(sp.mat, x, y, sp.cw, sp.ch);
    };
    const [d0, d1, e0, e1] = R.visRange(V, 260, 6);
    for (let d = d0; d <= d1; d++) {
      const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
      for (let x = xa; x <= xb; x++) {
        const y = d - x, i = y * W + x, sx = (x - y) * HW, sy = d * HH;
        if (w.tree[i]) { const sp = R.treeOf(x, y); put(sp, true, 1, 1, sx - sp.ox, sy - sp.oy); }
        const b = w.bld[i] || w.ruinAt[i];
        if (b && x === b.x + b.w - 1 && y === b.y + b.h - 1) { const sp = R.spriteOf(b); put(sp, false, b.w, b.h, (b.x - b.y) * HW - sp.ox, (b.x + b.y) * HH - sp.oy); }
      }
    }
    return this;
  }
}
