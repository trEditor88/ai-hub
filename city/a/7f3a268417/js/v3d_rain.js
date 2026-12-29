// 3D 보기 — 내리는 비와 눈. 카메라 앞의 상자 안에서 끝없이 되도는 알갱이를 셰이더가 자리까지 계산한다(자바스크립트 몫 없음).
const VS = `#version 300 es
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uC, uCam, uRight, uUp; uniform float uB, uT, uSnow, uN; out vec2 vP; out float vA;
float h(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void main(){
  float id = float(gl_InstanceID); vec3 s = vec3(h(id), h(id + 311.), h(id + 727.)); float k = .8 + .4 * h(id + 97.);
  vec3 vel = uSnow > .5 ? vec3(.10 + .05 * sin(uT * .7 + id), -.16 * k, .05 * cos(uT * .9 + id * 1.7)) : vec3(.16, -1.9 * k, .06);
  vec3 p = uC + (fract(s + vel * uT * (uSnow > .5 ? 1. : 1.) - uC / uB) - .5) * uB; // 카메라가 움직여도 알갱이는 제자리에 남는다
  vec3 d = normalize(uSnow > .5 ? uUp : vel), w = uSnow > .5 ? uRight : normalize(cross(d, p - uCam)); float r = distance(p, uCam);
  float wide = uSnow > .5 ? .0022 * k : .0006, tall = uSnow > .5 ? wide : .022 * k; 
  p += w * aP.x * wide * uB * (.35 + r / uB) + d * aP.y * tall * uB * (uSnow > .5 ? (.35 + r / uB) : 1.);
  vP = aP; vA = smoothstep(.02, .12, r / uB) * (1. - smoothstep(.5, .85, r / uB)) * step(id, uN) * smoothstep(-.01, .02, p.y / uB); gl_Position = uVP * vec4(p, 1.);
}`;
const FS = `#version 300 es
precision highp float; in vec2 vP; in float vA; uniform float uSnow; uniform vec3 uCol; out vec4 o;
void main(){ float a = uSnow > .5 ? smoothstep(1., .35, length(vP)) * .85 : (1. - abs(vP.x)) * (1. - vP.y * vP.y) * .42; o = vec4(uCol * a * vA, a * vA); }`;
export class Rain3D {
  constructor(gl, program, lite) {
    this.gl = gl; this.max = lite ? 900 : 3000; this.p = program(gl, VS, FS);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  draw(V, wx) {
    const gl = this.gl, P = this.p, B = Math.min(60, Math.max(3, V.cam.dist * 0.9)), l = V.L.night, bright = 0.85 - 0.55 * l;
    for (const [snow, k] of [[0, wx.rain], [1, wx.snow]]) {
      if (k < 0.03) continue;
      const n = Math.ceil(this.max * Math.min(1, snow ? 0.35 + k * 0.65 : k));
      gl.useProgram(P.p); gl.uniformMatrix4fv(P.u('uVP'), false, V.vp); gl.uniform3f(P.u('uC'), V.eye[0] + V.fwd[0] * B * 0.45, V.eye[1] + V.fwd[1] * B * 0.45, V.eye[2] + V.fwd[2] * B * 0.45);
      gl.uniform3fv(P.u('uCam'), V.eye); gl.uniform3fv(P.u('uRight'), V.right); gl.uniform3fv(P.u('uUp'), V.up); gl.uniform1f(P.u('uB'), B); gl.uniform1f(P.u('uT'), V.time % 1000); gl.uniform1f(P.u('uSnow'), snow); gl.uniform1f(P.u('uN'), n);
      gl.uniform3f(P.u('uCol'), bright * (snow ? 1.1 : 0.8), bright * (snow ? 1.12 : 0.88), bright * (snow ? 1.15 : 1));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n); gl.disable(gl.BLEND); gl.depthMask(true);
    }
  }
}
