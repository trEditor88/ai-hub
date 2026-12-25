// 한글 → 입모양, 그리고 두 입 움직임을 비교해 점수 매기기. 화면과 상관없는 계산만 있다.
// 입모양은 숫자 두 개: o = 벌린 정도(0 다묾 ~ 1 크게 아), w = 옆으로(-1 오므린 우 ~ 0 보통 ~ 1 찢은 이)

const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const LIPS = new Set('ㅁㅂㅃㅍㄻㄼㄿㅄ'); // 입술이 붙는 자음

const A = [1, .05], EO = [.68, -.12], O = [.42, -.8], U = [.2, -1], EU = [.16, .45], I = [.14, 1], E = [.5, .55];
const VOWEL = {
  ㅏ: [A], ㅐ: [E], ㅑ: [I, A], ㅒ: [I, E], ㅓ: [EO], ㅔ: [E], ㅕ: [I, EO], ㅖ: [I, E],
  ㅗ: [O], ㅘ: [O, A], ㅙ: [O, E], ㅚ: [O, E], ㅛ: [O], ㅜ: [U], ㅝ: [U, EO], ㅞ: [U, E], ㅟ: [U, I],
  ㅠ: [U], ㅡ: [EU], ㅢ: [EU, I], ㅣ: [I],
};
export const SYL = .46, GAP = .16, LEAD = .3, TAIL = .35;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** 말 → { keys:[{t,o,w}], syl:[{ch,t,o,w}], dur } */
export function speak(text) {
  const keys = [{ t: 0, o: 0, w: 0 }], syl = [];
  let t = LEAD;
  for (const ch of text) {
    const n = ch.charCodeAt(0) - 0xAC00;
    if (n < 0 || n > 11171) { if (syl.length && !syl.at(-1).gap) { syl.at(-1).gap = true; t += GAP; } continue; }
    const cho = CHO[Math.floor(n / 588)], v = VOWEL[JUNG[Math.floor(n % 588 / 28)]], jong = JONG[n % 28];
    const first = v[0], last = v.at(-1);
    keys.push(LIPS.has(cho) ? { t, o: 0, w: 0 } : { t, o: first[0] * .4, w: first[1] * .7 });
    if (v.length > 1) keys.push({ t: t + .1, o: first[0], w: first[1] }, { t: t + .22, o: last[0], w: last[1] });
    else keys.push({ t: t + .14, o: last[0], w: last[1] });
    keys.push({ t: t + .31, o: last[0], w: last[1] });
    if (LIPS.has(jong)) keys.push({ t: t + .4, o: 0, w: 0 });
    syl.push({ ch, t: t + .24, o: last[0], w: last[1] });
    t += SYL;
  }
  keys.push({ t: t + .06, o: 0, w: 0 }, { t: t + TAIL, o: 0, w: 0 });
  return { keys, syl, dur: t + TAIL };
}

/** 시각 t 의 입모양. 사이는 부드럽게 잇는다. keys 는 시간순 */
export function at(keys, t) {
  if (!keys.length) return { o: 0, w: 0 };
  if (t <= keys[0].t) return keys[0];
  let lo = 0, hi = keys.length - 1;
  if (t >= keys[hi].t) return keys[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; keys[m].t <= t ? lo = m : hi = m; }
  const a = keys[lo], b = keys[hi], u = (t - a.t) / (b.t - a.t || 1), k = (1 - Math.cos(Math.PI * u)) / 2;
  return { o: a.o + (b.o - a.o) * k, w: a.w + (b.w - a.w) * k };
}

/** 얼굴 점(478개, 0~1 좌표) → 눈 사이 거리로 나눈 입 크기 */
export function measure(p, W, H) {
  const d = (a, b) => Math.hypot((p[a].x - p[b].x) * W, (p[a].y - p[b].y) * H);
  const eye = d(33, 263) || 1;
  return { gap: d(13, 14) / eye, wide: d(61, 291) / eye };
}

const mid = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
/** 입 다문 동안 잰 것들 → 그 사람의 보통 입 */
export function restOf(list) {
  if (!list.length) return { gap: .01, wide: .58 };
  const shut = [...list].sort((a, b) => a.gap - b.gap).slice(0, Math.ceil(list.length * .6));
  return { gap: Math.min(mid(shut.map(m => m.gap)), .08), wide: mid(shut.map(m => m.wide)) };
}
export function toMouth(m, rest) {
  const o = clamp((m.gap - rest.gap) / .33, 0, 1.6);
  const r = m.wide / rest.wide - 1 + .07 * Math.min(o, 1); // 크게 벌리면 입꼬리가 저절로 좁아진다
  return { o, w: clamp(r < 0 ? r / .27 : r / .22, -1.5, 1.6) };
}

const HZ = 20, WO = 1, WW = .75;
const line = (keys, from, to) => { const a = []; for (let t = from; t <= to + 1e-6; t += 1 / HZ) a.push(at(keys, t)); return a; };
const spread = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * .95)] - s[Math.floor(s.length * .05)]; };
function corr(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return { r: aa * bb > 1e-9 ? ab / Math.sqrt(aa * bb) : 0, v: aa / n };
}

/**
 * want: speak() 결과이거나 친구가 찍은 { keys, syl, dur }. got: 따라 한 사람의 [{t,o,w}]
 * → { score 0~100, silly 0~10, syl:[0~1...], lag }
 */
export function judge(want, got) {
  const zero = { score: 0, silly: 0, syl: want.syl.map(() => 0), lag: 0 };
  if (got.length < 6) return zero;
  const T = line(want.keys, 0, want.dur);
  const dist = (a, b) => Math.hypot((a.o - Math.min(b.o, 1.05)) * WO, (a.w - clamp(b.w, -1.05, 1.05)) * WW);
  let lag = 0, best = 1e9, P = T;
  for (let L = -.2; L <= .75; L += .05) {
    const p = line(got, L, L + want.dur).slice(0, T.length);
    const c = p.reduce((s, x, i) => s + dist(T[i], x), 0) / p.length + Math.abs(L - .15) * .05;
    if (c < best) { best = c; lag = L; P = p; }
  }
  const syl = want.syl.map(k => {
    let d = 9;
    for (let s = -.16; s <= .1601; s += .04) d = Math.min(d, dist(k, at(got, k.t + lag + s)));
    return clamp(1.08 - d / .75);
  });
  const co = corr(T.map(x => x.o), P.map(x => x.o)), cw = corr(T.map(x => x.w), P.map(x => x.w));
  const vo = co.v * WO, vw = cw.v * WW * WW;
  const r = (co.r * vo + cw.r * vw) / (vo + vw || 1);
  const range = l => spread(l.map(x => x.o)) + spread(l.map(x => x.w)) * .7;
  const moved = clamp(range(P) / (range(T) * .45 || 1));
  const flow = .5 + .5 * clamp(r / .6); // 아무렇게나 뻥긋거리면 글자마다는 얼추 맞아도 흐름이 안 맞는다
  const raw = (.55 * syl.reduce((a, b) => a + b, 0) / syl.length + .45 * clamp(r)) * moved * moved * flow;
  const wild = Math.max(...got.map(x => Math.max(0, x.o - .95) * 1.4 + Math.max(0, Math.abs(x.w) - .95)));
  return { score: Math.round(100 * clamp(clamp(raw) ** 1.2 * 1.03)), silly: Math.round(10 * clamp(wild * 1.5) * moved), syl: syl.map(x => x * moved), lag };
}

/** 친구가 찍은 움직임 → 문제. 앞뒤 가만히 있던 부분은 잘라 낸다 */
export function fromFriend(got) {
  const live = got.filter(k => k.o > .12 || Math.abs(k.w) > .3);
  if (live.length < 4) return null;
  const t0 = Math.max(0, live[0].t - .3), t1 = Math.min(got.at(-1).t, live.at(-1).t + .3);
  const keys = got.filter(k => k.t >= t0 && k.t <= t1).map(k => ({ t: k.t - t0, o: Math.min(k.o, 1.1), w: clamp(k.w, -1.1, 1.1) }));
  if (range2(keys) < .25) return null;
  const dur = t1 - t0, syl = [];
  for (let t = .3; t < dur - .15; t += .23) syl.push({ t, ...pick(at(keys, t)) });
  return syl.length ? { keys, syl, dur, t0 } : null;
}
const pick = ({ o, w }) => ({ o, w });
const range2 = l => spread(l.map(x => x.o)) + spread(l.map(x => x.w)) * .7;
