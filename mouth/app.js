import { speak, at, measure, restOf, toMouth, judge, fromFriend } from './mouth.js?v=4';
import { water, fish } from './fish.js?v=4';

const WORDS = ['메리 크리스마스', '떡국 먹자', '배고파 죽겠어', '빨리 와', '나 먼저 간다', '여보세요', '오이 우유 아우', '뽀뽀해 줘', '이거 얼마예요',
  '산타 할아버지', '엄마 나 왔어', '용돈 주세요', '아이 추워', '방학이다', '우리 오빠 바보', '마요네즈', '아 배불러', '오리 꽥꽥', '코 고는 소리', '너 뭐 하냐',
  '와이파이 비번', '이불 밖은 위험해', '우유 한 모금', '급식 뭐야', '비밀이야', '고구마 피자', '미안 까먹었어', '아 귀찮아', '무서워 죽겠네', '파이팅'];
const ROUNDS = 4, HIDE_FROM = 2; // 셋째 판부터 붕어가 입을 가린다
const SHUT = { o: 0, w: 0 };
const $ = id => document.getElementById(id);
const panel = $('panel'), cam = $('cam'), cT = $('them'), cM = $('me');
const kakao = /KAKAOTALK/i.test(navigator.userAgent), inApp = kakao || /Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
const now = () => performance.now() / 1000;
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장이 막힌 곳 */ } } };

/** 지금 상태. them/me 는 두 칸에 무엇을 그릴지 */
export const S = { them: { kind: 'home' }, me: { kind: 'live' }, play: null, loop: null, rec: null, rest: null, restList: null, face: null, target: null };

/* ---------- 소리 ---------- */
let audio, loud = store.get('mouth:sound') !== 'off';
function beep(f, len = .09, when = 0) {
  if (!loud) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + when;
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
  } catch { /* 소리 없이도 된다 */ }
}
function showSound() { $('sound').textContent = loud ? '소리 켬' : '소리 끔'; $('sound').setAttribute('aria-pressed', loud); }
$('sound').onclick = () => { loud = !loud; store.set('mouth:sound', loud ? 'on' : 'off'); showSound(); beep(660); };
showSound();

/* ---------- 흐름: 그만을 누르면 진행 중이던 기다림이 모두 끊긴다 ---------- */
const STOP = Symbol('stop');
let run = 0, cancel = () => {}, stopped = new Promise(() => {});
const newRun = () => { run++; cancel(); stopped = new Promise((_, no) => { cancel = () => no(STOP); }); stopped.catch(() => {}); };
const wait = ms => Promise.race([stopped, new Promise(r => setTimeout(r, ms))]);
const tap = (...ids) => Promise.race([stopped, new Promise(r => ids.forEach(id => { $(id).onclick = () => r(id); }))]);
async function until(ok) { while (!ok()) await wait(60); }
const screen = (name, layout, where, html) => { document.body.dataset.at = name; document.body.className = layout; $('where').textContent = where; panel.innerHTML = html; };
async function game(fn) {
  newRun(); sessionStart();
  try { await fn(); } catch (e) { if (e === STOP) return; console.error(e); fail(e); }
}
$('quit').onclick = () => { newRun(); home(); };

/* ---------- 카메라와 얼굴 찾기 (모두 이 기기 안에서만) ---------- */
let stream, brain, brainJob, slowBrain, misses = 0;
const FILES = [['vendor/vision_wasm_internal.wasm', 14936533], ['vendor/face_landmarker.json', 5011705]];
let loaded = 0;
async function pull([url, size]) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('load ' + url);
  const reader = res.body.getReader(), out = new Uint8Array(size); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; out.set(value, n); n += value.length; loaded += value.length; }
  if (n !== size) throw new Error('size ' + url);
  return out;
}
export function loadBrain() {
  return brainJob ??= (async () => {
    loaded = 0;
    const [{ FaceLandmarker }, wasm, json] = await Promise.all([import('./vendor/vision_bundle.mjs'), ...FILES.map(pull)]);
    // 모델 파일(.task)은 아티팩트가 받아 주지 않는 형식이라 글자(base64)로 바꿔 담아 둔 것을 되돌린다
    const raw = atob(JSON.parse(new TextDecoder().decode(json)).base64), model = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) model[i] = raw.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    const file = new URL(FILES[0][0], location.href).href;
    const make = (delegate, wasmBinaryPath) => FaceLandmarker.createFromOptions({ wasmLoaderPath: new URL('vendor/vision_wasm_internal.js', location.href).href, wasmBinaryPath },
      { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1 });
    try { brain = await make('GPU', url); } catch { brain = await make('CPU', file); }
    slowBrain = () => make('CPU', file);
  })().catch(e => { brainJob = null; throw e; });
}
class NoCam extends Error {}
async function openCam() {
  if (stream?.active) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new NoCam('none');
  try { sessionStorage.setItem('mouth:asked', Date.now()); } catch { /* 없어도 된다 */ }
  const mine = run; let got;
  try { got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } }); }
  catch (e) { throw new NoCam(e.name); }
  try { sessionStorage.removeItem('mouth:asked'); } catch { /* 없어도 된다 */ }
  if (mine !== run) return got.getTracks().forEach(t => t.stop()); // 묻는 사이에 그만뒀다
  stream = got; cam.srcObject = stream; await cam.play();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && stream) cam.play().catch(() => {}); });
function closeCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; cam.srcObject = null; S.face = null; }
const sessionStart = () => { S.play = S.loop = S.rec = S.restList = null; S.me = { kind: 'live' }; $('count').textContent = ''; };

async function getReady(where) {
  screen('load', '', where, `<h2>카메라 켜는 중</h2><div class="bar"><i id="bar"></i></div><p>얼굴은 이 폰 안에서만 읽어. 어디로도 안 보내</p>`);
  S.them = { kind: 'fish', mouth: () => SHUT };
  const job = loadBrain(); job.catch(() => {});
  await Promise.race([stopped, openCam()]);
  if (!brain) {
    panel.querySelector('h2').textContent = '입 읽는 법 배우는 중';
    const total = FILES.reduce((s, f) => s + f[1], 0), tick = setInterval(() => { const b = $('bar'); if (b) b.style.width = 100 * loaded / total + '%'; }, 100);
    try { await Promise.race([stopped, job]); } finally { clearInterval(tick); }
  }
}
function fail(e) {
  closeCam(); sessionStart();
  S.them = { kind: 'fish', mouth: () => SHUT };
  const cams = e instanceof NoCam;
  const why = !cams && brain ? '게임이 꼬였어. 처음부터 다시 해 줘' : !cams ? '얼굴 읽는 파일을 못 받았어. 인터넷을 확인하고 다시 해 줘'
    : e.message === 'NotFoundError' ? '이 기기에서 카메라를 못 찾았어'
      : e.message === 'NotReadableError' ? '다른 앱이 카메라를 쓰고 있어. 그 앱을 끄고 다시 해 줘'
        : window.claude ? '카메라가 막혀 있어. 클로드 앱 안에서는 안 열리니까, 크롬이나 삼성 인터넷으로 이 페이지를 열고 카메라를 허락해 줘'
          : inApp ? '카톡이나 인스타 안에서 열면 카메라가 막힐 수 있어. 크롬, 삼성 인터넷, 사파리로 열어 줘'
            : '카메라가 막혀 있어. 주소창 옆 단추를 눌러 카메라를 허용으로 바꾸고 다시 해 줘';
  screen('fail', 'solo', '', `<h2>${cams ? '카메라가 안 열려' : brain ? '잠깐 멈췄어' : '준비를 못 끝냈어'}</h2><p class="err">${why}</p>${cams && kakao ? `<a class="go" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">바깥 브라우저로 열기</a>` : ''}<button class="${cams && kakao ? 'alt' : 'go'}" id="back">처음으로</button>`);
  $('back').onclick = home;
}

const mean = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
let lastFrame = -1, lastShot = 0;
function scan(t) {
  if (!brain || !stream || cam.readyState < 2 || cam.currentTime === lastFrame) return;
  lastFrame = cam.currentTime;
  const W = cam.videoWidth, H = cam.videoHeight;
  let p; try { p = brain.detectForVideo(cam, performance.now()).faceLandmarks[0]; misses = 0; } catch {
    if (++misses === 15 && slowBrain) { brain = null; slowBrain().then(b => { brain = b; }, console.error); slowBrain = null; } // 그래픽 가속이 안 되는 폰
    return;
  }
  if (!p) { if (S.face && t - S.face.t > .5) S.face = null; return; }
  const m = measure(p, W, H), eyes = mean(p[33], p[263]), lip = mean(p[13], p[14]);
  const eye = Math.hypot((p[33].x - p[263].x) * W, (p[33].y - p[263].y) * H);
  const f = { t, m, eye, x: p[1].x * W, y: (eyes.y * .45 + lip.y * .55) * H, lx: lip.x * W, ly: lip.y * H };
  const o = S.face, k = .35; // 화면이 덜덜거리지 않게 천천히 따라간다
  if (o) for (const n of ['eye', 'x', 'y', 'lx', 'ly']) f[n] = o[n] + (f[n] - o[n]) * k;
  S.face = f;
  S.restList?.push(m);
  if (S.rec) {
    const at = t - S.rec.t0;
    S.rec.got.push({ t: at, ...toMouth(m, S.rest) });
    if (t - lastShot > .075) { lastShot = t; S.rec.shots.push({ t: at, img: grab(S.rec.mouthOnly) }); }
  }
}
/** 얼굴(또는 입)이 크게 들어오게 자를 자리 */
function crop(aspect, mouthOnly) {
  const W = cam.videoWidth, H = cam.videoHeight, f = S.face;
  let h = f ? f.eye * (mouthOnly ? 1.55 : 3.5) : H, w = h * aspect;
  if (!mouthOnly && f && w < f.eye * 2.7) { w = f.eye * 2.7; h = w / aspect; }
  const k = Math.min(1, W / w, H / h); w *= k; h *= k;
  const cx = f ? (mouthOnly ? f.lx : f.x) : W / 2, cy = f ? (mouthOnly ? f.ly + f.eye * .08 : f.y) : H / 2;
  return [Math.min(W - w, Math.max(0, cx - w / 2)), Math.min(H - h, Math.max(0, cy - h / 2)), w, h];
}
function mirror(c, img, src, W, H) { c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(img, ...src, 0, 0, W, H); c.restore(); }
function grab(mouthOnly) {
  const c = document.createElement('canvas'); c.width = mouthOnly ? 400 : 288; c.height = mouthOnly ? 300 : 360;
  mirror(c.getContext('2d'), cam, crop(c.width / c.height, mouthOnly), c.width, c.height);
  return c;
}

/* ---------- 그리기 ---------- */
const boxes = new Map();
const watchSize = new ResizeObserver(list => { for (const e of list) boxes.set(e.target, e.contentRect); });
watchSize.observe(cT); watchSize.observe(cM);
function begin(cv) {
  const b = boxes.get(cv); if (!b || !b.width || !b.height) return null;
  const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(b.width * d), H = Math.round(b.height * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  return [cv.getContext('2d'), W, H];
}
function cover(c, img, W, H) { const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); }
const nearest = (shots, t) => shots.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a).img;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const demo = speak('안녕 나는 붕어야 따라 해 봐');

function frame() {
  const t = now(); scan(t);
  const L = S.loop, T = L ? (t - L.t0) % (L.dur + .5) : S.play ? t - S.play.t0 : 0;
  const a = begin(cT);
  if (a) {
    const [c, W, H] = a, v = S.them, w = calm ? 0 : t;
    if (v.kind === 'clip') { c.fillStyle = '#00478f'; c.fillRect(0, 0, W, H); cover(c, nearest(v.shots, Math.max(0, T) + v.t0), W, H); }
    else {
      water(c, W, H, w);
      if (v.kind === 'sheet') { const k = Math.min(W * .94 / v.img.width, H * .96 / v.img.height), iw = v.img.width * k, ih = v.img.height * k; c.drawImage(v.img, (W - iw) / 2, (H - ih) / 2, iw, ih); }
      else fish(c, W, H, w, v.kind === 'home' ? at(demo.keys, t % (demo.dur + 1)) : v.mouth(T), v);
    }
  }
  const b = begin(cM);
  if (b) {
    const [c, W, H] = b;
    c.fillStyle = '#00478f'; c.fillRect(0, 0, W, H);
    if (S.me.kind === 'shots') cover(c, nearest(S.me.shots, T + S.me.lag), W, H);
    else if (S.me.kind === 'live' && stream && cam.readyState >= 2) mirror(c, cam, crop(W / H), W, H);
  }
  const marks = panel.querySelectorAll('[data-s]');
  marks.forEach((el, i) => {
    const s = +el.dataset.s, next = marks[i + 1] ? +marks[i + 1].dataset.s : s + .5;
    el.classList.toggle(L ? 'now' : 'on', !!(L || S.play) && T >= s - .24 && (!L || T < next - .24));
  });
  const bar = $('time'); if (bar && S.play) bar.style.width = Math.min(100, 100 * T / S.play.dur) + '%';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- 한 판의 조각들 ---------- */
const dots = q => q.clip ? '<div class="bar"><i id="time"></i></div>' : `<div class="dots">${q.syl.map(s => `<i data-s="${s.t}"${s.gap ? ' class="gap"' : ''}></i>`).join('')}</div>`;
const theirs = (q, extra) => q.clip ? { kind: 'clip', shots: q.clip, t0: q.t0 } : { kind: 'fish', mouth: t => at(q.keys, t), ...extra };

async function watch(q, where) {
  screen('watch', '', where, `<h2>잘 봐</h2>${dots(q)}<p>소리는 안 나. 입만 봐</p>`);
  S.them = theirs(q); S.me = { kind: 'live' };
  S.play = { t0: now() + .8, dur: q.dur };
  await wait((q.dur + 1.1) * 1000);
  S.play = null;
}
async function countdown() {
  const c = $('count');
  const from = now(), tip = panel.querySelector('p'), said = tip?.textContent;
  await until(() => { if (tip && now() - from > 1.5) tip.textContent = '얼굴이 다 보이게 폰을 들어 줘'; return S.face && now() - S.face.t < .3; });
  if (tip) tip.textContent = said;
  S.restList = [];
  for (const n of [3, 2, 1]) { c.textContent = n; beep(520); await wait(650); }
  S.rest = restOf(S.restList); S.restList = null;
  c.textContent = ''; beep(880, .2);
}
async function perform(seconds, mouthOnly) {
  S.rec = { t0: now(), got: [], shots: [], mouthOnly };
  await wait(seconds * 1000);
  const r = S.rec; S.rec = null; return r;
}
/** 따라 하기 한 번. 얼굴이 안 보였으면 다시 시킨다 */
async function copy(q, where, hide) {
  for (let again = false; ; again = true) {
    screen('copy', '', where, `<h2>${again ? '얼굴이 안 보였어. 다시' : '입 다물고 준비'}</h2><p>${hide ? '이번엔 붕어가 입을 가려. 외운 대로 해' : '얼굴을 가까이. 과하게 할수록 점수가 커'}</p>`);
    S.them = q.clip ? { ...theirs(q), kind: 'fish', mouth: () => SHUT } : theirs({ ...q, keys: [{ t: 0, ...SHUT }] }, { hide: hide ? 1 : 0 });
    await countdown();
    screen('copy', '', where, `<h2>따라 해!</h2>${dots(q)}`);
    S.them = theirs(q, { hide: hide ? 1 : 0 });
    S.play = { t0: now(), dur: q.dur };
    const r = await perform(q.dur + .8);
    S.play = null;
    if (r.got.length > q.dur * 4 && r.shots.length > 3) {
      const j = judge(q, r.got), face = funniest(r);
      return { ...j, points: Math.min(100, j.score + j.silly), shots: r.shots, face };
    }
    drop(r.shots);
  }
}
/** 다 쓴 컷을 바로 비운다. 아이폰은 캔버스를 너무 많이 들고 있으면 그리기를 멈춘다 */
function drop(shots, keep) { for (const s of shots) if (s.img !== keep) s.img.width = s.img.height = 0; }
function funniest({ got, shots }) {
  const odd = t => { const m = at(got, t); return m.o + Math.abs(m.w) * .8; };
  return shots.reduce((a, b) => odd(b.t) > odd(a.t) ? b : a).img;
}
function replay(q, r) {
  S.them = theirs(q, { happy: r.points >= 70 });
  S.me = { kind: 'shots', shots: r.shots, lag: r.lag };
  S.loop = { t0: now(), dur: q.dur };
  r.points >= 70 ? [660, 880, 1100].forEach((f, i) => beep(f, .12, i * .1)) : beep(220, .3);
}
const endReplay = () => { S.loop = null; S.me = { kind: 'live' }; };
const letters = (q, r) => `<div class="word">${q.syl.map((s, i) => `<span data-s="${s.t}"${s.gap ? ' class="gap"' : ''} style="--v:${r.syl[i].toFixed(2)}">${s.ch}</span>`).join('')}</div>`;
const shuffled = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- 혼자 하기 ---------- */
const title = p => p >= 90 ? '붕어가 친구 하재' : p >= 75 ? '물속에서도 통할 입' : p >= 55 ? '반은 알아들었어' : p >= 35 ? '붕어가 갸우뚱해' : '입이 아직 안 풀렸어';
async function solo() {
  await getReady('혼자 하기');
  const cuts = [];
  for (const [i, word] of shuffled(WORDS).slice(0, ROUNDS).entries()) {
    const where = `${i + 1} / ${ROUNDS}`, q = S.target = speak(word);
    await watch(q, where);
    const r = await copy(q, where, i >= HIDE_FROM);
    cuts.push({ word, points: r.points, face: r.face });
    screen('result', '', where, `<div class="score"><b>${r.points}점</b><small>입모양 ${r.score}${r.silly ? `, 망가짐 +${r.points - r.score}` : ''}</small></div>${letters(q, r)}<button class="go" id="next">${i + 1 < ROUNDS ? '다음' : '네 컷 보기'}</button>`);
    replay(q, r); await tap('next'); endReplay(); drop(r.shots, r.face);
  }
  closeCam();
  const total = Math.round(cuts.reduce((s, c) => s + c.points, 0) / cuts.length), old = +store.get('mouth:best') || 0;
  if (total > old) store.set('mouth:best', total);
  await ending(cuts, title(total), `<div class="score"><b>${total}점</b><small>${total > old ? (old ? `전 최고 ${old}점을 넘었어` : '첫 기록이야') : old ? `최고 ${old}점` : ''}</small></div>`, solo);
}

/* ---------- 친구가 문제 내기 ---------- */
const who = i => `${i + 1}번`;
async function party(n) {
  await getReady('친구랑 하기');
  const points = Array(n).fill(0), cuts = [], deck = shuffled(WORDS);
  for (let i = 0; i < n; i++) {
    const a = i, b = (i + 1) % n, where = `${who(a)} → ${who(b)}`;
    const { word, q } = await ask(a, where, deck);
    S.target = q;
    S.them = { kind: 'fish', mouth: () => SHUT };
    screen('pass', 'solo', where, `<h2>폰을 ${who(b)}한테 넘겨</h2><p>${who(b)}은 입모양만 보고 따라 해. 뭐라고 했는지도 맞혀 봐</p><button class="go" id="got">받았어</button>`);
    await tap('got');
    await watch(q, where);
    const r = await copy(q, where);
    screen('result', '', where, `<div class="score"><b>${r.points}점</b><small>입모양 ${r.score}${r.silly ? `, 망가짐 +${r.points - r.score}` : ''}</small></div><p>뭐라고 한 걸까? 크게 말해 봐</p><button class="go" id="open">정답 보기</button>`);
    replay(q, r); await tap('open');
    panel.innerHTML = `<h2>${esc(word)}</h2><div class="row"><button class="alt" id="no">못 맞혔어</button><button class="go" id="yes">맞혔어 +30</button></div>`;
    const hit = await tap('yes', 'no') === 'yes'; endReplay();
    S.them = { kind: 'fish', mouth: () => SHUT }; drop(r.shots, r.face); drop(q.clip);
    points[b] = r.points + (hit ? 30 : 0);
    cuts.push({ word, points: points[b], face: r.face, name: who(b) });
  }
  closeCam();
  const order = points.map((p, i) => [p, who(i)]).sort((x, y) => y[0] - x[0]);
  const top = order.filter(o => o[0] === order[0][0]).map(o => o[1]).join(', ');
  await ending(cuts, `${top} 승리`, `<div class="rank">${order.map(([p, w]) => `<span>${w} ${p}점</span>`).join('')}</div>`, () => party(n));
}
async function ask(a, where, deck) {
  const draw = () => deck.pop() ?? shuffled(WORDS)[0];
  let word = draw();
  for (let note = '남들은 화면 보지 마'; ;) {
    S.me = { kind: 'live' }; S.loop = null;
    screen('ask', 'mine', where, `<p>${who(a)}이 이 말을 입모양으로 내. ${note}</p><input id="say" maxlength="14" autocomplete="off" aria-label="문제로 낼 말" value="${esc(word)}"><div class="row"><button class="alt" id="other">다른 말</button><button class="go" id="shoot">찍기</button></div>`);
    if (await tap('other', 'shoot') === 'other') { word = draw(); continue; }
    word = $('say').value.trim() || word;
    screen('ask', 'mine', where, `<h2>입 다물고 준비</h2><p>${esc(word)}</p>`);
    await countdown();
    const sec = 4.5;
    screen('ask', 'mine', where, `<h2>${esc(word)}</h2><div class="bar"><i id="time"></i></div><p>소리 내지 말고 크게 뻥긋해</p>`);
    S.play = { t0: now(), dur: sec };
    const r = await perform(sec, true); S.play = null;
    const q = fromFriend(r.got);
    if (!q || r.shots.length < 4) { drop(r.shots); note = '입이 거의 안 움직였어. 더 크게'; continue; }
    q.clip = r.shots;
    S.them = { kind: 'clip', shots: q.clip, t0: q.t0 }; S.loop = { t0: now(), dur: q.dur };
    screen('ask', 'solo', where, `<h2>이렇게 나가</h2><div class="row"><button class="alt" id="redo">다시 찍기</button><button class="go" id="use">이걸로 내기</button></div>`);
    const pick = await tap('redo', 'use'); S.loop = null;
    if (pick === 'use') return { word, q };
    S.them = { kind: 'fish', mouth: () => SHUT }; drop(q.clip);
    note = '이번엔 더 크게';
  }
}

/* ---------- 마지막 네 컷 ---------- */
function sheet(cuts, head) {
  const cw = 480, ch = 520, g = 24, cols = cuts.length === 3 ? 3 : 2, rows = Math.ceil(cuts.length / cols);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = g + cols * (cw + g); c.height = 130 + rows * (ch + 84) + 20;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.textAlign = 'center'; x.fillStyle = '#0066cc'; x.font = '64px Jua, sans-serif'; x.fillText(head, c.width / 2, 92, c.width - 48);
  cuts.forEach((k, i) => {
    const X = g + (i % cols) * (cw + g), Y = 130 + Math.floor(i / cols) * (ch + 84);
    x.save(); x.beginPath(); x.roundRect(X, Y, cw, ch, 28); x.clip(); x.translate(X, Y); cover(x, k.face, cw, ch); x.restore();
    x.fillStyle = '#10243a'; x.font = '38px Jua, sans-serif'; x.fillText(`${k.name ? k.name + ' ' : ''}${k.word} ${k.points}점`, X + cw / 2, Y + ch + 52, cw);
  });
  return c;
}
async function ending(cuts, head, score, again) {
  try { await document.fonts.load('64px Jua', head + cuts.map(c => c.word).join('') + '0123456789점번'); } catch { /* 기본 글꼴로 */ }
  const img = sheet(cuts, head);
  S.them = { kind: 'sheet', img };
  screen('end', 'solo', '제일 망가진 순간', `${score}<div class="row"><button class="alt" id="save">사진 저장</button><button class="go" id="more">한 판 더</button></div><button class="alt" id="first">처음으로</button><p id="note" hidden></p>`);
  const blob = await new Promise(r => img.toBlob(r, 'image/jpeg', .9));
  $('save').onclick = () => save(blob);
  const pick = await tap('more', 'first');
  pick === 'more' ? game(again) : home();
}
async function save(blob) {
  const say = s => { const n = $('note'); if (n) { n.hidden = false; n.textContent = s; } };
  const name = '입모양 네 컷.jpg';
  try {
    if (window.claude?.use) {
      const d = await window.claude.use('downloads');
      if (!d) return say('여기선 저장이 안 돼. 화면을 캡처해 줘');
      await d.save({ filename: name, data: blob });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    say('저장했어');
  } catch (e) { if (e?.code !== 'declined') say('저장이 안 됐어. 화면을 캡처해 줘'); }
}

/* ---------- 첫 화면 ---------- */
let people = 2;
function home() {
  closeCam(); sessionStart(); S.them = { kind: 'home' };
  let asked = 0; try { asked = +sessionStorage.getItem('mouth:asked') || 0; sessionStorage.removeItem('mouth:asked'); } catch { /* 없어도 된다 */ }
  const best = store.get('mouth:best');
  screen('home', 'solo', '', `<h1>입모양 따라 하기</h1><p>${Date.now() - asked < 60000 ? '카메라를 허락했으면 한 번 더 눌러 줘' : '소리 없이 뻥긋하는 말, 똑같이 해 봐'}</p>
    <div class="row"><button class="go" id="one">혼자 하기</button><button class="go" id="many">친구랑 하기</button></div><p>${best ? `최고 ${+best}점. ` : ''}얼굴은 이 폰 안에서만 읽어</p>`);
  $('one').onclick = () => game(solo);
  $('many').onclick = crowd;
}
function crowd() {
  screen('crowd', 'solo', '친구랑 하기', `<h2>몇 명이야?</h2><div class="count"><button class="alt" id="less" aria-label="한 명 빼기">−</button><b id="n">${people}명</b><button class="alt" id="plus" aria-label="한 명 더하기">+</button></div><p>한 명이 찍고, 다음 사람이 따라 하며 맞혀</p><button class="go" id="start">시작</button>`);
  const set = d => { people = Math.min(6, Math.max(2, people + d)); $('n').textContent = people + '명'; };
  $('less').onclick = () => set(-1); $('plus').onclick = () => set(1);
  $('start').onclick = () => game(() => party(people));
}
home();
