import { GOODS } from './art.js?v=3';
import { load, paint, rope, artSock, coal, eye } from './paint.js?v=3';
import * as R from './rules.js?v=3';

const $ = s => document.querySelector(s);
const body = document.body, head = $('#head'), stage = $('#stage'), foot = $('#foot');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const store = { get(k) { try { return JSON.parse(localStorage.getItem('nunchi:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('nunchi:' + k, JSON.stringify(v)); } catch { /* 저장 못 해도 됨 */ } } };

let names = (Array.isArray(store.get('names')) ? store.get('names') : []).filter(x => typeof x === 'string' && x.trim()).slice(0, R.MAX);
let score = [], fooled = [], round = 0, total = 0, r = null, goods = [];
let run = 0; // '그만' 을 누르면 바뀌어서, 돌던 연출이 스스로 멈춘다

/* 하던 판 저장. 새로고침·뒤로 가기·화면 닫힘에 점수가 안 날아가게 걸음마다 남긴다.
   꽝 자리도 들어 있지만 이어 할 때 화면에는 안 나온다: 숨기는 중이었으면 산타 확인부터 다시, 그 뒤면 다 같이 보는 화면으로만 돌아간다 */
let firstSanta = 0, saw = false; // saw: 지금 차례인 사람이 벌써 자기 양말을 봤다
const save = phase => store.set('game', { v: 1, t: Date.now(), phase, names, score, fooled, round, total, firstSanta, goods, r, saw });
const forget = () => store.set('game', null);
function saved() {
  const g = store.get('game');
  try {
    const n = g.names.length, seat = x => Number.isInteger(x) && x >= 0 && x < n, nums = a => a.length === n && a.every(x => Number.isInteger(x) && x >= 0);
    const ok = g.v === 1 && Date.now() - g.t < (g.phase === 'end' ? 36e5 : 864e5) && ['pass', 'table', 'boom', 'end'].includes(g.phase) &&
      n >= R.MIN && n <= R.MAX && g.names.every(x => typeof x === 'string' && x) && nums(g.score) && nums(g.fooled) && g.total === R.roundsFor(n) && g.round >= 0 && g.round < g.total && seat(g.firstSanta) &&
      GOODS.every((_, i) => g.goods.includes(i)) && g.r.n === n && seat(g.r.santa) && g.r.at.length === n && new Set(g.r.at).size === n && g.r.at.every(seat) &&
      g.r.order.length === n - 1 && g.r.order.every(seat) && g.r.turn >= 0 && g.r.turn < n && (g.phase === 'pass' || (seat(g.r.bad) && seat(g.r.hidAt))) && [...g.r.moves.flatMap(m => [m.who, m.other]), ...g.r.peeks.flatMap(p => [p.who, p.box])].every(seat);
    return ok ? g : null;
  } catch { return null; }
}

/* 소리 */
let ac = null, loud = store.get('sound') !== false;
function tone(f, t = .12, type = 'triangle', v = .16, to = f, at = 0) {
  if (!loud) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
    g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + t);
    o.connect(g).connect(ac.destination); o.start(s); o.stop(s + t);
  } catch { /* 소리 없이 */ }
}
const snd = {
  tap: () => tone(420, .06), swap: () => { tone(300, .22, 'sine', .2, 720); tone(720, .22, 'sine', .16, 300, .16); },
  good: k => [0, 4, 7].forEach((n, i) => tone(523 * 2 ** ((n + k * 2) / 12), .16, 'triangle', .13, undefined, i * .06)),
  roll: () => { for (let i = 0; i < 22; i++) tone(90 + i * 3, .05, 'square', .05, undefined, i * .08); },
  boom: () => { tone(220, .7, 'sawtooth', .22, 40); tone(110, .9, 'square', .16, 28, .04); [392, 370, 349, 330].forEach((f, i) => tone(f, i === 3 ? .7 : .24, 'triangle', .15, undefined, .7 + i * .26)); },
};
function soundLabel() { $('#sound').textContent = loud ? '소리 켬' : '소리 끔'; $('#sound').setAttribute('aria-pressed', loud); }
$('#sound').onclick = () => { loud = !loud; store.set('sound', loud); soundLabel(); snd.tap(); };
soundLabel();

/* 수다 떠는 동안 화면이 안 꺼지게 */
let lock = null;
const awake = async () => { try { if (r && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen'); } catch { /* 못 켜도 됨 */ } };
document.addEventListener('visibilitychange', () => { awake(); if (document.hidden) cover(); });
addEventListener('pagehide', () => cover());
// 다른 앱에 갔다 오거나 뒤로 갔다 오면 폰이 딴 사람 손에 있을 수 있다. 비밀 화면은 덮어 둔다
function cover() {
  if (body.dataset.at === 'hide') askSanta();
  else if (body.dataset.at === 'peek') $('#hold')?.onpointerup();
}

/* 양말 걸기 */
const ROWS = { 1: [1], 2: [2], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3] };
function layout(n) {
  const W = stage.clientWidth, H = stage.clientHeight, rows = ROWS[n], cols = Math.max(...rows, 2);
  const rh = Math.min(H / rows.length, 270), top = (H - rh * rows.length) / 2;
  const w = Math.min(W / cols * .92, (rh - 46) / 1.12, 168);
  const pos = [], ropes = [];
  rows.forEach((c, ri) => {
    const y0 = top + rh * ri + (rh - w * 1.04 - 34) / 2, sag = 14, gap = Math.min(W / c, w * 1.5);
    for (let k = 0; k < c; k++) { const cx = W / 2 + (k - (c - 1) / 2) * gap, y = y0 + sag * (1 - ((cx - W / 2) / (W / 2)) ** 2) - 8; pos.push({ cx, x: cx - w * .52, y, name: y + w * 1.03 }); }
    ropes.push(`M-400 ${y0 + w * .1 - 60}Q${-10} ${y0 + w * .1 - 8} 0 ${y0 + w * .1 - 6}Q${W / 2} ${y0 + w * .1 + sag * 2 - 6} ${W} ${y0 + w * .1 - 6}Q${W + 10} ${y0 + w * .1 - 8} ${W + 400} ${y0 + w * .1 - 60}`);
  });
  return { w, pos, ropes, mw: W / Math.max(...rows) - 4 };
}
let relay = null; // 화면 크기가 바뀌면 다시 거는 함수
addEventListener('resize', () => { relay?.(); paint(); });

/** opts: at 자리별 양말, who 자리 이름, on 켜진 자리, santa, marks 양말별 봤다 표시, pick(자리) */
function hang(o) {
  relay = () => hang(o);
  const L = layout(o.at.length);
  stage.innerHTML = '<canvas class="rope" aria-hidden="true"></canvas>' + o.at.map((b, s) => {
    const p = L.pos[s], pick = o.pick && !(o.not === s), tag = pick ? 'button' : 'div';
    return `<${tag} class="sock${pick && o.wig ? ' pick' : ''}${o.wig && o.not === s ? ' dim' : ''}" data-seat="${s}" data-box="${b}" ${pick ? `aria-label="${esc(o.label ? o.label(s) : o.who[s] + ' 양말')}"` : ''} style="--x:${p.x}px;--y:${p.y}px;--w:${L.w}px;--d:${-(b * 1.3) % 5}s"><span>${artSock(b, o.inside?.(s))}${o.marks?.has(b) ? `<span class="badge">${eye}</span>` : ''}</span></${tag}>`;
  }).join('') + o.who.map((n, s) => `<div class="name${o.on === s ? ' on' : ''}" ${o.on === s ? 'data-plate="cream" data-ink="#C9362C"' : ''} data-seat="${s}" style="--x:${L.pos[s].cx}px;--y:${L.pos[s].name}px;--mw:${L.mw}px"><i>${esc(n)}</i></div>${o.santa === s ? `<b class="santa" data-plate="field" data-r="6" style="--x:${L.pos[s].x}px;--y:${L.pos[s].y + L.w * .42}px">산타</b>` : ''}`).join('');
  stage.querySelectorAll('.name i').forEach(e => { for (let z = 18; z >= 13 && e.scrollWidth > e.clientWidth; z--) e.parentElement.style.fontSize = z + 'px'; }); // 긴 이름은 줄여서라도 다 보이게
  if (o.pick) stage.querySelectorAll('button.sock').forEach(b => { b.onclick = () => o.pick(+b.dataset.seat); });
  rope(stage.querySelector('.rope'), stage.clientWidth, stage.clientHeight, L.ropes);
  paint(stage);
  return L;
}
const sockAt = s => stage.querySelector(`.sock[data-seat="${s}"]`);

function show(at, title, sub, buttons = []) {
  body.dataset.at = at; relay = null;
  head.innerHTML = title ? `<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}` : '';
  stage.innerHTML = '';
  setButtons(buttons); paint(head);
  $('#round').textContent = r && at !== 'home' ? `${round + 1} / ${total}판` : '';
}
function setButtons(list) {
  foot.innerHTML = '';
  for (const [label, fn, cls, off] of list) { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; const at = body.dataset.at; b.dataset.plate = at === 'boom' ? 'red' : cls ? 'green' : 'cream'; if (b.dataset.plate === 'cream') b.dataset.ink = '#C9362C'; b.disabled = !!off; b.onclick = () => { snd.tap(); fn(); }; foot.append(b); }
  paint(foot);
}

/* 첫 화면 */
function home() {
  r = null; run++; lock?.release?.().catch(() => {}); lock = null;
  show('home');
  head.innerHTML = `<h1>눈치 선물</h1><p id="hint"></p><form id="add"><label data-plate="field"><input id="nm" maxlength="8" placeholder="이름" aria-label="이름" autocomplete="off" enterkeyhint="done"></label><button data-plate="green">걸기</button></form>`;
  const nm = $('#nm');
  $('#add').onsubmit = e => {
    e.preventDefault();
    const v = nm.value.trim().replace(/\s+/g, ' ');
    if (!v) return nm.focus();
    if (names.length >= R.MAX) return hint('양말이 여덟 켤레뿐이야. 최대 8명');
    if (names.includes(v)) return hint(`${R.eun(v)} 벌써 걸려 있어`);
    names.push(v); store.set('names', names); nm.value = ''; snd.good(names.length); draw(); nm.focus();
  };
  const hint = t => { $('#hint').textContent = t; };
  const draw = () => {
    const n = names.length;
    hint(n === 0 ? '한 명이 양말에 꽝을 숨겨. 나머지는 눈치껏 떠넘겨' : n < R.MIN ? `${R.MIN - n}명 더 걸면 시작` : '양말을 누르면 빠져');
    if (n) hang({ at: names.map((_, i) => i), who: names, pick: s => { names.splice(s, 1); store.set('names', names); snd.tap(); draw(); }, label: s => names[s] + ' 빼기' });
    else { relay = draw; stage.innerHTML = '<canvas class="rope" aria-hidden="true"></canvas>'; rope(stage.firstChild, stage.clientWidth, stage.clientHeight, layout(1).ropes); }
    setButtons([['시작', start, '', n < R.MIN]]);
  };
  draw(); paint();
}

function start() {
  score = names.map(() => 0); fooled = names.map(() => 0); round = 0; total = R.roundsFor(names.length);
  firstSanta = Math.floor(Math.random() * names.length);
  nextRound();
}
function nextRound() {
  r = R.newRound(names.length, (firstSanta + round) % names.length);
  goods = shuffle([...GOODS.keys()]); saw = false;
  save('pass'); askSanta();
}
function askSanta() {
  awake();
  const S = names[r.santa];
  pass(S, '이번 산타. 꽝을 숨길 거야', `나 ${S} 맞아`, hideScreen);
}
function pass(who, sub, label, next) {
  show('pass', '', '', [[label, next]]);
  stage.innerHTML = `<div class="pass"><strong>${esc(who)}</strong><em>한테 폰 줘</em><p>${esc(sub)}<br>다른 사람은 보지 마</p></div>`;
}

/* 산타: 숨기기. 손가락 위치로 들키지 않게 자리를 섞는다 */
function hideScreen() {
  show('hide', '어디에 숨길까', '여긴 자리가 섞여 있어. 손 위치로는 못 맞혀');
  const mix = shuffle(names.map((_, i) => i));
  let sel = -1;
  const draw = () => {
    hang({ at: mix, who: mix.map(i => names[i]), on: sel, santa: mix.indexOf(r.santa), pick: s => { sel = s; draw(); }, inside: s => s === sel ? 'bad' : undefined });
    relay = draw;
    if (sel >= 0) sockAt(sel).classList.add('out');
    head.querySelector('p').textContent = sel < 0 ? '여긴 자리가 섞여 있어. 손 위치로는 못 맞혀' : mix[sel] === r.santa ? '네 양말이야. 네가 열면 꽝 2개' : `${names[mix[sel]]} 양말에 숨겼어`;
    setButtons([['다 숨겼어', () => { R.hide(r, mix[sel]); table(`${R.ga(names[r.santa])} 하나에 꽝을 숨겼어. 폰은 가운데`); }, '', sel < 0]]);
  };
  draw();
}

/* 다 같이 보는 화면 */
const marks = () => new Set(r.peeks.map(p => p.box));
function board(extra = {}) { return hang({ at: r.at, who: names, on: R.done(r) ? -1 : R.actor(r), santa: r.santa, marks: marks(), ...extra }); }
function table(note) {
  save('table');
  if (R.done(r)) return ready(note);
  const p = R.actor(r), last = R.isLast(r);
  show('table', `${names[p]} 차례`, [note, last && '마지막은 보기 없이 고르기만'].filter(Boolean).join('. '));
  board();
  setButtons([last ? ['그대로 두기', () => { R.keep(r); table(`${R.eun(names[p])} 그대로 뒀어`); }] : ['몰래 보기', peekScreen], ['바꾸기', choose, 'two']]);
}
function choose() {
  const p = R.actor(r);
  show('table', '누구 거랑 바꿀까', '바꾸면 네 양말 속은 못 봐');
  board({ wig: 1, not: p, pick: s => doSwap(p, s), label: s => `${names[s]} 양말이랑 바꾸기` });
  setButtons([['취소', () => table()]]);
}
async function doSwap(p, s) {
  const id = run, a = sockAt(p), b = sockAt(s);
  stage.querySelectorAll('button.sock').forEach(x => { x.onclick = null; x.classList.remove('pick'); });
  a.classList.remove('dim'); foot.innerHTML = '';
  R.swap(r, s); save('table'); snd.swap();
  if (!calm) {
    const P = e => [parseFloat(e.style.getPropertyValue('--x')), parseFloat(e.style.getPropertyValue('--y'))], [A, B] = [P(a), P(b)];
    const fly = (e, f, t, up) => e.animate([{ transform: `translate(${f[0]}px,${f[1]}px)` }, { transform: `translate(${(f[0] + t[0]) / 2}px,${(f[1] + t[1]) / 2 + up}px) scale(1.12)`, offset: .5 }, { transform: `translate(${t[0]}px,${t[1]}px)` }], { duration: 620, easing: 'ease-in-out', fill: 'forwards' });
    a.style.zIndex = 2; fly(a, A, B, -50); fly(b, B, A, 50);
    await wait(640);
  }
  if (id === run) table(`${R.ga(names[p])} ${names[s]} 거랑 바꿨어`);
}

/* 혼자 보기: 누르는 동안만. 꽝이든 아니든 소리·밝기가 똑같다 */
function peekScreen() {
  const p = R.actor(r), bad = R.isBad(r, p), box = r.at[p];
  show('peek', `${names[p]}만 봐`, '손으로 가리고 양말을 꾹 눌러');
  stage.innerHTML = `<button id="hold" aria-label="누르고 있는 동안 양말 속 보기">${artSock(box, bad ? 'bad' : goods[box])}<small></small></button>`;
  paint(stage);
  const h = $('#hold'), t = h.querySelector('small');
  const fin = off => setButtons([['다 봤어', peeked, '', off]]);
  setButtons([['안 볼래', () => table()]]); // 잘못 눌렀으면 보기 전까지는 돌아갈 수 있다
  const on = e => { e.preventDefault(); h.classList.add('out'); t.textContent = bad ? '꽝이야. 티 내지 마' : '꽝 아니야. 티 내지 마'; if (!saw) { saw = true; save('table'); fin(true); } };
  const off = () => { if (!h.classList.contains('out')) return; h.classList.remove('out'); t.textContent = ''; fin(false); };
  h.onpointerdown = e => { try { h.setPointerCapture(e.pointerId); } catch { /* 없어도 됨 */ } on(e); };
  h.onpointerup = h.onpointercancel = h.onlostpointercapture = h.onblur = off;
  h.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') on(e); };
  h.onkeyup = off; h.oncontextmenu = e => e.preventDefault();
}

function peeked() { const p = R.actor(r); saw = false; R.peek(r); table(`${R.eun(names[p])} 자기 거 봤어. 표정 잘 봐`); }

/* 다 같이 열기 */
function ready(note) {
  show('table', '이제 연다', note);
  board();
  setButtons([['하나, 둘, 셋', open]]);
}
async function open() {
  const id = run, L = R.loser(r), n = names.length;
  const order = shuffle(names.map((_, i) => i).filter(i => i !== L));
  show('open', '하나씩 연다');
  board({ inside: s => s === L ? 'bad' : goods[r.at[s]] });
  relay = null; // 여기서 다시 걸면 열린 양말이 닫힌다
  await wait(500);
  for (let k = 0; k < order.length; k++) {
    if (k === order.length - 1) { // 마지막 둘
      if (id !== run) return;
      head.querySelector('h1').textContent = '둘 중 하나';
      const two = [order[k], L];
      two.forEach(s => sockAt(s).classList.add('shake')); snd.roll();
      names.forEach((_, s) => { if (!two.includes(s)) sockAt(s).style.opacity = .3; });
      await wait(calm ? 900 : 1900);
      if (id !== run) return;
      return boom();
    }
    if (id !== run) return;
    sockAt(order[k]).classList.add('out'); snd.good(k);
    head.querySelector('h1').textContent = `${names[order[k]]} 통과`;
    await wait(n > 5 ? 650 : 850);
  }
}
const tally = () => `<div class="tally" data-ink="#231A18">${names.map((x, i) => score[i] ? `<span>${esc(x)}${coal.repeat(Math.min(score[i], 5))}${score[i] > 5 ? score[i] : ''}</span>` : '').join('')}</div>`;
function boom() {
  const L = R.loser(r), c = R.cost(r);
  score[L] += c; if (L !== r.santa) fooled[r.santa]++;
  save('boom'); snd.boom(); try { navigator.vibrate?.([60, 40, 260]); } catch { /* 없어도 됨 */ }
  showBoom();
}
function showBoom() {
  const L = R.loser(r), end = round + 1 >= total;
  show('boom', '', '', [[end ? '결과 보기' : '다음 판', () => { round++; end ? finish() : nextRound(); }]]);
  stage.innerHTML = `<div class="boom"><div class="big" data-ink="#C9362C">꽝</div><div class="who"><div class="out">${artSock(r.at[L], 'bad')}</div></div><h1 data-ink="#231A18">${esc(names[L])}</h1><p data-ink="#231A18">${esc(R.story(r, names))}</p>${tally()}</div>`;
  paint(stage); stage.querySelector('.boom').classList.add('go'); // 칠한 다음에 움직여야 글자 자리가 맞다
}

const count = k => k ? (k > 5 ? coal + '×' + k : coal.repeat(k)) : '없음';

/* 끝 */
function finish() {
  round = total - 1; save('end');
  const max = Math.max(...score), worst = names.filter((_, i) => score[i] === max);
  const fm = Math.max(...fooled), liar = names.filter((_, i) => fooled[i] === fm);
  const list = names.map((x, i) => ({ x, i })).sort((a, b) => score[b.i] - score[a.i]);
  const title = worst.length === names.length ? '다 같이 꽝' : `오늘의 꽝 ${worst.length < 3 ? worst.join(', ') : worst.length + '명'}`;
  show('end', title, fm && liar.length === 1 ? `제일 잘 숨긴 산타는 ${liar[0]}` : '', [['한 번 더', start], ['사람 바꾸기', () => { forget(); home(); }, 'two']]);
  stage.innerHTML = rows(list.map(({ x, i }) => `<li class="${score[i] === max ? 'last' : ''}"><span class="sk">${artSock(i)}</span><i>${esc(x)}</i><b>${count(score[i])}</b></li>`).join(''));
  paint(stage);
  $('#round').textContent = '';
}

let quitT = 0;
$('#quit').onclick = () => { // 실수로 눌러도 안 끝나게 두 번
  const q = $('#quit');
  if (quitT) { clearTimeout(quitT); quitT = 0; q.textContent = '그만'; forget(); return home(); }
  q.textContent = '한 번 더 누르면 끝'; quitT = setTimeout(() => { quitT = 0; q.textContent = '그만'; }, 2200);
};

/* 하던 판이 있으면 */
const rows = list => `<ul class="end">${list}</ul>`;
function offer(g) {
  show('resume', '하던 판이 있어', `${g.total}판 중 ${g.round + 1}판째`, [['이어 하기', () => {
    ({ names, score, fooled, round, total, firstSanta, goods, r, saw } = g); store.set('names', names); awake();
    if (g.phase === 'pass') askSanta(); else if (g.phase === 'boom') showBoom(); else if (saw) peeked(); else table('하던 데부터 이어서');
  }], ['새로 하기', home, 'two']]);
  stage.innerHTML = rows(g.names.map((x, i) => `<li><span class="sk">${artSock(i)}</span><i>${esc(x)}</i><b>${count(g.score[i])}</b></li>`).join(''));
  paint(stage);
}
load().then(() => {
  const g = saved();
  if (!g) return home();
  if (g.phase !== 'end') return offer(g);
  ({ names, score, fooled, round, total, firstSanta, goods, r } = g); finish();
});
