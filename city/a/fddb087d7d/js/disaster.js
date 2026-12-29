// 미사일 피해 · 재난(병원·소방 포화) · 물가 확장. 화면과 무관한 규칙만 둔다 (연출은 strikes.js, 군사 반란은 mutiny.js)
import { W, H, TERRAIN } from './config.js';
import { DIRS } from './world.js';

// 미사일 종류. burn: 피해 반경(칸, square 면 정사각형의 반 폭. 길·선로·빈 구역도 이 범위에서 사라진다) · kill: 반드시 무너지는 반경 · half: 구역 건물이 반쯤 무너지는 반경
// crater: 물가에서 파이는 반경 · pit: 마른 땅에 파이는 구덩이의 반지름 · link: 물길을 내는 거리 · mutiny: 건물을 맞혔을 때 반란 확률
export const MISSILES = {
  cruise: { name: '순항 미사일', icon: '🚀', cost: 5000, minRange: 4, kill: 0.9, half: 1.5, burn: 2.2, crater: 1.6, pit: 0.62, link: 3.5,  mutiny: 0.2, boom: 0.65, dmg: 110, range: '반경 2칸' },
  srbm: { name: '탄도 미사일', icon: '🚀', cost: 8000, minRange: 5, kill: 1.35, half: 2.3, burn: 3.4, crater: 2.35, pit: 0.95, link: 5,  mutiny: 0.2, boom: 1, dmg: 170, range: '반경 3칸' },
  hyper: { name: '극초음속 미사일', icon: '☄️', cost: 20000, minRange: 7, kill: 2.3, half: 3.6, burn: 5.4, crater: 3.3, pit: 1.55, link: 7,  mutiny: 0.2, boom: 1.5, dmg: 260, range: '반경 5칸' },
  nuke: { name: '핵미사일', icon: '☢️', cost: 150000, minRange: 20, kill: 8, half: 13, burn: 17, square: true, crater: 6.5, pit: 4.3, link: 12,  mutiny: 0.45, boom: 4, nuke: true, dmg: 600, range: '35×35칸' },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 건물에서 (cx,cy)까지의 거리: 가장 가까운 칸의 중심 기준
function distTo(b, cx, cy) {
  const dx = Math.max(b.x + 0.5 - cx, 0, cx - (b.x + b.w - 0.5)), dy = Math.max(b.y + 0.5 - cy, 0, cy - (b.y + b.h - 0.5));
  return Math.hypot(dx, dy);
}
// square: 원이 아니라 (2r+1)×(2r+1) 칸에 걸치는 건물 전부
export function buildingsNear(w, x, y, r, square = false) {
  const seen = new Set(), out = [], cx = x + 0.5, cy = y + 0.5, R = Math.ceil(r);
  for (let ty = y - R; ty <= y + R; ty++) for (let tx = x - R; tx <= x + R; tx++) {
    if (!w.inb(tx, ty)) continue;
    const b = w.bld[w.idx(tx, ty)];
    if (!b || seen.has(b)) continue;
    seen.add(b);
    const d = distTo(b, cx, cy);
    if (square || d <= r) out.push({ b, d });
  }
  return out;
}

// 발사할 수 있는가: { ok, msg, hit } (hit = 피해 범위 안의 건물 수)
export function checkStrike(game, base, x, y, T) {
  const w = game.world;
  if (!w.buildings.includes(base)) return { ok: false, msg: '미사일 기지가 없습니다' };
  if (base.burning) return { ok: false, msg: '기지에 불이 나 발사할 수 없습니다' };
  if (!base.powered) return { ok: false, msg: '기지에 전력이 없어 발사할 수 없습니다' };
  if (!w.inb(x, y)) return { ok: false, msg: '맵 밖입니다' };
  if (distTo(base, x + 0.5, y + 0.5) < T.minRange) return { ok: false, msg: `기지와 너무 가깝습니다 (${T.minRange}칸 이상)` };
  if (game.state.money < T.cost) return { ok: false, msg: '자금이 부족합니다' };
  return { ok: true, hit: buildingsNear(w, x, y, T.burn, T.square).length };
}

// ───────── 명중 ─────────
// 결과: { hit, killed, burned, hurt, flooded, joined }
export function missileImpact(game, x, y, T, rnd = Math.random) {
  const w = game.world, near = buildingsNear(w, x, y, T.burn, T.square), out = { hit: near.length, killed: 0, burned: 0, hurt: 0, flooded: 0, joined: false };
  const at = { x, y };
  for (const { b, d } of near) {
    // 버려진 건물에는 사람이 없고, 이미 불타는 건물은 거의 다 빠져나왔다
    out.hurt += (b.abandoned ? 0 : b.burning ? 0.15 : 1) * (6 + (b.pop || 0) * (d < T.kill ? 0.6 : 0.25) + (b.jobs || 0) * (d < T.kill ? 0.4 : 0.12));
    // 한가운데는 무너지고, 바깥은 불이 붙는다. 큰 시설은 가장자리를 맞으면 버틴다
    if (d < T.kill || (!b.def && d < T.half && rnd() < 0.5)) { w.clearZone(b); w.wreck(b, true, d < T.kill * 0.75 && (T.nuke || T.kill > 2) ? 2 : 1); out.killed++; }
    else {
      b.struck = 1; // 나중에 불타 무너지거나 버려져 사라져도 다시 지어지지 않게 한다
      if (!b.burning && !b.abandoned) { b.burning = 1; out.burned++; }
    }
  }
  out.hurt = Math.round(out.hurt);
  // 피해 범위의 길과 선로는 끊기고(외부 진입로 제외), 빈 구역은 해제되고, 주변 나무는 쓰러진다
  const fell = T.nuke ? T.burn : T.burn * 0.8, F = Math.ceil(T.burn);
  out.roads = 0;
  for (let ty = y - F; ty <= y + F; ty++) for (let tx = x - F; tx <= x + F; tx++) {
    if (!w.inb(tx, ty)) continue;
    const i = w.idx(tx, ty), d = Math.hypot(tx - x, ty - y);
    if (T.square ? Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= T.burn : d <= T.burn) {
      if (w.road[i] && !w.isFixed(i)) { w.road[i] = 0; out.roads++; w.char(i, 3, true); }
      w.rail[i] = 0;
      if (!w.bld[i]) w.zone[i] = 0;
    }
    if (T.nuke ? d < 11 || rnd() < 0.7 : d < fell) w.tree[i] = 0;
  }
  // 물가가 넓어지는 것은 구덩이 자리가 빈 땅일 때. 핵은 범위가 넓어 구덩이 둘레만 본다
  if (!near.some((q) => q.d <= (T.nuke ? T.crater + 1 : T.burn))) Object.assign(out, flood(w, x, y, rnd, T));
  // 그을린 땅과 구덩이 (그림일 뿐 짓는 데는 걸림돌이 안 된다)
  if (w.terrain[w.idx(x, y)] !== TERRAIN.WATER) {
    const R0 = T.nuke ? 20 : T.burn * 1.3, core = T.nuke ? 7 : T.kill * 0.6, G = Math.ceil(R0);
    for (let ty = y - G; ty <= y + G; ty++) for (let tx = x - G; tx <= x + G; tx++) if (w.inb(tx, ty)) { const t = clamp((Math.hypot(tx - x, ty - y) - core) / (R0 - core), 0, 1); w.char(w.idx(tx, ty), 9 * (1 - t * t * (3 - 2 * t))); }
    // 작은 미사일이 건물을 맞히면 무너진 건물이 구덩이를 덮는다
    if (T.pit > 1 || !w.ruinAt[w.idx(x, y)]) w.addCrater(x + 0.5, y + 0.5, T.pit);
    w.burnVersion++;
  }
  w.version++; w.structVersion++;
  if (near.length) {
    const full = overload(game, x, y, out.hurt, out.burned + out.killed, T.nuke);
    game.notify(`${T.nuke ? '☢️ 핵폭발! 35×35칸 피해 —' : `💥 ${T.name} 명중!`} 건물 ${out.killed}채 파괴 · ${out.burned}채 화재 · 부상자 ${out.hurt.toLocaleString()}명`, 'bad', at);
    if (full.length) game.notify(`🚨 재난 사태! 가까운 ${full.length > 1 ? '병원과 소방서가' : full[0] === 'health' ? '병원이' : '소방서가'} 포화 상태입니다`, 'bad', at);
  }
  if (out.flooded) game.notify(`🌊 물가가 ${out.flooded}칸 넓어졌습니다${out.joined ? ' — 떨어져 있던 물이 하나로 이어졌습니다!' : ''}`, 'info', at);
  else if (!near.length) game.notify(out.roads ? `💥 도로 ${out.roads}칸이 파괴되었습니다` : '💥 빈 땅에 명중했습니다', 'info', at);
  return out;
}

// ───────── 물가 확장 ─────────
const free = (w, i) => !w.bld[i] && !w.road[i] && !w.rail[i];
// 물 칸을 이어진 덩어리로 나눈다 (다리 밑도 물로 이어진다)
function waterBodies(w) {
  const id = new Int32Array(w.N).fill(-1), q = [];
  let n = 0;
  for (let s = 0; s < w.N; s++) {
    if (w.terrain[s] !== TERRAIN.WATER || id[s] >= 0) continue;
    q.length = 0; q.push(s); id[s] = n;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % W, y = (q[h] / W) | 0;
      for (const [dx, dy] of DIRS) {
        if (!w.inb(x + dx, y + dy)) continue;
        const j = w.idx(x + dx, y + dy);
        if (w.terrain[j] === TERRAIN.WATER && id[j] < 0) { id[j] = n; q.push(j); }
      }
    }
    n++;
  }
  return id;
}
// 폭심에 구덩이를 파고, 둘레의 물마다 물길을 낸다. 물이 가까이 없으면 아무 일도 없다
function flood(w, x, y, rnd, T) {
  const id = waterBodies(w), nearest = new Map(), R = T.link, L = Math.ceil(R), C = Math.ceil(T.crater + 0.3);
  for (let ty = y - L; ty <= y + L; ty++) for (let tx = x - L; tx <= x + L; tx++) {
    if (!w.inb(tx, ty)) continue;
    const c = id[w.idx(tx, ty)], d = Math.hypot(tx - x, ty - y);
    if (c >= 0 && d <= R && (!nearest.has(c) || nearest.get(c).d > d)) nearest.set(c, { x: tx, y: ty, d });
  }
  // 첫 물은 충분히 가까워야(구덩이 가장자리에서 한두 칸) 물이 흘러든다
  if (![...nearest.values()].some((q) => q.d <= T.crater + 1.5)) return { flooded: 0, joined: false };
  const dug = [];
  const dig = (tx, ty) => {
    if (!w.inb(tx, ty)) return;
    const i = w.idx(tx, ty);
    if (w.terrain[i] === TERRAIN.WATER || !free(w, i)) return;
    w.terrain[i] = TERRAIN.WATER; w.tree[i] = 0; w.zone[i] = 0; w.takeRuin(i); w.unscar(i); dug.push(i);
  };
  for (let ty = y - C; ty <= y + C; ty++) for (let tx = x - C; tx <= x + C; tx++) if (Math.hypot(tx - x, ty - y) < T.crater - 0.35 + rnd() * 0.6) dig(tx, ty);
  for (const q of nearest.values()) for (const [px, py] of w.roadPath(x, y, q.x, q.y)) {
    if (!w.inb(px, py) || !free(w, w.idx(px, py)) && w.terrain[w.idx(px, py)] !== TERRAIN.WATER) break; // 건물이나 길에 막히면 물길도 거기서 끝난다
    dig(px, py);
    if (rnd() < 0.5) dig(px + (rnd() < 0.5 ? 1 : -1), py);
    if (rnd() < 0.5) dig(px, py + (rnd() < 0.5 ? 1 : -1));
  }
  if (!dug.length) return { flooded: 0, joined: false };
  // 새 물가에 모래톱
  for (const i of dug) for (const [dx, dy] of DIRS) {
    const tx = (i % W) + dx, ty = ((i / W) | 0) + dy;
    if (!w.inb(tx, ty)) continue;
    const j = w.idx(tx, ty);
    if (w.terrain[j] === TERRAIN.GRASS && free(w, j) && !w.zone[j]) { w.terrain[j] = TERRAIN.SAND; w.tree[j] = 0; }
  }
  w.computeWaterProx();
  w.terrVersion = (w.terrVersion || 0) + 1;
  // 원래 떨어져 있던 물 둘이 실제로 한 덩어리가 되었는가 (도로가 가로막으면 이어지지 않는다)
  const now = waterBodies(w), seen = new Set();
  let joined = false;
  for (const q of nearest.values()) { const c = now[w.idx(q.x, q.y)]; if (seen.has(c)) joined = true; seen.add(c); }
  return { flooded: dug.length, joined };
}

// ───────── 병원·소방 포화 ─────────
// state.crisis = { load: { 건물 id: 부하(1 = 정원) }, shock: 행복도 충격 }
const KINDS = ['health', 'fire'];
// 한 번 맞았을 때 가까운 시설에 더해지는 부하(1 = 정원). 실제 부상자·화재 수 ÷ 정원이고, 핵은 아무리 적어도 nukeMin 만큼 찬다
// 예전 규칙(집 한 채만 맞아도 정원 초과)으로 되돌리려면 min 을 1.35 로
const LOAD = { min: 0, nukeMin: 1.35, max: 3 };
// 정원을 넘긴 시설의 종류를 돌려준다
export function overload(game, x, y, hurt, fires, nuke = false) {
  const full = [];
  const c = game.state.crisis || (game.state.crisis = { load: {}, shock: 0 });
  for (const kind of KINDS) {
    // 가장 가까운 네 곳이 환자와 출동을 나눠 맡는다
    const near = game.world.buildings.filter((b) => b.def && b.def.cover === kind && !b.burning && !b.abandoned)
      .map((b) => ({ b, d: distTo(b, x, y) })).sort((a, b) => a.d - b.d).slice(0, 4);
    if (!near.length) { c.shock += 5; continue; }
    const cap = near.reduce((s, q) => s + q.b.def.radius * (kind === 'health' ? 6 : 0.35), 0), need = kind === 'health' ? hurt : fires;
    if (!(need > 0)) continue;
    const base = clamp(need / cap, nuke ? LOAD.nukeMin : LOAD.min, LOAD.max);
    near.forEach(({ b }, k) => { c.load[b.id] = Math.min(4, (c.load[b.id] || 0) + base * (1 - k * 0.06)); });
    if (near.some(({ b }) => c.load[b.id] > 1)) full.push(kind);
  }
  c.shock = Math.min(25, c.shock + 6 + Math.min(8, hurt / 100));
  return full;
}
export const loadOf = (game, b) => (game.state.crisis && game.state.crisis.load[b.id]) || 0;
// 포화된 시설은 정원만큼만 돌본다 → 그만큼 범위 효과가 줄어 다른 불도 끄기 어려워진다
export function crisisFactor(game, b) {
  const l = loadOf(game, b);
  return l > 1 ? Math.round(100 / l) / 100 : 1;
}
// 종류별 평균 부하 (화면 표시용)
export function crisisLoads(game) {
  const c = game.state.crisis, out = { health: 0, fire: 0 };
  if (!c) return out;
  const n = { health: 0, fire: 0 };
  for (const b of game.facilities()) { const l = c.load[b.id]; if (l && b.def.cover in out) { out[b.def.cover] += l; n[b.def.cover]++; } }
  for (const k in out) if (n[k]) out[k] /= n[k];
  return out;
}
export function crisisTick(game) {
  const c = game.state.crisis;
  if (!c) return;
  let eased = false; const alive = new Set(game.facilities().map((b) => String(b.id)));
  for (const id in c.load) { const was = c.load[id] > 1; c.load[id] -= 0.03; if (was && c.load[id] <= 1 && alive.has(id)) eased = true; if (c.load[id] <= 0 || !alive.has(id)) delete c.load[id]; }
  c.shock = Math.max(0, c.shock - 0.2);
  if (eased && !Object.values(c.load).some((l) => l > 1)) game.notify('🏥 병원과 소방서의 포화 상태가 풀렸습니다', 'good');
  if (!c.shock && !Object.keys(c.load).length) game.state.crisis = null;
}
