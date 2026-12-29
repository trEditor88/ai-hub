// 3D 보기 — 같은 모양을 여러 번 찍는 것들(맵 밖 나무·차·가로등·사람·기차·배 …)의 공통 틀.
// 모양은 건물과 같은 꼭짓점 형식(v3d_mesh.js Mesh)이고, 찍을 때마다 자리·방향·크기·색만 다르다.
// 모양의 좌표: x = 앞, y = 위, z = 오른쪽 (타일 단위). 색칠 재질:
//   MAT.PAINT 는 찍을 때 준 색을 곱한다 · MAT.GLASS 는 하늘이 비치는 유리 · MAT.BULB 는 등 (u = 세기×256, v = 켜지는 방식 BULB.*)
import { VB, Mesh } from './v3d_mesh.js';

export const BULB = { NIGHT: 0, AUX: 1, ON: 2, SIG: 3 }; // 밤에만 · 넘겨준 값(aux)만큼 · 늘 · aux 가 (v-2)일 때만 (신호등: 3 빨강, 4 노랑, 5 초록)
export const INST_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aUV;
layout(location=4) in vec4 iP; layout(location=5) in vec4 iR; layout(location=6) in vec4 iC;
uniform mat4 uVP; uniform float uTime, uDepth;
out vec3 vW; out vec3 vN; out vec4 vC; out vec2 vUV; flat out float vMat; flat out float vSeed; flat out vec2 vFr;
void main(){
  float mat = floor(aNrm.w * 127. + .5), cp = sqrt(max(0., 1. - iR.z * iR.z)); vec3 l = aPos * iP.w, n = aNrm.xyz;
  l = vec3(l.x * cp - l.y * iR.z, l.x * iR.z + l.y * cp, l.z); n = vec3(n.x * cp - n.y * iR.z, n.x * iR.z + n.y * cp, n.z);
  vec3 f = vec3(iR.x, 0., iR.y), r = vec3(-iR.y, 0., iR.x), p = iP.xyz + f * l.x + r * l.z + vec3(0., l.y, 0.);
  if (mat == 3.) { float ph = uTime * 1.7 + p.x * 1.3 + p.z * 1.7; p.xz += vec2(sin(ph), cos(ph * .8)) * .014 * aUV.x / 256.; }
  vW = p; vN = f * n.x + r * n.z + vec3(0., n.y, 0.); vC = aCol; if (mat == 5. || mat == 3.) vC.rgb *= iC.rgb;
  vUV = aUV.xy / 256.; vMat = mat; vSeed = mat == 7. ? iR.w : aUV.z > 65000. ? aUV.z : aUV.z + iC.a;
  vFr = vec2(floor(aUV.w / 256.), mod(aUV.w, 256.)) / 255.;
  gl_Position = uVP * vec4(p, 1.);
  if (uDepth > .5 && (mat == 1. || mat == 2. || mat == 7.)) gl_Position = vec4(2., 2., 2., 1.);
}`;

const N = 12; // 찍기 하나의 수: 자리 3 + 크기 | 방향 2 + 기울기(사인) + aux | 색 3 + 씨앗
export class InstSet {
  constructor(gl, mesh, cap = 64) {
    this.gl = gl; this.ni = mesh.ni; this.n = 0; this.cap = cap; this.data = new Float32Array(cap * N); this.maxY = mesh.maxY;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.u.subarray(0, mesh.n * VB), gl.STATIC_DRAW);
    for (const [l, n, t, z, o] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 4, gl.UNSIGNED_SHORT, false, 20]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, z, VB, o); }
    this.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx.subarray(0, mesh.ni), gl.STATIC_DRAW);
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW);
    for (const l of [4, 5, 6]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, N * 4, (l - 4) * 16); gl.vertexAttribDivisor(l, 1); }
    this.at = 0;
    gl.bindVertexArray(null);
  }
  clear() { this.n = 0; }
  add(x, y, z, s, hx, hz, c = null, aux = 0, pitch = 0, seed = 0) {
    if (this.n === this.cap) { this.cap *= 2; const d = new Float32Array(this.cap * N); d.set(this.data); this.data = d; this.grow = true; }
    const d = this.data, o = this.n++ * N;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = hx; d[o + 5] = hz; d[o + 6] = pitch; d[o + 7] = aux;
    if (c) { d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; } else d[o + 8] = d[o + 9] = d[o + 10] = 1;
    d[o + 11] = seed;
  }
  upload() {
    if (!this.n) return;
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (this.grow) { this.grow = false; gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW); } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * N);
  }
  // first 번째부터 count 개. (WebGL2 에는 시작 번호를 주는 찍기가 없어 읽을 자리를 옮긴다)
  draw(first = 0, count = this.n) {
    if (count <= 0) return;
    const gl = this.gl; gl.bindVertexArray(this.vao);
    if (first !== this.at) { this.at = first; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); for (const l of [4, 5, 6]) gl.vertexAttribPointer(l, 4, gl.FLOAT, false, N * 4, first * N * 4 + (l - 4) * 16); }
    gl.drawElementsInstanced(gl.TRIANGLES, this.ni, gl.UNSIGNED_INT, 0, count);
  }
  free() { const gl = this.gl; gl.deleteVertexArray(this.vao); for (const b of [this.vb, this.ib, this.buf]) gl.deleteBuffer(b); }
}
export const model = (make, cap = 512) => { const m = new Mesh(cap); make(m); return m; };
