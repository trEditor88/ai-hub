// 상자·원기둥 같은 조각을 모아 덩어리 몇 개로 합쳐 주는 도구. 게임과 상관없이 쓸 수 있다.
import * as T from 'three';
import { KIND, enhance } from './look.js';

// 모서리를 깎은 상자: 꼭짓점 24개. 면마다 법선이 달라 깎인 데가 둥글게 보인다.
const BOX = (() => {
  const id = (a, c) => a * 8 + c, idx = [], bit = [1, 2, 4];
  const P = (a, c) => [0, 1, 2].map(k => (c & bit[k] ? 1 : -1) * (k === a ? 1 : .8));
  const tri = (i, j, k) => {
    const [p, q, r] = [i, j, k].map(n => P(n >> 3, n & 7));
    const u = q.map((v, n) => v - p[n]), w = r.map((v, n) => v - p[n]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0 ? idx.push(i, j, k) : idx.push(i, k, j);
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const s of [0, bit[a]]) quad(id(a, s), id(a, s | bit[b]), id(a, s | bit[b] | bit[c]), id(a, s | bit[c]));
    for (const s of [0, bit[b]]) for (const t of [0, bit[c]]) quad(id(b, s | t), id(b, s | t | bit[a]), id(c, s | t | bit[a]), id(c, s | t));
  }
  for (let c = 0; c < 8; c++) tri(id(0, c), id(1, c), id(2, c));
  return idx;
})();

const colors = new Map(), lin = c => { if (!colors.has(c)) colors.set(c, new T.Color(c)); return colors.get(c); };
const geos = new Map(), geo = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const mats = new Map(), v = new T.Vector3(), n3 = new T.Matrix3(), e = new T.Euler(), q = new T.Quaternion();

// 캔버스에 그린 그림을 재질로. key 가 같으면 한 번만 그린다.
export function picture(key, w, h, draw, o = {}) {
  if (!mats.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    mats.set(key, o.basic ? new T.MeshBasicMaterial({ map: t, toneMapped: false }) : enhance(new T.MeshStandardMaterial({ map: t, roughness: .85, transparent: !!o.clear, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { floor: o.floor }));
  }
  return mats.get(key);
}
const solid = enhance(new T.MeshStandardMaterial({ vertexColors: true, roughness: .72 }), { attr: true });
const glass = new T.MeshStandardMaterial({ color: '#cfeaf5', transparent: true, opacity: .28, roughness: .1, depthWrite: false });
export const blobMat = () => geo('blob', () => {
  const s = 64, d = new Uint8Array(s * s * 4), f = t => { const a = Math.min(1, (1 - Math.abs(t * 2 - 1)) / .55); return a * a * (3 - 2 * a); };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) d[(y * s + x) * 4 + 3] = 255 * f((x + .5) / s) * f((y + .5) / s);
  const t = new T.DataTexture(d, s, s); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
  return new T.MeshBasicMaterial({ map: t, color: '#2a1608', transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
});

export class Kit {
  // hot: 따로 떼어 움직이게 둘 물건 이름들. 나머지는 구역마다 한 덩어리로 합친다.
  constructor(hot = []) { this.hot = new Set(hot); this.m = new T.Matrix4(); this.zoneName = 'floor'; this.key = ''; this.out = new Map(); this.boxes = {}; }
  zone(name, fn) { const z = this.zoneName; this.zoneName = name; fn(); this.zoneName = z; }
  part(key, fn) { const k = this.key; this.key = key; fn(); this.key = k; }
  at(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) {
    const old = this.m.clone(); this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')).clone(), new T.Vector3(s, s, s))); fn(); this.m = old;
  }
  bucket() {
    const k = this.hot.has(this.key) ? this.key : '', id = this.zoneName + '|' + k;
    if (!this.out.has(id)) this.out.set(id, { zone: this.zoneName, key: k, pos: [], nor: [], col: [], uv: [], kind: [], idx: [], bp: [], bu: [], bi: [], flat: [] });
    return this.out.get(id);
  }
  seen(p) { if (this.key) (this.boxes[this.key] ??= { zone: this.zoneName, box: new T.Box3() }).box.expandByPoint(p); }
  // ax = 결이 흐르는 축(0 x, 1 y, 2 z). 결 자리는 조각이 놓인 자리로 정한다. 만든 순서로 정하면 물건 하나가 늘 때 다른 물건 결까지 달라진다.
  add(pos, nor, idx, color, m, ax = 1, px = 0, py = 0, pz = 0) {
    const b = this.bucket(), c = lin(color), base = b.pos.length / 3, kd = KIND.get(color) || 0; n3.getNormalMatrix(m); const n0 = v.setFromMatrixColumn(m, ax).length();
    v.set(px, py, pz).applyMatrix4(m); const h = Math.round(v.x * 50) * 12.9898 + Math.round(v.y * 50) * 78.233 + Math.round(v.z * 50) * 37.719, o1 = kd === 2 || kd === 3 ? 0 : Math.abs(Math.sin(h) * 437.58) % 1 * 5, o2 = kd === 2 || kd === 3 ? 0 : Math.abs(Math.cos(h) * 291.37) % 1 * 5, a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); b.pos.push(v.x, v.y, v.z); this.seen(v); b.uv.push(pos[i + ax] * n0 + o1, (pos[i + a1] + pos[i + a2]) * n0 + o2); b.kind.push(kd);
      const k = this.zoneName === 'floor' ? .7 + .3 * Math.min(1, Math.max(0, v.y) / .6) : .86 + .14 * Math.min(1, Math.max(0, v.y) / .8); // 바닥 가까이는 조금 어둡게
      b.col.push(c.r * k, c.g * k, c.b * k); v.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(n3).normalize(); b.nor.push(v.x, v.y, v.z);
    }
    for (const i of idx) b.idx.push(base + i);
  }
  // 상자: 가운데가 (x,y,z). r 은 모서리 깎는 크기
  box(w, h, d, color, x = 0, y = 0, z = 0, r = .014) {
    r = Math.min(r, w * .3, h * .3, d * .3); const H = [w / 2, h / 2, d / 2], O = [x, y, z], pos = [], nor = [];
    for (let a = 0; a < 3; a++) for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) { const s = c & (1 << k) ? 1 : -1; pos.push(O[k] + s * (k === a ? H[k] : H[k] - r)); nor.push(k === a ? s : 0); }
    this.add(pos, nor, BOX, color, this.m, w >= h && w >= d ? 0 : h >= d ? 1 : 2, x, y, z);
  }
  mesh(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = this.m.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz)));
    this.add(g.attributes.position.array, g.attributes.normal.array, g.index ? g.index.array : Array.from({ length: g.attributes.position.count }, (_, i) => i), color, m);
  }
  cyl(r1, r2, h, color, x, y, z, rx = 0, rz = 0, n = 18) { this.mesh(geo(`c${r1},${r2},${h},${n}`, () => new T.CylinderGeometry(r1, r2, h, n)), color, x, y, z, rx, 0, rz); }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { this.mesh(geo('ball', () => new T.SphereGeometry(1, 20, 14)), color, x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); }
  ring(r, t, color, x, y, z, rx = 0, ry = 0, rz = 0, arc = 6.2832) { this.mesh(geo(`t${r},${t},${arc}`, () => new T.TorusGeometry(r, t, 8, 24, arc)), color, x, y, z, rx, ry, rz); }
  // 바닥에 닿은 자리 그늘
  blob(x, z, w, d, y = .006) {
    const b = this.bucket(), base = b.bp.length / 3;
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(x + a * w / 2, y, z + c * d / 2).applyMatrix4(this.m); b.bp.push(v.x, v.y, v.z); b.bu.push((a + 1) / 2, (c + 1) / 2); }
    b.bi.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  // 그림 붙은 판. 앞면이 +z 를 본다
  flat(w, h, mat, x = 0, y = 0, z = 0, o = {}) {
    const m = this.m.clone().multiply(new T.Matrix4().makeTranslation(x, y, z));
    this.bucket().flat.push({ w, h, mat: mat === 'glass' ? glass : mat, m, ...o });
    if (!o.noBox) for (const a of [-1, 1]) for (const b of [-1, 1]) this.seen(v.set(a * w / 2, b * h / 2, 0).applyMatrix4(m));
  }
  // 구역별 그룹으로 만들어 준다. movers[key] = 따로 떼어 둔 물건의 그룹들
  build(zones) {
    const group = new T.Group(), byZone = {}, movers = {};
    for (const z of zones) { byZone[z] = new T.Group(); group.add(byZone[z]); }
    for (const b of this.out.values()) {
      const g = new T.Group(); byZone[b.zone].add(g); if (b.key) (movers[b.key] ??= []).push(g);
      const put = (ge, mat, cast) => { const o = new T.Mesh(ge, mat); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
      if (b.idx.length) { const ge = new T.BufferGeometry(); for (const [k, a] of [['position', b.pos], ['normal', b.nor], ['color', b.col]]) ge.setAttribute(k, new T.Float32BufferAttribute(a, 3)); ge.setAttribute('aU', new T.Float32BufferAttribute(b.uv, 2)); ge.setAttribute('aK', new T.Float32BufferAttribute(b.kind, 1)); ge.setIndex(b.idx); put(ge, solid, true).userData.solid = true; }
      if (b.bi.length) { const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(b.bp, 3)); ge.setAttribute('uv', new T.Float32BufferAttribute(b.bu, 2)); ge.setIndex(b.bi); put(ge, blobMat(), false).renderOrder = 1; }
      for (const f of b.flat) { const o = put(geo(`p${f.w},${f.h}`, () => new T.PlaneGeometry(f.w, f.h)), f.mat, false); o.applyMatrix4(f.m); if (f.order) o.renderOrder = f.order; }
    }
    return { group, zones: byZone, movers, boxes: this.boxes };
  }
}
