// 울트라(detail 6) 전용 도로 그리기: 보도·연석·바퀴 자국·횡단보도·정지선
// render.js 의 drawRoad 가 아스팔트를 칠한 뒤 roadSurface 를, 차선을 그은 뒤 crossings 를 부른다
import { ROAD, isHW } from './config.js';
import { DIRS } from './world.js';

const WALK = 0.1;                 // 보도 너비(타일 단위). 차량은 중심에서 최대 0.23 까지만 나오므로 겹치지 않는다
const WALK_COL = '#9b9a95';

function quad(g, a, b, c, d, fill) {
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath();
  g.fillStyle = fill; g.fill();
}

// m: 이웃 도로 비트(1=+x 2=-x 4=+y 8=-y), cv: 곡선 정보 또는 null, G: 타일 중심 기준 (u,v) → 화면, gpath: 지면 평면 위 경로
export function roadSurface(g, { x, y, t, m, cv, wide, G, gpath }) {
  const hw = isHW(t);
  // 바퀴가 지나 반들반들해진 자국 (곧은 길)
  if (!cv && (m & 3) !== 0 !== ((m & 12) !== 0)) {
    const q = m & 3 ? (a, b) => G(a, b) : (a, b) => G(b, a);
    for (const o of [-0.23, -0.11, 0.11, 0.23]) quad(g, q(-0.5, o - 0.028), q(0.5, o - 0.028), q(0.5, o + 0.028), q(-0.5, o + 0.028), 'rgba(16,18,22,0.14)');
  }
  // 군데군데 땜질 자국
  const h = Math.imul((x * 73856093) ^ (y * 19349663), 1640531527) >>> 0;
  if (!cv && (h >>> 20) % 9 === 0) {
    const a = ((h >> 4) & 15) / 40 - 0.2, b = ((h >> 8) & 15) / 40 - 0.2;
    quad(g, G(a, b), G(a + 0.16, b), G(a + 0.16, b + 0.1), G(a, b + 0.1), 'rgba(20,22,26,0.22)');
  }
  if (hw || t === ROAD.ALLEY) return;
  const q = 0.5 - WALK;
  if (cv && cv.corner) {
    gpath(() => { g.arc(cv.icx, cv.icy, 1, cv.a0, cv.a1, cv.ccw); g.arc(cv.icx, cv.icy, 1 - WALK, cv.a1, cv.a0, !cv.ccw); g.closePath(); });
    g.fillStyle = WALK_COL; g.fill();
    gpath(() => { g.moveTo(cv.icx, cv.icy); g.arc(cv.icx, cv.icy, WALK, cv.a0, cv.a1, cv.ccw); g.closePath(); });
    g.fill();
    return;
  }
  if (cv) { // 막다른 길: 반원 띠
    const [du, dv] = cv.dir, th = Math.atan2(dv, du), p = (a, b) => g.lineTo(du * a - dv * b, dv * a + du * b);
    gpath(() => {
      p(0.5, 0.5); g.arc(0, 0, 0.5, th + Math.PI / 2, th + Math.PI * 1.5); p(0.5, -0.5);
      p(0.5, -q); g.arc(0, 0, q, th + Math.PI * 1.5, th + Math.PI / 2, true); p(0.5, q); g.closePath();
    });
    g.fillStyle = WALK_COL; g.fill();
    return;
  }
  for (let k = 0; k < 4; k++) {
    if (m & (1 << k)) continue;
    const s = k & 1 ? -1 : 1, F = k < 2 ? (n, o) => G(s * n, o) : (n, o) => G(o, s * n); // n=중심에서 바깥으로, o=길 방향
    quad(g, F(q, -0.5), F(0.5, -0.5), F(0.5, 0.5), F(q, 0.5), WALK_COL);
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 0.35; g.beginPath(); // 보도블록 줄눈
    for (let n = -4; n < 5; n++) { const a = F(q, n / 10), b = F(0.5, n / 10); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
    g.stroke();
    g.strokeStyle = 'rgba(214,212,204,0.8)'; g.lineWidth = 0.6; g.beginPath(); // 차도 쪽 연석
    const a = F(q, -0.5), b = F(q, 0.5); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // 두 길이 만나는 모퉁이의 보도 조각 (둥근 모서리)
  if (!wide) for (const u of [1, -1]) for (const v of [1, -1]) {
    if (!(m & (u > 0 ? 1 : 2)) || !(m & (v > 0 ? 4 : 8))) continue;
    const a0 = u > 0 ? Math.PI : 0, a1 = v > 0 ? -Math.PI / 2 : Math.PI / 2;
    gpath(() => { g.moveTo(u * 0.5, v * 0.5); g.arc(u * 0.5, v * 0.5, WALK, a0, a1, u * v < 0); g.closePath(); });
    g.fillStyle = WALK_COL; g.fill();
  }
}

// 횡단보도를 그릴 변: 그 변으로 이어진 이웃이 교차로(세 방향 이상)이고 이 칸은 곧은 길일 때.
// 이웃의 이웃까지 봐야 아는 정보라 타일 서명에 함께 넣어야 옆 교차로가 바뀔 때 다시 그려진다
export function crossMask(w, x, y, W, H, roadMask) {
  const i = y * W + x, t = w.road[i], m = roadMask(x, y);
  if ((m !== 3 && m !== 12) || isHW(t) || t === ROAD.ALLEY || w.rail[i]) return 0;
  let c = 0;
  for (let k = 0; k < 4; k++) {
    if (!(m & (1 << k))) continue;
    const nx = x + DIRS[k][0], ny = y + DIRS[k][1];
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const nt = w.road[ny * W + nx], n = roadMask(nx, ny);
    if (isHW(nt) || nt === ROAD.ALLEY) continue;
    if ((n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + (n >> 3) >= 3) c |= 1 << k;
  }
  return c;
}

export function crossings(g, c, G) {
  for (let k = 0; k < 4; k++) {
    if (!(c & (1 << k))) continue;
    const [du, dv] = DIRS[k], at = (f, r) => G(du * f - dv * r, dv * f + du * r);
    for (let r = -0.375; r < 0.34; r += 0.085) quad(g, at(0.3, r), at(0.46, r), at(0.46, r + 0.045), at(0.3, r + 0.045), 'rgba(232,232,226,0.82)');
    quad(g, at(0.22, 0.02), at(0.245, 0.02), at(0.245, 0.385), at(0.22, 0.385), 'rgba(232,232,226,0.82)'); // 정지선 (진행 차로만)
  }
}
