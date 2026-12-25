// 떡국 한 살: 규칙만(화면 없음). 브라우저와 node 시험이 같이 쓴다.
(function (root) {
  'use strict';
  const RULE = {
    SLOTS: 6,            // 나이대마다 잔소리 가짓수 = 벽 칸 수
    GOAL: 100,
    BIG: 3,              // 만둣국 한 그릇에 먹는 나이
    TOILET: 1,           // 화장실 찬스
    // 다음 손님이 올 확률 [잔소리, 할머니, 만두]. 나이대(0대~90대)마다. 나머지는 아무도 안 온다.
    // 나이 들수록 잔소리는 잦아지고 할머니는 뜸해진다. 첫 판은 전부 33%라 스물네 판에 한 번꼴로 백 살이 나왔다.
    // 지금은 백 살만 노려도 1500판에 한 번쯤(여든은 100판, 예순은 13판에 한 번). 바꾸면 test/rule.test.js 가 다시 잰다
    ODDS: [[.2, .13, .1], [.33, .13, .1], [.36, .13, .1], [.4, .12, .1], [.44, .11, .1], [.48, .1, .1], [.52, .09, .1], [.56, .08, .1], [.6, .07, .1], [.65, .06, .1]]
  };

  // 나이대마다 할 말. 판마다 여섯 개씩 뽑는다(그래서 확률은 그대로고, 여러 판 하면 다른 말이 나온다).
  // 대부분 10~30살에서 끝나니 앞쪽을 많이, 웃기게. 어른용 잔소리를 어린애한테 하는 것도 일부러. 13자 안쪽
  const NAGS = [
    ['몇 살이야', '엄마야 아빠야', '노래 한번 해 봐', '누구 닮았니', '인사 크게 해야지', '콩은 왜 골라내니', '저축은 하니', '떡이 떡국을 먹네', '애인은 있니', '어느 떡집 애니', '한글은 뗐니', '말랑할 때가 좋다'],
    ['공부는 잘하니', '반에서 몇 등 하니', '대학은 어디 갈 거니', '꿈은 정했니', '폰 좀 그만 봐라', '키는 다 큰 거니', '노후 준비는 하니', '세뱃돈 저축했니', '방에서 뭐 하니', '옆집 떡은 의대 갔다', '게임이 밥 먹여 주니', '그 머리는 뭐니', '라떼는 걸어 다녔다', '무릎은 괜찮니'],
    ['졸업은 언제 하니', '취직은 했니', '애인은 있니', '방은 치우고 사니', '알바만 할 거니', '밥은 해 먹고 다니니', '굳기 전에 결혼해라', '보험은 들었니', '옆집 떡은 집 샀다', '코인은 하지 마라', '그 나이에 캠핑이니', '효도는 언제 하니'],
    ['결혼은 언제 하니', '집은 샀니', '연봉은 얼마니', '저축은 하니', '애는 안 낳니', '왜 전화가 없니', '차는 뭐 타니', '보청기 알아봐 줄까', '너도 이제 굳었구나', '옆집 떡은 부장이다'],
    ['애 공부는 시키니', '대출은 다 갚았니', '승진은 했니', '운동 좀 해라', '둘째 소식은 없니', '술 좀 줄여라', '로또는 사 봤니', '애가 누굴 닮았니'],
    ['건강검진은 받았니', '노후 준비는 하니', '애는 취직했니', '무릎은 괜찮니', '그 나이에 캠핑이니', '김장은 했니', '은퇴하면 뭐 하니', '트로트 좀 들어라'],
    ['운전 그만하세요', '짜게 드시지 마세요', '그 얘기 아까 하셨어요', '문자 좀 읽으세요', '약은 드셨어요', '산에 혼자 가지 마세요'],
    ['보청기 끼세요', '그거 사기예요', '병원은 가셨어요', '김치 그만 보내세요', '티브이 소리 줄이세요', '비번 또 잊으셨어요'],
    ['무거운 거 들지 마세요', '전화 좀 받으세요', '계단 조심하세요', '보일러 좀 트세요', '혼자 김장하지 마세요', '그 옷 좀 버리세요'],
    ['꼭꼭 씹어 드세요', '지팡이 어디 두셨어요', '연세가 어떻게 되세요', '사진 한 장만 찍어요', '비결이 뭐예요', '또 드세요']
  ];
  const decade = age => Math.min(9, Math.floor(age / 10));

  // 문밖 손님. 잔소리는 무슨 말을 할지까지 미리 정해 둔다(그만 먹은 뒤 "먹었으면 어땠나"를 보여 주려고)
  function knock(g, rng) {
    const [nag, gran, mandu] = RULE.ODDS[decade(g.age + 1)], r = rng();
    const kind = r < nag ? 'nag' : r < nag + gran ? 'gran' : r < nag + gran + mandu ? 'mandu' : 'none';
    return { kind, word: kind === 'nag' ? Math.floor(rng() * RULE.SLOTS) : -1 };
  }
  function start(rng) {
    const deck = NAGS.map(pool => { const a = pool.map((_, i) => i); for (let i = 0; i < RULE.SLOTS; i++) { const k = i + Math.floor(rng() * (a.length - i)); [a[i], a[k]] = [a[k], a[i]] } return a.slice(0, RULE.SLOTS) });
    const g = { deck, age: 0, bowls: 0, wall: [], toilet: RULE.TOILET, over: null, dup: null };
    g.next = knock(g, rng);
    return g;
  }
  // 이 판에서 그 나이에 들을 여섯 마디
  const words = (g, age = g.age) => g.deck[decade(age)].map(i => NAGS[decade(age)][i]);
  // 이번 그릇을 먹으면 벽이 비워지는가
  const turnsDecade = (g, add) => decade(Math.min(RULE.GOAL, g.age + add)) !== decade(g.age);
  // 지금 문밖 잔소리가 이미 들은 말일 경우의 수(여섯 중 몇)
  const danger = g => g.next.kind !== 'nag' ? 0 : turnsDecade(g, 1) ? 0 : g.wall.length;

  function eat(g, rng, viaToilet) {
    if (g.over) return null;
    const v = g.next, add = v.kind === 'mandu' ? RULE.BIG : 1, ev = { kind: v.kind, add, cleared: false, word: v.word, dup: false, erased: null };
    if (viaToilet) { if (v.kind !== 'nag' || !g.toilet) return null; g.toilet--; ev.kind = 'toilet' }
    if (turnsDecade(g, add)) { ev.cleared = true; g.wall = [] }
    g.age = Math.min(RULE.GOAL, g.age + add);
    g.bowls++;
    ev.age = g.age;
    if (ev.kind === 'nag') {
      if (g.wall.includes(v.word)) { ev.dup = true; g.dup = v.word; g.over = 'bust' }
      else g.wall.push(v.word);
    } else if (ev.kind === 'gran' && g.wall.length) ev.erased = g.wall.shift();
    if (!g.over && g.age >= RULE.GOAL) g.over = 'goal';
    if (!g.over) g.next = knock(g, rng);
    return ev;
  }
  // 그만 먹기. 한 그릇 더 먹었으면 상을 엎었을지도 알려 준다
  function stop(g) {
    if (g.over || g.age < 1) return null;
    g.over = 'stop';
    return { wouldBust: g.next.kind === 'nag' && !turnsDecade(g, 1) && g.wall.includes(g.next.word) };
  }
  const score = g => g.over === 'bust' ? 0 : g.age;

  // ── 친구 상: 링크 안에 사람들 기록이 들어 있다(서버 없음) ──
  const MAXP = 12;
  const cleanName = s => String(s == null ? '' : s).normalize('NFC').replace(/[\u115f\u1160\u3164\uffa0]|[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 6);
  const newId = rng => Array.from({ length: 5 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(rng() * 32)]).join('');
  const okId = s => typeof s === 'string' && /^[a-z0-9]{5}$/.test(s);
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  function cleanPeople(list) {
    const out = [];
    for (const p of Array.isArray(list) ? list.slice(0, 40) : []) {
      if (!Array.isArray(p) || !okId(p[0]) || !int(p[2], 0, RULE.GOAL) || !int(p[3], 1, 999)) continue;
      if (out.some(q => q.id === p[0])) continue;
      out.push({ id: p[0], name: cleanName(p[1]) || '손님', age: p[2], tries: p[3], at: int(p[4], 1, p[3]) ? p[4] : p[3] });
    }
    return rank(out).slice(0, MAXP);
  }
  // 나이 많은 순. 같은 나이면 그 나이를 더 적은 판 만에(at) 해낸 쪽이 어른
  const older = (a, b) => b.age - a.age || a.at - b.at; // 0 이면 진짜 동갑
  const rank = list => list.slice().sort(older);
  // 자를 때 keep(내 번호)은 꼭 남긴다
  const trim = (list, keep) => { const all = rank(list), i = all.findIndex(p => p.id === keep); return i < MAXP ? all.slice(0, MAXP) : [...all.slice(0, MAXP - 1), all[i]] };
  // 같은 사람이면 나이는 높은 쪽, 이름은 판 수가 많은(더 최근) 쪽. 판 수가 같으면 a
  function merge(a, b, keep) {
    const m = new Map();
    for (const p of [...a, ...b]) {
      const o = m.get(p.id);
      m.set(p.id, o ? { id: p.id, name: p.tries > o.tries ? p.name : o.name, age: Math.max(p.age, o.age), tries: Math.max(p.tries, o.tries), at: older(p, o) < 0 ? p.at : o.at } : { ...p });
    }
    return trim([...m.values()], keep);
  }
  // 카톡 안 브라우저와 삼성 인터넷처럼 저장이 따로인 곳에서 온 같은 사람: b 를 a 에 합친다. b 가 나중에 먹은 판
  function unite(list, a, b) {
    const x = list.find(p => p.id === a), y = list.find(p => p.id === b); if (!x || a === b) return list;
    const rest = list.filter(p => p.id !== a && p.id !== b); if (!y) return list;
    const tries = Math.min(999, x.tries + y.tries);
    return rank([...rest, { ...x, tries, ...(y.age > x.age ? { age: y.age, at: Math.min(999, x.tries + y.at) } : {}) }]);
  }
  function encode(tid, people) {
    const bytes = new TextEncoder().encode(JSON.stringify([tid, people.map(p => [p.id, p.name, p.age, p.tries, p.at])]));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(str) {
    try {
      if (!str || str.length > 2000) return null;
      const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      if (!Array.isArray(v) || !okId(v[0])) return null;
      const people = cleanPeople(v[1]);
      return people.length ? { tid: v[0], people } : null;
    } catch { return null }
  }

  root.TTEOK = { RULE, NAGS, decade, words, start, eat, stop, danger, turnsDecade, score, cleanName, newId, older, rank, trim, merge, unite, okId, encode, decode };
  if (typeof module !== 'undefined') module.exports = root.TTEOK;
})(typeof window !== 'undefined' ? window : globalThis);
