// 떡국 한 살: 규칙만(화면 없음). 브라우저와 node 시험이 같이 쓴다.
(function (root) {
  'use strict';
  const RULE = {
    SLOTS: 6,            // 나이대마다 잔소리 가짓수 = 벽 칸 수
    GOAL: 100,
    BIG: 3,              // 만둣국 한 그릇에 먹는 나이
    TOILET: 1,           // 화장실 찬스
    // 다음 손님이 올 확률. 나머지는 아무도 안 온다
    ODDS: { kid: { nag: .2, gran: .13, mandu: .1 }, adult: { nag: .33, gran: .13, mandu: .1 } }
  };

  // 나이대마다 여섯 마디. 말풍선 한 칸에 들어가게 13자 안쪽
  const NAGS = [
    ['몇 살이야', '엄마가 좋아 아빠가 좋아', '노래 한번 해 봐', '누구 닮았니', '인사 크게 해야지', '콩은 왜 골라내니'],
    ['공부는 잘하니', '반에서 몇 등 하니', '대학은 어디 갈 거니', '꿈은 정했니', '폰 좀 그만 봐라', '키는 다 큰 거니'],
    ['졸업은 언제 하니', '취직은 했니', '애인은 있니', '방은 치우고 사니', '알바만 할 거니', '밥은 해 먹고 다니니'],
    ['결혼은 언제 하니', '집은 샀니', '연봉은 얼마니', '저축은 하니', '애는 안 낳니', '왜 전화가 없니'],
    ['애 공부는 시키니', '대출은 다 갚았니', '승진은 했니', '운동 좀 해라', '둘째 소식은 없니', '술 좀 줄여라'],
    ['건강검진은 받았니', '노후 준비는 하니', '애는 취직했니', '무릎은 괜찮니', '그 나이에 캠핑이니', '김장은 했니'],
    ['운전 그만하세요', '짜게 드시지 마세요', '그 얘기 아까 하셨어요', '문자 좀 읽으세요', '약은 드셨어요', '산에 혼자 가지 마세요'],
    ['보청기 끼세요', '그거 사기예요', '병원은 가셨어요', '김치 그만 보내세요', '티브이 소리 줄이세요', '비밀번호 또 잊으셨어요'],
    ['무거운 거 들지 마세요', '전화 좀 받으세요', '계단 조심하세요', '보일러 좀 트세요', '혼자 김장하지 마세요', '그 옷 좀 버리세요'],
    ['꼭꼭 씹어 드세요', '지팡이 어디 두셨어요', '연세가 어떻게 되세요', '사진 한 장만 찍어요', '비결이 뭐예요', '또 드세요']
  ];
  const decade = age => Math.min(9, Math.floor(age / 10));

  // 문밖 손님. 잔소리는 무슨 말을 할지까지 미리 정해 둔다(그만 먹은 뒤 "먹었으면 어땠나"를 보여 주려고)
  function knock(g, rng) {
    const after = g.age + 1, o = after < 10 ? RULE.ODDS.kid : RULE.ODDS.adult, r = rng();
    const kind = r < o.nag ? 'nag' : r < o.nag + o.gran ? 'gran' : r < o.nag + o.gran + o.mandu ? 'mandu' : 'none';
    return { kind, word: kind === 'nag' ? Math.floor(rng() * RULE.SLOTS) : -1 };
  }
  function start(rng) {
    const g = { age: 0, bowls: 0, wall: [], toilet: RULE.TOILET, over: null, dup: null };
    g.next = knock(g, rng);
    return g;
  }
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
      out.push({ id: p[0], name: cleanName(p[1]) || '손님', age: p[2], tries: p[3] });
    }
    return rank(out).slice(0, MAXP);
  }
  // 나이 많은 순, 같으면 적은 판에 해낸 쪽이 위
  const rank = list => list.slice().sort((a, b) => b.age - a.age || a.tries - b.tries);
  // 자를 때 keep(내 번호)은 꼭 남긴다
  const trim = (list, keep) => { const all = rank(list), i = all.findIndex(p => p.id === keep); return i < MAXP ? all.slice(0, MAXP) : [...all.slice(0, MAXP - 1), all[i]] };
  // 같은 사람이면 나이는 높은 쪽, 이름은 판 수가 많은(더 최근) 쪽. 판 수가 같으면 a
  function merge(a, b, keep) {
    const m = new Map();
    for (const p of [...a, ...b]) {
      const o = m.get(p.id);
      m.set(p.id, o ? { id: p.id, name: p.tries > o.tries ? p.name : o.name, age: Math.max(p.age, o.age), tries: Math.max(p.tries, o.tries) } : { ...p });
    }
    return trim([...m.values()], keep);
  }
  function encode(tid, people) {
    const bytes = new TextEncoder().encode(JSON.stringify([tid, people.map(p => [p.id, p.name, p.age, p.tries])]));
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

  root.TTEOK = { RULE, NAGS, decade, start, eat, stop, danger, turnsDecade, score, cleanName, newId, rank, trim, merge, encode, decode };
  if (typeof module !== 'undefined') module.exports = root.TTEOK;
})(typeof window !== 'undefined' ? window : globalThis);
