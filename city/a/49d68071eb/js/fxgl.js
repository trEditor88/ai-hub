// 울트라 전용 GPU 효과 (WebGL2). 본 화면은 여전히 Canvas 2D 가 그리고, 여기서는 두 가지만 맡는다
//  surface: 물·젖은 노면·맵 바깥 구름바다 (지면 위, 건물 아래에 놓임)
//  grade  : 완성된 화면에 블룸·구름·비·대기 원근·톤 매핑·색보정을 셰이더 한 번으로 적용
// WebGL2 가 없거나 컨텍스트를 잃으면 ok=false → 렌더러가 기존 Canvas 2D 물·후처리로 되돌아간다
import { TW, TH } from './config.js';
import { noiseData } from './gfx.js';

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

// 공통: 화면 픽셀 → 타일 좌표, 노이즈 텍스처(r,g=기울기 b=높이 a=거친 fBm)
const COMMON = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec2 uRes, uOff, uMap; uniform float uS, uT, uNight, uGold, uSun, uCloud, uRain, uSnow, uCover, uFog, uWet;
uniform vec2 uDir; uniform sampler2D uN;
uniform float uRelief; // 재질 입체감(요철·거칠기·틈새 그늘) 켜기
vec3 sunCol(){ return mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.62, 0.30), uGold); }
float sunLit(){ return smoothstep(0.02, 0.25, uSun) * (1.0 - 0.85 * smoothstep(0.45, 0.95, uCloud)); }
vec2 tile(vec2 px){ vec2 w = (px - uOff) / uS; float a = w.x / ${(TW / 2).toFixed(1)}, b = w.y / ${(TH / 2).toFixed(1)}; return vec2(a + b, b - a) * 0.5; }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 구름 밀도: 큰 덩어리에 잔 덩어리를 섞는다. 그림자와 하늘 구름이 같은 함수를 쓴다
float cloudD(vec2 q, float cover){
  q += uT * vec2(0.22, 0.09);
  float a = texture(uN, q / 92.0).b, b = texture(uN, q / 31.0 + 0.37).b, c = texture(uN, q / 9.0).b;
  float n = a * 0.62 + b * 0.27 + c * 0.11;
  float th = mix(0.60, 0.36, cover);
  return smoothstep(th, th + 0.13, n);
}
vec3 skyTop(){ vec3 d = mix(vec3(0.20,0.42,0.74), vec3(0.50,0.56,0.62), smoothstep(0.3,0.9,uCloud)); d = mix(d, vec3(0.36,0.36,0.56), uGold * (1.0 - uCloud * 0.7)); return mix(d, vec3(0.016,0.03,0.075), uNight); }
vec3 skyLow(){ vec3 d = mix(vec3(0.66,0.80,0.92), vec3(0.68,0.71,0.74), smoothstep(0.3,0.9,uCloud)); d = mix(d, vec3(1.0,0.62,0.36), uGold * (1.0 - uCloud * 0.75)); return mix(d, vec3(0.05,0.075,0.14), uNight); }
`;

const SURFACE = `${COMMON}
uniform sampler2D uSurf, uInfo, uRefl; uniform float uHasRefl, uZoom;
// 빗방울 파문: 칸마다 다른 때에 퍼지는 고리의 기울기
vec2 ripple(vec2 q, float t){
  vec2 id = floor(q), f = fract(q) - 0.5; float h = hash(id);
  f -= (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.5;
  float ph = fract(t * (0.8 + h * 0.5) + h * 7.0), d = length(f);
  float ring = sin((d - ph * 0.45) * 42.0) * smoothstep(0.09, 0.0, abs(d - ph * 0.45)) * (1.0 - ph);
  return f / max(d, 1e-3) * ring;
}
void main(){
  vec2 px = uv * uRes, t = tile(px), m = t / uMap;
  vec2 ed = min(t, uMap - t); float inside = min(ed.x, ed.y);
  vec3 lo = skyLow(), hi = skyTop();
  if (inside < 0.0) {
    // 맵 바깥: 구름바다. 가장자리에서 멀수록 짙어져 땅이 공중에 뚝 끊겨 보이지 않는다
    float d1 = cloudD(t * 1.4, 0.9), d2 = cloudD(t * 1.4 + uDir * 2.5, 0.9);
    vec3 c = mix(hi * 0.75 + lo * 0.2, lo * (0.92 + 0.25 * clamp(d1 - d2, -0.6, 0.6)), d1 * 0.85);
    c *= mix(0.55, 1.0, smoothstep(0.0, 5.0, -inside)); // 땅덩이가 드리우는 그늘
    o = vec4(c, 1.0); return;
  }
  vec4 s = texture(uSurf, m);
  float lodK = clamp(uZoom, 0.15, 1.0);
  vec4 res = vec4(0.0);
  // ── 물 ──
  float wm = smoothstep(0.46, 0.54, s.r) * (1.0 - smoothstep(0.4, 0.6, s.b)); // b = 물이 덮으면 안 되는 칸(도로·건물)
  if (wm > 0.0) {
    float wind = 0.8 + uRain * 0.7 + uCloud * 0.25;
    vec4 n1 = texture(uN, t * 0.060 + uT * vec2(0.0060, 0.0035));
    vec4 n2 = texture(uN, t * 0.173 + uT * vec2(-0.011, 0.008));
    vec4 n3 = texture(uN, t * 0.52 + uT * vec2(0.021, -0.017));
    vec2 sl = ((n1.rg - 0.5) * 1.1 + (n2.rg - 0.5) * 0.9 + (n3.rg - 0.5) * 0.75 * lodK) * wind;
    if (uRain > 0.02 && uZoom > 0.5) sl += (ripple(t * 5.0, uT) + ripple(t * 7.3 + 4.0, uT * 1.1)) * 0.5 * uRain;
    vec2 rs = (n2.rg - 0.5) * 0.35 + (texture(uN, t * vec2(1.1, 1.1) + uT * vec2(0.03, -0.02)).rg - 0.5) + (sl - (n1.rg - 0.5) * 1.1 * wind) * 0.15; // 반사 상은 잔물결로만 흔들린다
    vec3 N = normalize(vec3(-sl * 0.55, 1.0));
    const vec3 V = vec3(0.612, 0.612, 0.5);
    vec3 R = reflect(-V, N);
    float depth = clamp(texture(uInfo, m).r * 1.15 + (s.r - 0.5) * 0.25 - 0.12, 0.0, 1.0);
    float light = mix(0.85 + 0.15 * smoothstep(-0.05, 0.5, uSun), 0.24, uNight) * mix(1.0, 0.82, uCloud);
    vec3 body = mix(vec3(0.30, 0.60, 0.58), vec3(0.055, 0.27, 0.38), smoothstep(0.0, 0.45, depth));
    body = mix(body, vec3(0.018, 0.115, 0.215), smoothstep(0.35, 1.0, depth));
    body = mix(body, body.grr * vec3(0.8, 1.1, 1.1), uCloud * 0.35) * light;
    body *= 0.86 + 0.5 * (n1.b - 0.35) + 0.25 * (n2.b - 0.5);
    // 얕은 바닥에 어른거리는 빛그물
    // (서로 다른 쪽으로 흐르는 두 물결의 높이가 같아지는 선에 빛이 모인다. 색마다 조금씩 어긋나 무지갯빛이 돈다)
    float k1 = texture(uN, t * 0.40 + sl * 0.06 + uT * vec2(0.012, 0.007)).b, k2 = texture(uN, t.yx * 0.46 - sl * 0.04 - uT * vec2(0.009, 0.013) + 0.3).b;
    vec3 ca = pow(clamp(1.0 - abs(vec3(k1 - k2) + vec3(-0.012, 0.0, 0.012)) * 3.2, 0.0, 1.0), vec3(6.0));
    body += vec3(0.62, 0.68, 0.52) * ca * 0.27 * (1.0 - smoothstep(0.05, 0.45, depth)) * light * (1.0 - uCloud * 0.8) * lodK;
    float fr = 0.07 + 0.93 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 sky = mix(lo, hi, clamp(R.z * 1.25, 0.0, 1.0));
    vec3 c = mix(body, sky, clamp(fr * 1.7, 0.0, 0.8));
    if (uHasRefl > 0.5) {
      vec2 q = uv + vec2(rs.x - rs.y, (rs.x + rs.y) * 1.8) * 0.0045 * uZoom, dy = vec2(0.0, 0.0035 * uZoom);
      vec4 r = texture(uRefl, q) * 0.4 + texture(uRefl, q + dy) * 0.3 + texture(uRefl, q - dy) * 0.3;
      c = mix(c, c * (1.0 - r.a) + r.rgb * (0.85 + uNight * 0.2), clamp(0.26 + fr * 0.9 + uNight * 0.25 + (n3.b - 0.5) * 0.25, 0.1, 0.75));
    }
    // 해(밤엔 달)의 윤슬: 물결 기울기가 맞는 곳만 반짝인다
    vec3 L = normalize(vec3(-0.5 - uDir.x * 0.32, -0.5 - uDir.y * 0.32, 0.46));
    float sp = pow(max(dot(R, L), 0.0), 90.0), gl = pow(max(dot(R, L), 0.0), 14.0);
    vec3 sc = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.60, 0.28), uGold);
    float si = smoothstep(0.0, 0.25, uSun) * (1.0 - smoothstep(0.35, 0.85, uCloud));
    c += sc * (sp * 1.5 + gl * 0.16) * si + vec3(0.55, 0.65, 0.9) * sp * 0.25 * uNight * (1.0 - uCloud);
    // 물가 거품: 밀려왔다 빠지는 두 겹의 잔물결
    float e = (s.r - 0.5) * 2.0, ns = texture(uN, t * 0.9 + uT * 0.01).b;
    float w1 = 0.09 + 0.07 * sin(uT * 0.9 + n1.b * 18.0), w2 = 0.26 + 0.08 * sin(uT * 0.7 + n1.b * 14.0 + 2.0);
    float foam = smoothstep(0.07, 0.0, abs(e - w1)) * smoothstep(0.34, 0.6, ns) + 0.45 * smoothstep(0.05, 0.0, abs(e - w2)) * smoothstep(0.45, 0.65, ns);
    foam += uRain * 0.08 * smoothstep(0.62, 0.8, n3.b);
    c = mix(c, vec3(0.93, 0.96, 0.97) * mix(1.0, 0.14, uNight) * mix(1.0, 0.75, uCloud), clamp(foam, 0.0, 1.0) * 0.75);
    float al = wm * mix(0.72, 1.0, smoothstep(0.0, 0.22, depth));
    res = vec4(c * al, al);
  }
  // ── 땅의 요철·거칠기·틈새 그늘 ──
  float rk = uRelief * smoothstep(0.30, 0.75, uZoom) * (1.0 - wm);
  if (rk > 0.01) {
    vec4 h1 = texture(uN, t * 0.37), h2 = texture(uN, t * 1.31 + 0.2), h3 = texture(uN, t * 3.3 + 0.6);
    float road = s.g;
    // 노이즈의 기울기 = 노멀 맵. 흙과 풀은 크게 울퉁불퉁하고, 포장면은 잔 알갱이만 있다
    vec2 sl = mix((h1.rg - 0.5) * 0.7 + (h2.rg - 0.5) + (h3.rg - 0.5) * 0.35, (h2.rg - 0.5) * 0.15 + (h3.rg - 0.5) * 0.25, road);
    float lit = sunLit(), sh = dot(-sl, -uDir) * lit;
    // 거칠기: 바퀴에 닳은 포장면은 매끈해 해를 되비추고, 흙과 풀은 거칠어 번들거리지 않는다. 젖으면 모두 매끈해진다
    float rough = clamp(mix(0.96, mix(0.42, 0.86, smoothstep(0.35, 0.62, h1.b)), road) - uWet * 0.25, 0.2, 1.0);
    vec3 N = normalize(vec3(-sl * 0.9, 1.0)), Hv = normalize(vec3(0.612, 0.612, 0.5) + normalize(vec3(-uDir * 0.8, 0.6)));
    float spec = pow(max(dot(N, Hv), 0.0), mix(70.0, 5.0, rough)) * (1.0 - rough) * lit;
    float crev = smoothstep(0.44, 0.16, h2.b) * mix(1.0, 0.45, road); // 움푹한 곳에는 하늘빛이 덜 든다
    float up = clamp(max(sh, 0.0) * 0.62 + spec * 0.42, 0.0, 0.5) * rk;
    float dn = clamp(max(-sh, 0.0) * 0.75 + crev * 0.12, 0.0, 0.5) * rk * mix(1.0, 0.5, uNight);
    res = res + vec4(sunCol() * up, up + dn * (1.0 - up)) * (1.0 - res.a);
  }
#ifdef WINTER
  // ── 쌓인 눈: SNOW 로 밝힌 땅에 흰빛을 얇게 고른다 ──
  if (uCover > 0.01) {
    float n = texture(uN, t * 0.19).b * 0.6 + texture(uN, t * 0.71 + 0.3).b * 0.4;
    float a = smoothstep(0.0, 0.32, uCover * 1.25 - n * 0.85) * 0.58 * (1.0 - 0.85 * s.g) * (1.0 - 0.6 * s.a) * (1.0 - wm);
    vec3 sc = vec3(0.90, 0.93, 0.98) * mix(vec3(1.0), vec3(0.29, 0.345, 0.54), uNight);
    res = vec4(sc * a, a) + res * (1.0 - a);
  }
#endif
  // ── 젖은 땅과 노면 ──
  if (uWet > 0.01) {
    float pn = texture(uN, t * 0.21).b * 0.65 + texture(uN, t * 0.83).b * 0.35;
    float road = s.g, pud = smoothstep(0.50, 0.60, pn) * road * uWet;
    float dark = uWet * mix(0.12, 0.34, road);
    vec2 rp = vec2(0.0);
    if (uRain > 0.02 && uZoom > 0.6) rp = (ripple(t * 6.0, uT * 1.2) + ripple(t * 9.1 + 2.0, uT)) * uRain;
    vec2 rough = (texture(uN, t * 2.1).rg - 0.5) * mix(1.6, 0.25, pud);
    float k = road * uWet * mix(0.20, 0.62, pud);
    vec3 rc = mix(lo, hi, 0.55) * mix(0.75, 1.0, uNight);
    if (uHasRefl > 0.5) {
      vec2 q = uv + (rough + rp * 0.7) * vec2(0.004, 0.012) * uZoom;
      vec4 r = texture(uRefl, q) * 0.4 + texture(uRefl, q + vec2(0.0, 0.006 * uZoom)) * 0.3 + texture(uRefl, q - vec2(0.0, 0.006 * uZoom)) * 0.3;
      rc = rc * (1.0 - r.a) + r.rgb * (0.8 + uNight * 0.35);
    }
    rc += (rp.x + rp.y) * 0.16 * (1.0 - uNight * 0.6);
    vec4 wet = vec4(max(rc, 0.0) * k, 1.0 - (1.0 - dark) * (1.0 - k));
    wet *= 1.0 - wm; res = wet + res * (1.0 - wet.a);
  }
  o = res;
}`;

// 땅에 쌓인 눈. 바탕을 (1 - 값)으로 나누어 밝히는 혼합에 쓸 값이다: 풀빛을 지우도록 채널마다 다르다
const SNOW = `${COMMON}
uniform sampler2D uSurf;
void main(){
  vec2 t = tile(uv * uRes); vec2 ed = min(t, uMap - t);
  if (min(ed.x, ed.y) < 0.0) { o = vec4(0.0); return; }
  vec4 s = texture(uSurf, t / uMap);
  float wm = smoothstep(0.44, 0.52, s.r) * (1.0 - smoothstep(0.4, 0.6, s.b));
  float n = texture(uN, t * 0.19).b * 0.6 + texture(uN, t * 0.71 + 0.3).b * 0.4, f = texture(uN, t * 2.3).b;
  // 군데군데 먼저 쌓이고, 녹을 때도 얼룩덜룩 남는다
  float a = smoothstep(0.0, 0.32, uCover * 1.25 - n * 0.85 - (f - 0.5) * 0.12);
  a *= mix(1.0, 0.26 + 0.55 * smoothstep(0.48, 0.66, n), s.g); // 길은 차가 다녀 얇게만 남는다
  a *= (1.0 - 0.6 * s.a) * (1.0 - wm);
  vec3 k = mix(mix(vec3(0.65, 0.59, 0.735), vec3(0.52, 0.50, 0.40), uNight), vec3(0.46, 0.46, 0.47) - vec3(0.0, 0.0, 0.12) * uNight, s.g) + (f - 0.5) * 0.06;
  o = vec4(k * a, a);
}`;

const GRADE = `${COMMON}
uniform sampler2D uC, uMat; uniform float uSky, uBloom, uDof, uZoom, uCShadow, uHasMat, uRim, uRays; uniform vec2 uMatO, uMatS; // uMat: matmap.js
vec3 blur(float l){ vec2 d = exp2(l) / uRes * 0.75; return (textureLod(uC, uv + d, l).rgb + textureLod(uC, uv - d, l).rgb + textureLod(uC, uv + vec2(d.x, -d.y), l).rgb + textureLod(uC, uv + vec2(-d.x, d.y), l).rgb) * 0.25; }
// 비: 세 겹의 빗줄기. 가까운 겹일수록 굵고 빠르다
float streak(vec2 q, float sc, float sp, float seed){
  q.x += q.y * 0.10; q *= vec2(sc, sc * 0.055); q.y -= uT * sp;
  vec2 id = floor(q), f = fract(q); float h = hash(id + seed);
  return step(0.62, h) * smoothstep(0.10, 0.0, abs(f.x - 0.2 - h * 0.55)) * smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.65, f.y);
}
#ifdef WINTER
// 눈송이: 칸마다 하나씩, 좌우로 흔들리며 떨어진다
float flake(vec2 q, float sc, float sp, float seed){
  q *= sc; q.y -= uT * sp; q.x += uT * sp * 0.22 + sin(uT * 0.7 + q.y * 0.6 + seed) * 0.35;
  vec2 id = floor(q), f = fract(q) - 0.5; float h = hash(id + seed), h2 = hash(id + seed + 17.3);
  float r = 0.05 + 0.07 * h2;
  return step(1.0 - 0.62 * uSnow, h) * smoothstep(r, r * 0.35, length(f - (vec2(h2, hash(id + seed + 5.1)) - 0.5) * 0.7));
}
#endif
vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 px = uv * uRes; vec3 c = texture(uC, uv).rgb;
  float day = 1.0 - uNight;
  if (uDof > 0.5) { float k = smoothstep(0.24, 0.5, abs(uv.y - 0.52)); if (k > 0.0) c = mix(c, blur(k * 1.6), k); }
  // 미세 대비: 주변 평균과의 차이를 조금 키워 재질의 결을 살린다
  c += (c - textureLod(uC, uv, 1.6).rgb) * 0.26;
  c = max(c, 0.0);
  // 해가 있는 쪽(화면 방향, 높이 포함)
  vec2 sunV = normalize(vec2(uDir.y - uDir.x, -(uDir.x + uDir.y) * 0.5 - 0.35 - 0.6 * max(uSun, 0.0)));
  vec2 wp = (px - uOff) / uS, mu = (wp - uMatO) / uMatS;
  float sl = sunLit(), day2 = 1.0 - uNight;
  if (uHasMat > 0.0) {
    vec4 m = texture(uMat, mu);
    if (uRelief > 0.5) {
      // 틈새 그늘(AO): 둘레에 높은 것이 많은 땅일수록 어둡다. 반경은 땅 위 거리로 고정
      float lod = log2(max(uS * 5.0, 1.0)), oc = textureLod(uMat, mu - vec2(0.0, 4.0) / uMatS, lod).a * 0.55 + textureLod(uMat, mu - vec2(0.0, 9.0) / uMatS, lod + 1.3).a * 0.45;
      c *= 1.0 - uHasMat * (1.0 - m.a) * oc * vec3(0.40, 0.37, 0.31) * mix(1.0, 0.5, uNight);
      // 거칠기: 푸른빛이 도는 유리는 매끈해 하늘을 비추고, 벽은 거칠어 고운 얼룩만 남는다
      float wall = m.a * clamp(1.0 - m.b, 0.0, 1.0), glass = wall * smoothstep(0.08, 0.22, (c.b - c.r) / max(c.b, 0.1) * 0.6) * day2;
      vec4 q = texture(uN, wp * vec2(0.010, 0.016) + uDir * 0.6);
      c = mix(c, mix(skyLow(), skyTop(), 0.35 + 0.4 * uGold), glass * uHasMat * (0.08 + 0.17 * smoothstep(0.42, 0.75, q.b)));
      c += sunCol() * glass * uHasMat * sl * 0.16 * smoothstep(0.62, 0.86, q.b);
      c *= 1.0 + (texture(uN, wp * 0.06).b - 0.5) * 0.10 * (wall - glass) * uHasMat;
    }
    if (uRim > 0.5) {
      // 잎 투과광(SSS): 잎이 얇은 가장자리와 해 쪽일수록 빛이 속까지 들어와 연둣빛으로 비친다
      float lod = log2(max(uS * 2.2, 1.0)), thick = textureLod(uMat, mu, lod).b, toSun = textureLod(uMat, mu + sunV * 5.0 / uMatS, lod).b;
      float tr = m.b * (0.14 * (1.0 - thick) + 0.34 * (1.0 - toSun)) * (1.0 - 0.6 * smoothstep(0.35, 0.8, c.g)) * sl * uHasMat * (1.0 - 0.8 * uCover);
      c += (c * vec3(1.0, 0.95, 0.20) + vec3(0.04, 0.045, 0.0)) * tr * mix(vec3(0.95), vec3(1.5, 0.95, 0.5), uGold);
      // 테두리 빛(프레넬): 비스듬히 보이는 윤곽이 해 쪽에서는 햇빛, 반대쪽에서는 하늘빛을 받는다
      float wl = 0.5 - 0.5 * sunV.x, side = m.r * wl + m.g * (1.0 - wl);
      vec3 rim = sunCol() * side * sl * 0.26 + skyLow() * (m.r + m.g) * 0.05 + vec3(0.40, 0.52, 0.85) * m.r * 0.16 * uNight;
      c += rim * (0.45 + c) * uHasMat;
    }
  }
  vec2 t = tile(px);
  float inMap = step(0.0, min(min(t.x, t.y), min(uMap.x - t.x, uMap.y - t.y)));
  // 구름 그림자 (해가 떠 있을 때만). 온통 흐린 날은 그림자 대신 전체가 고르게 어둡다
  float lit = smoothstep(0.02, 0.25, uSun);
  if (uCShadow > 0.5 && lit > 0.0) c *= 1.0 - inMap * lit * 0.34 * (1.0 - smoothstep(0.6, 0.95, uCloud)) * cloudD(t, min(uCloud, 0.55));
  c *= mix(vec3(1.0), vec3(0.80, 0.85, 0.90) - 0.12 * uRain, smoothstep(0.4, 1.0, uCloud) * day);
  // 블룸: 밉맵 여러 단계에서 밝은 부분만
  if (uBloom > 0.5) {
    float th = mix(0.80, 0.40, uNight) + 0.14 * uCover * day; // 흰 눈밭 전체가 뿌옇게 번지지 않게
    vec3 b = max(blur(2.0) - th, 0.0) * 0.5 + max(blur(3.6) - th * 0.85, 0.0) * 0.6 + max(blur(5.0) - th * 0.6, 0.0) * 0.7;
    // 흰 전등은 따뜻하게, 색이 짙은 간판은 제 색 그대로 번진다
    float mx = max(b.r, max(b.g, b.b)), sat = mx > 1e-4 ? (mx - min(b.r, min(b.g, b.b))) / mx : 0.0;
    c += b * (1.0 + 0.6 * sat * uNight) * mix(0.22, 0.95, max(uNight, uRain * 0.3)) * mix(vec3(1.0), mix(vec3(1.0, 0.86, 0.66), vec3(1.0), sat), uNight);
  }
  // 대기 원근: 화면 위(먼 곳)일수록 대비가 줄고 하늘빛이 섞인다. 안개·비가 거리를 줄인다
  vec3 lo = skyLow(), hi = skyTop();
  float far = smoothstep(0.75, 0.0, uv.y);
  float wisp = texture(uN, t / 40.0 + uT * 0.004).b;
  float hz = far * far * (0.07 + 0.34 * uFog * (0.6 + 0.8 * wisp) + 0.16 * uRain + 0.24 * uSnow) * mix(1.0, 0.75, uNight);
  c = mix(c, lo * mix(0.95, 1.5, uNight), clamp(hz, 0.0, 0.75));
  // 빛줄기가 보이는 안개: 해 쪽으로 여덟 걸음 거슬러 가며 건물에 가려진 만큼을 빼고, 구름 틈으로 갈라진 빛줄기를 더한다
  float dens = uRays * (0.13 + 0.42 * uGold + 0.45 * uFog) * sl * smoothstep(0.18, 0.55, uZoom);
  if (dens > 0.004) {
    float occ = 0.0;
    if (uHasMat > 0.0) {
      float j = hash(px + 0.5);
      for (int i = 0; i < 8; i++) occ += textureLod(uMat, mu + sunV * (float(i) + j) * 15.0 / uMatS, 2.0).a * (1.0 - float(i) * 0.08);
      occ = clamp(occ / 5.8 * uHasMat, 0.0, 1.0);
    }
    float ax = dot(wp, vec2(-sunV.y, sunV.x)), al = dot(wp, sunV);
    float n = texture(uN, vec2(ax / 620.0 + uT * 0.0012, al / 9000.0 + 0.13)).b * 0.65 + texture(uN, vec2(ax / 170.0 - uT * 0.002, al / 5200.0 + 0.61)).b * 0.35;
    float beam = smoothstep(0.47, 0.66, n) * (1.0 - 0.85 * occ), mist = 0.55 + 0.9 * (texture(uN, wp / vec2(1500.0, 750.0) + uT * 0.003).b - 0.5);
    c = mix(c, mix(lo, sunCol(), 0.35), clamp(dens * mist * 0.20, 0.0, 0.3));
    c += sunCol() * beam * mist * dens * 1.25 * (1.0 - 0.6 * c);
  }
  // 하늘 구름 (축소했을 때만): 해 쪽과 밀도를 비교해 밝은 면과 그늘진 면을 만든다
  if (uSky > 0.01) {
    vec2 q = t - uDir * 5.0 + 4.0;
    float d = cloudD(q, min(uCloud, 0.75));
    if (d > 0.0) {
      float d2 = cloudD(q - uDir * 1.6, min(uCloud, 0.75)), dd = texture(uN, (q + uT * vec2(0.22, 0.09)) / 6.0).b;
      float sh = clamp(0.62 + (d - d2) * 0.9 + (dd - 0.5) * 0.7, 0.0, 1.0);
      vec3 cc = mix(mix(hi, lo, 0.5) * 0.85, mix(vec3(1.0), vec3(1.0, 0.80, 0.62), uGold), sh * mix(0.95, 0.12, uNight) * mix(1.0, 0.8, uCloud));
      c = mix(c, cc, d * uSky * (0.75 + 0.25 * dd));
    }
  }
  if (uRain > 0.02) {
    vec2 q = px / uRes.y;
    float r = streak(q, 55.0, 3.6, 1.0) * 0.5 + streak(q + 0.31, 34.0, 3.0, 2.0) * 0.7 + streak(q + 0.77, 20.0, 2.5, 3.0);
    c = mix(c, lo * 1.15 + 0.05, clamp(r * 0.26 * uRain, 0.0, 0.6));
  }
#ifdef WINTER
  if (uSnow > 0.02) {
    vec2 q = px / uRes.y;
    float r = flake(q, 62.0, 5.0, 1.0) * 0.45 + flake(q + 0.31, 38.0, 4.2, 2.0) * 0.65 + flake(q + 0.77, 23.0, 3.4, 3.0) * 0.85 + flake(q + 0.13, 13.0, 2.6, 4.0) * 0.8;
    c = mix(c, mix(vec3(0.97, 0.98, 1.0), vec3(0.52, 0.58, 0.72), uNight), clamp(r, 0.0, 0.9));
  }
#endif
  // 색보정: 노을(밝은 곳 주황·그늘 보라), 황혼의 푸른빛
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float gold = uGold * (1.0 - uCloud * 0.75), blue = uNight * (1.0 - uNight) * 4.0 * (1.0 - uCloud * 0.5);
  c *= mix(vec3(1.0), mix(vec3(0.84, 0.82, 1.10), vec3(1.26, 1.0, 0.70), smoothstep(0.15, 0.65, l)), gold * 0.85);
  c *= mix(vec3(1.0), vec3(0.86, 0.95, 1.22), blue * 0.5);
  c *= mix(vec3(1.0), vec3(1.035, 1.0, 0.95), day * (1.0 - gold) * (1.0 - uCloud * 0.7));
  // 필름 톤 매핑: 어두운 곳은 눌리지 않고 밝은 곳은 하얗게 날아가지 않게 휜다
  vec3 lin = pow(c, vec3(2.2)) * mix(0.84, 1.12, uNight);
  c = mix(c, pow(film(lin), vec3(1.0 / 2.2)), 0.72);
  l = dot(c, vec3(0.299, 0.587, 0.114));
  c = max(mix(vec3(l), c, mix(mix(1.14, 0.92, uNight), 0.76, uCloud * 0.8)), 0.0);
  c = clamp(c, 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.2 * day * (1.0 - uFog * 0.7)); // S 자 곡선으로 대비를 살린다
  c *= 1.0 - 0.14 * smoothstep(0.45, 0.95, length((uv - 0.5) * vec2(1.05, 0.95)) * 1.25);
  c += (hash(px + fract(uT) * 61.0) - 0.5) * 0.016; // 색 띠 방지용 미세 디더
  o = vec4(c, 1.0);
}`;

export class FxGL {
  constructor() {
    this.ok = false;
    this.cv = document.createElement('canvas');
    this.cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; });
    this.cv.addEventListener('webglcontextrestored', () => this.init());
    this.gl = this.cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (this.gl) this.init();
  }
  init() {
    const gl = this.gl;
    try {
      this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.prog = { surface: this.program(SURFACE), grade: this.program(GRADE) }; // 눈용(surfaceW·gradeW·snow)은 처음 눈이 올 때 만든다
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      this.tx = {};
      // 노이즈: 반복 + 밉맵 + 비등방성 필터
      const { size, data } = noiseData();
      this.bind('noise', 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.params(gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      this.mapVer = this.rfVer = this.matVer = this.mapW = this.mapH = null;
      this.ok = !gl.isContextLost();
    } catch (e) {
      console.warn('GPU 효과를 쓸 수 없어 기본 그래픽으로 그립니다:', e.message);
      this.ok = false;
    }
  }
  program(fsSrc) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fsSrc]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let k = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k < n; k++) { const a = gl.getActiveUniform(p, k); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  bind(name, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, (this.tx[name] ||= gl.createTexture()));
  }
  params(wrap, min) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  upload(name, unit, src, mip = false) {
    const gl = this.gl;
    this.bind(name, unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    this.params(gl.CLAMP_TO_EDGE, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  }
  // 지형 마스크(물·도로)와 수심: 지형이 바뀔 때만 올린다
  // rows: 지난번과 달라진 surf 의 줄 [시작, 끝). 텍스처 크기가 그대로면 그 줄만 올린다
  setMap(ver, surf, info, rows) {
    if (this.mapVer === ver) return;
    this.mapVer = ver;
    const part = this.mapW === surf.w && this.mapH === surf.h && rows;
    this.mapW = surf.w; this.mapH = surf.h;
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const [name, unit, t] of [['surf', 1, surf], ['info', 2, info]]) {
      this.bind(name, unit);
      if (part && t === surf) {
        if (rows[1] > rows[0]) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, rows[0], t.w, rows[1] - rows[0], gl.RGBA, gl.UNSIGNED_BYTE, t.data, rows[0] * t.w * 4);
        continue;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.data);
      this.params(gl.CLAMP_TO_EDGE, gl.LINEAR);
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  // 눈이 있을 때만 눈 계산이 든 셰이더를 쓴다 → 눈 없는 날씨의 셰이더는 더 무거워지지 않는다
  winter(name, src) {
    try { return (this.prog[name] ||= this.program(src.replace('#version 300 es', '#version 300 es\n#define WINTER'))); } catch (e) {
      console.warn('눈 효과를 쓸 수 없어 기본 그래픽으로 그립니다:', e.message);
      this.ok = false; // 다음 프레임부터 Canvas 2D 방식
      return this.prog.surface;
    }
  }
  run(prog, w, h, f) {
    const gl = this.gl, cold = f.uSnow > 0.02 || f.uCover > 0.01;
    const { p, u } = prog === 'snow' ? this.winter('snow', SNOW) : !cold ? this.prog[prog] : prog === 'grade' ? this.winter('gradeW', GRADE) : this.winter('surfaceW', SURFACE);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.useProgram(p);
    this.bind('noise', 0);
    for (const k in f) if (u[k] !== undefined) { const v = f[k]; Array.isArray(v) ? gl.uniform2f(u[k], v[0], v[1]) : gl.uniform1f(u[k], v); }
    const unit = { uN: 0, uSurf: 1, uInfo: 2, uRefl: 3, uC: 4, uMat: 5 };
    for (const k in unit) if (u[k] !== undefined) gl.uniform1i(u[k], unit[k]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.cv;
  }
  surface(w, h, f, refl, ver) {
    if (refl && this.rfVer !== ver) { this.upload('refl', 3, refl); this.rfVer = ver; } else this.bind('refl', 3); // 상이 바뀐 때만 올린다
    this.bind('surf', 1); this.bind('info', 2);
    return this.run('surface', w, h, { ...f, uHasRefl: refl ? 1 : 0 });
  }
  snow(w, h, f) {
    this.bind('surf', 1);
    return this.run('snow', w, h, f);
  }
  // mat: 재질 지도(matmap.js) 또는 null. 다시 그려진 때만 올린다
  grade(src, f, mat) {
    if (mat && this.matVer !== mat.ver) { this.upload('mat', 5, mat.cv, true); this.matVer = mat.ver; } else this.bind('mat', 5);
    this.upload('scene', 4, src, true);
    return this.run('grade', src.width, src.height, f);
  }
  // 다른 품질로 바꾸면 GPU 메모리를 돌려준다
  dispose() {
    this.ok = false;
    if (!this.gl) return;
    for (const k in this.tx) this.gl.deleteTexture(this.tx[k]);
    this.tx = {};
    this.cv.width = this.cv.height = 1;
    const ex = this.gl.getExtension('WEBGL_lose_context');
    if (ex) ex.loseContext();
  }
}
