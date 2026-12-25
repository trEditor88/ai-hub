// 규칙만. 화면은 game.js
// 자리(0..n-1) = 사람, 상자 번호 = 양말. at[자리] = 그 자리에 걸린 양말
export const MIN = 3, MAX = 8;
export const roundsFor = n => n <= 3 ? n * 2 : n;

export function newRound(n, santa) {
  const order = []; // 산타 다음 사람부터 한 바퀴. 한 번씩만: 두 바퀴면 마지막 사람만 안전해진다(test/balance.js)
  for (let k = 1; k < n; k++) order.push((santa + k) % n);
  return { n, santa, order, turn: 0, at: Array.from({ length: n }, (_, i) => i), bad: -1, hidAt: -1, moves: [], peeks: [] };
}
export function hide(r, seat) { r.bad = r.at[seat]; r.hidAt = seat; }
export const actor = r => r.order[r.turn];
export const isLast = r => r.turn === r.order.length - 1;
export const done = r => r.turn >= r.order.length;
export function peek(r) { const s = actor(r); r.peeks.push({ who: s, box: r.at[s] }); r.turn++; }
export const isBad = (r, seat) => r.at[seat] === r.bad;
export function keep(r) { r.turn++; }
export function swap(r, other) {
  const s = actor(r);
  if (other === s) return false;
  [r.at[s], r.at[other]] = [r.at[other], r.at[s]];
  r.moves.push({ who: s, other });
  r.turn++;
  return true;
}
export const loser = r => r.at.indexOf(r.bad);
export const cost = r => loser(r) === r.santa ? 2 : 1;

const batchim = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 ? c % 28 > 0 : /[013678lmnLMNRr]$/.test(w); };
export const ga = w => w + (batchim(w) ? '이' : '가');
export const eun = w => w + (batchim(w) ? '은' : '는');

/** 꽝이 어떻게 거기까지 갔나 한 줄 */
export function story(r, names) {
  const L = loser(r), S = names[r.santa];
  if (L === r.santa) return r.hidAt === L ? '자기 양말에 숨겨 놓고 자기가 열었어. 꽝 2개' : '자기가 숨긴 꽝이 돌아왔어. 꽝 2개';
  let last = null; // 꽝이 L 자리로 온 마지막 움직임
  const at = Array.from({ length: r.n }, (_, i) => i);
  for (const m of r.moves) {
    [at[m.who], at[m.other]] = [at[m.other], at[m.who]];
    if (at[m.who] === r.bad) last = { by: m.who, from: m.other }; else if (at[m.other] === r.bad) last = { by: m.who };
  }
  if (!last) return r.peeks.some(p => p.who === L && p.box === r.bad) ? '알고도 아무한테도 못 떠넘겼어' : `산타 ${ga(S)} 처음부터 여기 숨겼어`;
  if (last.by === L) return r.hidAt === L ? '남이 가져간 꽝을 제 손으로 되찾아 왔어' : `${names[last.from]} 양말에 있던 걸 제 손으로 가져왔어`;
  return `${ga(names[last.by])} 바꾸면서 떠넘겼어`;
}
