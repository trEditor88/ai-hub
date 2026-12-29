// 화재 출동: 가까운 소방서와 병원에서 소방차·사다리차·구급차가 도로를 따라 달려와 불을 끄고 돌아간다.
// 저장하지 않는 연출이지만, 물을 뿌리는 동안에는 game.crews 로 '진압 중'임을 알려 불길이 소방대가 끌 때까지 남게 한다 (sim.js updateBuildings).
// 출동 조건은 원래 진압 조건과 같다: 소방 범위 안의 불만 끌 수 있다. ×50 이상 빠르기에서는 출동하지 않고 예전처럼 날짜로 꺼진다.
import { W, TW, TH, ROAD_TYPES } from './config.js';
import { DIRS } from './world.js';
import { TYPES, drawVehicle } from './vehicles.js';
import { loadOf } from './disaster.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const PACE = [0, 1, 1.7, 2.8];  // 게임 빠르기별 출동 속도
const MAX_CALLS = 14;           // 동시에 소방대를 보내는 화재 수 (구급차만 가는 곳은 따로 1/3)
const REACH = 90;               // 도로로 찾아가는 최대 칸 수
const DOUSE = 5;                // 소방차 한 대가 불을 끄는 데 걸리는 시간(초)
const CRUISE = 3.6;             // 출동 속도(칸/초). 보통 차는 1.4~2.2

let GLOW = null;
const glow = () => GLOW || (GLOW = ['255,48,36', '56,120,255'].map((c) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  q.addColorStop(0, `rgba(${c},0.95)`); q.addColorStop(0.3, `rgba(${c},0.4)`); q.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = q; g.fillRect(0, 0, 32, 32);
  return cv;
}));

export class Emergency {
  constructor(R) { this.R = R; this.reset(null); }

  reset(w) {
    this.world = w; this.calls = new Map(); this.units = []; this.t = 0; this.scan = 0;
    this.hot = new Set(); this.stop = new Set(); // 사이렌이 다가오는 칸 / 소방차가 서 있는 칸
    this.R.game.crews = new Map();               // 건물 id → 1 출동·진압 중, 2 다 껐음
  }

  // ───────── 갱신 ─────────
  update(dt, speed) {
    const game = this.R.game, w = game.world;
    if (w !== this.world || !game.crews) this.reset(w);
    if (!speed) return;
    const F = PACE[speed] || 0;
    if (!F) { if (this.calls.size || this.units.length) this.reset(w); return; }
    dt *= F; this.t += dt;
    if ((this.scan -= dt) <= 0) { this.scan = 0.15; this.watch(game, w); }
    this.hot.clear(); this.stop.clear();
    for (const c of this.calls.values()) if (c.over && !c.lost && !c.calm) this.recall(c);
    for (let k = this.units.length - 1; k >= 0; k--) if (!this.drive(this.units[k], dt, w)) this.units.splice(k, 1);
    for (const c of this.calls.values()) this.work(c, dt, game);
  }

  watch(game, w) {
    const live = new Set(), fresh = [];
    for (const b of w.buildings) if (b.burning) { live.add(b.id); if (!this.calls.has(b.id)) fresh.push(b); }
    // 갈 수 있는 차가 없었거나 오던 길이 끊긴 불: 그사이 전기나 길이 돌아왔는지 다시 알아본다
    for (const c of this.calls.values()) if (!c.over && c.water < 1 && this.t >= c.again && live.has(c.b.id) && (w.cov.fire[w.idx(c.b.x, c.b.y)] > 0.25 ? !c.units.some((u) => u.type !== 'ambulance') : !c.units.length)) fresh.push(c.b);
    if (fresh.length) {
      // 끌 수 있는 불(소방 범위 안)부터. 범위 밖에는 구급차만 가므로 자리를 따로 센다
      const covered = (b) => w.cov.fire[w.idx(b.x, b.y)] > 0.25;
      let fire = 0, med = 0, sent = 0, tries = 0;
      for (const c of this.calls.values()) if (c.units.some((u) => u.type !== 'ambulance')) fire++; else if (c.units.length) med++;
      for (const b of fresh.sort((p, q) => covered(q) - covered(p))) {
        if (sent >= 4 || tries >= 8) break;
        if (covered(b) ? fire >= MAX_CALLS : med >= MAX_CALLS / 3) continue;
        tries++;
        const n = this.dispatch(game, w, b); // 아무도 못 나간 불은 자리를 차지하지 않는다
        if (n.fire) fire++; else if (n.health) med++;
        if (n.fire + n.health) sent++;
      }
    }
    for (const [id, c] of this.calls) {
      if (!live.has(id) && !c.over) { c.over = true; c.lost = !w.buildings.includes(c.b); }
      if (c.over && !c.units.length) { this.calls.delete(id); game.crews.delete(id); }
    }
  }

  // 불난 건물 앞 도로에서 바깥으로 퍼지며 소방서·병원을 찾는다 → 가장 가까운 곳과 길을 한 번에 안다
  dispatch(game, w, b) {
    const sent = { fire: 0, health: 0 };
    let call = this.calls.get(b.id);
    if (!call) this.calls.set(b.id, call = { b, units: [], water: 0, wet: 0, rest: 0, over: false, lost: false, calm: false, slots: new Map(), again: 0, wait: 0.6 });
    call.again = this.t + (call.wait = Math.min(6, call.wait * 1.6));
    if (b.door < 0 || !w.road[b.door]) return sent;
    const covered = w.cov.fire[w.idx(b.x, b.y)] > 0.25, big = b.w * b.h > 3 || b.level > 2;
    const need = { fire: covered ? (big || b.w * b.h > 1 ? 2 : 1) : 0, health: call.units.length ? 0 : 1 }, posts = new Map();
    for (const s of game.facilities()) {
      const kind = s.def.cover;
      if ((kind !== 'fire' && kind !== 'health') || s === b || s.burning || !s.powered || s.door < 0) continue;
      const out = this.units.filter((u) => u.home === s.id).length, cap = (s.def.radius > 12 ? 6 : 3) - (loadOf(game, s) > 1 ? 1 : 0);
      if (out < cap) { const a = posts.get(s.door); if (a) a.push([s, cap - out]); else posts.set(s.door, [[s, cap - out]]); }
    }
    const from = new Int32Array(w.N).fill(-1), dist = new Uint8Array(w.N), q = [b.door];
    from[b.door] = b.door;
    for (let h = 0; h < q.length && need.fire + need.health > 0; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0;
      for (const p of posts.get(i) || []) {
        const kind = p[0].def.cover;
        while (need[kind] > 0 && p[1] > 0 && this.send(call, p[0], i, from, kind, w)) { need[kind]--; p[1]--; sent[kind]++; }
      }
      if (dist[i] >= REACH) continue;
      for (const [dx, dy] of DIRS) {
        if (!w.inb(x + dx, y + dy)) continue;
        const j = w.idx(x + dx, y + dy);
        if (w.road[j] && from[j] < 0) { from[j] = i; dist[j] = dist[i] + 1; q.push(j); }
      }
    }
    if (call.units.some((u) => u.type !== 'ambulance')) game.crews.set(b.id, 1);
    return sent;
  }

  send(call, home, start, from, kind, w) {
    const path = [start];
    while (from[path[path.length - 1]] !== path[path.length - 1]) path.push(from[path[path.length - 1]]);
    // 소방서가 불난 집과 같은 도로 칸을 쓰거나 바로 옆이면 길이 모자란다: 그만큼 뒤로 물러난 칸에서 들어온다 (먼저 온 차가 적은 쪽으로)
    const used = (j) => call.slots.get(j) || 0, back = () => {
      const x = path[0] % W, y = (path[0] / W) | 0; let best = -1;
      for (const [dx, dy] of DIRS) { if (!w.inb(x + dx, y + dy)) continue; const j = w.idx(x + dx, y + dy); if (w.road[j] && !path.includes(j) && (best < 0 || used(j) < used(best))) best = j; }
      if (best >= 0) path.unshift(best);
      return best >= 0;
    };
    if (path.length === 1 && !back()) return false;
    // 같은 길로 오는 차는 한 칸씩 뒤에 선다
    const lane = path[path.length - 2], slot = used(lane);
    while (path.length < slot + 2) if (!back()) return false;
    const stop = path.length - 1 - slot;
    call.slots.set(lane, slot + 1);
    const trucks = call.units.filter((u) => u.type !== 'ambulance').length, big = call.b.w * call.b.h > 3 || call.b.level > 2;
    const type = kind === 'health' ? 'ambulance' : trucks === (big ? 0 : 1) ? 'ladder' : 'pump';
    const u = { em: true, type, look: 0, home: home.id, call, path, s: 0, stop, v: 0, ln: 0.17, phase: 'go', t: 0, up: 0, aim: 0,
      wait: 0.25 + call.units.length * 0.7, top: Math.max(CRUISE, stop / 5.5), siren: true, i: start, id: this.units.length };
    this.units.push(u); call.units.push(u);
    return true;
  }

  // false = 다 달렸거나 길이 끊겨 사라진다
  drive(u, dt, w) {
    const P = u.path, c = u.call;
    u.t += dt;
    const gone = () => { const k = c.units.indexOf(u); if (k >= 0) c.units.splice(k, 1); return false; };
    if (u.wait > 0) { u.wait -= dt; return true; }
    if (u.phase === 'work') { if (!w.road[u.i]) return gone(); this.stop.add(u.i); u.ln += (0.2 - u.ln) * Math.min(1, dt * 4); return true; }
    const end = u.phase === 'go' ? u.stop : P.length - 1, n = Math.min(P.length - 1, Math.floor(u.s)), kind = w.road[P[n]];
    if (!kind || (n + 1 < P.length && !w.road[P[n + 1]])) return gone();
    const cap = (u.phase === 'go' ? u.top : 2) * clamp(ROAD_TYPES[kind].speed || 1, 0.8, 1.5);
    const want = u.phase === 'go' ? Math.min(cap, 0.5 + (end - u.s) * 2.6) : cap;
    u.v += clamp(want - u.v, -dt * 12, dt * 5);
    u.s = Math.min(end, u.s + u.v * dt);
    u.i = P[Math.min(P.length - 1, Math.floor(u.s))];
    // 가운데로 달리고, 멈출 때는 오른쪽 길가에 붙인다
    const lane = u.phase === 'back' ? 0.17 : end - u.s < 1.2 ? 0.2 : 0.05;
    u.ln += (lane - u.ln) * Math.min(1, dt * 3.5);
    if (u.siren) for (let k = -1; k < 4; k++) { const j = P[n + k]; if (j !== undefined) this.hot.add(j); }
    if (u.s < end) return true;
    if (u.phase === 'back') return gone();
    if (u.quit) { this.leave(u); u.siren = false; return true; }
    u.phase = 'work'; u.v = 0; u.t = 0;
    return true;
  }

  // 도착하기 전에 불이 꺼졌다: 오던 차는 다음 칸에서 돌아가고, 뿌리던 차는 물을 잠근다
  recall(c) {
    c.calm = true;
    if (c.water < 1) { c.water = 1; c.rest = Math.max(c.rest, 1); }
    for (const u of [...c.units]) {
      if (u.phase !== 'go') continue;
      if (u.wait > 0) { c.units.splice(c.units.indexOf(u), 1); this.units.splice(this.units.indexOf(u), 1); continue; } // 아직 안 나갔다
      u.quit = true; u.stop = Math.max(1, Math.min(u.stop, Math.ceil(u.s + 0.6)));
    }
  }

  // 현장: 소방차가 하나라도 물을 뿌리면 불길이 줄고, 다 꺼지면 잔불을 정리한 뒤 돌아간다
  work(c, dt, game) {
    const trucks = c.units.filter((u) => u.type !== 'ambulance' && u.phase !== 'back'), on = trucks.filter((u) => u.phase === 'work' && u.t > 0.5);
    for (const u of trucks) u.up = clamp(u.up + (u.phase === 'work' && c.rest < 1 ? dt : -dt) * 0.9, 0, 1);
    c.wet = on.length && c.rest < 1 ? 1 : 0;
    if (c.lost) c.water = 1;
    if (c.wet) {
      c.water = Math.min(1, c.water + dt * (0.4 + on.length * 0.6) / DOUSE);
      if (!c.lost && Math.random() < dt * 9) { const [x, y] = this.target(c); this.R.emit(x + (Math.random() - 0.5) * 16, y - 4, false, 1.3 + c.water); } // 김
    }
    const held = game.crews.get(c.b.id);
    if (held === 1 && !trucks.length) game.crews.delete(c.b.id); // 오던 길이 끊겼다 → 예전 규칙으로
    if (c.water >= 1 && held === 1) game.crews.set(c.b.id, 2);
    if (c.water < 1 && trucks.length) return;
    if (!trucks.length && !c.over) return; // 소방차가 오지 못하는 불: 구급차는 끝까지 기다린다
    c.rest += dt;
    if (c.rest < 2.2) return;
    for (const u of c.units) if (u.phase === 'work' && u.up <= 0) this.leave(u);
  }

  // 되돌아가기: 서 있던 칸에서 유턴해 온 길로
  leave(u) {
    const P = u.path, n = u.stop;
    u.path = [P[n - 1], P[n], ...P.slice(0, n).reverse()];
    u.s = 1; u.v = 0; u.t = 0; u.phase = 'back'; u.siren = u.type === 'ambulance'; // 구급차는 환자를 태우고 급히 돌아간다
  }

  // 불길의 세기 0~1 (render.js 의 불꽃 크기)
  level(b) { const c = this.calls.get(b.id); return c ? 1 - c.water * 0.85 : 1; }

  // ───────── 자리 ─────────
  pose(u) {
    const P = u.path, n = Math.min(P.length - 1, Math.floor(u.s)), i = P[n], prev = n > 0 ? P[n - 1] : -1;
    return this.R.carPose({ i, prev, j: n + 1 < P.length ? P[n + 1] : prev, t: n + 1 < P.length ? u.s - n : 0 }, u.ln);
  }
  target(c) { return iso(c.b.x + c.b.w / 2, c.b.y + c.b.h / 2, 15); }

  // 그리는 칸 → 차 목록 (render.js 의 carsAt 에 끼워 넣는다)
  place(at) {
    for (const u of this.units) {
      if (u.wait > 0) continue;
      const a = at.get(u.i);
      if (a) a.push(u); else at.set(u.i, [u]);
    }
  }

  // ───────── 그리기 ─────────
  draw(g, u, Lt) {
    const p = this.pose(u), { hx, hy } = p, T = TYPES[u.type], lf = (Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765;
    const men = u.phase === 'work' && u.t > 0.4 && this.R.cam.z > 0.9 ? this.crew(g, u, p, lf) : null;
    if (men) men(true); // 차 뒤쪽 사람부터
    if (!drawVehicle(this.R, g, u, p, Lt)) return;
    const at = (f, r, z) => iso(p.x + hx * f - hy * r, p.y + hy * f + hx * r, z);
    if (u.type === 'ladder') this.ladder(g, u, p, lf);
    // 경광등: 좌우가 번갈아 켜진다. 돌아가는 소방차는 끈다
    const f = u.type === 'ambulance' ? T.L * 0.29 : u.type === 'pump' ? T.L * 0.63 : T.L * 0.74, z = T.h + 0.3;
    const beat = u.siren ? (this.t * 5 + u.id * 0.37) % 1 : -1;
    for (const s of [0, 1]) {
      const q = at(f, (s ? 0.55 : -0.55) * T.W, z), on = u.siren && (s ? beat >= 0.5 : beat < 0.5);
      g.fillStyle = on ? (s ? '#9cc4ff' : '#ff8a78') : (s ? '#1d3f8f' : '#8f1d18');
      g.fillRect(q[0] - 1, q[1] - 0.9, 2, 1.6);
      if (on) { const r = 9 + Lt.night * 9; g.drawImage(glow()[s], q[0] - r, q[1] - r * 0.8, r * 2, r * 1.6); }
    }
    if (men) men(false);
  }

  // 사다리차: 접힌 사다리가 불난 쪽으로 돌며 펴진다
  mast(u, p) {
    const { b } = u.call, k = ease(u.up), f = -0.13, x = p.x + p.hx * f, y = p.y + p.hy * f;
    let dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const a0 = Math.atan2(p.hy, p.hx); let da = Math.atan2(dy, dx) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    const a = a0 + da * ease(k * 1.8), len = 0.36 + (Math.min(1.1, d * 0.5) - 0.36) * k;
    return { x, y, z: 6.6, tx: x + Math.cos(a) * len, ty: y + Math.sin(a) * len, tz: 8 + 30 * k };
  }
  ladder(g, u, p, lf) {
    const m = this.mast(u, p), a = iso(m.x, m.y, m.z), b = iso(m.tx, m.ty, m.tz), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * 1.5, ny = dx / len * 1.5;
    const c = (v) => `rgb(${v * lf | 0},${(v + 3) * lf | 0},${(v + 8) * lf | 0})`;
    g.lineCap = 'butt'; g.strokeStyle = c(150); g.lineWidth = 0.6; g.beginPath();
    const n = Math.max(4, Math.round(len / 3));
    for (let k = 1; k < n; k++) { const x = a[0] + dx * k / n, y = a[1] + dy * k / n; g.moveTo(x - nx, y - ny); g.lineTo(x + nx, y + ny); }
    g.stroke();
    g.strokeStyle = c(228); g.lineWidth = 0.95; g.beginPath();
    for (const s of [-1, 1]) { g.moveTo(a[0] + nx * s, a[1] + ny * s); g.lineTo(b[0] + nx * s, b[1] + ny * s); }
    g.stroke();
    g.fillStyle = `rgb(${196 * lf | 0},${44 * lf | 0},${36 * lf | 0})`; g.fillRect(b[0] - 2.2, b[1] - 1.8, 4.4, 3); // 바스켓
  }

  // 소방관: 불 쪽 차 옆에 서서 호스를 겨눈다 / 구급대원: 차 뒤에서 들것을 들고 오간다. 돌려주는 함수는 차 뒤(true)·앞(false) 순서로 부른다
  crew(g, u, p, lf) {
    const { b } = u.call, tx = b.x + b.w / 2 - p.x, ty = b.y + b.h / 2 - p.y, sg = ty * p.hx - tx * p.hy >= 0 ? 1 : -1, sx = -p.hy * sg, sy = p.hx * sg; // 불 쪽 옆 방향
    if (u.type === 'ambulance') {
      const out = u.call.rest > 0.9 ? 0 : 0.5 - 0.5 * Math.cos(this.t * 0.9 + u.id), back = -TYPES.ambulance.L - 0.1, s = out * 0.24;
      const x = p.x + p.hx * back + sx * s, y = p.y + p.hy * back + sy * s, A = iso(x - p.hx * 0.05, y - p.hy * 0.05), B = iso(x + p.hx * 0.05, y + p.hy * 0.05);
      const st = Math.abs(Math.sin(this.t * 0.9 + u.id)) > 0.25 ? Math.sin(this.t * 11) * 0.9 : 0, behind = (x - p.x) + (y - p.y) < 0;
      return (pass) => {
        if (pass !== behind) return;
        g.lineCap = 'butt'; g.strokeStyle = `rgb(${238 * lf | 0},${240 * lf | 0},${242 * lf | 0})`; g.lineWidth = 1.7; g.beginPath(); g.moveTo(A[0], A[1] - 3); g.lineTo(B[0], B[1] - 3); g.stroke();
        this.person(g, A[0], A[1], [232, 92, 34], [240, 240, 240], lf, st); this.person(g, B[0], B[1], [232, 92, 34], [240, 240, 240], lf, -st);
      };
    }
    const f = this.hand(u, p), behind = sx + sy < 0;
    return (pass) => {
      if (pass !== behind) return;
      const a = iso(p.x - p.hx * 0.12, p.y - p.hy * 0.12, 2), q = iso(f.x, f.y); // 바닥에 늘어진 호스
      g.lineCap = 'butt'; g.strokeStyle = `rgba(${206 * lf | 0},${178 * lf | 0},${110 * lf | 0},0.9)`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + q[0]) / 2, Math.max(a[1], q[1]) + 2, q[0], q[1] - 3); g.stroke();
      for (let k = 1; k >= 0; k--) { const m = iso(f.x - p.hx * 0.1 * k, f.y - p.hy * 0.1 * k); this.person(g, m[0], m[1], [66, 58, 42], [244, 196, 40], lf, 0); }
    };
  }
  hand(u, p) { const { b } = u.call, sg = (b.y + b.h / 2 - p.y) * p.hx - (b.x + b.w / 2 - p.x) * p.hy >= 0 ? 1 : -1; return { x: p.x - p.hy * sg * 0.15 + p.hx * 0.06, y: p.y + p.hx * sg * 0.15 + p.hy * 0.06 }; }
  person(g, x, y, body, hat, lf, st) {
    const c = (q, m = 1) => `rgb(${q.map((v) => v * m * lf | 0)})`;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x, y, 1.6, 0.8, 0, 0, TAU); g.fill();
    g.strokeStyle = c(body, 0.7); g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y - 2.4); g.lineTo(x - 0.6 + st, y); g.moveTo(x, y - 2.4); g.lineTo(x + 0.6 - st, y); g.stroke();
    g.strokeStyle = c(body); g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, y - 2.5); g.lineTo(x, y - 4.7); g.stroke();
    g.fillStyle = c(hat); g.beginPath(); g.arc(x, y - 5.9, 1.1, 0, TAU); g.fill();
  }

  // 물줄기: 건물 위로 넘어가므로 객체를 다 그린 뒤에 그린다
  drawWater(g, v, Lt) {
    const lf = 0.45 + 0.55 * (Lt.mul[0] + Lt.mul[1] + Lt.mul[2]) / 765;
    for (const c of this.calls.values()) {
      if (!c.wet) continue;
      const [tx, ty] = this.target(c);
      if (tx < v.x0 - 160 || tx > v.x1 + 160 || ty < v.y0 - 160 || ty > v.y1 + 160) continue;
      g.save(); g.lineCap = 'round';
      const col = (a) => `rgba(${212 * lf | 0},${236 * lf | 0},${255 * lf | 0},${a})`;
      for (const u of c.units) {
        if (u.phase !== 'work' || u.type === 'ambulance' || u.t < 0.5) continue;
        const p = this.pose(u), h = this.hand(u, p), grow = clamp((u.t - 0.5) * 1.8, 0, 1);
        if (u.type === 'ladder') { if (u.up > 0.75) { const m = this.mast(u, p); this.jet(g, iso(m.tx, m.ty, m.tz), [tx - 3, ty - 6], 5, 2.6, clamp((u.up - 0.75) * 4, 0, 1), col, 0); } }
        else this.jet(g, iso(p.x - p.hx * 0.07, p.y - p.hy * 0.07, 10), [tx + 4, ty - 3], 26, 2.3, grow, col, 0.4);
        this.jet(g, iso(h.x, h.y, 4), [tx + (u.type === 'ladder' ? 9 : -8), ty + 3], 15, 1.2, grow, col, 0.7);
      }
      // 물이 부딪혀 튀는 물보라
      g.fillStyle = col(0.75);
      for (let k = 0; k < 14; k++) {
        const ph = (this.t * 1.9 + k * 0.618) % 1, a = k * 2.4, r = 5 + 13 * ph;
        g.globalAlpha = 1 - ph; g.beginPath(); g.arc(tx + Math.cos(a) * r, ty - 2 + Math.sin(a) * r * 0.5 - Math.sin(ph * Math.PI) * 7, 0.95, 0, TAU); g.fill();
      }
      g.restore();
    }
  }
  // 포물선 물줄기: 옅은 물안개 + 심 + 흘러가는 물방울
  jet(g, a, b, lift, w, grow, col, ph0) {
    lift *= Math.min(1.3, 0.3 + Math.hypot(b[0] - a[0], b[1] - a[1]) / 110);
    const far = this.R.cam.z < 0.9; // 멀리서는 물안개·잔물방울이 보이지 않는다
    const at = (s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - 4 * lift * s * (1 - s)];
    const curve = (lw, al, sp) => { g.strokeStyle = col(al); g.lineWidth = lw; g.beginPath(); for (let k = 0; k <= 12; k++) { const s = k / 12 * grow, q = at(s), n = Math.sin(this.t * 21 + k * 1.7 + ph0 * 9) * sp * s; if (k) g.lineTo(q[0], q[1] + n); else g.moveTo(q[0], q[1]); } g.stroke(); };
    if (far) { curve(w * 1.2, 0.8, 0.7); return; }
    curve(w * 2.6, 0.22, 1.2); curve(w, 0.62, 0.7); curve(w * 0.4, 0.95, 0.4);
    g.fillStyle = col(0.9);
    for (let k = 0; k < 9; k++) { const s = ((this.t * 1.5 + k / 9 + ph0) % 1) * grow, q = at(s), r = Math.sin(k * 12.9) * w * (0.4 + 1.6 * s); g.beginPath(); g.arc(q[0] + r * 0.4, q[1] + r, 0.55 + w * 0.12, 0, TAU); g.fill(); }
  }
}
