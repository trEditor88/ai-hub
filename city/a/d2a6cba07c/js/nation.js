// 국가 체계: 국가 기관 · 국방(무기 구매·레벨 업그레이드·편제) · 국방 정책
// 상태는 game.state.nation 에 순수 객체로 저장된다 (멀티플레이 국가 시뮬레이션에서 그대로 동기화할 수 있게)
import { BUILDINGS } from './config.js';

// ───────── 군종 & 제대 ─────────
// tiers: 1급 제대(무기를 직접 묶음) → 2급(1급 묶음) → 3급(2급 묶음). max: 각 제대가 담을 수 있는 수
export const BRANCHES = {
  air: { name: '공군', icon: '✈️', unit: '대', tiers: ['편대', '비행대대', '비행단'], max: [4, 4, 3], bases: ['airbase'],
    patrol: '초계 비행', desc: '전투기·공격기·지원기. 4대가 1개 편대, 편대 4개가 비행대대' },
  navy: { name: '수상함', icon: '🚢', unit: '척', tiers: ['전대', '전단', '함대'], max: [4, 3, 3], bases: ['navalbase'],
    patrol: '해상 초계', desc: '호위함·구축함·항공모함. 4척이 1개 전대' },
  sub: { name: '잠수함', icon: '🌊', unit: '척', tiers: ['잠수함 편대', '잠수함 전대', '잠수함 사령부'], max: [3, 3, 3], bases: ['navalbase'],
    patrol: '수중 초계', desc: '재래식·원자력·전략 잠수함. 3척이 1개 잠수함 편대' },
  army: { name: '육군', icon: '🪖', unit: '대', tiers: ['소대', '중대', '대대'], max: [4, 4, 4], bases: ['armybase', 'army'],
    patrol: '경계 근무', desc: '전차·장갑차·자주포·헬기. 4대가 1개 소대' },
  missile: { name: '미사일', icon: '🚀', unit: '기', tiers: ['포대', '미사일 대대', '미사일 여단'], max: [6, 4, 3], bases: ['missilebase'],
    patrol: '즉응 대기', desc: '탄도·순항·요격 미사일. 발사대 6기가 1개 포대' },
};
export const BRANCH_ORDER = ['air', 'navy', 'sub', 'army', 'missile'];

// 기지 수용량 (군종별 보유 상한)
export const BASE_CAP = {
  airbase: { air: 40 },
  navalbase: { navy: 12, sub: 8 },
  armybase: { army: 64 },
  army: { army: 24 },
  missilebase: { missile: 36 },
};

// ───────── 무기 목록 ─────────
// cost: 1기 구매가 · up: 월 유지비 · atk/def: 공격/방어 전력 · unlock: 필요 인구 · role: 표시용 역할
export const WEAPONS = {
  // 공군
  lightatk:  { b: 'air', name: '경공격·훈련기', icon: '🛩️', cost: 6000, up: 110, atk: 10, def: 6, unlock: 2500, role: '훈련·경공격' },
  fighter:   { b: 'air', name: '4.5세대 다목적 전투기', icon: '✈️', cost: 18000, up: 360, atk: 30, def: 26, unlock: 2500, role: '제공·요격' },
  harrier:   { b: 'air', name: '수직이착륙 전투기 해리어', icon: '✈️', cost: 15000, up: 320, atk: 30, def: 18, unlock: 2500, role: '수직 이착륙·근접 지원' },
  stealth:   { b: 'air', name: '5세대 스텔스 전투기', icon: '🛦', cost: 46000, up: 880, atk: 52, def: 42, unlock: 12000, role: '스텔스 제공' },
  attacker:  { b: 'air', name: '대지 공격기', icon: '🛩️', cost: 22000, up: 420, atk: 40, def: 14, unlock: 6000, role: '근접 항공 지원' },
  bomber:    { b: 'air', name: '전략 폭격기', icon: '🛫', cost: 72000, up: 1400, atk: 82, def: 18, unlock: 12000, role: '장거리 타격' },
  aew:       { b: 'air', name: '공중조기경보기', icon: '📡', cost: 40000, up: 700, atk: 0, def: 34, unlock: 6000, role: '탐지·지휘 (편대 +10%)', support: 0.1 },
  tanker:    { b: 'air', name: '공중급유기', icon: '⛽', cost: 30000, up: 520, atk: 0, def: 10, unlock: 6000, role: '작전 반경 (편대 +6%)', support: 0.06 },
  uavrecon:  { b: 'air', name: '정찰 무인기', icon: '🛸', cost: 5000, up: 80, atk: 2, def: 8, unlock: 2500, role: '정찰' },
  uavstrike: { b: 'air', name: '공격 무인기', icon: '🛸', cost: 9000, up: 140, atk: 18, def: 4, unlock: 6000, role: '정밀 타격' },
  airlift:   { b: 'air', name: '전술 수송기', icon: '🛬', cost: 16000, up: 260, atk: 0, def: 6, unlock: 2500, role: '병력·물자 수송' },
  // 해군 수상함
  patrol:    { b: 'navy', name: '고속정', icon: '🚤', cost: 6000, up: 110, atk: 8, def: 8, unlock: 2500, role: '연안 경비' },
  corvette:  { b: 'navy', name: '초계함', icon: '🛥️', cost: 15000, up: 260, atk: 16, def: 16, unlock: 2500, role: '연안 초계' },
  frigate:   { b: 'navy', name: '호위함', icon: '🚢', cost: 32000, up: 520, atk: 28, def: 30, unlock: 6000, role: '대잠·호위' },
  destroyer: { b: 'navy', name: '이지스 구축함', icon: '🚢', cost: 80000, up: 1300, atk: 50, def: 62, unlock: 12000, role: '함대 방공' },
  amphib:    { b: 'navy', name: '대형 상륙함', icon: '⛴️', cost: 50000, up: 800, atk: 10, def: 24, unlock: 6000, role: '상륙 작전' },
  carrier:   { b: 'navy', name: '경항공모함', icon: '🛳️', cost: 220000, up: 3600, atk: 70, def: 50, unlock: 12000, role: '해상 항공 (전단 +12%)', support: 0.12 },
  // 잠수함
  ssk:       { b: 'sub', name: '디젤 잠수함', icon: '🌊', cost: 40000, up: 650, atk: 36, def: 30, unlock: 6000, role: '연안 매복' },
  aip:       { b: 'sub', name: 'AIP 잠수함', icon: '🌊', cost: 65000, up: 900, atk: 46, def: 38, unlock: 6000, role: '장기 잠항' },
  ssn:       { b: 'sub', name: '원자력 추진 잠수함', icon: '🌊', cost: 140000, up: 2200, atk: 70, def: 55, unlock: 12000, role: '원양 작전' },
  ssbn:      { b: 'sub', name: '전략 미사일 잠수함', icon: '🌊', cost: 260000, up: 4000, atk: 110, def: 60, unlock: 12000, role: '전략 억제' },
  // 육군
  apc:       { b: 'army', name: '차륜형 장갑차', icon: '🚙', cost: 4000, up: 60, atk: 6, def: 10, unlock: 2500, role: '병력 수송' },
  ifv:       { b: 'army', name: '보병전투차', icon: '🚛', cost: 7000, up: 110, atk: 12, def: 14, unlock: 2500, role: '기계화 보병' },
  tank:      { b: 'army', name: '주력 전차', icon: '🛡️', cost: 12000, up: 200, atk: 22, def: 24, unlock: 2500, role: '돌파·기동' },
  spg:       { b: 'army', name: '자주포', icon: '💥', cost: 10000, up: 160, atk: 26, def: 8, unlock: 2500, role: '화력 지원' },
  mlrs:      { b: 'army', name: '다연장 로켓', icon: '🎆', cost: 14000, up: 220, atk: 32, def: 6, unlock: 6000, role: '광역 화력' },
  atkheli:   { b: 'army', name: '공격 헬기', icon: '🚁', cost: 20000, up: 340, atk: 30, def: 12, unlock: 6000, role: '대전차' },
  utilheli:  { b: 'army', name: '기동 헬기', icon: '🚁', cost: 12000, up: 200, atk: 4, def: 8, unlock: 2500, role: '공중 기동' },
  spaag:     { b: 'army', name: '대공 자주포', icon: '🎯', cost: 9000, up: 150, atk: 6, def: 22, unlock: 2500, role: '야전 방공' },
  // 미사일
  srbm:      { b: 'missile', name: '단거리 탄도미사일', icon: '🚀', cost: 8000, up: 60, atk: 30, def: 0, unlock: 6000, role: '지대지 타격' },
  cruise:    { b: 'missile', name: '순항미사일', icon: '🚀', cost: 12000, up: 80, atk: 34, def: 0, unlock: 6000, role: '정밀 타격' },
  hypersonic:{ b: 'missile', name: '극초음속 미사일', icon: '☄️', cost: 40000, up: 250, atk: 70, def: 0, unlock: 12000, role: '고속 타격' },
  sam:       { b: 'missile', name: '중거리 지대공 미사일', icon: '🛡️', cost: 18000, up: 200, atk: 0, def: 40, unlock: 6000, role: '항공기 요격' },
  abm:       { b: 'missile', name: '탄도탄 요격 미사일', icon: '🛡️', cost: 50000, up: 500, atk: 0, def: 82, unlock: 12000, role: '미사일 방어' },
};

export const MAX_LEVEL = 10;
// 레벨 n → n+1 업그레이드 비용 (게임 머니). Lv6부터는 국방과학연구소 필요
export const upgradeCost = (wid, lv) => Math.round(WEAPONS[wid].cost * 0.6 * Math.pow(1.55, lv - 1) / 10) * 10;
export const levelMult = (lv) => 1 + 0.15 * (lv - 1);   // 전력 배율 (Lv10 = 2.35배)
const levelUpkeep = (lv) => 1 + 0.05 * (lv - 1);        // 유지비 배율

// 임무: 유지비 배율 · 준비태세 변화/일 · 전력 배율
export const MISSIONS = {
  standby: { name: '대기', up: 1.0, ready: 0, pow: 1.0 },
  patrol:  { name: '초계', up: 1.3, ready: -0.35, pow: 1.25 },
  train:   { name: '훈련', up: 1.5, ready: 0.6, pow: 0.9, xp: 0.25 },
  maint:   { name: '정비', up: 1.1, ready: 1.6, pow: 0.5 },
};

// 국방 정책 (국회의사당이 있어야 바꿀 수 있음)
export const POLICIES = {
  service: { name: '병역 제도', opts: {
    volunteer: { name: '모병제', desc: '유지비 기본 · 행복도 영향 없음', up: 1, hap: 0 },
    conscript: { name: '징병제', desc: '육군·해군 유지비 −30% · 행복도 −3', up: 0.7, hap: 3 },
  } },
  posture: { name: '국방 태세', opts: {
    peace: { name: '평시', desc: '기본', up: 1, pow: 1, hap: 0 },
    alert: { name: '경계', desc: '유지비 +20% · 전력 +10%', up: 1.2, pow: 1.1, hap: 1 },
    war:   { name: '전시', desc: '유지비 +60% · 전력 +25% · 행복도 −6', up: 1.6, pow: 1.25, hap: 6 },
  } },
};

// 국가 필수 요소 체크리스트 (국가 완성도)
export const ESSENTIALS = [
  { id: 'exec', name: '행정', any: ['presidential'], also: ['govcomplex'], hint: '대통령실 (+정부종합청사)' },
  { id: 'legis', name: '입법', any: ['assembly'], hint: '국회의사당' },
  { id: 'judic', name: '사법', any: ['supreme', 'court'], hint: '대법원 또는 법원' },
  { id: 'def', name: '국방', any: ['mod'], also: ['airbase', 'navalbase', 'armybase', 'army', 'missilebase'], hint: '국방부 + 군 기지' },
  { id: 'dipl', name: '외교', any: ['mofa'], hint: '외교부' },
  { id: 'econ', name: '경제', any: ['cbank'], hint: '중앙은행' },
  { id: 'intel', name: '정보', any: ['nis'], hint: '국가정보원' },
  { id: 'order', name: '치안', any: ['police', 'hqpolice', 'pcenter'], hint: '경찰서' },
  { id: 'edu', name: '교육', any: ['univ', 'kaist', 'school'], hint: '고등학교·대학교' },
  { id: 'health', name: '의료', any: ['hospital', 'sshosp', 'clinic'], hint: '병원' },
];

export function ensureNation(state) {
  if (!state.nation) state.nation = {};
  const n = state.nation;
  n.inv ||= {};          // 보유 수량: { weaponId: n }
  n.lv ||= {};           // 무기 레벨: { weaponId: lv }
  n.forms ||= [];        // 제대 목록
  n.nextForm ||= 1;
  n.policy ||= { service: 'volunteer', posture: 'peace' };
  return n;
}

// ───────── 조회 ─────────
const has = (game, type) => game.world.buildings.some((b) => b.type === type);
export const level = (n, wid) => n.lv[wid] || 1;

// 군종별 수용량
export function capacity(game) {
  const cap = { air: 0, navy: 0, sub: 0, army: 0, missile: 0 };
  for (const b of game.world.buildings) {
    const c = BASE_CAP[b.type];
    if (c) for (const k in c) cap[k] += c[k];
  }
  return cap;
}
export function owned(n, branch) {
  let s = 0;
  for (const wid in n.inv) if (WEAPONS[wid] && WEAPONS[wid].b === branch) s += n.inv[wid];
  return s;
}
// 1급 제대에 배치되지 않은 수량
export function unassigned(n, wid) {
  let used = 0;
  for (const f of n.forms) if (f.tier === 1 && f.units[wid]) used += f.units[wid];
  return Math.max(0, (n.inv[wid] || 0) - used);
}
export const formSize = (f) => Object.values(f.units || {}).reduce((a, b) => a + b, 0);
export const children = (n, f) => n.forms.filter((c) => c.parent === f.id);

// 무기 1기 전력 (레벨 반영)
export const unitPower = (n, wid) => (WEAPONS[wid].atk + WEAPONS[wid].def) * levelMult(level(n, wid));

// 1급 제대 전력: 무기 합 × 준비태세 × 숙련도 × 임무 × 정원 충족 보너스 × 지원기 보너스
export function formPower(n, f) {
  if (f.tier !== 1) return children(n, f).reduce((s, c) => s + formPower(n, c), 0) * 1.05;
  let p = 0, sup = 0;
  for (const wid in f.units) {
    const k = f.units[wid];
    if (!k || !WEAPONS[wid]) continue;
    p += unitPower(n, wid) * k;
    if (WEAPONS[wid].support) sup += WEAPONS[wid].support;
  }
  const full = formSize(f) >= BRANCHES[f.branch].max[0] ? 1.1 : 1;
  return p * (0.5 + 0.5 * f.ready / 100) * (1 + f.xp / 200) * MISSIONS[f.mission].pow * full * (1 + sup);
}

// 국가 통계 (매 틱 sim.computeStats 에서 호출)
export function nationStats(game) {
  const n = ensureNation(game.state);
  const pol = POLICIES.service.opts[n.policy.service] || POLICIES.service.opts.volunteer;
  const pos = POLICIES.posture.opts[n.policy.posture] || POLICIES.posture.opts.peace;
  const byBranch = { air: 0, navy: 0, sub: 0, army: 0, missile: 0 };
  let upkeep = 0, power = 0;
  // 제대에 묶인 무기: 임무별 유지비. 묶이지 않은 무기는 60% 전력
  for (const f of n.forms) {
    if (f.tier !== 1) continue;
    const m = MISSIONS[f.mission] || MISSIONS.standby;
    for (const wid in f.units) {
      const k = f.units[wid], W = WEAPONS[wid];
      if (!k || !W) continue;
      const svc = W.b === 'army' || W.b === 'navy' ? pol.up : 1;
      upkeep += W.up * k * levelUpkeep(level(n, wid)) * m.up * svc;
    }
  }
  // 상위 제대 보너스는 최상위에서 한 번만 계산
  for (const f of n.forms) {
    if (f.parent) continue;
    const p = formPower(n, f) * (f.tier === 3 ? 1.05 : 1);
    byBranch[f.branch] += p; power += p;
  }
  for (const wid in n.inv) {
    const W = WEAPONS[wid];
    if (!W) continue;
    const free = unassigned(n, wid);
    if (!free) continue;
    const svc = W.b === 'army' || W.b === 'navy' ? pol.up : 1;
    upkeep += W.up * free * levelUpkeep(level(n, wid)) * svc;
    const p = unitPower(n, wid) * free * 0.6;
    byBranch[W.b] += p; power += p;
  }
  upkeep *= pos.up;
  power *= pos.pow;
  for (const k in byBranch) byBranch[k] *= pos.pow;
  return { upkeep, power, byBranch, happyPenalty: (pol.hap || 0) + (pos.hap || 0) };
}

// 국가 완성도와 등급
export function essentials(game) {
  const list = ESSENTIALS.map((e) => {
    const ok = e.any.some((t) => has(game, t));
    const extra = !e.also || e.also.some((t) => has(game, t));
    return { ...e, ok: ok && extra, part: ok && !extra };
  });
  const score = list.reduce((s, e) => s + (e.ok ? 1 : e.part ? 0.5 : 0), 0) / list.length;
  return { list, score };
}
export function rank(score, power) {
  if (score >= 0.9 && power >= 6000) return '강대국';
  if (score >= 0.8 && power >= 1500) return '중견국';
  if (score >= 0.5) return '신생 국가';
  return '도시 국가';
}

// ───────── 행동 (성공 시 null, 실패 시 사유 문자열) ─────────
export function canBuy(game, wid, k = 1) {
  const n = ensureNation(game.state), W = WEAPONS[wid];
  if (!has(game, 'mod')) return '국방부가 있어야 무기를 살 수 있습니다';
  const baseOk = BRANCHES[W.b].bases.some((t) => has(game, t));
  if (!baseOk) return `${BRANCHES[W.b].bases.map((t) => BUILDINGS[t].name).join(' 또는 ')}가 필요합니다`;
  if ((game.stats.pop || 0) < W.unlock) return `인구 ${W.unlock.toLocaleString()}명 달성 시 해금`;
  const cap = capacity(game)[W.b], have = owned(n, W.b);
  if (have + k > cap) return `기지 수용량 부족 (${have}/${cap}) — 기지를 더 지으세요`;
  if (game.state.money < W.cost * k) return '자금이 부족합니다';
  return null;
}
export function buy(game, wid, k = 1) {
  const err = canBuy(game, wid, k);
  if (err) return err;
  const n = game.state.nation;
  game.state.money -= WEAPONS[wid].cost * k;
  n.inv[wid] = (n.inv[wid] || 0) + k;
  return null;
}
// 판매(퇴역): 구매가의 30% 환급. 제대에 배치되지 않은 것만
export function retire(game, wid, k = 1) {
  const n = game.state.nation;
  if (unassigned(n, wid) < k) return '제대에서 먼저 빼야 퇴역시킬 수 있습니다';
  n.inv[wid] -= k;
  if (!n.inv[wid]) delete n.inv[wid];
  game.state.money += Math.round(WEAPONS[wid].cost * 0.3) * k;
  return null;
}
// 실제 지불액: 방위산업 공장이 있으면 15% 할인 (10원 단위로 반올림)
export function upgradePrice(game, wid) {
  const lv = level(ensureNation(game.state), wid);
  return Math.round(upgradeCost(wid, lv) * (has(game, 'defind') ? 0.85 : 1) / 10) * 10;
}
export function canUpgrade(game, wid) {
  const n = ensureNation(game.state), lv = level(n, wid);
  if (lv >= MAX_LEVEL) return '최고 레벨입니다';
  if (!has(game, 'mod')) return '국방부가 필요합니다';
  if (lv >= 5 && !has(game, 'defrnd')) return 'Lv6 이상은 국방과학연구소가 필요합니다';
  if (game.state.money < upgradePrice(game, wid)) return '자금이 부족합니다';
  return null;
}
export function upgrade(game, wid) {
  const err = canUpgrade(game, wid);
  if (err) return err;
  const n = game.state.nation, lv = level(n, wid);
  game.state.money -= upgradePrice(game, wid);
  n.lv[wid] = lv + 1;
  return null;
}

// 제대 만들기: tier 1 은 빈 제대, tier 2·3 은 하위 제대를 묶을 그릇
export function createForm(game, branch, tier = 1) {
  const n = ensureNation(game.state), B = BRANCHES[branch];
  const same = n.forms.filter((f) => f.branch === branch && f.tier === tier).length + 1;
  const f = { id: n.nextForm++, name: `제${same}${B.tiers[tier - 1]}`, branch, tier, parent: null, units: {}, mission: 'standby', ready: 70, xp: 0 };
  n.forms.push(f);
  return f;
}
export function assign(game, fid, wid, k) {
  const n = game.state.nation, f = n.forms.find((x) => x.id === fid);
  if (!f || f.tier !== 1) return '1급 제대에만 무기를 배치할 수 있습니다';
  if (WEAPONS[wid].b !== f.branch) return '다른 군종의 무기입니다';
  if (k > 0) {
    if (unassigned(n, wid) < k) return '배치할 수 있는 무기가 없습니다';
    if (formSize(f) + k > BRANCHES[f.branch].max[0]) return `${BRANCHES[f.branch].tiers[0]} 정원(${BRANCHES[f.branch].max[0]})을 넘습니다`;
  } else if ((f.units[wid] || 0) < -k) return '뺄 무기가 없습니다';
  f.units[wid] = (f.units[wid] || 0) + k;
  if (!f.units[wid]) delete f.units[wid];
  return null;
}
// 하위 제대를 상위 제대에 편입(parentId=null 이면 독립)
export function attach(game, fid, parentId) {
  const n = game.state.nation, f = n.forms.find((x) => x.id === fid);
  if (!f) return '제대를 찾을 수 없습니다';
  if (parentId == null) { f.parent = null; return null; }
  const p = n.forms.find((x) => x.id === parentId);
  if (!p || p.branch !== f.branch || p.tier !== f.tier + 1) return '한 단계 위 같은 군종 제대에만 편입할 수 있습니다';
  if (children(n, p).length >= BRANCHES[p.branch].max[p.tier - 1]) return `${p.name}의 정원이 찼습니다`;
  f.parent = p.id;
  return null;
}
export function disband(game, fid) {
  const n = game.state.nation;
  for (const c of n.forms) if (c.parent === fid) c.parent = null;
  n.forms = n.forms.filter((f) => f.id !== fid);
}
// 임무를 상위 제대에 주면 아래 제대 전체에 적용
export function setMission(game, fid, mission) {
  const n = game.state.nation;
  const apply = (id) => { const f = n.forms.find((x) => x.id === id); if (!f) return; f.mission = mission; for (const c of children(n, f)) apply(c.id); };
  apply(fid);
}
export function setPolicy(game, key, val) {
  if (!has(game, 'assembly')) return '국회의사당이 있어야 정책을 바꿀 수 있습니다';
  game.state.nation.policy[key] = val;
  return null;
}

// 하루 진행: 준비태세·숙련도 변화 (대기는 70으로 수렴)
export function nationTick(game) {
  const n = ensureNation(game.state);
  for (const f of n.forms) {
    if (f.tier !== 1) continue;
    const m = MISSIONS[f.mission] || MISSIONS.standby;
    if (f.mission === 'standby') f.ready += (70 - f.ready) * 0.02;
    else f.ready += m.ready;
    if (m.xp) f.xp = Math.min(100, f.xp + m.xp);
    f.ready = Math.max(10, Math.min(100, f.ready));
    // 초계 중 준비태세가 바닥나면 자동으로 정비
    if (f.mission === 'patrol' && f.ready <= 25) f.mission = 'maint';
    if (f.mission === 'maint' && f.ready >= 100) f.mission = 'standby';
  }
}
