// 아이소메트릭 렌더러: 지면 캐시 + 깊이 정렬 객체 + 차량/파티클 + 오버레이 + 미니맵
// 그래픽 품질(gfx.js)에 따라 질감·그림자·물 반사·낮밤·구름·후처리(블룸/심도/색보정)를 켠다
import { W, H, TW, TH, TERRAIN, ROAD, ROAD_TYPES, ZONE_COLORS, BUILDINGS, isHW } from './config.js';
import { DIRS } from './world.js';
import { blades } from './sprites_facility.js';
import { treeSprite, treeSpots, zoneSprite, buildingSprite, nightSprite, setSpriteQuality, NIGHT_TINT, hsl } from './sprites.js';
import { QUALITY, ULTRA_DEFAULT, textures, fogStrip } from './gfx.js';
import { FxGL } from './fxgl.js';
import { MatMap } from './matmap.js';
import { snowSprite, snowNight } from './snow.js';
import { Weather } from './weather.js';
import { Movers } from './movers.js';
import { loadOf } from './disaster.js';
import { Strikes } from './strikes.js';
import { Trains, drawTrack, drawRailDeck, isBridge } from './trains.js';
import { roadSurface, crossMask, crossings } from './roads_ultra.js';
import { ObjCache } from './objcache.js';
import { TYPES, pickVehicle, drawVehicle } from './vehicles.js';
import { Emergency } from './emergency.js';

const HW = TW / 2, HH = TH / 2;
export const iso = (px, py, z = 0) => [(px - py) * HW, (px + py) * HH - z];
// 지면 캐시는 CS×CS 타일 청크로 나눠, 보이는 청크만 확대 수준에 맞는 해상도(밉맵)로 그려 둔다.
// 160×160 맵을 통째로 캐시하면 10240×5120px(≈210MB)이라 GPU 텍스처 한계를 넘기 때문
const CS = 16, PAD = 3;
const MIPS = [1, 0.5, 0.25];
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// hsl → [r,g,b] (1px 텍스처용)
function hslRgb(h, s, l) {
  s /= 100; l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 도로 곡선 정보 (지면 좌표, 타일 중심 기준 -0.5..0.5). 비트: 1=+x 2=-x 4=+y 8=-y
//  ㄱ자(가로 하나 + 세로 하나): 안쪽 모서리(icx,icy)를 중심으로 반지름 1인 1/4 원 → 도로 폭 그대로 굽는다
//  막다른 길(한 방향): 연결된 쪽 반 칸 + 중심의 반지름 0.5 원 → 끝이 반원
function roadCurve(m) {
  const ax = m & 3, ay = m & 12;
  if (ax && ay && ax !== 3 && ay !== 12) {
    const su = ax & 1 ? 1 : -1, sv = ay & 4 ? 1 : -1;
    const a0 = su > 0 ? Math.PI : 0, a1 = sv > 0 ? -Math.PI / 2 : Math.PI / 2;
    let d = a1 - a0;
    while (d <= -Math.PI) d += Math.PI * 2;
    while (d > Math.PI) d -= Math.PI * 2;
    return { corner: true, icx: su * 0.5, icy: sv * 0.5, a0, a1, ccw: d < 0 };
  }
  const one = { 1: [1, 0], 2: [-1, 0], 4: [0, 1], 8: [0, -1] }[m];
  return one ? { corner: false, dir: one } : null;
}
const hasMotion = (sp) => !!(sp.hub || sp.light || sp.beacon || sp.fountain);
const fireSize = (b) => Math.min(2, 0.8 + 0.1 * (b.w + b.h)); // 불길 크기: 1×1 = 1, 6×6 이상 = 2
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
// 나무 종류 고르기(울트라): 줄무늬가 보이지 않게 좌표를 섞는다
const treeHash = (x, y) => (Math.imul(x * 374761393 + y * 668265263, 1274126177) >>> 13) & 15;
const TREE_SH = [0.15, 0.55, 1]; // 나무 그림자를 이루는 타원들의 높이 비율(밑동·수관 아래·수관 꼭대기)
const DAY_CYCLE = 480;  // 하루(낮+밤) 길이: 보통 속도 기준 초
const DAY_PART = 0.72;   // 하루 중 낮 비율

const OVERLAYS = {
  power: '전력', water: '수도', traffic: '교통', pollution: '오염', landvalue: '지가',
  police: '치안', fire: '소방', health: '의료', edu: '교육', transit: '대중교통', nuisance: '혐오시설',
};
export { OVERLAYS };

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.q = QUALITY.medium;
    this.dayNightOn = true;
    this.opt = { ...ULTRA_DEFAULT }; // 울트라 세부 설정
    this.fx = null;      // WebGL2 효과 (울트라에서만 만든다)
    this.wx = new Weather();
    this.snowA = 0;      // 그림에 얹는 쌓인 눈의 정도 (0.02 눈금)
    this.snowGen = 0;    // 눈 덧그림이 뒤늦게 준비되면 올라가 객체 레이어를 다시 그리게 한다
    this.tod = 0.18; // 하루 중 시각 (0=해 뜰 무렵)
    this.setGame(game);
    this.cam = { x: 0, y: 0, z: 1 };
    this.overlay = null;
    this.cars = [];
    this.particles = [];
    this.time = 0;
    this.preview = null; // input이 채움
    this.hover = null;
    this.resize();
    this.updateLight(0, 0);
  }

  // 그래픽 품질 적용: 스프라이트·지면 캐시를 다시 만들고 해상도를 맞춘다
  applyQuality(name, dayNight = this.dayNightOn) {
    this.qName = QUALITY[name] ? name : 'medium';
    this.q = QUALITY[this.qName];
    this.dayNightOn = dayNight;
    setSpriteQuality(this.q.spriteScale, this.q.detail);
    for (const b of this.world.buildings) b._sp = null; // 스프라이트를 새 품질로 다시 고른다
    if (this.obj) this.obj.release();
    this.freeChunks();   // 격자선·디테일이 품질마다 달라 청크를 다시 그린다
    this.lay = null;
    this._waterVer = -1; // 둥근 해안선 마스크는 프로 이상에서만 만든다
    if (this.q.water < 4 && this.tex && this.tex.waterHi) {
      this.tex.waterHi.width = this.tex.foam.width = 0;
      this.tex.waterHi = this.tex.foam = null;
    }
    if (this.q.fx && !this.fx) this.fx = new FxGL();
    else if (!this.q.fx && this.fx) {
      this.fx.dispose(); this.fx = null;
      if (this.mat) { this.mat.release(); this.mat = null; }
      if (this.rfCv) this.rfCv.width = this.rfCv.height = 0;
      this._rfKey = this._rfOut = this.carCache = null; // 비운 캔버스를 다음에 재사용하지 않도록
      this.surf = null;
    }
    if (this.cars.length > this.q.cars) this.cars.length = this.q.cars;
    if (this.particles.length > this.q.particles) this.particles.length = this.q.particles;
    this.pats = null;
    this.resize();
  }

  // 울트라 세부 설정(렌더 배율·날씨·블룸 …)
  setOptions(opt) {
    const scale = this.opt.scale;
    this.opt = { ...ULTRA_DEFAULT, ...opt };
    this.wx.set(this.opt.weather);
    if (scale !== this.opt.scale) this.resize();
  }
  setWeather(mode, instant) { this.wx.set(mode, instant); }
  get gpu() { return !!(this.q.fx && this.fx && this.fx.ok); }

  setGame(game) {
    this.game = game;
    this.world = game.world;
    this.groundSig = new Int32Array(W * H).fill(-1);
    this.groundVersion = -1;
    this.overlayStamp = 0;
    this.cars = [];
    this.trains = new Trains();
    this.movers = new Movers();
    this.strikes = new Strikes(this);
    this.emergency = new Emergency(this);
    this.canvas.style.transform = '';
    this.particles = [];
    this._waterVer = -1;
    this._lightVer = -1;
    this.surf = null;
    if (this.fx) this.fx.mapVer = null;
    this.lay = null;      // 지면 레이어 상태 (updateLayer)
    if (this.obj) this.obj.reset(); else this.obj = new ObjCache(this); // 정지 객체 레이어 (objcache.js)
    this.dirty = [];      // 레이어에서 다시 그릴 칸
    this.groundStruct = -1;
    this.mark = new Uint8Array(W * H); // 칸별 움직이는 것 표시 (객체 패스)
    if (this.chunks) this.freeChunks();
    this.chunks = new Map();
    this.chunkPx = 0;
    this.frameNo = 0;
    // 1텍셀 = 1타일 텍스처: 아이소 변환으로 그리면 타일 마름모가 된다 (오버레이·물 마스크·바탕색·조명)
    this.tex = { base: mk(W, H), ov: mk(W, H), water: mk(W, H), depth: mk(W, H), light: mk(W, H), terr: mk(W, H) };
    this.baseImg = this.tex.base.getContext('2d').createImageData(W, H);
    this.terrImg = this.tex.terr.getContext('2d').createImageData(W, H);
    this._refl = null;
    this._mmTmp = null; this._mmVer = -1;
    // 기기 메모리에 맞춘 청크 캐시 예산(픽셀 수)
    const mem = navigator.deviceMemory || 4;
    this.chunkBudget = mem >= 8 ? 36e6 : mem >= 4 ? 18e6 : 9e6;
  }

  freeChunks() {
    if (!this.chunks) return;
    for (const c of this.chunks.values()) for (let m = 0; m < 3; m++) if (c.mip[m]) { c.mip[m].width = 0; c.mip[m] = null; }
    this.chunkPx = 0;
  }

  chunkAt(cx, cy) {
    const key = cy * 4096 + cx;
    let c = this.chunks.get(key);
    if (!c) {
      const x0 = cx * CS, y0 = cy * CS;
      c = { cx, cy, x0, y0, x1: Math.min(W, x0 + CS), y1: Math.min(H, y0 + CS),
        minX: (x0 - y0 - CS) * HW, minY: (x0 + y0) * HH, mip: [null, null, null], used: 0 };
      this.chunks.set(key, c);
    }
    return c;
  }

  dropChunk(c) {
    for (let m = 0; m < 3; m++) if (c.mip[m]) { this.chunkPx -= c.mip[m].width * c.mip[m].height; c.mip[m].width = 0; c.mip[m] = null; }
  }

  renderChunk(c, m) {
    const sc = MIPS[m];
    const cv = mk(Math.ceil((CS * TW + 2 * PAD) * sc), Math.ceil((CS * TH + 2 * PAD) * sc));
    const g = cv.getContext('2d');
    g.setTransform(sc, 0, 0, sc, (PAD - c.minX) * sc, (PAD - c.minY) * sc);
    const w = this.world;
    for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) {
      this.drawGroundTile(g, y * W + x, x, y, (x - y) * HW, (x + y) * HH);
    }
    if (this.q.curves) this.smoothGround(g, (f) => {
      for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) f(y * W + x, (x - y) * HW, (x + y) * HH);
    });
    this.groundDetail(g, (f) => {
      for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) f(y * W + x, (x - y) * HW, (x + y) * HH);
    }, sc);
    c.mip[m] = cv;
    this.chunkPx += cv.width * cv.height;
    return cv;
  }

  // 칸 몇 개만 바뀌었을 때: 청크를 통째로 버리지 않고 그 칸 둘레만 잘라 다시 그린다 (이웃 칸 그림이 넘어온 부분까지 같은 순서로)
  patchChunks(tiles) {
    for (const i of tiles) {
      const x = i % W, y = (i / W) | 0, wx0 = (x - y - 2) * HW - 4, wx1 = (x - y + 2) * HW + 4, wy0 = (x + y - 1) * HH - 4, wy1 = (x + y + 3) * HH + 4;
      const cx0 = Math.max(0, x - 2) / CS | 0, cx1 = Math.min(W - 1, x + 2) / CS | 0, cy0 = Math.max(0, y - 2) / CS | 0, cy1 = Math.min(H - 1, y + 2) / CS | 0;
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const c = this.chunks.get(cy * 4096 + cx);
        if (!c) continue;
        for (let m = 0; m < 3; m++) {
          const cv = c.mip[m];
          if (!cv) continue;
          const sc = MIPS[m], g = cv.getContext('2d'), tx = (PAD - c.minX) * sc, ty = (PAD - c.minY) * sc;
          const px = Math.max(0, Math.floor(wx0 * sc + tx)), py = Math.max(0, Math.floor(wy0 * sc + ty));
          const pw = Math.min(cv.width, Math.ceil(wx1 * sc + tx)) - px, ph = Math.min(cv.height, Math.ceil(wy1 * sc + ty)) - py;
          if (pw <= 0 || ph <= 0) continue;
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.beginPath(); g.rect(px, py, pw, ph); g.clip();
          g.clearRect(px, py, pw, ph);
          g.setTransform(sc, 0, 0, sc, tx, ty);
          const each = (f) => {
            for (let yy = Math.max(c.y0, y - 4); yy < Math.min(c.y1, y + 5); yy++) for (let xx = Math.max(c.x0, x - 4); xx < Math.min(c.x1, x + 5); xx++) f(yy * W + xx, (xx - yy) * HW, (xx + yy) * HH, xx, yy);
          };
          each((j, sx, sy, xx, yy) => this.drawGroundTile(g, j, xx, yy, sx, sy));
          if (this.q.curves) this.smoothGround(g, each);
          this.groundDetail(g, each, sc);
          g.restore();
        }
      }
    }
  }

  // 보이는 청크를 그린다. 아직 없는 청크는 시간 예산 안에서 만들고, 넘치면 다른 해상도나 바탕색으로 대신한다
  drawChunks(g, v, zd) {
    const want = zd > 0.7 ? 0 : zd > 0.35 ? 1 : 2;
    const t0 = performance.now();
    let pending = 0;
    const ncx = Math.ceil(W / CS), ncy = Math.ceil(H / CS);
    for (let cy = 0; cy < ncy; cy++) for (let cx = 0; cx < ncx; cx++) {
      const minX = (cx * CS - cy * CS - CS) * HW, minY = (cx * CS + cy * CS) * HH;
      if (minX > v.x1 || minX + CS * TW < v.x0 || minY > v.y1 || minY + CS * TH < v.y0) continue;
      const c = this.chunkAt(cx, cy);
      c.used = this.frameNo;
      let cv = c.mip[want], m = want;
      if (!cv) {
        if (performance.now() - t0 < 7) cv = this.renderChunk(c, want);
        else {
          pending++;
          for (const alt of [want - 1, want + 1, want - 2, want + 2]) if (alt >= 0 && alt < 3 && c.mip[alt]) { cv = c.mip[alt]; m = alt; break; }
        }
      }
      if (cv) g.drawImage(cv, c.minX - PAD, c.minY - PAD, cv.width / MIPS[m], cv.height / MIPS[m]);
    }
    // LRU: 예산을 넘으면 이번 프레임에 안 쓴 청크부터 버린다
    if (this.chunkPx > this.chunkBudget) {
      const V = this.view, old = [...this.chunks.values()].filter((c) => c.used !== this.frameNo && (c.mip[0] || c.mip[1] || c.mip[2])
        && (c.minX > V.x1 || c.minX + CS * TW < V.x0 || c.minY > V.y1 || c.minY + CS * TH < V.y0)).sort((a, b) => a.used - b.used);
      for (const c of old) { if (this.chunkPx <= this.chunkBudget * 0.8) break; this.dropChunk(c); }
    }
    return pending;
  }

  // 1텍셀=1타일 텍스처를 현재 변환 위에 아이소 마름모로 그린다
  drawTex(g, tex, smooth) {
    g.save();
    g.transform(HW, HH, -HW, HH, 0, 0);
    g.imageSmoothingEnabled = smooth;
    g.drawImage(tex, 0, 0, W, H); // 고해상도 마스크(타일당 여러 텍셀)도 같은 크기로 맞춘다
    g.restore();
  }

  // 화면에 보이는 타일 범위: d = x+y (세로), e = x-y (가로)
  visRange(v, top = 0, extraE = 0) {
    return [Math.max(0, Math.floor((v.y0 - TH) / HH)), Math.min(W + H - 2, Math.ceil((v.y1 + top) / HH)),
      Math.floor((v.x0 - HW) / HW) - extraE, Math.ceil((v.x1 + HW) / HW) + extraE];
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.q.dprMax) * (this.q.fx ? this.opt.scale : 1);
    this.dpr = dpr;
    this.cw = this.canvas.clientWidth; this.ch = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.cw * dpr);
    this.canvas.height = Math.round(this.ch * dpr);
  }

  centerOn(tx, ty) {
    const [x, y] = iso(tx + 0.5, ty + 0.5);
    this.cam.x = x; this.cam.y = y;
  }

  screenToWorld(sx, sy) {
    return [(sx - this.cw / 2) / this.cam.z + this.cam.x, (sy - this.ch / 2) / this.cam.z + this.cam.y];
  }
  screenToTile(sx, sy) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    const a = wx / HW, b = wy / HH;
    return [Math.floor((a + b) / 2), Math.floor((b - a) / 2)];
  }
  zoomAt(sx, sy, factor) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.cam.z = Math.max(0.3, Math.min(2.6, this.cam.z * factor));
    this.cam.x = wx - (sx - this.cw / 2) / this.cam.z;
    this.cam.y = wy - (sy - this.ch / 2) / this.cam.z;
    this.clampCam();
  }
  clampCam() {
    const minX = -H * HW, maxX = W * HW, maxY = (W + H) * HH;
    this.cam.x = Math.max(minX, Math.min(maxX, this.cam.x));
    this.cam.y = Math.max(0, Math.min(maxY, this.cam.y));
  }

  // ───────── 조명 (태양 고도·밤·노을) ─────────
  updateLight(dt, simSpeed) {
    const q = this.q, cycle = q.dayNight && this.dayNightOn;
    if (cycle) this.tod = (this.tod + (dt * [0, 1, 1.6, 2.4, 2.4, 2.4, 2.4][simSpeed || 0]) / DAY_CYCLE) % 1;
    let sun, phase;
    if (!cycle) { sun = 0.62; phase = 0.42; }
    else if (this.tod < DAY_PART) { phase = this.tod / DAY_PART; sun = Math.sin(Math.PI * phase); }
    else { phase = 1; sun = -Math.sin((Math.PI * (this.tod - DAY_PART)) / (1 - DAY_PART)); }
    const night = cycle ? smooth((0.08 - sun) / 0.33) : 0;
    const golden = cycle ? clamp01(1 - Math.abs(sun - 0.1) / 0.28) : 0;
    // 그림자는 화면 오른쪽 위로 드리우고, 아침→저녁에 따라 방향이 조금씩 돈다
    const ang = -0.95 + (phase - 0.5) * (q.fx ? 1.25 : 0.7);
    this.light = {
      sun, night, golden, lamp: night,
      dir: [Math.cos(ang), Math.sin(ang)],
      k: Math.min(0.045, 0.023 / Math.max(0.25, sun)),
      shadowA: (q.shadows >= 2 ? 0.55 : 0.36) * clamp01(sun / 0.18),
      mul: NIGHT_TINT.map((c) => Math.round(255 + (c - 255) * night)),
    };
    if (q.fx) {
      // 울트라: 낮은 해는 더 긴 그림자, 구름·비·안개는 직사광을 줄인다. 폭우·짙은 안개에는 낮에도 등을 켠다
      const L = this.light, wx = this.wx;
      if (simSpeed) wx.update(dt);
      L.k = Math.min(0.07, 0.023 / Math.max(0.2, sun));
      L.shadowA = 0.6 * clamp01(sun / 0.14) * (1 - 0.9 * smooth((wx.cloud - 0.35) / 0.55)) * (1 - 0.6 * wx.fog);
      const gloom = clamp01(wx.rain * 0.8 + wx.snow * 0.45 + wx.fog * 0.35) * (wx.cloud > 0.5 ? 1 : 0);
      L.night = Math.max(night, 0.26 * gloom);
      L.lamp = Math.max(night, 0.75 * smooth(gloom * 1.4));
      L.mul = NIGHT_TINT.map((c) => Math.round(255 + (c - 255) * L.night));
    }
  }

  // 그림 위에 쌓인 눈을 얹는다. (x,y,sp.cw,sp.ch) 자리에 drawSprite 와 같은 방식으로. 덧그림은 한 프레임에 몇 장씩만 새로 만든다
  drawSnow(g, sp, x, y, Lt, alpha, tree) {
    if (!sp.snow || sp.snow.of !== sp.canvas) { if (this.snowLeft <= 0) { this.snowPart = true; return; } this.snowLeft--; }
    const sn = snowSprite(sp, tree), n = Lt.night, a = alpha * this.snowA;
    if (n < 0.985) { g.globalAlpha = a * (n > 0.004 ? 1 - n * n : 1); g.drawImage(sn.day, x, y, sp.cw, sp.ch); }
    if (n > 0.004) { g.globalAlpha = a * n; g.drawImage(snowNight(sn), x, y, sp.cw, sp.ch); }
    g.globalAlpha = alpha;
  }

  // 밤 색조를 곱한 색 (애니메이션 요소용)
  dim(r, g, b) {
    const m = this.light.mul;
    return `rgb(${(r * m[0]) / 255 | 0},${(g * m[1]) / 255 | 0},${(b * m[2]) / 255 | 0})`;
  }

  patterns() {
    if (this.pats) return this.pats;
    const t = textures(), g = this.ctx;
    this.pats = {
      ground: g.createPattern(t.ground, 'repeat'),
      macro: g.createPattern(t.macro, 'repeat'),
      stain: g.createPattern(t.stain, 'repeat'),
      sandStain: g.createPattern(t.sandStain, 'repeat'),
      blades: g.createPattern(t.blades, 'repeat'),
      dunes: g.createPattern(t.dunes, 'repeat'),
      cloud: g.createPattern(t.cloud, 'repeat'),
      ripple: g.createPattern(t.ripple, 'repeat'),
      ripple2: g.createPattern(t.ripple, 'repeat'),
      sparkle: g.createPattern(t.sparkle, 'repeat'),
      cloudLit: g.createPattern(t.cloudLit, 'repeat'),
      cloudShade: g.createPattern(t.cloudShade, 'repeat'),
      grain: g.createPattern(t.grain, 'repeat'),
    };
    return this.pats;
  }

  // ───────── 지면 ─────────
  // 이웃 도로 비트마스크 (DIRS 순서: +x, -x, +y, -y). 맵 밖으로 이어지는 고속도로는 연결로 본다
  roadMask(x, y) {
    const r = this.world.road, i = y * W + x, hw = isHW(r[i]);
    let m = 0;
    if (x + 1 < W ? r[i + 1] : hw) m |= 1;
    if (x > 0 ? r[i - 1] : hw) m |= 2;
    if (y + 1 < H ? r[i + W] : hw) m |= 4;
    if (y > 0 ? r[i - W] : hw) m |= 8;
    return m;
  }

  tileSig(i, x, y) {
    const w = this.world;
    const b = w.bld[i];
    let lot = 0;
    if (b) lot = BUILDINGS[b.type] ? (b.type === 'park' || b.type === 'plaza' ? 5 : 4) : b.zone;
    // 비트: 지형 2 | 도로 종류 3 | 구역 2 | 부지 3 | 도로 이웃 4 | 나무 1 | 철도 이웃+유무 5
    return w.terrain[i] | (w.road[i] << 2) | (w.zone[i] << 5) | (lot << 7) | (w.road[i] ? this.roadMask(x, y) << 10 : 0) | (w.tree[i] << 14)
      | (w.rail[i] ? (1 | (this.railMask(x, y) << 1)) << 15 : 0)
      | (w.road[i] && this.q.detail >= 6 ? this.crossMask(x, y) << 28 : 0)
      | (w.wLen[i] ? (w.wAxis[i] | (Math.min(7, w.wPos[i]) << 2) | (Math.min(7, w.wLen[i]) << 5)) << 20 : 0); // 넓은 도로 8비트
  }

  crossMask(x, y) { return crossMask(this.world, x, y, W, H, (a, b) => this.roadMask(a, b)); }

  // 이웃 선로 비트마스크 (맵 가장자리 선로는 바깥으로 이어진 것으로 본다)
  railMask(x, y) {
    const r = this.world.rail, i = y * W + x;
    let m = 0;
    if (x + 1 < W ? r[i + 1] : 1) m |= 1;
    if (x > 0 ? r[i - 1] : 1) m |= 2;
    if (y + 1 < H ? r[i + W] : 1) m |= 4;
    if (y > 0 ? r[i - W] : 1) m |= 8;
    return m;
  }

  groundColor(i) {
    const w = this.world, s = w.shade[i];
    const t = w.terrain[i];
    if (t === TERRAIN.WATER) return hsl(208, 55, 38 + s * 9);
    if (t === TERRAIN.SAND) return hsl(45, 42, 70 + s * 6);
    if (this.q.fx) return hsl(88 - s * 18, 24 + s * 8, 31 + s * 9 + (w.tree[i] ? -4 : 0));
    return hsl(100 - s * 14, 36 + s * 10, 38 + s * 9 + (w.tree[i] ? -4 : 0));
  }

  diamond(g, sx, sy, grow = 0.6) {
    g.beginPath();
    g.moveTo(sx, sy - grow);
    g.lineTo(sx + HW + grow, sy + HH);
    g.lineTo(sx, sy + TH + grow);
    g.lineTo(sx - HW - grow, sy + HH);
    g.closePath();
  }

  drawGroundTile(g, i, x, y, sx, sy) {
    const w = this.world;
    this.diamond(g, sx, sy);
    g.fillStyle = this.groundColor(i);
    g.fill();
    const b = w.bld[i];
    if (w.road[i]) { this.drawRoad(g, i, x, y, sx, sy); if (w.rail[i]) this.drawRail(g, x, y, sx, sy, true); return; }
    if (w.rail[i]) { this.drawRail(g, x, y, sx, sy, false); return; }
    if (w.terrain[i] === TERRAIN.WATER) return;
    // 격자선 (고품질에선 흐리게/없앰)
    if (this.q.grid) {
      g.strokeStyle = `rgba(0,0,0,${this.q.grid})`; g.lineWidth = 0.6;
      this.diamond(g, sx, sy, 0); g.stroke();
    }
    if (b) {
      const lot = BUILDINGS[b.type] ? (b.type === 'park' || b.type === 'plaza' ? null : hsl(0, 0, 66)) :
        b.zone === 1 ? hsl(95, 32, 52) : b.zone === 2 ? hsl(210, 8, 64) : hsl(35, 10, 54);
      if (lot) { this.diamond(g, sx, sy, -1.5); g.fillStyle = lot; g.fill(); }
    } else if (w.zone[i]) {
      const c = ZONE_COLORS[w.zone[i]];
      g.save();
      this.diamond(g, sx, sy, -3);
      g.globalAlpha = 0.28; g.fillStyle = c; g.fill();
      g.globalAlpha = 0.85; g.strokeStyle = c; g.lineWidth = 1.2; g.setLineDash([3, 3]); g.stroke();
      g.restore();
    }
  }

  // 도로: 종류마다 아스팔트 색·차선 수·중앙 분리 표시가 다르다
  drawRoad(g, i, x, y, sx, sy) {
    const w = this.world, t = w.road[i];
    const bridge = w.terrain[i] === TERRAIN.WATER;
    const hw = isHW(t);
    const base = hw ? '#383c43' : t === ROAD.ARTERIAL ? '#41454c' : t === ROAD.AVENUE ? '#474c54' : t === ROAD.ALLEY ? '#6a6e74' : '#585d66';
    const cx = sx, cy = sy + HH;
    const m = this.roadMask(x, y);
    // 프로 이상: ㄱ자로 꺾이는 도로는 1/4 원으로 굽히고, 막다른 길은 반원으로 둥글게 끝낸다
    const cv = this.q.curves && !w.wLen[i] && !w.rail[i] && t !== ROAD.TOLL ? roadCurve(m) : null;
    // 지면 평면(u,v) 위에서 경로를 만든다. 아이소 변환은 아핀이라 원이 그대로 타원으로 투영된다.
    // 경로만 변환된 좌표로 만들고 선 굵기는 원래 변환에서 적용되도록 restore 후 칠한다
    const gpath = (fn) => { g.save(); g.transform(HW, HH, -HW, HH, cx, cy); g.beginPath(); fn(); g.restore(); };
    if (cv && cv.corner) gpath(() => { g.moveTo(cv.icx, cv.icy); g.arc(cv.icx, cv.icy, 1.02, cv.a0, cv.a1, cv.ccw); g.closePath(); });
    else if (cv) gpath(() => { const [du, dv] = cv.dir; g.rect(du > 0 ? 0 : -0.51, dv > 0 ? 0 : -0.51, du ? 0.51 : 1.02, dv ? 0.51 : 1.02); g.arc(0, 0, 0.51, 0, Math.PI * 2); });
    else this.diamond(g, sx, sy, 0.6);
    g.fillStyle = base; g.fill();
    // 지면 좌표(u: +x 방향, v: +y 방향, 타일 중심 기준) → 화면
    const G = (u, v) => [cx + (u - v) * HW, cy + (u + v) * HH];
    const DV = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const U = this.q.detail >= 6;
    if (U) roadSurface(g, { x, y, t, m, cv, wide: w.wLen[i], G, gpath });
    // 연석 (연결되지 않은 변)
    const T = [sx, sy], R = [sx + HW, sy + HH], B = [sx, sy + TH], L = [sx - HW, sy + HH];
    const edges = [[R, B], [L, T], [B, L], [T, R]]; // DIRS 순서와 대응
    g.lineWidth = bridge ? 2.5 : t === ROAD.ALLEY ? 1.2 : this.q.detail >= 2 ? 2.6 : 1.6;
    g.strokeStyle = bridge ? '#c9ccd2' : hw ? '#8a8f98' : this.q.detail >= 2 ? '#a9aeb5' : '#b7bcc4';
    if (cv && cv.corner) gpath(() => g.arc(cv.icx, cv.icy, 1, cv.a0, cv.a1, cv.ccw));
    else if (cv) gpath(() => {
      const [du, dv] = cv.dir, th = Math.atan2(dv, du), pu = -dv, pv = du;
      g.arc(0, 0, 0.5, th + Math.PI / 2, th + Math.PI * 1.5);
      for (const sgn of [1, -1]) { g.moveTo(pu * 0.5 * sgn, pv * 0.5 * sgn); g.lineTo(pu * 0.5 * sgn + du * 0.5, pv * 0.5 * sgn + dv * 0.5); }
    });
    else {
      g.beginPath();
      edges.forEach(([a, b], k) => { if (!(m & (1 << k))) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } });
    }
    g.stroke();
    // 중심에서 연결된 방향으로 offset 만큼 옆으로 비킨 선. 굽은 도로에서는 안쪽 모서리를 중심으로 한 동심원 호
    const lanes = (off, style, width, dash) => {
      if (cv && cv.corner) {
        gpath(() => {
          for (const o of off) {
            const r = 0.5 + o;
            g.moveTo(cv.icx + r * Math.cos(cv.a0), cv.icy + r * Math.sin(cv.a0));
            g.arc(cv.icx, cv.icy, r, cv.a0, cv.a1, cv.ccw);
          }
        });
        g.strokeStyle = style; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
        return off.length;
      }
      g.beginPath();
      let n = 0;
      for (let k = 0; k < 4; k++) {
        if (!(m & (1 << k))) continue;
        const [du, dv] = DV[k], pu = -dv, pv = du;
        for (const o of off) {
          const a = G(pu * o, pv * o), b = G(du * 0.5 + pu * o, dv * 0.5 + pv * o);
          g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); n++;
        }
      }
      if (!n) return 0;
      g.strokeStyle = style; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
      return n;
    };
    const worn = this.q.detail >= 2 ? 0.75 : 1; // 고품질: 살짝 바랜 차선
    if (w.wLen[i]) { this.drawWideMarks(g, i, t, m, G, worn); return; }
    if (U) crossings(g, this.crossMask(x, y), G);
    let n = 0;
    for (let k = 0; k < 4; k++) if (m & (1 << k)) n++;
    if (U && n >= 3 && !hw) return; // 교차로 안에는 차선을 긋지 않는다
    if (t === ROAD.STREET) lanes([0], `rgba(255,255,255,${0.55 * worn})`, 1, [3, 3]);
    else if (t === ROAD.AVENUE) lanes([0], worn < 1 ? 'rgba(230,193,74,0.8)' : '#e6c14a', 1.8, []);
    else if (t === ROAD.ARTERIAL) {
      lanes([-0.035, 0.035], worn < 1 ? 'rgba(230,193,74,0.85)' : '#e6c14a', 1, []);           // 중앙 이중 황색선
      lanes([-0.2, 0.2], `rgba(255,255,255,${0.7 * worn})`, 0.9, [4, 4]);                     // 차로 경계
    } else if (hw) {
      lanes([0], '#b9bcc1', 2.6, []);                                                         // 중앙 분리대(콘크리트)
      lanes([-0.15, -0.29, 0.15, 0.29], `rgba(255,255,255,${0.75 * worn})`, 0.8, [5, 4]);     // 8차선
      lanes([-0.41, 0.41], `rgba(255,255,255,${0.6 * worn})`, 0.9, []);                       // 갓길선
      if (t === ROAD.TOLL) this.drawTollPlaza(g, G, (m & 3) || !(m & 12));
    }
    // 골목길: 표시 없음
    if (n >= 3 && !hw && t !== ROAD.ALLEY) {
      g.fillStyle = 'rgba(255,255,255,0.18)';
      this.diamond(g, cx, cy - HH / 2.2, -HW * 0.62); g.fill();
    }
  }

  // 넓은 도로(같은 종류를 나란히 2칸 이상): 칸 사이 경계 없이 한 도로로 — 폭 전체의 한가운데에 중앙선,
  // 나머지는 차로 경계(흰 점선). 칸마다 차로 수는 도로 종류를 따른다 (2칸 대로 = 4차로, 2칸 고속도로 = 16차로)
  drawWideMarks(g, i, t, m, G, worn) {
    const w = this.world, alongX = w.wAxis[i] === 1, j = w.wPos[i], k = w.wLen[i];
    const u0 = m & (alongX ? 2 : 8) ? -0.5 : 0, u1 = m & (alongX ? 1 : 4) ? 0.5 : 0;
    const hw = isHW(t);
    if (u0 !== u1) {
      const line = (v, style, width, dash) => {
        const a = alongX ? G(u0, v) : G(v, u0), b = alongX ? G(u1, v) : G(v, u1);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
        g.strokeStyle = style; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
      };
      const L = t === ROAD.ALLEY ? 1 : t === ROAD.ARTERIAL ? 3 : hw ? 4 : 2; // 칸당 차로 수
      const yel = worn < 1 ? 'rgba(230,193,74,0.85)' : '#e6c14a', wht = `rgba(255,255,255,${0.65 * worn})`;
      for (let q = 0; q <= L; q++) {
        const p = j + q / L;                 // 폭 전체 기준 위치 (0 ~ k)
        if (p <= 0 || p >= k) continue;      // 바깥 가장자리는 연석
        const v = p - j - 0.5;               // 이 칸 기준 위치 (-0.5 ~ 0.5)
        if (Math.abs(p - k / 2) < 1e-6) {
          if (hw) line(v, '#b9bcc1', 2.6, []);                          // 중앙 분리대
          else if (t === ROAD.ALLEY) line(v, wht, 0.9, [3, 3]);
          else { line(v - 0.03, yel, 1, []); line(v + 0.03, yel, 1, []); } // 중앙 이중 황색선
        } else if (t !== ROAD.ALLEY) line(v, wht, 0.9, hw ? [5, 4] : [4, 4]);
      }
      if (hw) for (const p of [0.08, k - 0.08]) { const v = p - j - 0.5; if (v >= -0.5 && v <= 0.5) line(v, `rgba(255,255,255,${0.6 * worn})`, 0.9, []); } // 갓길선
    }
    if (t === ROAD.TOLL) this.drawTollPlaza(g, G, alongX);
  }

  // 톨게이트: 진행 방향에 수직인 요금소 줄과 차단 줄무늬
  drawTollPlaza(g, G, alongX) {
    const pt = (a, b) => (alongX ? G(a, b) : G(b, a));
    // 정지선 줄무늬
    for (let k = -4; k < 4; k++) {
      const v0 = k * 0.1, v1 = v0 + 0.1;
      const q = [pt(-0.04, v0), pt(0.04, v0), pt(0.04, v1), pt(-0.04, v1)];
      g.fillStyle = k & 1 ? '#f2f2f2' : '#d83a2e';
      g.beginPath(); g.moveTo(...q[0]); for (let j = 1; j < 4; j++) g.lineTo(...q[j]); g.closePath(); g.fill();
    }
    // 요금소 부스 (위에서 본 작은 지붕)
    for (const v of [-0.33, -0.11, 0.11, 0.33]) {
      const q = [pt(-0.16, v - 0.035), pt(-0.06, v - 0.035), pt(-0.06, v + 0.035), pt(-0.16, v + 0.035)];
      g.fillStyle = '#f5f1e6';
      g.beginPath(); g.moveTo(...q[0]); for (let j = 1; j < 4; j++) g.lineTo(...q[j]); g.closePath(); g.fill();
      g.strokeStyle = '#2f6fb3'; g.lineWidth = 0.8; g.stroke();
    }
  }

  // 철도 지면 그림 (물 위 선로는 객체 순서에서 다리로 그린다: trains.js)
  drawRail(g, x, y, sx, sy, overRoad) {
    if (!overRoad && this.world.terrain[y * W + x] === TERRAIN.WATER) return;
    drawTrack(g, x, y, this.railMask(x, y) || 3, { detail: this.q.detail, overRoad });
  }

  // 바탕색(1px/타일): 청크가 아직 안 그려졌을 때 보이는 대체 지면
  baseRGB(i) {
    const w = this.world, s = w.shade[i], b = w.bld[i];
    if (w.road[i]) return isHW(w.road[i]) ? [56, 60, 67] : w.road[i] === ROAD.ALLEY ? [106, 110, 116] : [80, 85, 94];
    if (w.rail[i]) return [130, 120, 108];
    if (w.terrain[i] === TERRAIN.WATER) return hslRgb(208, 55, 38 + s * 9);
    if (b) return BUILDINGS[b.type] ? [168, 168, 168] : b.zone === 1 ? hslRgb(95, 32, 52) : b.zone === 2 ? hslRgb(210, 8, 64) : hslRgb(35, 10, 54);
    if (w.terrain[i] === TERRAIN.SAND) return hslRgb(45, 42, 70 + s * 6);
    return hslRgb(100 - s * 14, 36 + s * 10, 38 + s * 9 + (w.tree[i] ? -4 : 0));
  }

  // 맨땅 색(1px/타일, 프로 이상): 도로·건물을 무시한 지형 색. 물 칸은 모래색으로 둬서
  // 이웃 풀밭과 부드럽게 섞이면 물가가 자연스러운 모래톱이 된다
  terrRGB(i) {
    const w = this.world, s = w.shade[i], t = w.terrain[i];
    if (t === TERRAIN.WATER || t === TERRAIN.SAND) return hslRgb(45, 40, 68 + s * 6);
    if (this.q.fx) return hslRgb(88 - s * 18, 24 + s * 8, 31 + s * 9 + (w.tree[i] ? -4 : 0)); // 울트라: 실제 풀밭에 가까운 올리브빛
    return hslRgb(100 - s * 14, 36 + s * 10, 38 + s * 9 + (w.tree[i] ? -4 : 0));
  }

  // 자연 지형 칸(도로·선로·건물·구역이 없는 칸)만 모은 경로로 잘라, 맨땅 색 텍스처를 쌍선형 보간으로 덮는다.
  // 칸마다 단색 마름모였던 지면이 칸 사이에서 연속적으로 섞여 모자이크 경계가 사라진다
  smoothGround(g, each) {
    const w = this.world, withWater = this.q.water >= 4;
    g.beginPath();
    let n = 0;
    each((i, sx, sy) => {
      if (w.road[i] || w.rail[i] || w.bld[i] || w.zone[i]) return;
      if (!withWater && w.terrain[i] === TERRAIN.WATER) return;
      g.moveTo(sx, sy - 0.6); g.lineTo(sx + HW + 0.6, sy + HH); g.lineTo(sx, sy + TH + 0.6); g.lineTo(sx - HW - 0.6, sy + HH); g.closePath();
      n++;
    });
    if (!n) return;
    g.save();
    g.clip();
    this.drawTex(g, this.tex.terr, true);
    g.restore();
  }

  // 맨땅의 얼룩과 결: 풀밭·모래 칸만 모은 경로를 투명 바탕 패턴으로 칠한다(도로·건물·물에는 묻지 않는다).
  // 패턴이 월드 좌표에 고정돼 있어 청크·부분 갱신 사이에 이음매가 없다. scale=월드 1px 당 픽셀 수
  groundDetail(g, each, scale) {
    if (!this.q.textures) return;
    const w = this.world, p = this.patterns(), grass = new Path2D(), sand = new Path2D();
    let ng = 0, ns = 0;
    each((i, sx, sy) => {
      const t = w.terrain[i];
      if (t === TERRAIN.WATER || w.road[i] || w.rail[i] || w.bld[i]) return;
      const q = t === TERRAIN.SAND ? (ns++, sand) : (ng++, grass);
      q.moveTo(sx, sy); q.lineTo(sx + HW, sy + HH); q.lineTo(sx, sy + TH); q.lineTo(sx - HW, sy + HH); q.closePath();
    });
    const fill = (path, pat, sx, sy, a) => { pat.setTransform(new DOMMatrix().scaleSelf(sx, sy)); g.globalAlpha = a; g.fillStyle = pat; g.fill(path); };
    // 멀리서는 가는 결이 자글거리므로 서서히 없앤다
    const fine = this.q.textures >= 2 ? clamp01((scale - 0.4) / 0.5) : 0;
    g.save();
    if (ng) { fill(grass, p.stain, 4.3, 2.15, 1); if (fine) fill(grass, p.blades, 0.5, 0.5, fine); }
    if (ns) { fill(sand, p.sandStain, 3.1, 1.55, 1); if (fine) fill(sand, p.dunes, 0.5, 0.5, fine); }
    g.restore();
  }

  // 1패스: 타일 서명을 비교해 바뀐 타일이 속한 청크만 무효화 (다시 그리는 건 보일 때)
  updateGroundCache() {
    const w = this.world;
    if (this.groundVersion === w.version) return 0;
    this.groundVersion = w.version;
    w.computeWide();
    const d = this.baseImg.data, td = this.terrImg.data, tiles = [];
    const check = (i, x, y) => {
      const s = this.tileSig(i, x, y);
      if (s !== this.groundSig[i]) {
        this.groundSig[i] = s;
        const [r, g, b] = this.baseRGB(i);
        d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
        const [tr, tg, tb] = this.terrRGB(i);
        td[i * 4] = tr; td[i * 4 + 1] = tg; td[i * 4 + 2] = tb; td[i * 4 + 3] = 255;
        tiles.push(i);
      }
    };
    // 구조가 그대로면 바뀔 수 있는 칸은 새로 서거나 없어진 건물의 칸뿐이다 → 맵 전체를 훑지 않는다
    if (this.groundStruct === w.structVersion && w.touched.length < 4000) {
      for (const [b] of w.touched) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) check(y * W + x, x, y);
    } else for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) check(y * W + x, x, y);
    this.groundStruct = w.structVersion;
    const changed = tiles.length;
    if (changed) {
      this.tex.base.getContext('2d').putImageData(this.baseImg, 0, 0);
      this.tex.terr.getContext('2d').putImageData(this.terrImg, 0, 0);
      if (changed <= 24) this.patchChunks(tiles);
      else {
        // 지형(물가)이 바뀌면 맨땅 색이 이웃 칸과 섞이는 폭만큼 옆 청크도 다시 그린다
        const e = this.groundTerr === w.terrVersion ? 0 : 1;
        for (const i of tiles) for (let b = -e; b <= e; b++) for (let a = -e; a <= e; a++) { const c = this.chunks.get((((i / W | 0) + b) / CS | 0) * 4096 + ((i % W + a) / CS | 0)); if (c) this.dropChunk(c); }
      }
      this.groundTerr = w.terrVersion;
      if (this.dirty) { if (this.dirty.length + changed > 200) this.dirty = null; else this.dirty.push(...tiles); }
    }
    return changed;
  }

  updateOverlayCache(force) {
    if (!this.overlay) return;
    const now = performance.now();
    if (!force && now - this.overlayStamp < 400) return;
    this.overlayStamp = now;
    const g = this.tex.ov.getContext('2d');
    const img = this.ovImg && this.ovImg.width === W ? this.ovImg : (this.ovImg = g.createImageData(W, H));
    const d = img.data;
    for (let i = 0; i < W * H; i++) {
      const c = this.overlayColor(i);
      const k = i * 4;
      if (!c) { d[k + 3] = 0; continue; }
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = c[3] * 255;
    }
    g.putImageData(img, 0, 0);
  }

  // 오버레이 색 [r,g,b,a(0..1)]
  overlayColor(i) {
    const w = this.world, game = this.game;
    if (w.terrain[i] === TERRAIN.WATER && !w.road[i]) return null;
    const b = w.bld[i];
    const dim = [15, 20, 30, 0.45];
    switch (this.overlay) {
      case 'power':
      case 'water': {
        const grid = this.overlay === 'power' ? w.power : w.water;
        const flag = this.overlay === 'power' ? 'powered' : 'watered';
        if (b && !b[flag]) return [230, 50, 50, 0.65];
        const col = this.overlay === 'power' ? [255, 214, 0] : [40, 200, 255];
        if (grid[i] === 2) return [...col, 0.6];
        if (grid[i] === 1) return [...col, 0.28];
        return dim;
      }
      case 'traffic': {
        if (!w.road[i]) return dim;
        const c = game.congestion(i);
        if (c < 0.02) return [120, 130, 140, 0.4];
        return [...hslRgb(Math.max(0, 120 - c * 120), 85, 50), 0.85];
      }
      case 'pollution': {
        const p = w.pol[i] / 100;
        return p < 0.02 ? [40, 160, 90, 0.25] : [130 + p * 60, 70 - p * 40, 20, 0.2 + p * 0.65];
      }
      case 'landvalue': return [...hslRgb((w.lv[i] / 100) * 130, 75, 48), 0.6];
      case 'nuisance': {
        const n = this.game.nuis ? this.game.nuis[i] : 0;
        return n < 0.5 ? [40, 160, 90, 0.2] : [200, 60 + Math.max(0, 40 - n * 2), 200, Math.min(0.85, 0.25 + n / 40)];
      }
      default: {
        const v = w.cov[this.overlay][i];
        return v > 0 ? [70, 150, 255, 0.18 + v * 0.55] : dim;
      }
    }
  }

  // 지도 전체 마름모로 클립
  clipMap(g) {
    const [tx, ty] = iso(0, 0), [rx, ry] = iso(W, 0), [bx, by] = iso(W, H), [lx, ly] = iso(0, H);
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(rx, ry); g.lineTo(bx, by); g.lineTo(lx, ly); g.closePath();
    g.clip();
  }

  // 지면 질감: 중간 회색 노이즈를 soft-light로 덮어 색은 유지하고 결만 살린다
  drawTexture(g, v) {
    const p = this.patterns();
    g.save();
    this.clipMap(g);
    g.globalCompositeOperation = 'soft-light';
    p.ground.setTransform(new DOMMatrix().scaleSelf(0.5, 0.5));
    g.globalAlpha = this.q.textures >= 2 ? 0.9 : 0.6;
    g.fillStyle = p.ground;
    g.fillRect(v.x0, v.y0, v.w, v.h);
    if (this.q.textures >= 2) {
      p.macro.setTransform(new DOMMatrix().scaleSelf(5, 2.5));
      g.globalAlpha = 0.55;
      g.fillStyle = p.macro;
      g.fillRect(v.x0, v.y0, v.w, v.h);
    }
    g.restore();
  }

  // 물 타일 목록·해안선·물 마스크/수심 텍스처를 지형이 바뀔 때만 다시 계산
  waterInfo() {
    const w = this.world;
    // 물·다리는 구조 변경(도로·철거)에서만 바뀐다 → 건물 성장마다 다시 계산하지 않음
    if (this._waterVer === w.structVersion && this._water) return this._water;
    this._waterVer = w.structVersion;
    const tiles = [], shore = [];
    const mg = this.tex.water.getContext('2d'), mimg = mg.createImageData(W, H), md = mimg.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (w.terrain[i] !== TERRAIN.WATER || w.road[i]) continue;
      md[i * 4 + 3] = 255;
      const sx = (x - y) * HW, sy = (x + y) * HH;
      tiles.push(sx, sy);
      const T = [sx, sy], R = [sx + HW, sy + HH], B = [sx, sy + TH], L = [sx - HW, sy + HH];
      const edges = [[R, B], [L, T], [B, L], [T, R]];
      DIRS.forEach(([dx, dy], k) => {
        const nx = x + dx, ny = y + dy;
        if (!w.inb(nx, ny)) return;
        if (w.terrain[w.idx(nx, ny)] !== TERRAIN.WATER) shore.push(edges[k][0][0], edges[k][0][1], edges[k][1][0], edges[k][1][1]);
      });
    }
    mg.putImageData(mimg, 0, 0);
    // 수심: 땅에서 멀어질수록 깊다 (BFS 거리) → 얕은 물은 청록, 깊은 물은 짙은 남색
    const dist = new Uint8Array(W * H).fill(255), q = [];
    for (let i = 0; i < W * H; i++) if (w.terrain[i] !== TERRAIN.WATER) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W;
      if (dist[i] >= 7) continue;
      for (const j of [x + 1 < W ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W < W * H ? i + W : -1, i - W]) {
        if (j >= 0 && dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); }
      }
    }
    const dg = this.tex.depth.getContext('2d'), dimg = dg.createImageData(W, H), dd = dimg.data;
    const SH = [[0, 0, 0, 0], [96, 200, 190, 190], [70, 170, 180, 120], [40, 120, 160, 60], [20, 70, 120, 40], [12, 45, 95, 90], [8, 34, 80, 130], [6, 28, 70, 160]];
    for (let i = 0; i < W * H; i++) {
      if (w.terrain[i] !== TERRAIN.WATER) continue;
      const c = SH[Math.min(7, dist[i])];
      dd[i * 4] = c[0]; dd[i * 4 + 1] = c[1]; dd[i * 4 + 2] = c[2]; dd[i * 4 + 3] = c[3];
    }
    dg.putImageData(dimg, 0, 0);
    if (this.q.water >= 4) this.roundWater();
    this._water = { tiles, shore };
    return this._water;
  }

  // 둥근 해안선(프로 이상): 타일당 s×s 텍셀 마스크. 물(1)/땅(0)을 타일 중심 격자에서 쌍선형 보간해
  // 0.5 등고선을 물가로 쓰면, 곧은 물가는 타일 경계 그대로이고 모서리만 둥글게 깎이거나 메워진다.
  // 도로·건물·구역이 있는 땅은 메우지 않는다(물이 그 위를 덮지 않도록). 같은 값으로 물가 거품 띠도 만든다
  roundWater() {
    const w = this.world;
    const s = Math.max(2, Math.min(8, Math.floor(1536 / Math.max(W, H))));
    const SW = W * s, SH = H * s;
    if (!this.tex.waterHi || this.tex.waterHi.width !== SW || this.tex.waterHi.height !== SH) {
      this.tex.waterHi = mk(SW, SH); this.tex.foam = mk(SW, SH);
    }
    const wv = new Float32Array(W * H), allow = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const water = w.terrain[i] === TERRAIN.WATER && !w.road[i];
      wv[i] = water ? 1 : 0;
      allow[i] = water || !(w.road[i] || w.rail[i] || w.bld[i] || w.zone[i]) ? 1 : 0;
    }
    // 마스크는 칸마다 주변 3×3의 물 배치로만 정해진다 → 어느 칸도 달라지지 않았으면 그려 둔 것을 그대로 쓴다 (땅 위의 건설은 대부분 여기 해당)
    const sig = new Uint16Array(W * H), old = this.tex.waterHi.sig;
    let same = !!old;
    for (let y = 0, i = 0; y < H; y++) {
      const a = (y > 0 ? y - 1 : 0) * W, b = y * W, c = (y + 1 < H ? y + 1 : y) * W;
      for (let x = 0; x < W; x++, i++) {
        if (allow[i]) {
          const l = x > 0 ? x - 1 : 0, r = x + 1 < W ? x + 1 : x;
          sig[i] = wv[a + l] | wv[a + x] << 1 | wv[a + r] << 2 | wv[b + l] << 3 | wv[b + x] << 4 | wv[b + r] << 5 | wv[c + l] << 6 | wv[c + x] << 7 | wv[c + r] << 8;
        }
        if (same && sig[i] !== old[i]) same = false;
      }
    }
    if (same) return;
    this.tex.waterHi.sig = sig;
    const mg = this.tex.waterHi.getContext('2d'), fg = this.tex.foam.getContext('2d');
    const mimg = mg.createImageData(SW, SH), fimg = fg.createImageData(SW, SH), md = mimg.data, fd = fimg.data;
    // 타일 단위로 먼저 거른다: 주변 3×3이 모두 물이면 통째로 채우고, 모두 땅이면 건너뛴다.
    // 보간은 물가 타일에서만 → 대부분이 넓은 바다·땅인 맵에서 계산량이 크게 준다
    for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
      const ti = oy * W + ox;
      if (!allow[ti]) continue;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        sum += wv[Math.min(H - 1, Math.max(0, oy + dy)) * W + Math.min(W - 1, Math.max(0, ox + dx))];
      }
      if (sum === 0) continue;
      if (sum === 9) {
        for (let py = oy * s; py < oy * s + s; py++) for (let px = ox * s; px < ox * s + s; px++) md[(py * SW + px) * 4 + 3] = 255;
        continue;
      }
      for (let py = oy * s; py < oy * s + s; py++) {
        const ty = (py + 0.5) / s - 0.5, iy = Math.floor(ty), fy = ty - iy;
        const y0 = Math.max(0, iy) * W, y1 = Math.min(H - 1, iy + 1) * W;
        for (let px = ox * s; px < ox * s + s; px++) {
          const tx = (px + 0.5) / s - 0.5, ix = Math.floor(tx), fx = tx - ix;
          const x0 = Math.max(0, ix), x1 = Math.min(W - 1, ix + 1);
          const a = wv[y0 + x0] + (wv[y0 + x1] - wv[y0 + x0]) * fx;
          const b = wv[y1 + x0] + (wv[y1 + x1] - wv[y1 + x0]) * fx;
          const v = a + (b - a) * fy;
          if (v <= 0.3) continue;
          const k = (py * SW + px) * 4;
          md[k + 3] = Math.round(smooth((v - 0.46) / 0.08) * 255);
          const f = 1 - Math.abs(v - 0.6) / 0.1;
          if (f > 0) { fd[k] = 240; fd[k + 1] = 248; fd[k + 2] = 252; fd[k + 3] = Math.round(f * 255); }
        }
      }
    }
    mg.putImageData(mimg, 0, 0);
    fg.putImageData(fimg, 0, 0);
  }

  // 물: 화면 크기 캔버스에 하늘 반사·물결·반짝임(최상: 수심 색·태양 반사)을 칠한 뒤
  // 물 마스크 텍스처로 잘라낸다. 수천 개 마름모로 clip 경로를 만드는 것보다 큰 맵에서 훨씬 싸다
  drawWater(g, v, Lt) {
    const { tiles, shore } = this.waterInfo();
    if (!tiles.length) return;
    let any = false, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let k = 0; k < tiles.length; k += 2) {
      const sx = tiles[k], sy = tiles[k + 1];
      if (sx + HW < v.x0 || sx - HW > v.x1 || sy + TH < v.y0 || sy > v.y1) continue;
      any = true;
      if (sx - HW < bx0) bx0 = sx - HW; if (sx + HW > bx1) bx1 = sx + HW;
      if (sy < by0) by0 = sy; if (sy + TH > by1) by1 = sy + TH;
    }
    if (!any) return;
    const cv = this.canvas, p = this.patterns(), t = this.time, Q = this.q;
    if (!this.wCv) { this.wCv = mk(1, 1); this.wCtx = this.wCv.getContext('2d'); }
    if (this.wCv.width !== cv.width || this.wCv.height !== cv.height) { this.wCv.width = cv.width; this.wCv.height = cv.height; }
    const wg = this.wCtx, z = this.cam.z, dpr = this.dpr;
    wg.setTransform(1, 0, 0, 1, 0, 0);
    wg.globalCompositeOperation = 'source-over'; wg.globalAlpha = 1;
    // 물이 보이는 구역만 지우고 칠하고 옮긴다 (그 밖은 마스크가 비어 있어 결과에 쓰이지 않는다)
    const padW = Q.water >= 4 ? TW : 2; // 둥근 물가는 이웃 땅 모서리까지 조금 메운다
    const fx0 = Math.max(v.x0, bx0 - padW), fy0 = Math.max(v.y0, by0 - padW);
    const fw = Math.min(v.x1, bx1 + padW) - fx0, fh = Math.min(v.y1, by1 + padW) - fy0;
    const rx = Math.max(0, Math.floor((fx0 - v.x0) * dpr * z) - 1), ry = Math.max(0, Math.floor((fy0 - v.y0) * dpr * z) - 1);
    const rw = Math.min(cv.width, Math.ceil((fx0 + fw - v.x0) * dpr * z) + 1) - rx, rh = Math.min(cv.height, Math.ceil((fy0 + fh - v.y0) * dpr * z) + 1) - ry;
    if (rw <= 0 || rh <= 0) return;
    wg.save();
    wg.beginPath(); wg.rect(rx, ry, rw, rh); wg.clip();
    wg.clearRect(rx, ry, rw, rh);
    wg.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.cw / 2 - this.cam.x * z), dpr * (this.ch / 2 - this.cam.y * z));
    this.wBase = wg.getTransform();
    const day = 1 - Lt.night, gold = Lt.golden;
    const grd = wg.createLinearGradient(0, v.y0, 0, v.y1);
    const top = [197 - gold * 167, 58 + gold * 10, 46 * day + 12 + gold * 8];
    grd.addColorStop(0, hsl(top[0], top[1], top[2]));
    grd.addColorStop(1, hsl(207, 68, 24 * day + 8));
    wg.fillStyle = grd;
    wg.fillRect(fx0, fy0, fw, fh);
    if (Q.water >= 3) { wg.globalAlpha = 0.85 * (0.55 + 0.45 * day); this.drawTex(wg, this.tex.depth, true); wg.globalAlpha = 1; }
    if (Q.water >= 5) this.drawReflections(wg, v, Lt);
    wg.globalCompositeOperation = 'soft-light';
    p.ripple.setTransform(new DOMMatrix([1.6, 0, 0, 0.55, t * 7, t * 2.5]));
    wg.globalAlpha = 0.5; wg.fillStyle = p.ripple; wg.fillRect(fx0, fy0, fw, fh);
    p.ripple2.setTransform(new DOMMatrix([2.3, 0, 0, 0.8, -t * 5, t * 3.5]));
    wg.globalAlpha = 0.32; wg.fillStyle = p.ripple2; wg.fillRect(fx0, fy0, fw, fh);
    if (Q.water >= 2 && Lt.sun > 0) {
      wg.globalCompositeOperation = 'lighter';
      p.sparkle.setTransform(new DOMMatrix([1, 0, 0, 0.5, t * 9, Math.sin(t * 0.7) * 6]));
      wg.globalAlpha = 0.55 * clamp01(Lt.sun / 0.2) * (0.6 + 0.4 * Math.sin(t * 5));
      wg.fillStyle = p.sparkle; wg.fillRect(fx0, fy0, fw, fh);
      if (Q.water >= 3) {
        // 태양 반사: 해가 있는 쪽(그림자 반대) 화면 위쪽에 넓고 부드러운 반사광
        const gx = v.x0 + v.w * (0.5 - Lt.dir[0] * 0.3), gy = v.y0 + v.h * (0.18 - Lt.dir[1] * 0.12), gr = Math.max(v.w, v.h) * 0.42;
        const sg = wg.createRadialGradient(gx, gy, 0, gx, gy, gr);
        const warm = Lt.golden;
        sg.addColorStop(0, `rgba(255,${240 - warm * 70 | 0},${210 - warm * 120 | 0},1)`);
        sg.addColorStop(1, 'rgba(255,240,210,0)');
        wg.globalAlpha = 0.28 * clamp01(Lt.sun / 0.15);
        wg.fillStyle = sg; wg.fillRect(fx0, fy0, fw, fh);
      }
    }
    wg.globalCompositeOperation = 'destination-in';
    wg.globalAlpha = 1;
    const round = Q.water >= 4 && this.tex.waterHi;
    this.drawTex(wg, round ? this.tex.waterHi : this.tex.water, !!round);
    wg.globalCompositeOperation = 'source-over';
    wg.restore();
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.wCv, rx, ry, rw, rh, rx, ry, rw, rh);
    g.restore();
    if (round) {
      // 물가 거품: 해안선을 따라가는 띠가 천천히 밀려왔다 빠진다
      g.save();
      g.globalAlpha = (0.42 + 0.18 * Math.sin(t * 1.7)) * (1 - Lt.night * 0.6);
      this.drawTex(g, this.tex.foam, true);
      g.restore();
    } else if (Q.water >= 2 && shore.length) {
      g.strokeStyle = `rgba(235,245,250,${(0.3 + 0.14 * Math.sin(t * 1.7)) * (1 - Lt.night * 0.6)})`;
      g.lineWidth = Q.water >= 3 ? 2.2 : 1.6;
      g.beginPath();
      for (let k = 0; k < shore.length; k += 4) {
        const ax = shore[k], ay = shore[k + 1];
        if (ax < v.x0 - TW || ax > v.x1 + TW || ay < v.y0 - TH || ay > v.y1 + TH) continue;
        g.moveTo(ax, ay); g.lineTo(shore[k + 2], shore[k + 3]);
      }
      g.stroke();
    }
  }

  // 물에 비친 건물(울트라): 물가 3칸 안의 건물 스프라이트를 바닥 중심선 기준으로 위아래 뒤집어
  // 물 캔버스에 그린다. 뒤이어 칠하는 물결(soft-light)이 반사를 흔들고, 물 마스크가 땅 위 부분을 잘라낸다.
  // 밤에는 야간판(켜진 창문)을 비춰 수면에 도시 불빛이 번진다
  drawReflections(wg, v, Lt) {
    const w = this.world;
    if (!this._refl || this._reflVer !== w.version) {
      this._reflVer = w.version;
      this._refl = w.buildings.filter((b) => {
        for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
          const i = y * W + x;
          if (w.waterProx[i] >= 0.5 || w.terrain[i] === TERRAIN.WATER) return true;
        }
        return false;
      });
    }
    if (!this._refl.length) return;
    wg.save();
    for (const b of this._refl) {
      const sp = this.spriteOf(b);
      const [sx, sy] = iso(b.x, b.y), yc = iso(b.x + b.w / 2, b.y + b.h / 2)[1];
      const left = sx - sp.ox, top = 2 * yc - (sy - sp.oy + sp.ch);
      if (left > v.x1 || left + sp.cw < v.x0 || top > v.y1 || top + sp.ch < v.y0) continue;
      wg.setTransform(this.wBase);
      wg.translate(0, 2 * yc); wg.scale(1, -1);
      wg.globalAlpha = 0.4;
      wg.drawImage(sp.canvas, left, sy - sp.oy, sp.cw, sp.ch);
      if (Lt.night > 0.004) {
        wg.globalAlpha = 0.4 * Lt.night;
        wg.drawImage(nightSprite(sp).canvas, left, sy - sp.oy, sp.cw, sp.ch);
      }
    }
    wg.restore();
  }

  // 지형 조명(최상): 지면 명암 노이즈의 기울기로 언덕 음영을, 물가는 촉촉하게 진한 색을 만든 1px/타일 텍스처
  lightInfo() {
    const w = this.world;
    if (this._lightVer === w.structVersion) return;
    this._lightVer = w.structVersion;
    const g = this.tex.light.getContext('2d'), img = g.createImageData(W, H), d = img.data, sh = w.shade;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (w.terrain[i] === TERRAIN.WATER) continue;
      const gx = sh[x + 1 < W ? i + 1 : i] - sh[x > 0 ? i - 1 : i], gy = sh[y + 1 < H ? i + W : i] - sh[y > 0 ? i - W : i];
      const l = Math.max(40, Math.min(216, 128 - (gx + gy) * 210 + (sh[i] - 0.5) * 40));
      const wet = w.waterProx[i];
      d[i * 4] = l - wet * 26; d[i * 4 + 1] = l - wet * 6; d[i * 4 + 2] = l - wet * 22; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  spriteOf(b) {
    const k = b.level * 2 + (b.abandoned ? 1 : 0);
    if (b._sp !== null && b._spk === k) return b._sp;
    b._spk = k;
    return (b._sp = this.pickSprite(b));
  }
  pickSprite(b) {
    return b.def ? buildingSprite(b.type, false, b.level || 1) : zoneSprite(b.zone, b.level, b.seed % (this.q.detail >= 6 ? 10 : 6), b.abandoned);
  }

  // 건물 그림자: 각 상자의 바닥과, 태양 반대 방향으로 높이만큼 밀어낸 윗면을 잇는 볼록 다각형
  // 최상(shadows 3): 건물 바닥 둘레에 접지 그림자(앰비언트 오클루전)를 한 번 더 깔아 땅에 붙어 보이게 한다
  // 그림자가 드리울 수 있는 범위(월드 좌표). 접지 그림자(0.16칸)까지 포함
  shadowBounds(b, sp, Lt) {
    let q = sp.bb;
    if (!q) {
      q = sp.bb = [0, 0, b.w, b.h, 0];
      for (const bx of sp.boxes) { if (bx[0] < q[0]) q[0] = bx[0]; if (bx[1] < q[1]) q[1] = bx[1]; if (bx[2] > q[2]) q[2] = bx[2]; if (bx[3] > q[3]) q[3] = bx[3]; if (bx[4] > q[4]) q[4] = bx[4]; }
    }
    const dx = Lt.dir[0] * q[4] * Lt.k, dy = Lt.dir[1] * q[4] * Lt.k, e = 0.2;
    const x0 = b.x + q[0] - e + Math.min(0, dx), x1 = b.x + q[2] + e + Math.max(0, dx), y0 = b.y + q[1] - e + Math.min(0, dy), y1 = b.y + q[3] + e + Math.max(0, dy);
    return [(x0 - y1) * HW, (x0 + y0) * HH, (x1 - y0) * HW, (x1 + y1) * HH];
  }

  // 그림자 흐림이 번지는 거리(화면 픽셀): 구역만 다시 그릴 때 이만큼 넓게 계산해야 경계가 맞는다
  shadowPad() {
    const S = this.q.shadows, z = this.cam.z, bk = S >= 4 ? 1.6 : 1;
    if (S < 2) return 2;
    return Math.ceil(3 * Math.max(S >= 3 ? Math.max(1.5, z * 3.2) * bk : 0, Math.max(1, z * 1.6) * bk) / (S < 4 ? 0.5 : 1)) + 4;
  }

  // R: 다시 그릴 화면 구역 [x0,y0,x1,y1] (픽셀). null 이면 화면 전체
  drawShadows(g, v, Lt, R = null) {
    const [ux, uy] = Lt.dir, k = Lt.k;
    const soft = this.q.shadows >= 2, ao = this.q.shadows >= 3;
    const list = [];
    for (const b of this.world.buildings) {
      const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH;
      if (sx < v.x0 - 260 || sx > v.x1 + 160 || sy < v.y0 - 160 || sy > v.y1 + 260) continue;
      const q = this.shadowBounds(b, this.spriteOf(b), Lt);
      if (q[2] < v.x0 || q[0] > v.x1 || q[3] < v.y0 || q[1] > v.y1) continue;
      list.push(b);
    }
    const P = (x, y) => [(x - y) * HW, (x + y) * HH];
    // 그림자는 화면 크기 보조 캔버스에 불투명하게 칠한 뒤 알파로 한 번에 합성한다.
    // 다각형마다 따로 fill: 하나의 거대한 경로(겹치는 부분 경로 수천 개)를 채우는 것보다 측정상 약 20배 빠르다
    // (각 그림자 다각형은 볼록 → 브라우저의 볼록 다각형 고속 경로를 탄다)
    // 프로 이상은 그림자를 화면 해상도 그대로 만들어 가장자리가 계단지지 않는다 (흐림은 해상도에 맞춰 키움)
    const res = soft && this.q.shadows < 4 ? 0.5 : 1, bk = soft && res === 1 ? 1.6 : 1;
    const E = R && [Math.floor(R[0] * res), Math.floor(R[1] * res), Math.ceil(R[2] * res), Math.ceil(R[3] * res)]; // 보조 캔버스에서의 구역
    const prep = () => {
      const cv = this.canvas, w2 = Math.ceil(cv.width * res), h2 = Math.ceil(cv.height * res);
      if (!this.shCv) { this.shCv = mk(w2, h2); this.shCtx = this.shCv.getContext('2d'); }
      if (this.shCv.width !== w2 || this.shCv.height !== h2) { this.shCv.width = w2; this.shCv.height = h2; }
      const sg = this.shCtx;
      if (!E) { sg.restore(); sg.save(); } // 앞서 구역을 잘라 둔 상태를 푼다
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.globalAlpha = 1; sg.globalCompositeOperation = 'source-over'; sg.filter = 'none';
      if (E) { // 그 구역 밖은 건드리지 않는다
        sg.restore(); sg.save();
        sg.setTransform(1, 0, 0, 1, 0, 0);
        sg.beginPath(); sg.rect(E[0], E[1], E[2] - E[0], E[3] - E[1]); sg.clip();
      }
      sg.clearRect(0, 0, w2, h2);
      const s = this.dpr * this.cam.z * res;
      sg.setTransform(s, 0, 0, s, this.dpr * (this.cw / 2 - this.cam.x * this.cam.z) * res, this.dpr * (this.ch / 2 - this.cam.y * this.cam.z) * res);
      sg.fillStyle = this.q.fx ? 'rgb(14,20,36)' : 'rgb(18,30,62)';
      return sg;
    };
    // 흐림은 칠한 결과 전체에 한 번만 (보조 캔버스 → 흐림 캔버스) 적용
    const flush = (blurPx, alpha) => {
      let src = this.shCv;
      if (blurPx > 0) {
        if (!this.shBlur) { this.shBlur = mk(src.width, src.height); this.shBlurCtx = this.shBlur.getContext('2d'); }
        if (this.shBlur.width !== src.width || this.shBlur.height !== src.height) { this.shBlur.width = src.width; this.shBlur.height = src.height; }
        const bg = this.shBlurCtx;
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.clearRect(0, 0, src.width, src.height);
        bg.filter = `blur(${blurPx.toFixed(1)}px)`;
        if (E) bg.drawImage(src, E[0], E[1], E[2] - E[0], E[3] - E[1], E[0], E[1], E[2] - E[0], E[3] - E[1]);
        else bg.drawImage(src, 0, 0);
        bg.filter = 'none';
        src = this.shBlur;
      }
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = alpha;
      g.drawImage(src, 0, 0, this.canvas.width, this.canvas.height);
      g.restore();
    };
    if (ao) {
      const sg = prep();
      const e = 0.16;
      for (const b of list) {
        const sp = this.spriteOf(b);
        if (!sp.boxes.length || !sp.boxes.some((bx) => bx[4] > 6)) continue;
        // 실제 상자들의 바닥 범위를 조금 넓혀 접지 그림자로
        let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
        for (const bx of sp.boxes) { if (bx[0] < x0) x0 = bx[0]; if (bx[1] < y0) y0 = bx[1]; if (bx[2] > x1) x1 = bx[2]; if (bx[3] > y1) y1 = bx[3]; }
        const pts = [P(b.x + x0 - e, b.y + y0 - e), P(b.x + x1 + e, b.y + y0 - e), P(b.x + x1 + e, b.y + y1 + e), P(b.x + x0 - e, b.y + y1 + e)];
        sg.beginPath();
        sg.moveTo(pts[0][0], pts[0][1]); for (let n = 1; n < 4; n++) sg.lineTo(pts[n][0], pts[n][1]);
        sg.fill();
      }
      flush(Math.max(1.5, this.cam.z * 3.2) * bk, 0.4 * (1 - Lt.night * 0.4));
    }
    if (Lt.shadowA <= 0.01) return;
    const sg = prep();
    for (const b of list) {
      const sp = this.spriteOf(b);
      for (const [x0, y0, x1, y1, h] of sp.boxes) {
        const dx = ux * h * k, dy = uy * h * k;
        const pts = [[x0, y1], [x1, y1], [x1 + dx, y1 + dy], [x1 + dx, y0 + dy], [x0 + dx, y0 + dy], [x0, y0]];
        sg.beginPath();
        for (let n = 0; n < 6; n++) {
          const px = (b.x + pts[n][0] - b.y - pts[n][1]) * HW, py = (b.x + pts[n][0] + b.y + pts[n][1]) * HH;
          if (n) sg.lineTo(px, py); else sg.moveTo(px, py);
        }
        sg.fill();
      }
    }
    if (this.q.shadows >= 5) this.treeShadows(sg, v, Lt);
    flush(soft ? Math.max(1, this.cam.z * 1.6) * bk : 0, Lt.shadowA);
  }

  // 나무 그림자(울트라): 나무 스프라이트에 굽지 않고, 해의 방향·고도에 맞춰 수관(잎 덩어리)의 그림자를
  // 땅에 투영한다 — 아침엔 길게 서쪽으로, 한낮엔 짧게. 땅 위의 원은 화면에서 축 정렬 타원이 된다(rx=r√2·HW, ry=r√2·HH)
  treeShadows(sg, v, Lt) {
    const w = this.world, k = Lt.k, [ux, uy] = Lt.dir, z = this.cam.z;
    const [d0, d1, e0, e1] = this.visRange(v, 0, 2);
    const fine = z > 0.7;
    for (let d = d0; d <= d1; d++) {
      const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
      for (let x = xa; x <= xb; x++) {
        const y = d - x, i = y * W + x;
        if (!w.tree[i]) continue;
        const spots = fine ? treeSpots(this.q.detail >= 6 ? treeHash(x, y) : (x * 31 + y * 17) % 8) : [[0.5, 0.5, 1]];
        for (const [px, py, s] of spots) {
          const r = 0.22 * s;
          for (const f of TREE_SH) { // 줄기 밑동 → 수관 순으로 이어 그림자가 나무에서 떨어져 보이지 않게
            const hgt = 14 * s * f, rr = r * 1.414 * (f < 0.3 ? 0.3 : 0.7 + 0.3 * f);
            const gx = x + px + ux * hgt * k, gy = y + py + uy * hgt * k;
            sg.beginPath();
            sg.ellipse((gx - gy) * HW, (gx + gy) * HH, rr * HW, rr * HH, 0, 0, Math.PI * 2);
            sg.fill();
          }
        }
      }
    }
  }

  // ───────── 차량 ─────────
  updateCars(dt, simSpeed) {
    const w = this.world, game = this.game;
    if (!this._roadList || this._roadVer !== game.state.day + '|' + w.version) {
      this._roadVer = game.state.day + '|' + w.version;
      const list = [], cum = [];
      let acc = 0;
      for (let i = 0; i < w.N; i++) if (w.road[i] && w.connected[i] && w.traffic[i] > 0.5) { acc += w.traffic[i]; list.push(i); cum.push(acc); }
      this._roadList = list; this._roadCum = cum; this._roadAcc = acc;
    }
    const target = Math.min(this.q.cars, Math.round((game.trafficTotal || 0) / 22));
    const mult = simSpeed === 0 ? 0 : 1;
    // 스폰
    let spawn = Math.min(6, target - this.cars.length);
    while (spawn-- > 0 && this._roadList.length) {
      const r = Math.random() * this._roadAcc;
      let lo = 0, hi = this._roadCum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (this._roadCum[mid] < r) lo = mid + 1; else hi = mid; }
      const i = this._roadList[lo];
      const truck = Math.random() < Math.min(0.5, w.freight[i] / (w.traffic[i] + 1));
      let type = pickVehicle(truck);
      if (w.road[i] === ROAD.ALLEY && TYPES[type].L > 0.21) type = truck ? 'box' : 'van'; // 골목에는 큰 차가 다니지 않는다
      this.cars.push({ i, j: -1, t: 0, prev: -1, life: 12 + Math.random() * 40, type, look: (Math.random() * 1000) | 0, pull: 0,
        speed: (1.4 + Math.random() * 0.8) * (TYPES[type].L > 0.17 ? 0.88 : 1) });
    }
    if (this.cars.length > target + 20) this.cars.length = Math.max(0, target);
    // 소방차·구급차가 다가오면 오른쪽으로 비켜 서행하고, 서 있는 소방차 앞에서는 멈춘다
    const { hot, stop } = this.emergency, hold = this.q.carDetail >= 3 ? 0.98 : 0.35;
    // 앞차와 겹치지 않게 간격을 둔다: 칸마다 그 칸을 지나는 차를 모아 앞차만 본다
    const at = this._carAt ||= new Map();
    at.clear();
    for (const c of this.cars) { const a = at.get(c.i); if (a) a.push(c); else at.set(c.i, [c]); }
    const close = (c) => {
      const L = TYPES[c.type].L + 0.05;
      for (const o of at.get(c.i)) if (o !== c && o.i === c.i && o.j === c.j && o.t > c.t && o.t - c.t < L + TYPES[o.type].L) return true;
      const a = at.get(c.j);
      if (a) for (const o of a) if (o.prev === c.i && o.i === c.j && 1 - c.t + o.t < L + TYPES[o.type].L) return true;
      return false;
    };
    for (let k = this.cars.length - 1; k >= 0; k--) {
      const c = this.cars[k];
      if (!w.road[c.i]) { this.cars.splice(k, 1); continue; }
      if (c.j < 0 || !w.road[c.j]) {
        c.j = this.nextRoad(c.i, c.prev);
        if (c.j < 0) { this.cars.splice(k, 1); continue; }
      }
      const cong = Math.max(game.congestion(c.i), game.congestion(c.j));
      const slow = cong > 1 ? 1 / (1 + (cong - 1) * 2) : 1;
      if (c.pull > 0 || hot.size) c.pull = clamp01(c.pull + (hot.has(c.i) ? 4 : -1.5) * dt * mult);
      const t0 = c.t;
      // 서로 물려 영영 서 있지 않도록 2초 넘게 막히면 잠깐 그냥 지나간다
      if (c.pass > 0) c.pass -= dt * mult;
      else if (mult && close(c)) { c.stuck = (c.stuck || 0) + dt; if (c.stuck < 2) continue; c.stuck = 0; c.pass = 1.5; }
      else c.stuck = 0;
      c.t += dt * c.speed * slow * mult * (ROAD_TYPES[w.road[c.i]].speed || 1) * (1 - c.pull * 0.75);
      if (stop.size && stop.has(c.j) && !stop.has(c.i) && t0 <= hold) c.t = Math.min(c.t, hold);
      while (c.t >= 1) {
        c.t -= 1; c.prev = c.i; c.i = c.j; c.life--;
        c.j = this.nextRoad(c.i, c.prev);
        if (c.j < 0 || c.life <= 0) { this.cars.splice(k, 1); break; }
      }
    }
  }

  nextRoad(i, prev) {
    const w = this.world, x = i % W, y = (i / W) | 0;
    const opts = [];
    let sum = 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!w.inb(nx, ny)) continue;
      const j = w.idx(nx, ny);
      if (!w.road[j] || j === prev || this.emergency.stop.has(j)) continue;
      const wt = w.traffic[j] + 2;
      opts.push([j, wt]); sum += wt;
    }
    if (!opts.length) return prev >= 0 && w.road[prev] ? prev : -1;
    let r = Math.random() * sum;
    for (const [j, wt] of opts) { r -= wt; if (r <= 0) return j; }
    return opts[0][0];
  }

  carPos(c) {
    const ax = (c.i % W) + 0.5, ay = ((c.i / W) | 0) + 0.5;
    const bx = (c.j % W) + 0.5, by = ((c.j / W) | 0) + 0.5;
    const dx = bx - ax, dy = by - ay;
    const lane = 0.17 + 0.09 * (c.pull || 0);
    return { x: ax + dx * c.t - dy * lane, y: ay + dy * c.t + dx * lane, dx, dy };
  }

  // 울트라: 차는 칸 c.i 안을 '들어온 변 → 나갈 변'으로 지나간다. 꺾을 때는 안쪽 모서리를 중심으로 한 원호를 그려
  // 굽은 도로의 차선과 겹치고, 진행 방향(hx,hy)도 연속으로 돈다
  carPose(c, ln = 0.17 + 0.09 * (c.pull || 0)) {
    const cx = (c.i % W) + 0.5, cy = ((c.i / W) | 0) + 0.5, t = c.t;
    const ox = (c.j % W) + 0.5 - cx, oy = ((c.j / W) | 0) + 0.5 - cy;                       // 나갈 방향
    let ix = ox, iy = oy;                                                                   // 들어온 진행 방향
    if (c.prev >= 0) { ix = cx - ((c.prev % W) + 0.5); iy = cy - (((c.prev / W) | 0) + 0.5); }
    if (Math.abs(ix) + Math.abs(iy) !== 1) { ix = ox; iy = oy; }
    if (ix === ox && iy === oy) return { x: cx + ox * (t - 0.5) - oy * ln, y: cy + oy * (t - 0.5) + ox * ln, hx: ox, hy: oy };
    if (ix === -ox && iy === -oy) { // 되돌아가기: 반원
      const a = Math.PI * t, f = -0.5 + 0.3 * Math.sin(a), l = ln * Math.cos(a);
      const hx = ix * Math.cos(a) + iy * Math.sin(a), hy = iy * Math.cos(a) - ix * Math.sin(a);
      return { x: cx + ix * f - iy * l, y: cy + iy * f + ix * l, hx, hy };
    }
    const ax = cx - ix * 0.5 - iy * ln, ay = cy - iy * 0.5 + ix * ln, bx = cx + ox * 0.5 - oy * ln, by = cy + oy * 0.5 + ox * ln;
    const kx = cx - ix * 0.5 + ox * 0.5, ky = cy - iy * 0.5 + oy * 0.5;                      // 안쪽 모서리
    const a = (Math.PI / 2) * t, ca = Math.cos(a), sa = Math.sin(a);
    return { x: kx + (ax - kx) * ca + (bx - kx) * sa, y: ky + (ay - ky) * ca + (by - ky) * sa, hx: ix * ca + ox * sa, hy: iy * ca + oy * sa };
  }

  // 전조등(울트라): 길 위에 진행 방향으로 길게 깔리는 빛 + 앞뒤 등
  drawBeam(g, T, c, n) {
    const { hx, hy } = c, ax = (hx - hy) * HW, ay = (hx + hy) * HH, bx = (-hy - hx) * HW, by = (hx - hy) * HH;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.34 * n;
    g.transform(ax, ay, bx, by, ...iso(c.px + hx * (c.L + 0.28), c.py + hy * (c.L + 0.28)));
    g.drawImage(T.beam, -0.36, -0.17, 0.72, 0.34);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    if (hx + hy > -0.2) { g.globalAlpha = 0.8 * n; g.drawImage(T.beam, c.front[0] - 4, c.front[1] - 3, 8, 6); }
    if (hx + hy < 0.2) { g.globalAlpha = 0.75 * n; g.drawImage(T.red, c.back[0] - 4, c.back[1] - 3, 8, 6); }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  drawCar(g, c, Lt) {
    if (c.em) { this.emergency.draw(g, c, Lt); return; }
    if (this.q.carDetail >= 3) { drawVehicle(this, g, c, this.carPose(c), Lt); return; }
    const p = this.carPos(c);
    drawVehicle(this, g, c, { x: p.x, y: p.y, hx: Math.sign(p.dx), hy: Math.sign(p.dy) }, Lt, true);
  }

  // ───────── 파티클 ─────────
  emit(wx, wy, dark = false, big = 1) {
    if (this.particles.length > this.q.particles) return;
    this.particles.push({ x: wx + (Math.random() - 0.5) * 3, y: wy, vx: 4 + Math.random() * 5, vy: -10 - Math.random() * 6,
      life: 0, max: 2.5 + Math.random() * 1.5, r: (2.5 + Math.random() * 2) * big, dark });
  }
  updateParticles(dt) {
    for (let k = this.particles.length - 1; k >= 0; k--) {
      const p = this.particles[k];
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 3;
      if (p.life > p.max) this.particles.splice(k, 1);
    }
  }

  // ───────── 메인 렌더 ─────────
  render(dt, simSpeed) {
    // 카메라를 화면 픽셀 눈금에 맞춰 그린다(최대 반 픽셀): 화면을 옮길 때 이미 그린 지면을 그대로 밀어 쓸 수 있다
    const cam = this.cam, { x, y } = cam, k = this.dpr * cam.z;
    this.offX = Math.round(this.dpr * (this.cw / 2 - x * cam.z)); this.offY = Math.round(this.dpr * (this.ch / 2 - y * cam.z));
    cam.x = (this.dpr * this.cw / 2 - this.offX) / k; cam.y = (this.dpr * this.ch / 2 - this.offY) / k;
    this.frameNo++;
    try { this.renderFrame(dt, simSpeed); } finally { cam.x = x; cam.y = y; }
  }

  // ───────── 지면 레이어 (지면 + 질감 + 그림자) ─────────
  // 화면 크기 캔버스 두 장: gnd = 그림자 없는 지면, layer = 그림자까지 얹은 결과.
  //  · 그대로면 재사용, 해가 움직이면 그림자만, 칸·건물이 바뀌면 그 둘레만, 카메라가 옮겨가면 밀어 쓰고 새로 드러난 띠만 그린다
  //  · 움직이는 중에는 청크 캐시(밉맵)로 빠르게, 멈추면 확대된 경우 타일 단위로 선명하게 — 한 번에 하지 않고 가로 띠로 나눠 몇 프레임에 걸쳐
  updateLayer(v, Lt) {
    const Q = this.q, z = this.cam.z, w = this.world, cw = this.canvas.width, ch = this.canvas.height;
    const zd = z * this.dpr, ox = this.offX, oy = this.offY;
    const shadowOn = (Q.shadows && Lt.shadowA > 0.01) || Q.shadows >= 3;
    const camKey = `${ox}|${oy}|${z}`, moving = camKey !== this.lastCamKey;
    this.lastCamKey = camKey;
    const useCache = moving || zd <= Q.cacheZoom * 1.1;
    const base = `${z}|${this.dpr}|${cw}|${ch}|${this.qName}`;
    const shKey = shadowOn ? `${Math.round(Math.atan2(Lt.dir[1], Lt.dir[0]) * (Q.fx ? 70 : 100))},${Math.round(Lt.k * 4000)},${Math.round(Lt.shadowA * 40)},${Math.round(Lt.night * 20)}` : 0;
    if (!this.layer) { this.layer = mk(1, 1); this.lctx = this.layer.getContext('2d'); }
    if (this.layer.width !== cw || this.layer.height !== ch) { this.layer.width = cw; this.layer.height = ch; this.lay = null; }
    if (shadowOn && !this.gnd) { this.gnd = mk(1, 1); this.gctx = this.gnd.getContext('2d'); this.lay = null; }
    if (shadowOn && (this.gnd.width !== cw || this.gnd.height !== ch)) { this.gnd.width = cw; this.gnd.height = ch; this.lay = null; }
    let L = this.lay;
    const touched = w.touched, dirty = this.dirty;
    this.dirty = [];
    const full = [0, 0, cw, ch], dx = L ? ox - L.ox : 0, dy = L ? oy - L.oy : 0, moved = dx !== 0 || dy !== 0;
    const paintAll = () => {
      L = this.lay = { base, shKey, ox, oy, sharp: !moving, gnd: true, band: 0, redo: false, lt: { ...Lt }, late: 0, wait: 0, next: null };
      L.redo = this.paintLayer(full, v, Lt, useCache, shadowOn, true) > 0;
      touched.length = 0;
    };
    if (!L || L.base !== base || L.redo || !dirty || touched.length >= 60 || (moved && (Math.abs(dx) > cw * 0.6 || Math.abs(dy) > ch * 0.6)) || !L.shKey !== !shKey) return paintAll();
    // 옮기거나 선명하게 다듬는 중에는 그리던 햇빛 각도를 잠깐(최대 1초) 유지한다: 해가 한 눈금 움직일 때마다 전체를 다시 그리지 않게
    const busy = moved || !L.sharp;
    if (busy) L.next = null;
    if (L.shKey === shKey) { L.late = L.wait = 0; L.next = null; }
    else if (!busy || L.late++ >= 60) { // 해만 움직였다: 지면은 그대로 두고 그림자만
      if (!L.gnd || busy) return paintAll();
      // 한 프레임에 다 그리면 그 프레임만 크게 끊긴다 → 보이지 않는 캔버스에 가로 띠로 나눠 그리고, 다 되면 통째로 바꾼다.
      // 도중에 칸이나 건물이 바뀌면 처음부터 다시 (계속 바뀌는 빠른 배속에서는 60프레임 뒤에 한 번에 그린다)
      if (dirty.length || touched.length) L.next = null;
      else {
        const N = L.next || (L.next = { shKey, lt: { ...Lt }, band: 0 }), n = 8;
        if (!this.nextCv) { this.nextCv = mk(1, 1); this.nextCtx = this.nextCv.getContext('2d'); }
        if (this.nextCv.width !== cw || this.nextCv.height !== ch) { this.nextCv.width = cw; this.nextCv.height = ch; }
        const swap = () => { const c = this.layer, x = this.lctx; this.layer = this.nextCv; this.lctx = this.nextCtx; this.nextCv = c; this.nextCtx = x; };
        swap();
        this.paintLayer([0, Math.floor(ch * N.band / n), cw, Math.floor(ch * (N.band + 1) / n)], v, N.lt, useCache, shadowOn, false);
        if (++N.band === n) { L.shKey = N.shKey; L.lt = N.lt; L.late = L.wait = 0; L.next = null; } else swap();
      }
      if (L.shKey !== shKey && ++L.wait >= 60) {
        L.shKey = shKey; L.lt = { ...Lt }; L.next = null; L.wait = 0;
        this.paintLayer(full, v, Lt, useCache, shadowOn, false);
      }
    }
    Lt = L.lt; // 부분만 다시 그릴 때는 나머지를 그릴 때와 똑같은 햇빛으로 (이음매가 생기지 않게)
    const rects = [];
    if (moved) {
      this.scrollLayer(dx, dy, shadowOn);
      L.ox = ox; L.oy = oy; L.gnd = false; L.sharp = false; L.band = 0;
      const m = shadowOn ? this.shadowPad() : 0; // 예전 화면 끝은 바깥 그림자의 번짐이 빠져 있어 그만큼 겹쳐 그린다
      if (dx) rects.push(dx > 0 ? [0, 0, Math.min(cw, dx + m), ch] : [Math.max(0, cw + dx - m), 0, cw, ch]);
      if (dy) rects.push(dy > 0 ? [0, 0, cw, Math.min(ch, dy + m)] : [0, Math.max(0, ch + dy - m), cw, ch]);
    }
    // 바뀐 칸·건물 둘레
    const add = (x0, y0, x1, y1, pad) => {
      const r = [Math.max(0, Math.floor(x0 * zd + ox - pad)), Math.max(0, Math.floor(y0 * zd + oy - pad)), Math.min(cw, Math.ceil(x1 * zd + ox + pad)), Math.min(ch, Math.ceil(y1 * zd + oy + pad))];
      if (r[2] <= r[0] || r[3] <= r[1]) return;
      for (const q of rects) if (r[0] >= q[0] && r[1] >= q[1] && r[2] <= q[2] && r[3] <= q[3]) return;
      rects.push(r);
    };
    const tr = shadowOn && Q.shadows >= 5 ? 2 : 0; // 나무 그림자가 뻗는 칸 수
    for (const i of dirty) { const x = i % W, y = (i / W) | 0; add((x - y - 2 - tr) * HW, (x + y - 1 - tr) * HH, (x - y + 2 + tr) * HW, (x + y + 3 + tr) * HH, 4 + (tr ? this.shadowPad() : 0)); }
    if (shadowOn && touched.length) {
      const pad = this.shadowPad();
      for (const [b, lv] of touched) for (const l of b.level === lv ? [lv] : [lv, b.level]) {
        const q = this.shadowBounds(b, this.pickSprite({ ...b, level: l, abandoned: false }), Lt);
        add(q[0], q[1], q[2], q[3], pad);
      }
    }
    touched.length = 0;
    let area = 0;
    for (const r of rects) area += (r[2] - r[0]) * (r[3] - r[1]);
    if (rects.length > 24 || area > cw * ch * 0.7) return paintAll();
    for (const r of rects) if (this.paintLayer(r, v, Lt, useCache, shadowOn, true) > 0) L.redo = true;
    // 멈춘 뒤에는 축소 상태라도 한 번 다듬는다: 반 해상도 그림자가 민 거리만큼 어긋난 것까지 바로잡혀 처음부터 그린 화면과 같아진다
    if (!moving && !L.sharp) {
      const n = 6, y0 = Math.floor(ch * L.band / n), y1 = Math.floor(ch * (L.band + 1) / n);
      if (this.paintLayer([0, y0, cw, y1], v, Lt, useCache, shadowOn, true) > 0) L.redo = true;
      if (++L.band === n) { L.sharp = true; L.gnd = true; }
    }
  }

  // 레이어를 (dx,dy) 픽셀 민다. 그림자가 있으면 gnd 캔버스에 옮겨 그린 뒤 두 장의 역할을 맞바꾼다
  scrollLayer(dx, dy, swap) {
    const src = this.layer, tg = swap ? this.gctx : this.lctx;
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.globalCompositeOperation = 'copy';
    tg.drawImage(src, dx, dy);
    tg.globalCompositeOperation = 'source-over';
    if (swap) { this.layer = this.gnd; this.gnd = src; const c = this.lctx; this.lctx = this.gctx; this.gctx = c; }
  }

  // 레이어의 구역 R(픽셀)을 다시 그린다. ground=false 면 지면은 그대로 두고 그림자만. 아직 못 만든 청크 수를 돌려준다
  paintLayer(R, v, Lt, useCache, shadowOn, ground) {
    const Q = this.q, cw = this.canvas.width, ch = this.canvas.height, zd = this.cam.z * this.dpr, ox = this.offX, oy = this.offY;
    const all = R[0] === 0 && R[1] === 0 && R[2] === cw && R[3] === ch;
    const begin = (g) => {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (!all) { g.beginPath(); g.rect(R[0], R[1], R[2] - R[0], R[3] - R[1]); g.clip(); }
      g.clearRect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
    };
    const viewOf = (x0, y0, x1, y1) => { const q = { x0: (x0 - ox) / zd, y0: (y0 - oy) / zd, x1: (x1 - ox) / zd, y1: (y1 - oy) / zd }; q.w = q.x1 - q.x0; q.h = q.y1 - q.y0; return q; };
    let pending = 0;
    const lg = shadowOn ? this.gctx : this.lctx;
    if (ground) {
      const rv = all ? v : viewOf(R[0] - 4 * zd - 2, R[1] - 4 * zd - 2, R[2] + 4 * zd + 2, R[3] + 4 * zd + 2);
      begin(lg);
      lg.setTransform(zd, 0, 0, zd, ox, oy);
      if (useCache) {
        this.drawTex(lg, this.tex.base, false); // 청크가 늦게 와도 빈 곳이 보이지 않게 바탕색 먼저
        pending = this.drawChunks(lg, rv, zd);
      } else {
        const [d0, d1, e0, e1] = this.visRange(rv);
        const each = (f) => {
          for (let d = d0; d <= d1; d++) {
            const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
            for (let x = xa; x <= xb; x++) { const y = d - x; f(y * W + x, (x - y) * HW, d * HH, x, y); }
          }
        };
        each((i, sx, sy, x, y) => this.drawGroundTile(lg, i, x, y, sx, sy));
        if (Q.curves) this.smoothGround(lg, each);
        this.groundDetail(lg, each, zd);
      }
      if (Q.textures) this.drawTexture(lg, rv);
      if (Q.textures >= 3) {
        this.lightInfo();
        lg.save(); this.clipMap(lg);
        lg.globalCompositeOperation = 'soft-light'; lg.globalAlpha = 0.7;
        this.drawTex(lg, this.tex.light, true);
        lg.restore();
      }
      lg.restore();
    }
    if (shadowOn) {
      const g = this.lctx;
      begin(g);
      g.drawImage(this.gnd, 0, 0);
      g.setTransform(zd, 0, 0, zd, ox, oy);
      if (all) this.drawShadows(g, v, Lt);
      else {
        const m = this.shadowPad(), E = [Math.max(0, R[0] - m), Math.max(0, R[1] - m), Math.min(cw, R[2] + m), Math.min(ch, R[3] + m)];
        this.drawShadows(g, viewOf(E[0], E[1], E[2], E[3]), Lt, E);
      }
      g.restore();
    }
    return pending;
  }

  renderFrame(dt, simSpeed) {
    this.time += dt;
    const g = this.ctx, w = this.world, z = this.cam.z, dpr = this.dpr, Q = this.q;
    this.updateLight(dt, simSpeed);
    const Lt = this.light;
    this.snowA = this.gpu ? Math.round(this.wx.cover * 50) / 50 : 0;
    this.snowLeft = 10;
    if (this.snowPart) { this.snowPart = false; this.snowGen++; }
    this.updateGroundCache();
    this.updateOverlayCache(false);
    this.emergency.update(dt, simSpeed);
    this.updateCars(dt, simSpeed);
    this.trains.update(this.game, dt, simSpeed, Q.cars ? 10 : 2);
    this.movers.update(this.game, dt, simSpeed);
    this.updateParticles(dt);
    const mutiny = this.game.state.mutiny;
    this.strikes.update(dt); this.strikes.shakeCanvas(this.canvas);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = Lt.night ? this.dim(27, 42, 58) : '#1b2a3a';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.cw / 2 - this.cam.x * z), dpr * (this.ch / 2 - this.cam.y * z));
    g.imageSmoothingEnabled = true;

    // 뷰 경계(월드 좌표)
    const vx0 = this.cam.x - this.cw / 2 / z, vx1 = this.cam.x + this.cw / 2 / z;
    const vy0 = this.cam.y - this.ch / 2 / z, vy1 = this.cam.y + this.ch / 2 / z;
    const v = this.view = { x0: vx0, x1: vx1, y0: vy0, y1: vy1, w: vx1 - vx0, h: vy1 - vy0 };
    const visible = (sx, sy, top = 0) => sx + HW >= vx0 && sx - HW <= vx1 && sy + TH >= vy0 && sy - top <= vy1;

    // 1) 지면 + 질감 + 그림자 (바뀐 곳만 다시 그리는 화면 크기 캐시)
    this.updateLayer(v, Lt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer, 0, 0);
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.cw / 2 - this.cam.x * z), dpr * (this.ch / 2 - this.cam.y * z));

    const gpu = this.gpu;
    if (Q.water && !gpu) this.drawWater(g, v, Lt);
    else if (Q.ripples && z > 0.55) {
      // 물결 (하 품질)
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1;
      g.beginPath();
      const ph = Math.floor(this.time * 1.5);
      const [d0, d1, e0, e1] = this.visRange(v);
      for (let d = d0; d <= d1; d++) {
        const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
        for (let x = xa; x <= xb; x++) {
          const y = d - x, i = y * W + x;
          if (w.terrain[i] !== TERRAIN.WATER || w.road[i]) continue;
          if ((x * 7 + y * 13 + ph) % 9 !== 0) continue;
          const sx = (x - y) * HW, sy = d * HH;
          g.moveTo(sx - 8, sy + HH); g.quadraticCurveTo(sx - 4, sy + HH - 2, sx, sy + HH); g.quadraticCurveTo(sx + 4, sy + HH + 2, sx + 8, sy + HH);
        }
      }
      g.stroke();
    }
    // 밤: 지면에 밤 색조를 곱함 (건물은 야간 스프라이트로 같은 색조를 맞춤)
    if (Lt.night > 0.004) {
      g.save();
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `rgb(${Lt.mul})`;
      g.fillRect(vx0, vy0, v.w, v.h);
      g.restore();
    }
    if (this.snowA) this.drawGroundSnow(g, Lt);
    if (gpu) this.drawSurface(g, v, Lt); // 물·젖은 노면: 밤 색을 셰이더가 직접 계산하므로 밤 색조 다음에 얹는다
    // 오버레이
    if (this.overlay) this.drawTex(g, this.tex.ov, false);
    this.strikes.drawGround(g, v);
    // 미리보기(지면)
    this.drawPreviewGround(g, v);

    // 2) 객체 (대각선 깊이 순) — 보이는 대각선·열만 순회
    const carsAt = new Map();
    for (const c of this.cars) {
      if (c.j < 0) continue;
      if (Q.carDetail >= 3) { // 한 칸 안에서 들어온 변 → 나갈 변으로 움직이므로 항상 c.i 칸에 있다
        if (!carsAt.has(c.i)) carsAt.set(c.i, []);
        carsAt.get(c.i).push(c);
        continue;
      }
      const key = c.t < 0.5 ? c.i : c.j;
      const d = ((key % W) + ((key / W) | 0));
      const di = ((c.i % W) + ((c.i / W) | 0));
      const tile = d >= di ? key : c.i;
      if (!carsAt.has(tile)) carsAt.set(tile, []);
      carsAt.get(tile).push(c);
    }
    this.emergency.place(carsAt);
    const trainAt = z > 0.3 ? this.trains.carsByTile(Q.puffs && simSpeed ? { dt, emit: (a, b, c, d) => this.emit(a, b, c, d) } : null) : new Map();
    // 다리·경사로: 물 위 선로 칸과 그 이웃 (지형·선로가 바뀔 때만 다시 찾는다)
    if (this._deckKey !== w.structVersion || this._deckWorld !== w) {
      this._deckKey = w.structVersion; this._deckWorld = w;
      this._decks = new Set();
      for (let i = 0; i < w.N; i++) if (isBridge(w, i)) {
        this._decks.add(i);
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of DIRS) if (w.inb(x + dx, y + dy) && w.rail[(y + dy) * W + x + dx]) this._decks.add((y + dy) * W + x + dx);
      }
    }
    this.movers.detail = this.q.detail; this.movers.zoom = z;
    const shipsAt = z > 0.2 ? this.movers.shipsByTile() : new Map();
    const unitsAt = this.unitsAt = this.strikes.unitsByTile(mutiny);
    // 칸마다 Map 을 네 번씩 찾지 않도록 무언가 있는 칸만 표시해 둔다
    const mark = this.mark.fill(0);
    for (const i of this._decks) mark[i] = 1;
    for (const i of shipsAt.keys()) mark[i] = 1;
    for (const i of carsAt.keys()) mark[i] = 1;
    for (const i of trainAt.keys()) mark[i] = 1;
    for (const i of unitsAt.keys()) mark[i] = 1;
    const overlayAlpha = this.overlay ? 0.55 : 1;
    const icons = [];
    const lightsOn = Lt.lamp > 0.02 && z > 0.4;
    const sway = Q.fx && this.opt.sway && z > 0.75, wind = 0.011 + this.wx.rain * 0.022;
    const fogA = Q.fx ? this.wx.fog * 0.34 + this.wx.rain * 0.06 + this.wx.snow * 0.05 : 0;
    const T = lightsOn ? textures() : null;
    // 겹쳐 더하는 빛(가로등)·흔들리는 나무·땅안개가 없으면 정지 객체는 그려 둔 레이어를 쓰고, 움직이는 것만 그린다
    const layered = !lightsOn && !sway && fogA <= 0.01 && this.obj.update(v, Lt, overlayAlpha);
    if (layered) this.drawLayered(g, v, Lt, overlayAlpha, icons, shipsAt, z > 0.4 ? carsAt : null, trainAt);
    const [d0, d1, e0, e1] = this.visRange(v, 260, 6);
    for (let d = layered ? d1 + 1 : d0; d <= d1; d++) {
      const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
      for (let x = xa; x <= xb; x++) {
        const y = d - x, i = y * W + x;
        const sx = (x - y) * HW, sy = d * HH;
        if (w.tree[i] && sx + HW >= vx0 && sx - HW <= vx1 && sy + TH >= vy0 && sy - 40 <= vy1) {
          const sp = this.treeOf(x, y);
          let sh = 0, by = 0;
          if (sway) { // 바람: 밑동을 축으로 기울인다(전단 변환). 이웃 나무와 위상이 달라 물결처럼 번진다
            sh = (Math.sin(this.time * 1.5 + x * 0.55 + y * 0.35) + 0.5 * Math.sin(this.time * 3.1 + x * 1.9)) * wind; by = sy + HH;
            g.transform(1, 0, sh, 1, -sh * by, 0);
          }
          this.drawSprite(g, sp, 0, sx - sp.ox, sy - sp.oy, Lt, 1, true);
          if (sway) g.transform(1, 0, -sh, 1, sh * by, 0);
        }
        // 가로등은 깊이 순서 안에서 그려야 앞 건물에 가려진다
        if (lightsOn && w.road[i] && ((x + y) & 1) === 0 && w.terrain[i] !== TERRAIN.WATER) this.drawLamp(g, T, x, y, Lt.lamp);
        const b = w.bld[i];
        if (b && x === b.x + b.w - 1 && y === b.y + b.h - 1) {
          g.globalAlpha = overlayAlpha;
          this.drawBuilding(g, b, icons, Lt, overlayAlpha);
          g.globalAlpha = 1;
        }
        if (mark[i] === 0) continue;
        if (this._decks.has(i) && sx + HW >= vx0 - 40 && sx - HW <= vx1 + 40 && sy + TH >= vy0 - 30 && sy - 30 <= vy1) this.drawDeck(g, x, y, this.railMask(x, y) || 3, Lt);
        const ss = shipsAt.get(i);
        if (ss) for (const s of ss) this.movers.drawShip(g, s, Lt, v);
        const cs = carsAt.get(i);
        if (cs && z > 0.4) for (const c of cs) { this.drawCar(g, c, Lt); if (lightsOn && c.front) this.drawCarLights(g, T, c, Lt.lamp); }
        const us = unitsAt.get(i);
        if (us) for (const u of us) this.strikes.drawUnit(g, u, Lt);
        const ts = trainAt.get(i);
        if (ts) for (const c of ts) this.trains.drawCar(g, c, Lt, Q.detail, v);
      }
      // 땅안개: 깊이 순서 사이사이에 띠를 끼워 넣는다 → 건물 밑동은 잠기고 높은 층은 안개 위로 솟는다
      if (fogA > 0.01 && d % 4 === 3) this.drawFogBand(g, v, d * HH, fogA, Lt);
    }

    // 3) 파티클 (연기)
    if (Q.puffs) {
      const T = textures();
      for (const p of this.particles) {
        const r = p.r * 1.6;
        if (p.x + r < vx0 || p.x - r > vx1 || p.y + r < vy0 || p.y - r > vy1) continue; // 화면 밖
        const a = Math.max(0, 1 - p.life / p.max) * (p.dark ? 0.6 : 0.5) * (1 - Lt.night * 0.55) * (Q.fx ? 0.7 - Lt.lamp * 0.3 : 1);
        g.globalAlpha = a;
        g.drawImage(p.dark ? T.puffDark : T.puff, p.x - r, p.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1;
    } else {
      for (const p of this.particles) {
        if (p.x + p.r < vx0 || p.x - p.r > vx1 || p.y + p.r < vy0 || p.y - p.r > vy1) continue;
        const a = Math.max(0, 1 - p.life / p.max) * (p.dark ? 0.55 : 0.4);
        g.fillStyle = p.dark ? `rgba(40,40,40,${a})` : `rgba(225,225,230,${a})`;
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
      }
    }

    if (z > 0.4) this.emergency.drawWater(g, v, Lt);
    this.strikes.draw(g, v, Lt);
    // 3.5) 비행기·전투기 (건물 위로 난다)
    this.movers.drawAir(g, Lt, v);

    // 4) 구름 그림자 (최상, 낮)
    if (Q.clouds && Lt.sun > 0 && !gpu) {
      const p = this.patterns();
      p.cloud.setTransform(new DOMMatrix([7, 0, 0, 3.5, this.time * 11, this.time * 4]));
      g.save();
      this.clipMap(g);
      g.globalAlpha = 0.26 * clamp01(Lt.sun / 0.25);
      g.fillStyle = p.cloud;
      g.fillRect(vx0, vy0, v.w, v.h);
      g.restore();
    }
    // 5) 하늘의 구름 (최상): 멀리 축소했을 때만 보인다. 그림자와 같은 구름을 해 쪽으로 띄워 그려 고도감을 준다
    if (Q.clouds >= 2 && z < 0.9 && !gpu) {
      const a = 0.62 * clamp01((0.9 - z) / 0.45) * (1 - Lt.night * 0.75);
      if (a > 0.01) {
        const p = this.patterns(), lift = 150;
        const ox = this.time * 11 - Lt.dir[0] * lift, oy = this.time * 4 - Lt.dir[1] * lift - lift * 0.6;
        g.save();
        p.cloudShade.setTransform(new DOMMatrix([7, 0, 0, 3.5, ox + 6, oy + 9]));
        g.globalAlpha = a * 0.55; g.fillStyle = p.cloudShade; g.fillRect(vx0, vy0, v.w, v.h);
        p.cloudLit.setTransform(new DOMMatrix([7, 0, 0, 3.5, ox, oy]));
        g.globalAlpha = a; g.fillStyle = p.cloudLit; g.fillRect(vx0, vy0, v.w, v.h);
        g.restore();
      }
    }

    this.strikes.drawFlash(g, v);
    // 6) 후처리 (블룸·심도·대기·색보정·비네트)
    if (gpu) this.gradeFx(g, Lt);
    else if (Q.post) this.post(g, Lt);

    // 7) 문제 아이콘 (후처리 영향을 받지 않도록 마지막에)
    if (z > 0.45) {
      g.font = '13px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const bob = Math.sin(this.time * 4) * 2;
      for (const ic of icons) {
        g.fillStyle = 'rgba(255,255,255,0.92)';
        g.beginPath(); g.arc(ic.x, ic.y + bob, 9, 0, Math.PI * 2); g.fill();
        g.strokeStyle = ic.bad ? '#e53935' : '#999'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#000';
        g.fillText(ic.icon, ic.x, ic.y + bob + 1);
      }
    }

    this.strikes.drawFront(g, mutiny, Lt);
    // 8) 커버리지 미리보기 & 건물 고스트
    this.drawPreviewTop(g);
  }

  // 야간 조명 (가산 혼합): 가로등 불빛 웅덩이와 등, 전조등·후미등
  drawLamp(g, T, x, y, n) {
    const [lx, ly] = iso(x + 0.5, y + 0.5), V = this.view;
    if (lx < V.x0 - 40 || lx > V.x1 + 40 || ly < V.y0 - 40 || ly > V.y1 + 60) return; // 화면 밖
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.3 * n;
    g.drawImage(T.glow, lx - 30, ly - 15, 60, 30);
    g.globalAlpha = 0.85 * n;
    g.drawImage(T.glow, lx - 3.5, ly - 14, 7, 7);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  drawCarLights(g, T, c, n) {
    if (this.q.carDetail >= 3) { this.drawBeam(g, T, c, n); return; }
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.8 * n;
    g.drawImage(T.glow, c.front[0] - 6, c.front[1] - 4, 12, 8);
    g.globalAlpha = 0.65 * n;
    g.drawImage(T.red, c.back[0] - 3, c.back[1] - 2, 6, 4);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // ───────── 울트라 GPU 효과 (fxgl.js) ─────────
  fxUniforms(Lt) {
    const z = this.cam.z, dpr = this.dpr, wx = this.wx;
    return { uRes: [this.canvas.width, this.canvas.height], uS: dpr * z, uMap: [W, H],
      uOff: [dpr * (this.cw / 2 - this.cam.x * z), dpr * (this.ch / 2 - this.cam.y * z)],
      uT: this.time, uNight: Lt.night, uGold: Lt.golden, uSun: Lt.sun, uDir: Lt.dir, uZoom: z * dpr / 1.5,
      uCloud: wx.cloud, uRain: wx.rain, uFog: wx.fog, uWet: wx.wet, uSnow: wx.snow, uCover: wx.cover, uRelief: this.opt.relief ? 1 : 0 };
  }

  drawSurface(g, v, Lt) {
    this.surfaceMap();
    let refl = null;
    if (this.opt.refl) refl = this.reflectionMap(v, Lt);
    const cv = this.fx.surface(this.canvas.width, this.canvas.height, this.fxUniforms(Lt), refl, this.rfVer);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv, 0, 0); g.restore();
  }

  // 땅에 쌓인 눈: 바탕을 비율로 밝히는 혼합(color-dodge)이라 이미 드리운 그림자와 밤 색조가 눈 위에도 그대로 남는다
  drawGroundSnow(g, Lt) {
    this.surfaceMap();
    const cv = this.fx.snow(this.canvas.width, this.canvas.height, this.fxUniforms(Lt));
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'color-dodge'; g.drawImage(cv, 0, 0); g.restore();
  }

  gradeFx(g, Lt) {
    const z = this.cam.z, o = this.opt, busy = this.preview || this.overlay;
    const u = this.fxUniforms(Lt);
    // 건설·정보 보기 중에는 화면을 가리는 효과를 줄여 가독성을 우선한다
    if (busy) { u.uRain *= 0.4; u.uSnow *= 0.4; u.uFog *= 0.4; }
    u.uSky = o.clouds && !busy ? 0.62 * smooth((0.85 - z) / 0.5) : 0;
    u.uCShadow = o.clouds ? 1 : 0; u.uBloom = o.bloom ? 1 : 0; u.uDof = o.dof && !busy ? 1 : 0;
    // 재질 지도: 테두리 빛·잎 투과광·틈새 그늘·빛줄기가 함께 쓴다. 축소하면 서서히 사라진다
    let mat = null;
    if (o.relief || o.rim || o.rays) mat = (this.mat ||= new MatMap(this)).update(this.view);
    u.uHasMat = mat && !this.overlay ? smooth((z - 0.5) / 0.25) : 0;
    if (mat) { u.uMatO = [mat.box.x0, mat.box.y0]; u.uMatS = [mat.box.w, mat.box.h]; }
    u.uRim = o.rim ? 1 : 0; u.uRays = o.rays ? (busy ? 0.3 : 1) : 0;
    const cv = this.fx.grade(this.canvas, u, mat);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(cv, 0, 0); g.restore();
  }

  // 셰이더용 지형 지도. surf: 타일당 s×s 텍셀, r=물(타일 중심 사이를 쌍선형 보간한 0..1, 0.5 가 물가) g=도로 모양 b=물이 덮으면 안 되는 칸 a=선로
  // info: 타일당 1텍셀, r=물가에서의 거리(수심)
  surfaceMap() {
    const w = this.world;
    if (this.surf === w.structVersion && this.fx.mapVer === w.structVersion) return;
    this.surf = w.structVersion;
    const s = Math.max(2, Math.min(8, Math.floor(1280 / Math.max(W, H)))), SW = W * s;
    // 칸마다 그림을 정하는 입력(주변 3×3의 물, 도로 모양, 막힘)을 숫자로 기억해 두고, 달라진 칸의 텍셀만 다시 계산한다
    let M = this._surfMem;
    const first = !M || M.w !== W || M.h !== H;
    if (first) M = this._surfMem = { w: W, h: H, data: new Uint8Array(SW * H * s * 4), sig: new Int32Array(W * H) };
    const data = M.data, sig = M.sig, info = new Uint8Array(W * H * 4);
    let ty0 = H, ty1 = -1;
    const wv = new Uint8Array(W * H), dist = new Uint8Array(W * H).fill(255), q = [];
    for (let i = 0; i < W * H; i++) {
      wv[i] = w.terrain[i] === TERRAIN.WATER ? 1 : 0;
      if (!wv[i]) { dist[i] = 0; q.push(i); }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, nd = dist[i] + 1;
      if (nd > 9) continue;
      if (x + 1 < W && dist[i + 1] > nd) { dist[i + 1] = nd; q.push(i + 1); }
      if (x > 0 && dist[i - 1] > nd) { dist[i - 1] = nd; q.push(i - 1); }
      if (i + W < W * H && dist[i + W] > nd) { dist[i + W] = nd; q.push(i + W); }
      if (i >= W && dist[i - W] > nd) { dist[i - W] = nd; q.push(i - W); }
    }
    // 물 옆의 도로·건물 칸은 보간할 때 물로 친다 → 호안 경계가 흐려지지 않고 곧게 남는다 (실제로 덮이는 것은 b 채널로 막는다)
    const solid = (i) => w.road[i] || w.rail[i] || w.bld[i] || w.zone[i];
    for (let i = 0; i < W * H; i++) {
      if (dist[i] || !solid(i)) continue;
      const x = i % W;
      if ((x + 1 < W && dist[i + 1]) || (x > 0 && dist[i - 1]) || (i + W < W * H && dist[i + W]) || (i >= W && dist[i - W])) wv[i] = 1;
    }
    for (let i = 0; i < W * H; i++) { info[i * 4] = Math.min(9, dist[i]) * 28; info[i * 4 + 3] = 255; }
    for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
      const ti = oy * W + ox, road = w.road[ti];
      // 물: 주변 3×3이 모두 같으면 통째로 채우고, 섞인 물가에서만 보간한다
      let sum = 0, near = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const r = (oy + dy < 0 ? 0 : oy + dy >= H ? H - 1 : oy + dy) * W;
        for (let dx = -1; dx <= 1; dx++) { const q = wv[r + (ox + dx < 0 ? 0 : ox + dx >= W ? W - 1 : ox + dx)]; sum += q; near = near << 1 | q; }
      }
      const block = road || (w.terrain[ti] !== TERRAIN.WATER && solid(ti));
      const mask = road ? this.roadMask(ox, oy) : 0, bend = road && !w.wLen[ti] && !w.rail[ti];
      const key = near | (block ? 512 : 0) | (road ? 1024 : 0) | (bend ? (mask << 12) | 2048 : 0) | (w.rail[ti] ? (1 | this.railMask(ox, oy) << 1) << 16 : 0);
      if (sig[ti] === key) continue;
      sig[ti] = key;
      if (oy < ty0) ty0 = oy;
      ty1 = oy;
      for (let py = 0; py < s; py++) { const k = ((oy * s + py) * SW + ox * s) * 4; data.fill(0, k, k + s * 4); }
      const cv = road ? roadCurve(mask) : null, curved = cv && bend;
      if (!block && sum === 0) continue;
      for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
        const k = ((oy * s + py) * SW + ox * s + px) * 4;
        if (block) data[k + 2] = 255;
        if (w.rail[ti]) { // 선로: 눈에 다 묻히지 않게 선로가 뻗은 띠만 표시한다
          const m = this.railMask(ox, oy), u = (px + 0.5) / s - 0.5, v = (py + 0.5) / s - 0.5;
          if ((m & 3 || !m) && Math.abs(v) < 0.24 && (u > 0 ? m & 1 || !m : m & 2 || !m) || m & 12 && Math.abs(u) < 0.24 && (v > 0 ? m & 4 : m & 8)) data[k + 3] = 255;
        }
        if (sum) {
          if (sum === 9) data[k] = 255;
          else {
            const tx = ox + (px + 0.5) / s - 0.5, ty = oy + (py + 0.5) / s - 0.5, ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
            const x0 = Math.max(0, ix), x1 = Math.min(W - 1, ix + 1), y0 = Math.max(0, iy) * W, y1 = Math.min(H - 1, iy + 1) * W;
            const a = wv[y0 + x0] * (1 - fx) + wv[y0 + x1] * fx, b = wv[y1 + x0] * (1 - fx) + wv[y1 + x1] * fx;
            data[k] = Math.round((a + (b - a) * fy) * 255);
          }
        }
        if (road) {
          const u = (px + 0.5) / s - 0.5, v = (py + 0.5) / s - 0.5;
          let on = 1;
          if (curved && cv.corner) on = Math.hypot(u - cv.icx, v - cv.icy) < 0.98 ? 1 : 0;
          else if (curved) on = u * cv.dir[0] + v * cv.dir[1] > 0 || Math.hypot(u, v) < 0.5 ? 1 : 0;
          data[k + 1] = on * 255;
        }
      }
    }
    this.fx.setMap(w.structVersion, { w: SW, h: H * s, data }, { w: W, h: H, data: info }, ty1 < 0 ? [0, 0] : [ty0 * s, (ty1 + 1) * s]);
  }

  // 반사용 그림(절반 해상도): 건물을 바닥 모서리에 맞춰 뒤집어 그린다.
  // 왼쪽 벽과 오른쪽 벽은 바닥선의 기울기가 반대라, 스프라이트를 앞 모서리에서 둘로 나눠 각각 전단 변환해야 벽 밑동과 반사가 맞물린다
  reflectionMap(v, Lt) {
    const w = this.world, wet = this.wx.wet > 0.05 && this.cam.z > 0.55;
    if (this._nearVer !== w.structVersion || this._nearN !== w.buildings.length) {
      this._nearVer = w.structVersion; this._nearN = w.buildings.length;
      // 물에 비칠 수 있는 건물: 앞쪽(+x,+y) 4칸 안에 물이 있는 것
      this._near = new Set(w.buildings.filter((b) => {
        for (let k = 0; k < 5; k++) for (let m = -1; m <= 1; m++) {
          const x = Math.min(W - 1, Math.max(0, b.x + b.w - 1 + k + m)), y = Math.min(H - 1, Math.max(0, b.y + b.h - 1 + k - m));
          if (w.terrain[y * W + x] === TERRAIN.WATER) return true;
        }
        return false;
      }));
      // 물가 나무: 앞쪽 두 칸 안에 물이 있는 것
      this._nearTree = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!w.tree[y * W + x]) continue;
        for (const [a, c] of [[1, 1], [1, 0], [0, 1], [2, 2], [2, 1], [1, 2]]) if (x + a < W && y + c < H && w.terrain[(y + c) * W + x + a] === TERRAIN.WATER) { this._nearTree.push([x, y]); break; }
      }
    }
    // 카메라와 빛이 그대로면 지난 상을 다시 쓴다 (상에는 움직이는 물체가 없다. 정전·철거 같은 변화는 1초마다 반영)
    const cam = this.cam, key = [cam.x, cam.y, cam.z, this.canvas.width, this.canvas.height, this.dpr, wet, this.snowA, w.structVersion, w.buildings.length, Math.round(Lt.night * 50), Math.round(Lt.lamp * 50), Math.floor(this.time)].join();
    if (key === this._rfKey) return this._rfOut;
    this._rfKey = key; this._rfOut = null; this.rfVer = (this.rfVer || 0) + 1;
    const list = [];
    for (const b of w.buildings) {
      if (!wet && !this._near.has(b)) continue;
      const tx = (b.x + b.w - b.y - b.h) * HW, ty = (b.x + b.w + b.y + b.h) * HH;
      if (tx < v.x0 - 160 || tx > v.x1 + 160 || ty < v.y0 - 260 || ty > v.y1 + 60) continue;
      list.push(b);
    }
    const trees = cam.z > 0.4 ? this._nearTree.filter(([x, y]) => { const tx = (x - y) * HW, ty = (x + y) * HH; return w.tree[y * W + x] && tx > v.x0 - HW && tx < v.x1 + HW && ty > v.y0 - 70 && ty < v.y1 + 10; }) : [];
    if (!list.length && !trees.length) return null;
    list.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    const rw = Math.max(1, this.canvas.width >> 1), rh = Math.max(1, this.canvas.height >> 1);
    if (!this.rfCv) { this.rfCv = mk(rw, rh); this.rfCtx = this.rfCv.getContext('2d'); }
    if (this.rfCv.width !== rw || this.rfCv.height !== rh) { this.rfCv.width = rw; this.rfCv.height = rh; }
    const g = this.rfCtx, s = this.dpr * this.cam.z / 2;
    const ox = this.dpr * (this.cw / 2 - this.cam.x * this.cam.z) / 2, oy = this.dpr * (this.ch / 2 - this.cam.y * this.cam.z) / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    g.clearRect(0, 0, rw, rh);
    for (const b of list) {
      const sp = this.spriteOf(b);
      if (sp.fx1 === undefined) { // 실제 벽의 앞 모서리(대지 경계보다 안쪽) — 스프라이트마다 한 번만
        sp.fx1 = sp.fy1 = 0;
        for (const q of sp.boxes) if (q[4] > 6) { sp.fx1 = Math.max(sp.fx1, q[2]); sp.fy1 = Math.max(sp.fy1, q[3]); }
        if (!sp.fx1) { sp.fx1 = b.w; sp.fy1 = b.h; }
      }
      const [sx, sy] = iso(b.x, b.y), [tx, ty] = iso(b.x + sp.fx1, b.y + sp.fy1);
      const left = sx - sp.ox, top = sy - sp.oy, cut = tx - left, kx = sp.canvas.width / sp.cw;
      const nt = Lt.night > 0.004 ? nightSprite(sp, this.litLevel(b, Lt)).canvas : null;
      for (const sgn of [1, -1]) {
        // 왼쪽 벽(sgn 1): y' = 2(ty + (x-tx)/2) - y, 오른쪽 벽(sgn -1): y' = 2(ty - (x-tx)/2) - y
        g.setTransform(s, s * sgn, 0, -s, ox, s * (2 * ty - sgn * tx) + oy);
        const x0 = sgn > 0 ? 0 : cut, x1 = sgn > 0 ? cut : sp.cw;
        if (x1 - x0 < 0.5) continue;
        g.drawImage(sp.canvas, x0 * kx, 0, (x1 - x0) * kx, sp.canvas.height, left + x0, top, x1 - x0, sp.ch);
        if (nt) { g.globalAlpha = Lt.night; g.drawImage(nt, x0 * kx, 0, (x1 - x0) * kx, sp.canvas.height, left + x0, top, x1 - x0, sp.ch); g.globalAlpha = 1; }
        if (this.snowA && sp.snow) { // 눈 덮인 지붕의 상
          const c = Lt.night > 0.5 ? snowNight(sp.snow) : sp.snow.day, ks = c.width / sp.cw;
          g.globalAlpha = this.snowA; g.drawImage(c, x0 * ks, 0, (x1 - x0) * ks, c.height, left + x0, top, x1 - x0, sp.ch); g.globalAlpha = 1;
        }
      }
    }
    // 물가 나무의 상: 밑동을 축으로 위아래를 뒤집는다
    for (const [x, y] of trees) {
      const sp = this.treeOf(x, y), sx = (x - y) * HW, sy = (x + y) * HH;
      g.setTransform(s, 0, 0, -s, ox, s * 2 * (sy + HH) + oy);
      g.drawImage(sp.canvas, sx - sp.ox, sy - sp.oy, sp.cw, sp.ch);
      if (Lt.night > 0.004) { g.globalAlpha = Lt.night; g.drawImage(nightSprite(sp).canvas, sx - sp.ox, sy - sp.oy, sp.cw, sp.ch); g.globalAlpha = 1; }
      if (this.snowA && sp.snow) this.drawSnow(g, sp, sx - sp.ox, sy - sp.oy, Lt, 1, true);
    }
    // 젖은 길에 세로로 길게 번지는 가로등 빛
    if (wet && Lt.lamp > 0.05) {
      const T = textures(), [d0, d1, e0, e1] = this.visRange(v);
      g.setTransform(s, 0, 0, s, ox, oy);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 * Lt.lamp;
      for (let d = d0; d <= d1; d++) {
        if (d & 1) continue;
        const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
        for (let x = xa; x <= xb; x++) if (w.road[(d - x) * W + x]) g.drawImage(T.glow, (2 * x - d) * HW - 5, d * HH + HH - 8, 10, 46);
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    return (this._rfOut = this.rfCv);
  }

  drawFogBand(g, v, y, a, Lt) {
    const hgt = 88, top = y - 46;
    if (top > v.y1 || top + hgt < v.y0) return;
    if (!this.fogTex) this.fogTex = [fogStrip([206, 214, 221]), fogStrip([48, 60, 92])];
    const bw = 620, off = (((this.time * 7 + y * 37.7) % bw) + bw) % bw;
    for (let x = Math.floor((v.x0 - off) / bw) * bw + off; x < v.x1; x += bw) {
      if (Lt.night < 0.99) { g.globalAlpha = a * (1 - Lt.night); g.drawImage(this.fogTex[0], x, top, bw + 0.5, hgt); }
      if (Lt.night > 0.01) { g.globalAlpha = a * Lt.night; g.drawImage(this.fogTex[1], x, top, bw + 0.5, hgt); }
    }
    g.globalAlpha = 1;
  }

  // 창문 불빛 단계(울트라): 0=저녁(많이 켜짐) 1=깊은 밤(드문드문) 2=정전(모두 꺼짐). 건물마다 잠드는 시각이 다르다
  litLevel(b, Lt) {
    if (this.q.detail < 6) return 0;
    if (!b.powered) return 2;
    const deep = this.tod > DAY_PART ? (this.tod - DAY_PART) / (1 - DAY_PART) : 0; // 밤이 지난 정도 0..1
    const h = ((b.seed * 2654435761) >>> 0) / 4294967296;
    return deep > 0.34 + h * 0.4 && h < (b.zone === 2 ? 0.55 : 0.85) ? 1 : 0;
  }

  // 화면 전체 후처리 (단위: 캔버스 실제 픽셀)
  post(g, Lt) {
    const cv = this.canvas, Wc = cv.width, Hc = cv.height, Q = this.q;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (Q.post >= 2) {
      // 블룸: 축소 복사본에서 밝은 부분만 남겨 흐린 뒤 screen으로 더함
      if (!this.bloomCv) { this.bloomCv = document.createElement('canvas'); this.bloomCtx = this.bloomCv.getContext('2d'); }
      const bs = Q.post >= 5 ? 1 : 2; // 울트라: 블룸을 절반 해상도로 → 불빛 번짐이 뭉개지지 않고 또렷하다
      const bw = Math.max(1, Wc >> bs), bh = Math.max(1, Hc >> bs);
      if (this.bloomCv.width !== bw || this.bloomCv.height !== bh) { this.bloomCv.width = bw; this.bloomCv.height = bh; }
      const bg = this.bloomCtx;
      bg.globalCompositeOperation = 'copy';
      bg.filter = `brightness(${0.8 + Lt.night * 0.4}) contrast(3.6) blur(${bs === 1 ? 4 : 2}px)`;
      bg.drawImage(cv, 0, 0, bw, bh);
      bg.filter = 'none';
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = 0.06 + Lt.night * 0.45;
      g.drawImage(this.bloomCv, 0, 0, Wc, Hc);
      if (Q.post >= 3) {
        // 넓은 번짐(1/16 해상도): 밤 불빛과 노을 하늘이 부드럽게 퍼지는 광륜
        if (!this.bloom2) { this.bloom2 = mk(1, 1); this.bloom2Ctx = this.bloom2.getContext('2d'); }
        const b2w = Math.max(1, Wc >> 4), b2h = Math.max(1, Hc >> 4);
        if (this.bloom2.width !== b2w || this.bloom2.height !== b2h) { this.bloom2.width = b2w; this.bloom2.height = b2h; }
        const b2 = this.bloom2Ctx;
        b2.globalCompositeOperation = 'copy';
        b2.filter = 'blur(2px)';
        b2.drawImage(this.bloomCv, 0, 0, b2w, b2h);
        b2.filter = 'none';
        g.globalAlpha = 0.05 + Lt.night * 0.3 + Lt.golden * 0.12;
        g.drawImage(this.bloom2, 0, 0, Wc, Hc);
      }
      // 심도(틸트시프트): 화면 위·아래를 흐리게. 도구 사용·정보 보기 중에는 끔
      if (!this.preview && !this.overlay) {
        if (!this.tiltCv) { this.tiltCv = document.createElement('canvas'); this.tiltCtx = this.tiltCv.getContext('2d'); }
        const tw = Math.max(1, Wc >> 1), th = Math.max(1, Hc >> 1);
        if (this.tiltCv.width !== tw || this.tiltCv.height !== th) { this.tiltCv.width = tw; this.tiltCv.height = th; }
        const tg = this.tiltCtx;
        const m = tg.createLinearGradient(0, 0, 0, th);
        m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(Q.post >= 4 ? 0.18 : 0.3, 'rgba(0,0,0,0)');
        m.addColorStop(Q.post >= 4 ? 0.84 : 0.72, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        // 가운데는 마스크가 0 이라 아무것도 더해지지 않는다 → 위·아래 띠만 흐리게 만들어 얹는다
        for (const [y0, y1] of [[0, Math.ceil(th * (Q.post >= 4 ? 0.18 : 0.3))], [Math.floor(th * (Q.post >= 4 ? 0.84 : 0.72)), th]]) {
          tg.save();
          tg.beginPath(); tg.rect(0, y0 - 4, tw, y1 - y0 + 8); tg.clip(); // 확대할 때 옆 줄을 읽으므로 4줄 여유
          tg.globalCompositeOperation = 'copy';
          tg.filter = `blur(${((0.8 + this.cam.z * 1.1) * (Q.post >= 4 ? 0.45 : 1)).toFixed(2)}px)`;
          tg.drawImage(cv, 0, 0, tw, th);
          tg.filter = 'none';
          tg.globalCompositeOperation = 'destination-in';
          tg.fillStyle = m; tg.fillRect(0, 0, tw, th);
          tg.restore();
          g.save();
          g.beginPath(); g.rect(0, y0 * 2, Wc, y1 === th ? Hc : (y1 - y0) * 2); g.clip();
          g.drawImage(this.tiltCv, 0, 0, Wc, Hc);
          g.restore();
        }
      }
      // 대기 원근: 먼 쪽(화면 위)에 옅은 하늘색 안개
      g.globalCompositeOperation = 'source-over';
      const day = 1 - Lt.night;
      const haze = g.createLinearGradient(0, 0, 0, Hc * 0.55);
      haze.addColorStop(0, `rgba(${185 + Lt.golden * 60 | 0},${205 - Lt.golden * 40 | 0},${225 - Lt.golden * 90 | 0},${(0.08 * day + 0.04) * (Q.post >= 4 ? 0.4 : 1)})`);
      haze.addColorStop(1, 'rgba(185,205,225,0)');
      g.globalAlpha = 1; g.fillStyle = haze; g.fillRect(0, 0, Wc, Math.ceil(Hc * 0.55)); // 그 아래는 투명
      // 색보정: 낮엔 약간 따뜻하고 대비 있게, 노을엔 주황, 밤엔 푸르게
      // 실사 사진처럼 채도를 살짝 낮춤
      g.globalCompositeOperation = 'saturation';
      g.fillStyle = `rgba(128,128,128,${Q.post >= 4 ? 0.04 + 0.2 * Lt.night : 0.22})`; g.fillRect(0, 0, Wc, Hc);
      g.globalCompositeOperation = 'soft-light';
      g.fillStyle = `rgba(255,236,210,${0.22 * day})`; g.fillRect(0, 0, Wc, Hc);
      if (Lt.golden > 0.01) { g.fillStyle = `rgba(255,140,50,${0.45 * Lt.golden})`; g.fillRect(0, 0, Wc, Hc); }
      if (Lt.night > 0.01) { g.fillStyle = `rgba(40,70,150,${0.35 * Lt.night})`; g.fillRect(0, 0, Wc, Hc); }
      if (Q.post >= 3) {
        // 하늘빛 반사(대기 산란): 그늘진 곳을 살짝 푸르게 들어 올림
        g.globalCompositeOperation = 'screen';
        g.fillStyle = `rgba(70,110,170,${(Q.post >= 4 ? 0.012 : 0.05) * day})`; g.fillRect(0, 0, Wc, Hc);
        // 필름 그레인: 매 프레임 위치를 바꾸는 미세 노이즈로 디지털 평면감을 줄인다
        const pg = this.patterns().grain;
        pg.setTransform(new DOMMatrix([1, 0, 0, 1, (Math.random() * 128) | 0, (Math.random() * 128) | 0]));
        g.globalCompositeOperation = 'overlay';
        g.globalAlpha = 0.07;
        g.fillStyle = pg; g.fillRect(0, 0, Wc, Hc);
        g.globalAlpha = 1;
      }
      if (Q.post >= 4) {
        // 하늘빛 그러데이션(프로 이상): 먼 쪽은 하늘의 푸른빛, 가까운 쪽은 땅에서 튄 따뜻한 빛을 받는다
        const sky = g.createLinearGradient(0, 0, 0, Hc);
        sky.addColorStop(0, `rgba(120,160,230,${0.1 * day})`);
        sky.addColorStop(0.5, 'rgba(128,128,128,0)');
        sky.addColorStop(1, `rgba(255,214,160,${0.16 * day})`);
        g.globalCompositeOperation = 'soft-light';
        g.fillStyle = sky; g.fillRect(0, 0, Wc, Hc);
        // 대비: 화면을 자기 자신에 부드럽게 겹쳐 밝은 곳은 더 밝게, 그늘은 더 깊게
        g.globalCompositeOperation = 'soft-light';
        g.globalAlpha = 0.34 * day;
        g.drawImage(cv, 0, 0);
        g.globalAlpha = 1;
      }
    }
    // 비네트
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    const r0 = Math.min(Wc, Hc) * 0.38, r1 = Math.hypot(Wc, Hc) * 0.6;
    const vg = g.createRadialGradient(Wc / 2, Hc / 2, r0, Wc / 2, Hc / 2, r1);
    vg.addColorStop(0, 'rgba(0,0,10,0)');
    vg.addColorStop(1, `rgba(0,0,10,${Q.post >= 2 ? 0.42 : 0.28})`);
    g.fillStyle = vg; g.fillRect(0, 0, Wc, Hc);
    g.restore();
  }

  smoke(b, sp, def) {
    for (const [px, py, pz] of sp.emit) { const [ex, ey] = iso(b.x + px, b.y + py, pz); this.emit(ex, ey, b.type === 'coal' || b.type === 'factory' || !!(def && def.art && def.art.dark)); }
  }

  drawBuilding(g, b, icons, Lt, alpha = 1) {
    const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH, V = this.view;
    const def = b.def;
    const sp = this.spriteOf(b);
    // 화면 밖 건물은 그리지 않는다 (연기는 화면 안으로 흘러들 수 있어 그대로 낸다). 24 = 풍력 날개·분수가 스프라이트 밖으로 나가는 여유
    if (sx - sp.ox > V.x1 + 24 || sx - sp.ox + sp.cw < V.x0 - 24 || sy - sp.oy > V.y1 + 24 || sy - sp.oy + sp.ch < V.y0 - 24) {
      if (sp.emit && !b.abandoned && (b.powered || !def) && Math.random() < 0.25) this.smoke(b, sp, def);
      if (b.burning && Math.random() < 0.6) { const [fx, fy] = iso(b.x + b.w / 2, b.y + b.h / 2, 10); this.emit(fx, fy - 12, true, 1.6); }
      return;
    }
    this.drawSprite(g, sp, Lt.night > 0.004 ? this.litLevel(b, Lt) : 0, sx - sp.ox, sy - sp.oy, Lt, alpha);
    // 애니메이션 요소
    if (sp.emit && !b.abandoned && (b.powered || !def) && Math.random() < 0.25) this.smoke(b, sp, def);
    if (hasMotion(sp) || b.burning) this.drawMotion(g, b, sp, alpha);
    if (b.burning && Math.random() < 0.6) { const [fx, fy] = iso(b.x + b.w / 2, b.y + b.h / 2, 10); this.emit(fx, fy - 12, true, 1.6); }
    if (icons) this.problemIcon(b, icons);
  }

  treeOf(x, y) { return treeSprite(this.q.detail >= 6 ? treeHash(x, y) : (x * 31 + y * 17) % 8); }
  drawDeck(g, x, y, mask, Lt) { drawRailDeck(g, this.world, x, y, mask, this.q.detail, Lt); }

  // 스프라이트 한 장: 낮 그림 위에 밤 그림을 밤의 정도만큼 겹친다. (x,y)=왼쪽 위
  drawSprite(g, sp, lit, x, y, Lt, alpha, tree = false) {
    this.drawBase(g, sp, lit, x, y, Lt, alpha, tree);
    if (this.snowA) this.drawSnow(g, sp, x, y, Lt, alpha, tree);
  }
  drawBase(g, sp, lit, x, y, Lt, alpha, tree) {
    const n = Lt.night;
    if (n <= 0.004) { g.drawImage(sp.canvas, x, y, sp.cw, sp.ch); return; }
    // 한밤(울트라 건물): 야간 스프라이트가 낮 스프라이트를 완전히 덮으므로 한 장만 그린다
    if (!tree && this.q.fx && n > 0.985) { g.drawImage(nightSprite(sp, lit).canvas, x, y, sp.cw, sp.ch); return; }
    g.drawImage(sp.canvas, x, y, sp.cw, sp.ch);
    g.globalAlpha = alpha * n;
    g.drawImage(nightSprite(sp, lit).canvas, x, y, sp.cw, sp.ch);
    g.globalAlpha = alpha;
  }

  // 정지 객체는 그려 둔 레이어로, 움직이는 것은 깊이 순서와 함께 등록해 앞 건물에 가려지게 그린다
  drawLayered(g, v, Lt, alpha, icons, shipsAt, carsAt, trainAt) {
    const O = this.obj, w = this.world, Q = this.q;
    const motion = (m, b) => { m.globalAlpha = alpha; this.drawMotion(m, b, this.spriteOf(b), alpha); m.globalAlpha = 1; };
    for (let k = 0; k < O.n; k++) {
      const b = O.ref[k];
      if (O.kind[k] !== 1) continue;
      const sp = O.sp[k], def = b.def, em = sp.emit && sp.emit.length && !b.abandoned && (b.powered || !def);
      if (em && Math.random() < 0.25) this.smoke(b, sp, def);
      if (b.burning && Math.random() < 0.6) { const [fx, fy] = iso(b.x + b.w / 2, b.y + b.h / 2, 10); this.emit(fx, fy - 12, true, 1.6); }
      const x0 = O.bx[k], y0 = O.by[k];
      if (x0 > v.x1 + 24 || x0 + O.bw[k] < v.x0 - 24 || y0 > v.y1 + 24 || y0 + O.bh[k] < v.y0 - 24) continue;
      const tx = b.x + b.w - 1, ty = b.y + b.h - 1;
      // 움직이는 부분이 닿을 수 있는 범위: 날개 24, 분수 28, 불꽃 28(큰 건물은 더), 경광등 6
      if (b.burning || hasMotion(sp)) {
        let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
        const reach = (p, e) => { const [cx, cy] = iso(b.x + p[0], b.y + p[1], p[2]); X0 = Math.min(X0, cx - e); X1 = Math.max(X1, cx + e); Y0 = Math.min(Y0, cy - e); Y1 = Math.max(Y1, cy + e); };
        if (sp.hub) reach(sp.hub, 24);
        if (sp.fountain) reach(sp.fountain, 28);
        if (sp.light && b.powered) reach(sp.light, 6);
        if (sp.beacon && b.powered) reach(sp.beacon, 6);
        if (b.burning) reach([b.w / 2, b.h / 2, 10], 28 * fireSize(b));
        if (X1 > X0) O.add(tx, ty, X0, Y0, X1, Y1, motion, b);
      }
      this.problemIcon(b, icons);
    }
    for (const [i, list] of shipsAt) {
      for (const s of list) { const [cx, cy] = iso(s.x, s.y); O.add(i % W, (i / W) | 0, cx - 90, cy - 60, cx + 90, cy + 50, (m) => this.movers.drawShip(m, s, Lt, v)); }
    }
    // 차: 차체(가장 긴 차의 대각선 15, 높이 10) + 해 반대쪽으로 뻗는 그림자
    const cs = Lt.shadowA > 0.02 ? 10 * Lt.k : 0, shx = (Lt.dir[0] - Lt.dir[1]) * cs * HW, shy = (Lt.dir[0] + Lt.dir[1]) * cs * HH;
    const cl = 17 + Math.max(0, -shx), cr = 17 + Math.max(0, shx), ct = Math.max(20, 9 - shy), cb = 10 + Math.max(0, shy);
    const car = (m, c) => this.drawCar(m, c, Lt);
    if (carsAt) for (const [i, list] of carsAt) {
      for (const c of list) { const p = c.em ? this.emergency.pose(c) : Q.carDetail >= 3 ? this.carPose(c) : this.carPos(c), [cx, cy] = iso(p.x, p.y), e = c.em ? (c.phase === 'work' ? (c.type === 'ladder' ? 46 : 16) : 12) : 0; O.add(i % W, (i / W) | 0, cx - cl - e, cy - ct - e, cx + cr + e, cy + cb + e, car, c); }
    }
    for (const [i, list] of trainAt) {
      for (const c of list) { const [cx, cy] = iso(c.x, c.y); O.add(i % W, (i / W) | 0, cx - 74, cy - 60, cx + 74, cy + 44, (m) => this.trains.drawCar(m, c, Lt, Q.detail, v)); }
    }
    for (const [i, list] of this.unitsAt) for (const u of list) { const [cx, cy] = iso(u.x, u.y); O.add(i % W, (i / W) | 0, cx - 20, cy - 24, cx + 20, cy + 12, (m) => this.strikes.drawUnit(m, u, Lt)); }
    O.compose(g, alpha);
  }

  // 건물의 움직이는 부분: 풍차 날개·경광등·장애등·분수·불꽃
  drawMotion(g, b, sp, alpha) {
    const t = this.time;
    const L = (px, py, pz) => iso(b.x + px, b.y + py, pz);
    if (sp.hub) {
      const [hx, hy] = L(...sp.hub);
      const a0 = t * 2.4 + (b.seed % 10);
      if (sp.blade) blades(g, hx, hy, 21, a0, (v) => this.dim(v, v + 2, v + 5));
      else {
      g.strokeStyle = this.dim(245, 245, 250); g.lineWidth = 2;
      g.beginPath();
      for (let k = 0; k < 3; k++) { const a = a0 + (k * Math.PI * 2) / 3; g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * 20, hy + Math.sin(a) * 20 * 0.9); }
      g.stroke();
      g.fillStyle = this.dim(204, 204, 221); g.beginPath(); g.arc(hx, hy, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
    if (sp.light && b.powered) {
      const [lx, ly] = L(...sp.light);
      const on = Math.floor(t * 3) % 2;
      g.fillStyle = on ? '#ff3b3b' : '#3b7bff'; g.fillRect(lx - 4, ly - 2, 3, 3);
      g.fillStyle = on ? '#3b7bff' : '#ff3b3b'; g.fillRect(lx + 1, ly - 2, 3, 3);
    }
    if (sp.beacon && b.powered && (t + b.id * 0.37) % 2 < 0.7) { // 고층 기업 건물의 항공 장애등
      const [lx, ly] = L(...sp.beacon);
      g.fillStyle = 'rgba(255,60,44,0.28)'; g.beginPath(); g.arc(lx, ly, 3.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff5a48'; g.beginPath(); g.arc(lx, ly, 1.3, 0, Math.PI * 2); g.fill();
    }
    if (sp.fountain) {
      const [fx, fy] = L(...sp.fountain), top = sp.fountain[2];
      if (top) { // 고품질: 꼭대기 수반에서 뿜어 큰 수반으로 떨어지는 물방울
        const n = this.q.detail >= 6 ? 54 : this.q.detail >= 4 ? 28 : 14;
        g.fillStyle = this.dim(226, 244, 255);
        for (let k = 0; k < n; k++) {
          const ph = (t * 0.9 + k * 0.618) % 1, a = k * k * 1.3, rr = 17 * ph, z = 15 * ph - ph * ph * (15 + top - 4);
          g.globalAlpha = alpha * (0.85 - ph * 0.45);
          const w = this.q.detail >= 6 ? 0.55 : 0.85; g.beginPath(); g.ellipse(fx + Math.cos(a) * rr, fy + Math.sin(a) * rr / 2 - z, w, w * 1.5, 0, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = alpha;
      } else {
        g.fillStyle = 'rgba(200,235,255,0.8)';
        for (let k = 0; k < 6; k++) {
          const ph = (t * 1.6 + k / 6) % 1;
          const a = (k / 6) * Math.PI * 2;
          g.beginPath(); g.arc(fx + Math.cos(a) * 12 * ph, fy - 18 * Math.sin(ph * Math.PI) + Math.sin(a) * 6 * ph, 1.6, 0, Math.PI * 2); g.fill();
        }
      }
    }
    if (b.burning) {
      const [fx, fy] = L(b.w / 2, b.h / 2, 10);
      // 소방차가 물을 뿌리면 불길이 낮아진다
      const lv = this.emergency.level(b), wd = 0.45 + 0.55 * lv;
      // 겉불(주황)과 속불(노랑)을 물방울 모양으로 겹친다. 큰 건물일수록 불길도 크다
      const S = fireSize(b);
      const tongue = (x, w, h, lean) => { g.moveTo(x - w, fy); g.quadraticCurveTo(x - w * 1.1, fy - h * 0.45, x + lean, fy - h); g.quadraticCurveTo(x + w * 1.1, fy - h * 0.4, x + w, fy); g.quadraticCurveTo(x, fy + w * 0.7, x - w, fy); };
      for (const [n, sp0, w0, h0, c] of [[6, 5.2, 5.4, 19, 'rgba(232,66,16,0.88)'], [5, 4.6, 4.2, 14, 'rgba(255,146,26,0.92)'], [3, 5, 2.8, 8.5, 'rgba(255,232,130,0.95)']]) {
        g.fillStyle = c; g.beginPath();
        for (let k = 0; k < n; k++) {
          const u = k - (n - 1) / 2, x = fx + (u * sp0 + Math.sin(t * 7 + k * 1.7 + n) * 1.4) * wd * S;
          const h = h0 * (1 - Math.abs(u) / n * 0.9) * (0.85 + 0.25 * Math.sin(t * 12 + k * 2.3 + n)) * (0.25 + 0.75 * lv) * S;
          tongue(x, w0 * wd * S, h, Math.sin(t * 9 + k * 2.1) * 2.6 * S);
        }
        g.fill();
      }
    }
  }

  // 문제 아이콘
  problemIcon(b, icons) {
    let icon = null, bad = true;
    if (b.burning) icon = '🔥';
    else if (b.def && this.game.state.crisis && loadOf(this.game, b) > 1) icon = b.def.cover === 'fire' ? '🚒' : '🚑'; // 재난으로 포화
    else if (b.abandoned) { icon = '🏚️'; bad = false; }
    else if (b.door < 0 && b.age > 3) icon = '🚧';
    else if (!b.powered && b.age > 3) icon = '⚡';
    else if (!b.watered && b.age > 3) icon = '💧';
    if (icon) { const top = iso(b.x + b.w / 2, b.y + b.h / 2, b.def ? 40 : [0, 22, 46, 95][b.level]); icons.push({ x: top[0], y: top[1] - (b.burning ? 26 * fireSize(b) : 0), icon, bad }); } // 불꽃과 물줄기를 가리지 않게 불 표시는 더 위에
  }

  // ───────── 미리보기 ─────────
  drawPreviewGround(g, v) {
    const pv = this.preview;
    if (this.hover && (!pv || !pv.tiles)) {
      const [hx, hy] = this.hover;
      if (this.world.inb(hx, hy)) {
        const [sx, sy] = iso(hx, hy);
        this.diamond(g, sx, sy, 0); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; g.stroke();
      }
    }
    if (!pv) return;
    if (pv.reach) {
      // 구역 지정 가능 범위 표시
      const w = this.world;
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.beginPath();
      const [d0, d1, e0, e1] = this.visRange(v);
      for (let d = d0; d <= d1; d++) {
        const xa = Math.max(0, d - H + 1, Math.ceil((d + e0) / 2)), xb = Math.min(W - 1, d, Math.floor((d + e1) / 2));
        for (let x = xa; x <= xb; x++) {
          const y = d - x, i = y * W + x;
          if (!w.canZone(i) && !(w.zone[i] && !w.bld[i])) continue;
          const sx = (x - y) * HW, sy = d * HH;
          g.moveTo(sx, sy + 2); g.lineTo(sx + HW - 4, sy + HH); g.lineTo(sx, sy + TH - 2); g.lineTo(sx - HW + 4, sy + HH); g.closePath();
        }
      }
      g.fill();
    }
    if (pv.tiles) {
      for (const [x, y, ok] of pv.tiles) {
        if (!this.world.inb(x, y)) continue;
        const [sx, sy] = iso(x, y);
        this.diamond(g, sx, sy, -1);
        g.fillStyle = ok ? pv.color || 'rgba(90,220,120,0.45)' : 'rgba(240,60,60,0.45)';
        g.fill();
      }
    }
  }

  drawPreviewTop(g) {
    const pv = this.preview;
    if (pv && pv.strike) { this.strikes.drawAim(g, pv.strike); return; }
    if (!pv || !pv.build) return;
    const { type, x, y, ok } = pv.build;
    const def = BUILDINGS[type];
    if (def.radius) {
      const [cx, cy] = iso(x + def.w / 2, y + def.h / 2);
      g.beginPath();
      g.ellipse(cx, cy, (def.radius * TW) / Math.SQRT2, (def.radius * TH) / Math.SQRT2, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(80,170,255,0.12)'; g.fill();
      g.strokeStyle = 'rgba(80,170,255,0.8)'; g.lineWidth = 2; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    }
    const sp = buildingSprite(type, false);
    const [sx, sy] = iso(x, y);
    g.globalAlpha = 0.65;
    g.drawImage(sp.canvas, sx - sp.ox, sy - sp.oy, sp.cw, sp.ch);
    g.globalAlpha = 1;
    if (!ok) {
      g.fillStyle = 'rgba(255,40,40,0.25)';
      for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) {
        const [px, py] = iso(x + dx, y + dy); this.diamond(g, px, py); g.fill();
      }
    }
  }

  // ───────── 미니맵 ─────────
  drawMinimap(mc) {
    const w = this.world;
    if (!this._mmTmp) {
      this._mmTmp = document.createElement('canvas'); this._mmTmp.width = W; this._mmTmp.height = H;
      this._mmImg = this._mmTmp.getContext('2d').createImageData(W, H);
    }
    const d = this._mmImg.data, fresh = this._mmVer !== w.version || this._mmWorld !== w;
    this._mmVer = w.version; this._mmWorld = w;
    if (fresh) for (let i = 0; i < w.N; i++) {
      let r, gg, b;
      const bl = w.bld[i];
      if (w.road[i]) { r = 70; gg = 74; b = 82; }
      else if (bl) {
        if (BUILDINGS[bl.type]) { r = 220; gg = 220; b = 225; if (bl.type === 'park' || bl.type === 'plaza') { r = 60; gg = 170; b = 80; } }
        else if (bl.zone === 1) { r = 90; gg = 210; b = 110; }
        else if (bl.zone === 2) { r = 70; gg = 150; b = 255; }
        else { r = 245; gg = 190; b = 60; }
        if (bl.abandoned) { r = gg = b = 120; }
      } else if (w.terrain[i] === TERRAIN.WATER) { r = 45; gg = 105; b = 170; }
      else if (w.zone[i]) { r = 120; gg = 140; b = 110; }
      else if (w.tree[i]) { r = 45; gg = 100; b = 45; }
      else if (w.terrain[i] === TERRAIN.SAND) { r = 205; gg = 190; b = 140; }
      else { r = 85; gg = 135; b = 70; }
      d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    if (fresh) this._mmTmp.getContext('2d').putImageData(this._mmImg, 0, 0);
    const g = mc.getContext('2d');
    const MW = mc.width, MH = mc.height;
    const a = MW / (W + H);
    this._mm = { a, ox: H * a };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, MW, MH);
    g.imageSmoothingEnabled = false;
    g.setTransform(a, a / 2, -a, a / 2, H * a, 0);
    g.drawImage(this._mmTmp, 0, 0);
    // 화면 영역
    g.setTransform(1, 0, 0, 1, 0, 0);
    const corners = [[0, 0], [this.cw, 0], [this.cw, this.ch], [0, this.ch]].map(([sx, sy]) => {
      const [wx, wy] = this.screenToWorld(sx, sy);
      return [(wx / HW) * a + H * a, (wy / HH) * (a / 2)];
    });
    g.strokeStyle = '#fff'; g.lineWidth = 1.2;
    g.beginPath(); corners.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  }

  minimapToTile(mx, my) {
    const { a } = this._mm || { a: 1 };
    const u = (mx - H * a) / a, v = my / (a / 2);
    return [(u + v) / 2, (v - u) / 2];
  }
}
