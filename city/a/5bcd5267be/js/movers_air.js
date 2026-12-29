// 비행기의 이착륙 경로. 모든 비행은 "주기장 → 이륙 → 멀리 사라짐" 또는 "멀리서 접근 → 착륙 → 주기장" 중 하나다.
// 화면 연출만 담당하며 상태는 저장하지 않는다. 활주로는 +x 방향 한쪽으로만 쓴다.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);
const FAR = 22;      // 이 거리(칸)에서 나타나고 사라진다
const TAXI = 2.2;    // 유도로 → 활주로 시작점 (초)
const VERT = 3.2;    // 해리어가 수직으로 오르내리는 시간 (초)
const PAD_T = 1.4;   // 지상에서 나타나거나 사라지는 시간 (초)
const HOVER_Z = 46;  // 수직 상승 높이 (px)
const VACATE = 1.6;  // 활주로 → 유도로 (초)

// 기종별: 가속도·이륙 속도·접근 속도 (칸/초)
const PERF = {
  liner: { acc: 0.9, vmax: 4.2, vapp: 3.2 },
  heavy: { acc: 0.8, vmax: 3.8, vapp: 3.0 },
  bomber: { acc: 1.1, vmax: 4.8, vapp: 3.4 },
  vtol:  { acc: 1.9, vmax: 6.2, vapp: 4.6 },
  jet:   { acc: 2.6, vmax: 7.5, vapp: 4.6 },
};

// op: { dep, type, rx0, ry, ty, run, stop, slot, delay }
export function plan(op) {
  const P = PERF[op.type];
  if (op.type === 'vtol') { // 수직 이착륙: 떠 있는 동안만 활주로 끝을 차지한다
    const ta = P.vmax / P.acc, da = P.acc * ta * ta / 2;
    op.go = ta + (FAR - da) / P.vmax; // 전진 비행 시간
    op.dur = op.go + VERT + PAD_T;
    op.busy = op.dep ? [0, VERT + PAD_T] : [op.go - 1, op.dur];
    return op;
  }
  if (op.dep) {
    const dist = op.run + FAR, ta = P.vmax / P.acc, da = P.acc * ta * ta / 2;
    const roll = dist <= da ? Math.sqrt(2 * dist / P.acc) : ta + (dist - da) / P.vmax;
    const clear = Math.sqrt(2 * op.run / P.acc); // 활주로 끝을 지나는 시각
    op.dur = TAXI + roll;
    op.busy = [0, TAXI + clear];
  } else {
    const app = FAR / P.vapp, brake = 2 * op.stop / P.vapp;
    op.app = app; op.brake = brake;
    op.dur = app + brake + VACATE + 0.8;
    op.busy = [app - 1.5, op.dur - 0.8];
  }
  return op;
}

// 시각 t(초)의 위치·방향·상태. 아직 출발 전이면 null
export function pose(op, t) {
  if (t < 0 || t > op.dur) return null;
  const P = PERF[op.type], o = { x: op.rx0, y: op.ry, z: 1.5, hx: 1, hy: 0, pitch: 0, fade: 1, thrust: 0, gear: true };
  if (op.type === 'vtol') { // 이륙: 제자리 상승 → 노즐을 뒤로 돌리며 가속. 착륙은 같은 움직임을 거꾸로
    const s = op.dep ? t : op.dur - t, ta = P.vmax / P.acc, dir = op.dep ? 1 : -1;
    o.x = op.rx0 + op.pad;
    o.fade = clamp(s / PAD_T * 1.5, 0, 1);
    if (s < PAD_T) { o.hover = s / PAD_T; return o; }
    const v = s - PAD_T;
    o.z += HOVER_Z * smooth(clamp(v / VERT, 0, 1));
    o.x += Math.sin(v * 2.3) * 0.02; o.hover = 1;
    o.gear = v < VERT * 0.7;
    if (v > VERT) {
      const f = v - VERT, d = f < ta ? P.acc * f * f / 2 : P.acc * ta * ta / 2 + (f - ta) * P.vmax;
      o.x += d * dir; o.z += d * 6; o.hover = clamp(1 - f / 1.6, 0, 1); o.pitch = op.dep ? clamp(f * 3, 0, 4) : clamp(4 - f, 0, 4); o.thrust = op.dep ? 1 : 0;
      o.fade = clamp((FAR - d) / 5, 0, 1);
    }
    return o;
  }
  if (op.dep) {
    if (t < TAXI) { // 주기장에서 나와 활주로에 정렬
      const u = t / TAXI, turn = smooth(clamp((u - 0.55) / 0.45, 0, 1)), a = lerp(Math.PI / 2, 0, turn);
      o.y = lerp(op.ty, op.ry, smooth(clamp((u - 0.3) / 0.6, 0, 1))); // 앞 기체가 활주를 시작할 때까지 잠깐 대기
      o.hx = Math.cos(a); o.hy = Math.sin(a);
      o.fade = clamp(t * 1.6, 0, 1);
      return o;
    }
    const s = t - TAXI, ta = P.vmax / P.acc;
    const d = s < ta ? P.acc * s * s / 2 : P.acc * ta * ta / 2 + (s - ta) * P.vmax;
    const rot = op.run * 0.62, u = Math.max(0, d - rot); // 여기서 앞바퀴를 든다
    o.x = op.rx0 + d;
    o.z += u < 2 ? u * u * 2 : 8 + (u - 2) * 8;
    o.pitch = clamp((d - rot + 0.4) * 5, 0, 9);
    o.gear = o.z < 16;
    o.thrust = 1;
    o.fade = clamp((op.run + FAR - d) / 5, 0, 1);
    if (op.slot) o.y += op.slot * smooth(clamp((o.z - 12) / 55, 0, 1)); // 편대 대형
    return o;
  }
  const td = op.rx0 + 0.3; // 접지점
  if (t < op.app) {
    const u = (op.app - t) * P.vapp;
    o.x = td - u;
    o.z += u < 1.5 ? u * u * 2.2 : 4.95 + (u - 1.5) * 7.6;
    o.pitch = u < 2 ? lerp(5, 1, u / 2) : 0; // 접지 직전 기수 올림
    o.gear = o.z < 70;
    o.fade = clamp((FAR - u) / 4, 0, 1);
    if (op.slot) o.y += op.slot * smooth(clamp((o.z - 12) / 55, 0, 1));
    return o;
  }
  const s = t - op.app;
  if (s < op.brake) {
    o.x = td + P.vapp * s - (P.vapp / op.brake) * s * s / 2;
    o.pitch = clamp(3 - s * 4, 0, 3);
    return o;
  }
  const v = (s - op.brake) / VACATE, turn = smooth(clamp(v / 0.4, 0, 1)), a = lerp(0, -Math.PI / 2, turn);
  o.x = td + op.stop;
  o.y = lerp(op.ry, op.ty, smooth(clamp((v - 0.15) / 0.85, 0, 1)));
  o.hx = Math.cos(a); o.hy = Math.sin(a);
  o.fade = clamp((op.dur - t) / 0.8, 0, 1);
  return o;
}

// 새 비행이 같은 활주로의 다른 비행과 겹치는가 (now = 게임 연출 시각)
export function clashes(ops, ap, list, now) {
  return ops.some((q) => q.ap === ap && list.some((n) => {
    const a0 = now + n.delay + n.busy[0], a1 = now + n.delay + n.busy[1];
    const b0 = q.t0 + q.busy[0], b1 = q.t0 + q.busy[1];
    return a0 < b1 + 0.4 && b0 < a1 + 0.4;
  }));
}
