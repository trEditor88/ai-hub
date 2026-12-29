// 군사 반란: 기지에서 나온 반란군이 도심의 목표 시설로 진격하고, 진압군이 막는다.
// 상태는 game.state.mutiny (저장된다). 진행은 하루 단위가 아니라 프레임 시간으로 해서 부대가 매끄럽게 움직인다
import { W, H, TERRAIN, BUILDINGS } from './config.js';

const REBEL = 0, LOYAL = 1;
export const TYPES = { tank: { hp: 110, dmg: 13, cd: 1.5, range: 3.0, spd: 0.85 }, inf: { hp: 60, dmg: 6, cd: 0.7, range: 2.3, spd: 1 }, aa: { hp: 80, dmg: 4, cd: 0.5, range: 2.2, spd: 0.8 } };
export const MUTINY = { troops: 6000, air: 8000, maxLoyal: 14, hap: 12, hold: 40, monthly: 0.02,
  // 군사 대반란: 규모 20배, 전투기 동원, 진압군은 사용자가 배치한다
  grandMonthly: 0.001, grandCrisis: 0.08, scale: 20, grandHold: 90, rebelJets: 18, ownJets: 5, aa: 10, aaRange: 9, aaHit: 0.22, cover: 0.1,
  // 대반란 난이도: 반란군의 방호(받는 피해 배수)·화력 배수, 예비 병력 비율(반란 규모 대비), 전투기 간격(초)
  grandArmor: 0.7, grandDmg: 1.35, reserve: 0.8, jetGap: 5 };
// 한 번 굴려 둘 중 하나만 정한다 (대반란과 일반 반란은 동시에 일어나지 않는다)
export const rollMutiny = (grand, normal, r = Math.random()) => (r < grand ? 'grand' : r < grand + normal ? 'normal' : null);
export const GROUP = { tank: 5, inf: 5, aa: 2 };
const BASES = ['armybase', 'army', 'airbase', 'navalbase', 'missilebase'];
const GOALS = ['presidential', 'mod', 'cityhall', 'assembly', 'govcomplex'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const near = (list, p) => list.slice().sort((a, b) => Math.hypot(mid(a).x - p.x, mid(a).y - p.y) - Math.hypot(mid(b).x - p.x, mid(b).y - p.y));

export const rebels = (m) => m.units.filter((u) => u.s === REBEL);
export const loyals = (m) => m.units.filter((u) => u.s === LOYAL);

// 어느 기지에서 일어나 어디로 가는가
function site(game, launcher) {
  if (game.state.mutiny) return null;
  const w = game.world, bases = w.buildings.filter((b) => BASES.includes(b.type) && !b.burning);
  const from = bases.length ? bases[(Math.random() * bases.length) | 0] : launcher;
  if (!from) return null;
  let goal = null;
  for (const t of GOALS) if (!goal) goal = w.buildings.find((b) => b.type === t && b !== from);
  if (!goal) { // 정부 시설이 없으면 사람이 가장 많이 사는 곳
    let best = -1;
    for (const b of w.buildings) if (b !== from && !BASES.includes(b.type)) { const v = (b.pop || 0) + (b.jobs || 0) * 0.5; if (v > best) { best = v; goal = b; } }
  }
  return goal ? { w, bases, from, goal } : null;
}

export function startMutiny(game, launcher) {
  const S = site(game, launcher);
  if (!S) return null;
  const { w, bases, from, goal } = S;
  const a = mid(from), b = mid(goal);
  const m = game.state.mutiny = { units: [], from: a, goal: b, goalName: goal.def ? goal.def.name : '도심', grip: 0, t: 0, talk: 0, next: 1,
    pace: clamp(Math.hypot(a.x - b.x, a.y - b.y) / 45, 0.8, 1.7) };
  const n = 6 + Math.min(4, bases.length);
  for (let k = 0; k < n; k++) spawn(m, w, REBEL, k % 3 === 0 ? 'tank' : 'inf', from);
  for (let k = 0; k < 3; k++) spawn(m, w, LOYAL, k ? 'inf' : 'tank', goal);
  game.notify(`🚩 군사 반란 발생! ${from.def.name}의 부대가 ${m.goalName}(으)로 진격합니다`, 'bad', { x: a.x, y: a.y });
  return m;
}

export function startGrand(game, launcher) {
  const S = site(game, launcher);
  if (!S) return null;
  const { w, bases, from, goal } = S, a = mid(from), b = mid(goal), n = (6 + Math.min(4, bases.length)) * MUTINY.scale;
  const m = game.state.mutiny = { grand: true, phase: 'deploy', charge: false, units: [], from: a, goal: b, goalName: goal.def ? goal.def.name : '도심', grip: 0, t: 0, talk: 0, next: 1,
    pace: clamp(Math.hypot(a.x - b.x, a.y - b.y) / 45, 0.8, 1.7), jets: MUTINY.rebelJets, jt: 4,
    res: { tank: Math.round(n * MUTINY.reserve * 0.35), inf: Math.round(n * MUTINY.reserve * 0.65), aa: MUTINY.aa, jet: MUTINY.ownJets } };
  // 일어난 기지를 중심으로, 기지가 여럿이면 나눠서 집결한다 (목표 바로 옆 기지는 뺀다)
  const camps = [from, ...bases.filter((x) => x !== from && Math.hypot(mid(x).x - b.x, mid(x).y - b.y) > 14)].slice(0, 4);
  const taken = new Set();
  camps.forEach((c, i) => muster(m, w, c, Math.floor(n / camps.length) + (i < n % camps.length ? 1 : 0), taken));
  for (let k = 0; k < 3; k++) spawn(m, w, LOYAL, k ? 'inf' : 'tank', goal);
  game.notify(`🔥 군사 대반란 발생! 반란군 ${n}개 부대와 전투기가 ${m.goalName}(으)로 향합니다. 진압군을 배치하세요`, 'bad', { x: b.x, y: b.y });
  return m;
}

function add(m, s, k, x, y) {
  const T = TYPES[k];
  m.units.push({ id: m.next++, s, k, x: x + 0.25 + Math.random() * 0.5, y: y + 0.25 + Math.random() * 0.5, hp: T.hp, hx: 1, hy: 0, cd: Math.random() * T.cd });
}
// 기지에서 가까운 빈 땅부터 한 칸에 한 부대씩 채운다
function muster(m, w, b, count, taken) {
  const c = mid(b), cx = Math.floor(c.x), cy = Math.floor(c.y), spots = [];
  for (let r = 1; r < 24 && spots.length < count; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || spots.length >= count) continue;
    const x = cx + dx, y = cy + dy, i = w.inb(x, y) ? w.idx(x, y) : -1;
    if (i >= 0 && !taken.has(i) && !w.bld[i] && w.terrain[i] !== TERRAIN.WATER) { taken.add(i); spots.push([x, y]); }
  }
  for (let k = 0; k < count; k++) { const [x, y] = spots.length ? spots[k % spots.length] : [cx, cy]; add(m, REBEL, k % 3 === 0 ? 'tank' : 'inf', x, y); }
}

// ───────── 대반란 배치 ─────────
export function canDeploy(game, kind, x, y) {
  const m = game.state.mutiny, w = game.world;
  if (!m || !m.grand) return '진압할 대반란이 없습니다';
  if (!(m.res[kind] > 0)) return '남은 예비 부대가 없습니다';
  if (!w.inb(x, y) || !pass(w, w.idx(x, y))) return '그곳에는 배치할 수 없습니다';
  if (rebels(m).some((u) => Math.hypot(u.x - x - 0.5, u.y - y - 0.5) < 4)) return '반란군과 너무 가깝습니다 (4칸 이상)';
  return '';
}
export function deploy(game, kind, x, y) {
  const err = canDeploy(game, kind, x, y);
  if (err) return err;
  const m = game.state.mutiny, w = game.world, n = Math.min(GROUP[kind], m.res[kind]), spots = [];
  for (let r = 0; r < 4 && spots.length < n; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || spots.length >= n) continue;
    if (w.inb(x + dx, y + dy) && !w.bld[w.idx(x + dx, y + dy)] && pass(w, w.idx(x + dx, y + dy))) spots.push([x + dx, y + dy]);
  }
  for (let k = 0; k < n; k++) { const [px, py] = spots.length ? spots[k % spots.length] : [x, y]; add(m, LOYAL, kind, px, py); }
  m.res[kind] -= n;
  return null;
}
// 목표 앞, 반란군이 오는 쪽으로 반원을 그려 남은 부대를 모두 세운다
export function autoDeploy(game) {
  const m = game.state.mutiny;
  if (!m || !m.grand) return;
  const R = rebels(m), at = R.reduce((p, u) => ({ x: p.x + u.x / R.length, y: p.y + u.y / R.length }), { x: 0, y: 0 });
  const face = Math.atan2(at.y - m.goal.y, at.x - m.goal.x);
  for (const [kind, rad] of [['tank', 8], ['inf', 6], ['aa', 3]]) for (let k = 0, miss = 0; m.res[kind] > 0 && miss < 120; k++) {
    const a = face + ((k % 9) - 4) * 0.34, r = rad + ((k / 9) | 0) % 3;
    if (deploy(game, kind, Math.floor(m.goal.x + Math.cos(a) * r), Math.floor(m.goal.y + Math.sin(a) * r))) miss++;
  }
}
export function beginBattle(game) {
  const m = game.state.mutiny;
  if (!m || !m.grand || m.phase !== 'deploy') return null;
  if (loyals(m).length <= 3) return '먼저 진압군을 배치하세요';
  m.phase = 'battle';
  return null;
}

// 건물 둘레의 땅에 부대를 세운다
function spawn(m, w, s, k, b) {
  const ring = [];
  for (let r = 1; r < 6 && ring.length < 6; r++) for (let y = b.y - r; y < b.y + b.h + r; y++) for (let x = b.x - r; x < b.x + b.w + r; x++) {
    if ((x < b.x - r + 1 || y < b.y - r + 1 || x >= b.x + b.w + r - 1 || y >= b.y + b.h + r - 1) && w.inb(x, y) && !w.bld[w.idx(x, y)] && pass(w, w.idx(x, y))) ring.push([x, y]);
  }
  const [x, y] = ring.length ? ring[(m.units.length * 5) % ring.length] : [Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2)];
  const T = TYPES[k];
  m.units.push({ id: m.next++, s, k, x: x + 0.3 + Math.random() * 0.4, y: y + 0.3 + Math.random() * 0.4, hp: T.hp, hx: 1, hy: 0, cd: Math.random() * T.cd });
}

// ───────── 길 찾기 ─────────
const pass = (w, i) => w.terrain[i] !== TERRAIN.WATER || w.road[i] > 0;
// 목적지들에서 퍼지는 비용 지도: 도로 1, 맨땅 2, 건물 7 (건물은 되도록 돌아간다)
function field(w, seeds) {
  const F = new Uint16Array(w.N).fill(65535), Q = [seeds.slice()];
  for (const i of seeds) F[i] = 0;
  for (let c = 0; c < Q.length; c++) {
    const list = Q[c];
    if (!list) continue;
    for (let h = 0; h < list.length; h++) {
      const i = list[h];
      if (F[i] !== c) continue;
      const x = i % W;
      for (const j of [x + 1 < W ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W < w.N ? i + W : -1, i - W]) {
        if (j < 0 || !pass(w, j)) continue;
        const n = c + (w.road[j] ? 1 : w.bld[j] ? 7 : 2);
        if (n < F[j]) { F[j] = n; (Q[n] || (Q[n] = [])).push(j); }
      }
    }
    Q[c] = null;
  }
  return F;
}
const tileOf = (p) => clamp(Math.floor(p.y), 0, H - 1) * W + clamp(Math.floor(p.x), 0, W - 1);

function advance(w, u, F, goal, step) {
  if (!u.w || Math.hypot(u.w[0] - u.x, u.w[1] - u.y) < 0.12) {
    const i = tileOf(u), x = i % W, y = (i / W) | 0;
    let best = F[i], nx = -1, ny = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!w.inb(x + dx, y + dy)) continue;
      const f = F[(y + dy) * W + x + dx];
      if (f < best) { best = f; nx = x + dx; ny = y + dy; }
    }
    if (nx < 0) { if (F[i] === 65535) u.w = [goal.x, goal.y]; else return; } // 길이 없으면(섬) 곧장 간다
    else { const o = ((u.id * 7) % 5 - 2) * 0.11, q = ((u.id * 3) % 5 - 2) * 0.11; u.w = [nx + 0.5 + o, ny + 0.5 + q]; }
  }
  const dx = u.w[0] - u.x, dy = u.w[1] - u.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, step);
  u.x += dx / d * s; u.y += dy / d * s;
  // 방향은 천천히 돌린다
  const a = Math.atan2(u.hy, u.hx), b = Math.atan2(dy, dx), t = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, step * 7);
  u.hx = Math.cos(t); u.hy = Math.sin(t); u.mv = 1;
}

// ───────── 진행 ─────────
// fx: { tracer(a, b, heavy, rebel), boom(x, y, size) } 화면 연출 (없어도 된다). 끝나면 'win' | 'lose'
let cache = { m: null, t: -9 };
export function stepMutiny(game, dt, fx) {
  const m = game.state.mutiny, w = game.world;
  if (!m || m.phase === 'deploy') return null;
  dt = Math.min(dt, 0.4);
  m.t += dt; m.talk = Math.max(0, m.talk - dt);
  if (cache.m !== m || cache.v !== w.structVersion) cache = { m, v: w.structVersion, t: -9, goal: field(w, [tileOf(m.goal)]) };
  const R = rebels(m), L = loyals(m);
  if (m.t - cache.t > 1.5) { cache.t = m.t; cache.hunt = field(w, [...new Set(R.map(tileOf))]); }
  const power = 1 + Math.min(0.6, ((game.nationStats && game.nationStats.power) || 0) / 5000); // 국방력이 높으면 진압군이 세다
  if (m.grand && m.jets > 0 && (m.jt -= dt) <= 0) raid(game, fx);
  let atGoal = 0, guard = 0;
  const zone = m.grand ? 5 : 3.2;
  for (const u of m.units) {
    const T = TYPES[u.k], foes = u.s === REBEL ? L : R;
    u.mv = 0; u.cd -= dt;
    if (u.fl) u.fl = Math.max(0, u.fl - dt * 5);
    let foe = null, fd = T.range;
    for (const f of foes) { const d = Math.hypot(f.x - u.x, f.y - u.y); if (f.hp > 0 && d < fd) { fd = d; foe = f; } }
    const gd = Math.hypot(u.x - m.goal.x, u.y - m.goal.y);
    if (gd < zone) u.s === REBEL ? atGoal++ : guard++;
    if (foe) {
      const d = fd || 1, a = [(foe.x - u.x) / d, (foe.y - u.y) / d];
      u.ax = a[0]; u.ay = a[1];
      if (u.k === 'inf') { u.hx = a[0]; u.hy = a[1]; }
      if (u.cd <= 0) {
        u.cd = T.cd * (0.8 + Math.random() * 0.4); u.fl = 1;
        foe.hp -= T.dmg * (0.7 + Math.random() * 0.6) * (u.s === LOYAL ? power * (m.grand ? MUTINY.grandArmor : 1) : m.grand ? MUTINY.grandDmg * (!m.charge && !foe.mv ? MUTINY.cover : 1) : 1); // 방어 중 멈춰 있는 진압군은 엄폐한다
        if (fx) fx.tracer(u, foe, u.k === 'tank', u.s === REBEL);
        // 빗나간 포탄이 옆 건물에 불을 낸다
        if (u.k === 'tank' && Math.random() < 0.05) torch(game, foe);
      }
    } else {
      u.ax = u.hx; u.ay = u.hy;
      if (u.s === REBEL) { if (gd > 1.6 + (u.id % 4) * 0.35) advance(w, u, cache.goal, m.goal, T.spd * m.pace * dt); if (Math.random() < dt * 0.012) torch(game, u); }
      else if (R.length && (!m.grand || m.charge || m.grip > 3 || R.some((r) => Math.abs(r.x - u.x) + Math.abs(r.y - u.y) < 5))) advance(w, u, cache.hunt, R[0], T.spd * 1.15 * m.pace * dt);
    }
  }
  for (const u of m.units) if (u.hp <= 0) { if (fx) fx.boom(u.x, u.y, u.k === 'tank' ? 0.42 : 0.2); }
  m.units = m.units.filter((u) => u.hp > 0);
  const hold = m.grand ? MUTINY.grandHold : MUTINY.hold, blocked = m.grand ? guard > atGoal * 0.5 : guard > 0;
  if (atGoal) m.grip = Math.min(100, m.grip + dt * (100 / hold) * (blocked ? 0.35 : 1) * clamp(atGoal / (m.grand ? 40 : 4), m.grand ? 0.2 : 0.4, 1.2));
  else m.grip = Math.max(0, m.grip - dt * 2);
  if (!rebels(m).length) return endMutiny(game, 'win');
  if (m.grip >= 100) return endMutiny(game, 'lose');
  return null;
}
// 반란군 전투기: 진압군이 가장 몰린 곳을 친다. 근처의 대공 진지가 격추할 수 있다
function raid(game, fx) {
  const m = game.state.mutiny, L = loyals(m);
  if (!L.length) return;
  let best = L[0], most = -1;
  for (let k = 0; k < L.length; k += 3) { const a = L[k]; let n = 0; for (const b of L) if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 3) n++; if (n > most) { most = n; best = a; } }
  m.jets--; m.jt = MUTINY.jetGap;
  const x = best.x, y = best.y;
  const strike = () => {
    if (game.state.mutiny !== m) return false;
    const guns = loyals(m).filter((u) => u.k === 'aa' && Math.hypot(u.x - x, u.y - y) < MUTINY.aaRange).length;
    if (Math.random() < 1 - (1 - MUTINY.aaHit) ** guns) { game.notify('🎯 대공 진지가 반란군 전투기를 격추했습니다', 'good', { x, y }); return true; }
    for (const u of loyals(m)) { const d = Math.hypot(u.x - x, u.y - y); if (d < 2.6) u.hp -= 90 * (1 - d / 2.6 * 0.6); }
    if (Math.random() < 0.5) torch(game, { x, y });
    if (fx && fx.boom) fx.boom(x, y, 0.45);
    return false;
  };
  if (fx && fx.raid) fx.raid(x, y, strike); else strike();
}
function torch(game, p) {
  const w = game.world, x = Math.floor(p.x), y = Math.floor(p.y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!w.inb(x + dx, y + dy)) continue;
    const b = w.bld[w.idx(x + dx, y + dy)];
    if (b && !b.burning && !b.abandoned) { b.burning = 1; return; }
  }
}

function endMutiny(game, how) {
  const st = game.state, m = st.mutiny, at = { x: m.goal.x, y: m.goal.y };
  st.mutiny = null;
  const c = st.crisis || (st.crisis = { load: {}, shock: 0 });
  if (m.grand) {
    if (how === 'win') { c.shock = Math.max(0, c.shock - 6); st.money += 100000; game.notify('🎖️ 군사 대반란을 진압했습니다! 특별 교부금 ₩100,000', 'good', at); }
    else { const loot = Math.round(Math.max(0, st.money) * 0.7); st.money -= loot; c.shock = 25; game.notify(`🏴 대반란군이 ${m.goalName}을(를) 점거하고 국고 ₩${loot.toLocaleString()}을 빼앗았습니다`, 'bad', at); }
  }
  else if (how === 'win') { c.shock = Math.max(0, c.shock - 4); st.money += 10000; game.notify('🎖️ 군사 반란을 진압했습니다! 특별 교부금 ₩10,000', 'good', at); }
  else if (how === 'talk') { c.shock = Math.min(25, c.shock + 2); game.notify('🤝 협상 타결! 반란군이 무기를 내려놓았습니다', 'good', at); }
  else {
    const loot = Math.round(Math.max(0, st.money) * 0.4);
    st.money -= loot; c.shock = Math.min(25, c.shock + 15);
    game.notify(`🏴 반란군이 ${m.goalName}을(를) 점거하고 국고 ₩${loot.toLocaleString()}을 빼앗아 흩어졌습니다`, 'bad', at);
  }
  return how;
}

// ───────── 지휘 (성공하면 null, 아니면 사유) ─────────
const POSTS = ['armybase', 'army', 'hqpolice', 'police', 'pcenter'];
export function sendTroops(game) {
  const m = game.state.mutiny, w = game.world;
  if (!m) return '진압할 반란이 없습니다';
  if (m.grand) return '대반란은 예비 부대를 직접 배치하세요';
  if (loyals(m).length + 3 > MUTINY.maxLoyal) return '투입할 수 있는 부대가 모두 나가 있습니다';
  if (game.state.money < MUTINY.troops) return '자금이 부족합니다';
  const R = rebels(m)[0] || m.goal;
  // 반란이 일어난 기지에서는 부를 수 없다
  const posts = near(w.buildings.filter((b) => POSTS.includes(b.type) && !b.burning && Math.hypot(mid(b).x - m.from.x, mid(b).y - m.from.y) > 1), R);
  const from = posts[0] || near(w.buildings.filter((b) => b.def), m.goal)[0];
  if (!from) return '부대를 보낼 곳이 없습니다';
  game.state.money -= MUTINY.troops;
  const strong = BUILDINGS[from.type].name.includes('군') || from.type === 'hqpolice';
  for (let k = 0; k < 3; k++) spawn(m, w, LOYAL, k === 0 || (strong && k === 1) ? 'tank' : 'inf', from);
  return null;
}
export const talkCost = (m) => 5000 + rebels(m).length * 2500;
export function talkOdds(m) { return clamp(0.25 + (1 - rebels(m).length / 10) * 0.6 - m.grip / 250, 0.08, 0.85); }
export function negotiate(game, rnd = Math.random) {
  const m = game.state.mutiny;
  if (!m) return '협상할 상대가 없습니다';
  if (m.grand) return '대반란군은 협상에 응하지 않습니다';
  if (m.talk > 0) return `${Math.ceil(m.talk)}초 뒤에 다시 협상할 수 있습니다`;
  const cost = talkCost(m);
  if (game.state.money < cost) return '자금이 부족합니다';
  game.state.money -= cost;
  if (rnd() < talkOdds(m)) { endMutiny(game, 'talk'); return null; }
  m.talk = 15;
  game.notify('🤝 협상이 결렬되었습니다. 반란군이 요구를 높였습니다', 'bad', { x: m.goal.x, y: m.goal.y });
  return null;
}
export const canAir = (game) => game.world.buildings.some((b) => (b.type === 'airbase' || b.type === 'navalbase') && b.powered && !b.burning);
// 폭탄이 떨어진 자리: 부대 피해. 가까운 건물에는 불이 붙을 수 있다
export function hitUnits(game, x, y, r, dmg) {
  const m = game.state.mutiny;
  if (!m) return;
  for (const u of m.units) { const d = Math.hypot(u.x - x, u.y - y); if (d < r) u.hp -= dmg * (1 - d / r * 0.6); } // 미사일 오폭은 양쪽 모두 다친다
}
export function airHit(game, x, y) {
  hitUnits(game, x + 0.5, y + 0.5, 2.2, 95);
  if (Math.random() < 0.5) torch(game, { x: x + 0.5, y: y + 0.5 });
}
