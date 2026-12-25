{
'use strict'
const $ = id => document.getElementById(id)
const rnd = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const calmMotion = matchMedia('(prefers-reduced-motion:reduce)').matches
const store = {
  get (k, d) { try { return JSON.parse(localStorage.getItem('cola:' + k)) ?? d } catch { return d } },
  set (k, v) { try { localStorage.setItem('cola:' + k, JSON.stringify(v)) } catch {} }
}

/* ───────── 규칙 숫자 ───────── */
const RULE = {
  quota: 6,          // 한 차례에 꼭 흔들어야 하는 번수
  extraMax: 12,      // 다음 사람한테 얹을 수 있는 최대
  axisG: 8,          // 이만큼(m/s²) 넘게 방향이 뒤집혀야 흔든 것으로 친다
  gap: 80,           // 뒤집힘 사이 최소 시간(ms). 5Hz 넘게 떨리는 잡음을 막는다
  still: 450,        // 이만큼 멈춰 있어야 단추가 눌린다(ms)
  crazyMs: 10000,
  floorM: 3          // 아파트 한 층
}
// 압력 한계: 사람이 많을수록 멀리까지 퍼진다. 6번 살살 = 5 안팎, 있는 힘껏 = 18.
// 최소 19 라서 첫 사람이 꼭 해야 하는 6번만으로는 절대 안 터진다.
const newLimit = n => 19 + Math.random() * (n * 16 - 5)
// 뒤집힘 한 번의 압력. 세게 흔들수록 한 번에 많이 찬다.
const pressureOf = peak => clamp(peak / 16, 0.8, 3) / 2
// 10초 평균 세기(m/s²) → 솟는 높이(m)
const heightOf = avg => 3 * (avg / 10) ** 2

/* ───────── 소리 ───────── */
let ac, noise, muted = store.get('mute', false)
const sound = {
  wake () {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch { return }
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state !== 'running') ac.resume().catch(() => {})
  },
  hiss (dur, vol, f0, f1, type = 'bandpass') {
    if (!ac || muted) return
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime
    s.buffer = noise; s.loop = true; f.type = type
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random()); s.stop(t + dur)
  },
  tone (f0, f1, dur, vol, type = 'sine', wait = 0) {
    if (!ac || muted) return
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + wait
    o.type = type
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur)
  },
  slosh (k) { this.hiss(0.09, 0.25 + 0.4 * k, 500 + 900 * k, 300) },
  done () { this.tone(880, 880, 0.12, 0.35); this.tone(1320, 1320, 0.2, 0.35, 'sine', 0.1) },
  creak () { this.tone(130, 70, 0.35, 0.35, 'sawtooth'); this.tone(320, 190, 0.25, 0.2, 'square', 0.08) },
  tick () { this.tone(660, 660, 0.09, 0.35, 'square') },
  boom () { this.tone(150, 32, 0.7, 0.9); this.hiss(2.2, 0.9, 5000, 500, 'lowpass') },
  spray (dur) { this.tone(900, 200, 0.08, 0.5, 'square'); this.hiss(dur, 0.7, 6000, 1200, 'lowpass') }
}
const buzz = p => { try { navigator.vibrate?.(p) } catch {} }

/* ───────── 센서 ─────────
   feed() 하나로 모은다. 센서가 막힌 곳에서는 화면을 문지르는 속도를 같은 단위로 바꿔 넣는다. */
let input = null            // 'motion' | 'touch'
let blocked = ''            // 센서를 못 쓰는 까닭
let perms = null            // claude.ai 안에서만 있다
let onFlip = null, onEnergy = null
const det = { sign: [0, 0, 0], last: 0, peak: 0, moved: 0, half: 0 }
const look = { x: 0, y: 0 } // 캔이 그려질 때 밀리는 정도

function resetDetector () { det.sign = [0, 0, 0]; det.last = 0; det.peak = 0; det.half = 0 }
function feed (a, dt) {
  const now = performance.now(), mag = Math.hypot(a[0], a[1], a[2])
  if (mag > 4) det.moved = now
  look.x += (a[0] - look.x) * 0.5; look.y += (a[1] - look.y) * 0.5
  onEnergy?.(mag, Math.min(dt, 120))
  det.peak = Math.max(det.peak, mag)
  let flipped = false, first = false
  a.forEach((v, i) => {
    if (Math.abs(v) < RULE.axisG) return
    const s = Math.sign(v)
    if (det.sign[i] === -s) flipped = true
    else if (!det.sign[i]) first = true
    det.sign[i] = s
  })
  if (!flipped || now - det.last < RULE.gap) { if (first && !det.last) det.last = now; return }
  det.last = now
  const peak = det.peak
  det.peak = 0
  onFlip?.(peak, ++det.half % 2 === 0)   // 두 번 뒤집혀야 '한 번' 흔든 것
}

const grav = [0, 0, 0]
let lastEv = 0, gotEvent = null
function onMotion (e) {
  const now = performance.now(), dt = lastEv ? now - lastEv : 16
  let a = e.acceleration
  if (!a || a.x == null) {               // 중력을 못 빼 주는 폰은 느린 평균을 중력으로 본다
    const g = e.accelerationIncludingGravity
    if (!g || g.x == null) return
    const raw = [g.x, g.y, g.z]
    if (!lastEv) raw.forEach((v, i) => { grav[i] = v })
    const k = Math.min(1, dt / 800)
    a = raw.map((v, i) => { grav[i] += (v - grav[i]) * k; return v - grav[i] })
  } else a = [a.x, a.y || 0, a.z || 0]
  lastEv = now
  gotEvent?.()
  if (input === 'motion') feed(a, dt)
}

if (window.claude?.use) window.claude.use('permissions').then(p => { perms = p }, () => {})

let listening = false
async function arm () {
  if (input === 'motion') return
  blocked = ''
  try {
    if (perms) {
      const st = await perms.state('motion')
      if (st === 'unavailable') blocked = 'app'
      else if (st !== 'granted') {
        await perms.request(['motion'])   // 허용하면 페이지가 새로 열린다
        const s2 = await perms.state('motion')
        if (s2 !== 'granted') blocked = s2 === 'unavailable' ? 'app' : 'no'
      }
    }
    if (!blocked && typeof DeviceMotionEvent === 'undefined') blocked = 'none'
    if (!blocked && DeviceMotionEvent.requestPermission) {
      // 크롬은 'prompt' 를 돌려주기도 한다. 확실한 거절만 막힌 것으로 보고, 나머지는 실제로 값이 오는지로 가린다.
      if (await DeviceMotionEvent.requestPermission() === 'denied') blocked = 'no'
    }
  } catch { blocked = blocked || (window.claude ? 'app' : 'no') }
  if (!blocked) {
    if (!listening) { addEventListener('devicemotion', onMotion); listening = true }
    const ok = await new Promise(r => { gotEvent = () => r(true); setTimeout(r, 1000, false) })
    gotEvent = null
    if (ok) { input = 'motion'; return }
    blocked = window.claude ? 'app' : INAPP ? 'inapp' : 'none'
  }
  input = 'touch'
}
// 카톡·인스타 같은 앱 안 브라우저
const KAKAO = /KAKAOTALK/i.test(navigator.userAgent), INAPP = KAKAO || /Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps/i.test(navigator.userAgent)
const WHY = {
  app: '클로드 앱 안에서는 흔들림 센서가 막혀 있어. 크롬, 삼성 인터넷, 사파리에서 이 링크를 열면 진짜로 흔들 수 있어. 지금은 화면을 위아래로 문질러.',
  no: '움직임 허용이 꺼져 있어. 브라우저를 껐다 켜면 다시 물어봐. 지금은 화면을 위아래로 문질러.',
  inapp: '이 앱 안에서는 흔들림 센서가 막혀 있어. 크롬이나 사파리로 열면 진짜로 흔들 수 있어. 지금은 화면을 위아래로 문질러.',
  none: '이 기기엔 흔들림 센서가 없어. 화면을 위아래로 문질러.'
}

let ptr = null
addEventListener('pointerdown', e => { if (input === 'touch' && !e.target.closest('button')) ptr = { x: e.clientX, y: e.clientY, t: performance.now() } })
addEventListener('pointermove', e => {
  if (!ptr || input !== 'touch') return
  const now = performance.now(), dt = now - ptr.t
  if (dt < 8) return
  const k = 9 / dt                        // 1px/ms ≈ 9 m/s² 로 친다
  const v = [(e.clientX - ptr.x) * k, (e.clientY - ptr.y) * k, 0].map(n => clamp(n, -60, 60))
  ptr = { x: e.clientX, y: e.clientY, t: now }
  feed(v, dt)
})
for (const x of ['pointerup', 'pointercancel']) addEventListener(x, () => { ptr = null })
addEventListener('contextmenu', e => e.preventDefault())
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false })

/* ───────── 화면 ───────── */
const G = { mode: '', n: clamp(store.get('n', 4), 1, 8), p: 0, quota: RULE.quota, pops: [], scores: [] }
let screen = 'home', big = 0
const who = i => `${i + 1}번`

// 단추 바탕을 캔버스로 칠한다. 아래쪽 6px 는 두께.
function plates () {
  const r = Math.min(devicePixelRatio || 1, 3)
  document.querySelectorAll('.go,#people button').forEach(b => {
    let c = b.querySelector('.plate')
    if (!c) { c = document.createElement('canvas'); c.className = 'plate'; b.append(c) }
    const w = b.offsetWidth, h = b.offsetHeight, g = c.getContext('2d')
    if (!w) return
    c.width = w * r; c.height = h * r; g.scale(r, r)
    if (!b.classList.contains('go')) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1.5, 0, 7); return g.stroke() }
    g.fillStyle = '#6d0613'; g.beginPath(); g.roundRect(0, 6, w, h - 6, 16); g.fill()
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#d81428'); f.addColorStop(1, '#b90c1f')
    g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, w, h - 6, 16); g.fill()
  })
}
addEventListener('resize', plates)
document.fonts?.ready.then(plates)
function show (name, title, sub, html) {
  screen = name
  document.body.dataset.s = name
  $('title').textContent = title
  $('sub').textContent = sub
  $('big').textContent = ''
  $('rank').hidden = true
  $('bot').innerHTML = html
  $('quit').hidden = name === 'home'
  plates()
}
const press = (id, fn) => { $(id).onclick = e => { sound.wake(); fn(e) } }
// 흔드는 중에 손가락이 닿은 건 누른 걸로 치지 않는다
const isStill = () => performance.now() - det.moved > RULE.still

function home () {
  onFlip = onEnergy = null; fx.clear(); setBulge(0)
  show('home', '콜라 폭탄', '이 폰이 콜라 캔이야. 흔들면 압력이 찬다.', `
    <div id="people"><button id="less" aria-label="한 명 줄이기">−</button><output id="cnt"></output><button id="more" aria-label="한 명 늘리기">+</button></div>
    <div class="row">
      <button class="go" id="bomb"><b>폭탄 돌리기</b><span></span></button>
      <button class="go" id="crazy"><b>미친 듯이 10초</b><span>세게 흔들수록 높이 솟는다</span></button>
    </div>`)
  const draw = () => {
    $('cnt').textContent = `${G.n}명`
    $('less').disabled = G.n <= 1; $('more').disabled = G.n >= 8
    $('bomb').disabled = G.n < 2; $('bomb').style.opacity = G.n < 2 ? 0.55 : 1
    $('bomb').children[1].textContent = G.n < 2 ? '두 명부터 할 수 있어' : '흔들고 넘겨. 네 손에서 터지면 진다'
  }
  const step = d => { G.n = clamp(G.n + d, 1, 8); store.set('n', G.n); draw() }
  press('less', () => step(-1)); press('more', () => step(1)); draw()
  press('bomb', () => begin('bomb')); press('crazy', () => begin('crazy'))
}

async function begin (mode) {
  $('bomb').disabled = $('crazy').disabled = true
  await arm()
  if (input === 'motion') {
    try { await document.documentElement.requestFullscreen?.(); await window.screen.orientation?.lock?.('portrait') } catch {}
  }
  keepAwake()
  G.mode = mode
  // 처음으로 나갔다 오거나 새로고침해도, 같은 인원이 한 시간 안에 다시 하면 터뜨린 횟수를 잇는다
  const old = store.get('pops', null)
  G.pops = Array.isArray(old?.pops) && old.pops.length === G.n && Date.now() - old.at < 3600e3 ? old.pops : Array(G.n).fill(0)
  if (mode === 'bomb') newBomb(Math.floor(Math.random() * G.n)); else newCrazy()
}
let wake = null
async function keepAwake () { try { if (!wake || wake.released) wake = await navigator.wakeLock?.request('screen') } catch {} }

const note = () => input === 'touch' ? `<p id="note">${WHY[blocked] || WHY.none}${KAKAO ? ` <a href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">바깥 브라우저로 열기</a>` : ''}</p>` : ''
const GRIP = () => input === 'touch' ? '' : '폰 꽉 잡아. 날아가면 네 책임.'

/* ── 폭탄 돌리기 ── */
function newBomb (first) {
  Object.assign(G, { p: first, quota: RULE.quota, pressure: 0, limit: newLimit(G.n), shakes: 0, turns: 0, warn: [rnd(0.4, 0.75), rnd(0.72, 0.96)], stage: 0 })
  fx.clear(); setBulge(0); bombReady()
}
function bombReady () {
  onFlip = onEnergy = null
  const more = G.quota - RULE.quota
  show('ready', G.turns ? `${who(G.p)}한테 넘겨` : `${who(G.p)}부터`,
    more ? `앞사람이 ${more}번 더 얹었어. ${G.quota}번 흔들어야 넘길 수 있어.` : `${G.quota}번 흔들면 넘길 수 있어. 더 흔든 만큼 다음 사람한테 얹힌다.`,
    `${note()}<button class="go" id="start"><b>${who(G.p)}, 받았어</b><span>${GRIP()}</span></button>`)
  press('start', bombTurn)
}
function bombTurn () {
  resetDetector()
  let count = 0
  G.turns++
  show('shake', '흔들어', '살살 흔들면 압력이 덜 차.', '<button class="go" id="pass" hidden><b>넘기기</b><span></span></button>')
  const draw = () => {
    const left = G.quota - count
    $('big').textContent = left > 0 ? left : `+${-left}`
    if (left <= 0) {
      $('title').textContent = left ? '더 흔들 거야?' : '됐어, 넘겨도 돼'
      $('sub').textContent = -left >= RULE.extraMax ? '이제 더 안 얹혀. 압력만 찬다.' : left ? `다음 사람은 ${RULE.quota - left}번 흔들어야 해.` : '더 흔들면 다음 사람한테 얹혀.'
      $('pass').children[1].textContent = '폰을 멈춰야 눌려'
    }
  }
  $('big').textContent = G.quota
  press('pass', () => {
    if (!isStill()) return
    G.quota = RULE.quota + Math.min(RULE.extraMax, count - G.quota)
    G.p = (G.p + 1) % G.n
    bombReady()
  })
  const t0 = performance.now()
  onFlip = (peak, whole) => {
    if (performance.now() - t0 < 350) { det.half = 0; return }   // 단추 누르며 흔들린 것
    G.pressure += pressureOf(peak)
    pop(clamp(peak / 40, 0, 1)); sound.slosh(clamp(peak / 40, 0, 1))
    if (whole) {
      count++; G.shakes++
      if (count === G.quota) { sound.done(); buzz([40, 40, 40]) } else buzz(15)
      draw()
    }
    const r = G.pressure / G.limit
    if (r >= 1) return bombPop()
    if (G.stage < 2 && r > G.warn[G.stage]) { G.stage++; setBulge(G.stage / 2); sound.creak() }
  }
}
function bombPop () {
  onFlip = null
  G.pops[G.p]++
  store.set('pops', { pops: G.pops, at: Date.now() })
  const p = G.p, most = G.pops.map((c, i) => [c, i]).filter(x => x[0]).map(([c, i]) => `${who(i)}(${c}캔)`).join(', ')
  sound.boom(); buzz([400, 60, 200, 60, 500])
  show('boom', '', '', '')
  fx.flood()
  setTimeout(() => {
    if (screen !== 'boom') return
    show('boom', `${who(p)}이 터뜨렸다`, `다 합쳐 ${G.shakes}번 만에 터졌어. 지금까지 ${most}`,
      '<button class="go" id="again"><b>한 캔 더</b><span></span></button>')
    $('again').children[1].textContent = `${who(p)}부터 시작`
    $('again').onclick = () => { if (isStill()) { sound.wake(); newBomb(p) } }
  }, calmMotion ? 300 : 1300)
}

/* ── 미친 듯이 10초 ── */
const bestKey = () => 'best-' + input
function newCrazy () { G.p = 0; G.scores = []; crazyReady() }
function crazyReady () {
  onFlip = onEnergy = null; fx.clear(); setBulge(0)
  const best = store.get(bestKey(), 0)
  show('ready', G.n > 1 ? `${who(G.p)} 차례` : '미친 듯이 10초', best ? `이 폰 최고 기록은 ${meters(best)}.` : '있는 힘껏 흔들어. 봐주지 마.',
    `${note()}<button class="go" id="start"><b>시작</b><span>${GRIP() || '셋 세면 문질러'}</span></button>`)
  press('start', countdown)
}
function countdown () {
  show('count', '준비', GRIP(), '')
  let k = 3
  const step = () => {
    if (screen !== 'count') return
    if (!k) return crazyRun()
    $('big').textContent = k--; sound.tick(); buzz(30)
    setTimeout(step, 700)
  }
  step()
}
function crazyRun () {
  resetDetector()
  let sum = 0, shakes = 0, beep = 3
  const t0 = performance.now()
  show('shake', '흔들어!', '더 세게', '')
  sound.tone(1200, 1200, 0.25, 0.4, 'square'); buzz(120)
  onEnergy = (mag, dt) => { sum += mag * dt }
  onFlip = (peak, whole) => { pop(clamp(peak / 40, 0, 1)); sound.slosh(clamp(peak / 50, 0, 1)); if (whole) shakes++ }
  G.tick = now => {
    const left = RULE.crazyMs - (now - t0)
    if (left <= 0) {
      G.tick = onEnergy = onFlip = null
      const avg = sum / RULE.crazyMs
      return launch({ p: G.p, avg, shakes, h: heightOf(avg) })
    }
    const s = Math.ceil(left / 1000)
    if (+$('big').textContent !== s) $('big').textContent = s
    if (s <= beep) { beep--; sound.tick() }
    setBulge(clamp(heightOf(sum / RULE.crazyMs) / 25, 0, 1))
  }
}
const meters = h => h < 1 ? `${Math.round(h * 100)}cm` : `${h.toFixed(1)}m`
// 아파트(90m)보다 높이 쏜 사람이 넘을 것들. 높이는 실제 값(m).
const MARKS = [
  { h: 139, name: '대피라미드', won: '대피라미드를' },
  { h: 237, name: '남산타워', won: '남산타워를' },
  { h: 330, name: '에펠탑', won: '에펠탑을' },
  { h: 555, name: '롯데월드타워', won: '롯데월드타워를' }
]
function verdict (h) {
  if (h < 0.1) return '안 흔들었지? 새 캔 그대로야.'
  if (h < 0.6) return '컵에 따르다 만 수준.'
  if (h < 1.7) return '네 키도 못 넘었어.'
  if (h < 3) return '천장에 얼룩만 남겼어.'
  const f = Math.floor(h / RULE.floorM) + 1
  if (f > 30) {
    const i = MARKS.findLastIndex(m => h >= m.h), next = MARKS[i + 1]
    return `${i < 0 ? '아파트 30층 옥상을' : MARKS[i].won} 넘겼어. ` + (next ? `${next.name}까지 ${Math.ceil(next.h - h)}m 남았어.` : '폰은 멀쩡해?')
  }
  return `아파트 ${f}층 창문까지 닿았어.`
}
function launch (r) {
  G.scores.push(r)
  const best = store.get(bestKey(), 0), record = r.h > best
  if (record) store.set(bestKey(), +r.h.toFixed(2))
  show('launch', '멈춰!', '딴다', '')
  buzz([200, 80, 400]); sound.tone(500, 500, 0.4, 0.4, 'square')
  const dur = calmMotion ? 200 : clamp(900 + r.h * 45, 900, 3200)
  setTimeout(() => {
    if (screen !== 'launch') return
    sound.spray(dur / 1000 + 0.6)
    fx.fountain(r.h, dur, m => { if (screen === 'launch') $('title').textContent = meters(m) }, () => {
      if (screen !== 'launch') return
      const last = G.p + 1 >= G.n
      $('title').textContent = meters(r.h)
      $('sub').textContent = verdict(r.h) + (record && best ? ' 이 폰 신기록.' : '')
      $('bot').innerHTML = `<button class="go" id="next"><b></b><span></span></button>`
      $('next').firstElementChild.textContent = G.n === 1 ? '한 번 더' : last ? '순위 보기' : `${who(G.p + 1)}한테 넘겨`
      $('next').lastElementChild.textContent = `${r.shakes}번 흔듦, 평균 세기 ${r.avg.toFixed(1)}`
      plates()
      $('next').onclick = () => {
        if (!isStill()) return
        sound.wake()
        if (G.n === 1) return newCrazy()
        if (last) return ranking()
        G.p++; crazyReady()
      }
    })
  }, calmMotion ? 200 : 900)
}
function ranking () {
  fx.clear()
  const list = [...G.scores].sort((a, b) => b.h - a.h), top = list[0].h || 1
  show('rank', `${who(list[0].p)}이 제일 셌다`, `꼴찌는 ${who(list[list.length - 1].p)}. ${verdict(list[list.length - 1].h)}`, '<button class="go" id="again"><b>다시 한 바퀴</b></button>')
  $('rank').hidden = false
  $('rank').innerHTML = list.map(r => `<li><span>${who(r.p)}</span><canvas style="width:${Math.max(6, r.h / top * 100)}%"></canvas><b>${meters(r.h)}</b></li>`).join('')
  document.querySelectorAll('#rank canvas').forEach(c => {
    const w = c.width = c.offsetWidth * 2, x = c.getContext('2d')
    c.height = 68
    x.fillStyle = '#fff4e2'; x.beginPath(); x.roundRect(0, 0, w, 68, [0, 34, 34, 0]); x.fill()
    x.fillStyle = '#3b1609'; x.beginPath(); x.roundRect(0, 0, w - 14, 68, [0, 30, 30, 0]); x.fill()
  })
  press('again', newCrazy)
}

$('quit').onclick = () => { if (screen === 'shake' && !isStill()) return; G.tick = null; home() }
const drawMute = () => { $('mute').setAttribute('aria-pressed', muted); $('mute').setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기'); $('wave').style.display = muted ? 'none' : ''; $('slash').style.display = muted ? 'inline' : 'none'; $('slash').removeAttribute('hidden') }
$('mute').onclick = () => { muted = !muted; store.set('mute', muted); drawMute(); sound.wake(); sound.done() }
drawMute()
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return
  keepAwake()
  if (G.mode === 'crazy' && (screen === 'shake' || screen === 'count')) { G.tick = null; crazyReady() }  // 딴 데 갔다 오면 그 차례는 다시
})

/* ───────── 캔 ───────── */
// 덜 부푼 것부터 다섯 장. tools/can.py 로 구운 그림이다.
const cans = [0, 1, 2, 3, 4].map(i => {
  if (!i) return $('can').firstElementChild
  const im = new Image(); im.src = `can${i}.webp`; im.alt = ''; $('can').append(im); return im
})
let stageShown = -1
function setBulge (b) {
  let i = Math.round(b * 4)
  while (i && !cans[i].naturalWidth) i--      // 아직 못 받은 그림은 건너뛴다
  if (i === stageShown) return
  if (i > stageShown) big = 1.2
  stageShown = i
  cans.forEach((c, k) => c.classList.toggle('on', k === i))
}
function pop (k) { big = Math.max(big, 0.4 + k) }

/* ───────── 캔버스: 터짐과 분수 ───────── */
const fx = (() => {
  const c = $('fx'), g = c.getContext('2d')
  let W = 0, H = 0, kind = '', t0 = 0, last = 0, drops = [], job = null
  const size = () => { const r = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; c.width = W * r; c.height = H * r; g.setTransform(r, 0, 0, r, 0, 0) }
  addEventListener('resize', size); size()
  const COLA = '#3b1609', FOAM = '#fff4e2'
  const drop = (x, y, vx, vy, r, col) => drops.push({ x, y, vx, vy, r, col })
  function drawDrops (dt, grav) {
    drops = drops.filter(d => d.y < H + 40)
    for (const d of drops) {
      d.vy += grav * dt; d.x += d.vx * dt; d.y += d.vy * dt
      g.fillStyle = d.col; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill()
    }
  }
  function surface (y, amp, t, col) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H); g.lineTo(0, y)
    for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, y + Math.sin(x / 46 + t * 3) * amp + Math.sin(x / 19 - t * 4) * amp * 0.4)
    g.lineTo(W, H); g.fill()
  }
  function flood (t, dt) {
    // 거품이 화면을 덮었다가 가라앉고 콜라가 남는다
    const up = clamp(t / 0.45, 0, 1), settle = clamp((t - 0.6) / 0.9, 0, 1)
    const top = H * (1 - 1.1 * up) + settle * H * 0.24
    const thick = H * (0.9 - 0.82 * settle)
    if (t < 1.1 && !calmMotion) for (let i = 0; i < 9; i++) drop(W / 2 + rnd(-20, 20), H * 0.42, rnd(-520, 520), rnd(-900, -120), rnd(3, 15), Math.random() < 0.55 ? FOAM : COLA)
    const amp = 10 * (1 - settle) + 3
    if (up > 0) { surface(top, amp, t, FOAM); surface(top + thick, amp, t + 1, COLA) }
    for (let i = 0; i < 16; i++) {                       // 올라오는 탄산
      const p = (t * (0.12 + i % 5 * 0.03) + i * 0.37) % 1, y0 = top + thick
      g.strokeStyle = 'rgba(255,244,226,.45)'; g.lineWidth = 1.5
      g.beginPath(); g.arc((i * 97) % W, H - (H - y0) * p, 2 + i % 4, 0, 7); g.stroke()
    }
    drawDrops(dt, 1900)
  }
  // 넘은 것 가운데 가장 높은 것 하나를 실제 비율로 그린다. x: 가운데, y: 땅, k: 1m 의 픽셀
  function landmark (m, x, y, k) {
    const poly = (col, pts) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * k, y - b * k)); g.fill() }
    const box = (col, a, b, w, h) => poly(col, [[a - w / 2, b], [a + w / 2, b], [a + w / 2, b + h], [a - w / 2, b + h]])
    if (m.h === 139) {
      poly('#d9c08a', [[-115, 0], [0, 139], [115, 0]]); poly('#b3965f', [[0, 139], [115, 0], [-22, 0]])
    } else if (m.h === 237) {                     // 가는 기둥, 전망대, 철탑
      poly('#c9d5e0', [[-9, 0], [9, 0], [6.5, 100], [-6.5, 100]]); poly('#93a7ba', [[2, 0], [9, 0], [6.5, 100], [2, 100]])
      poly('#eef3f7', [[-9, 98], [9, 98], [18, 108], [18, 128], [12, 135], [-12, 135], [-18, 128], [-18, 108]]); box('#5b88b3', 0, 112, 36, 5); box('#5b88b3', 0, 121, 36, 4)
      for (let i = 0; i < 6; i++) box(i % 2 ? '#fff' : '#d81428', 0, 135 + i * 17, 9 - i * 1.3, 17)
    } else if (m.h === 330) {
      const leg = [[-62, 0], [-38, 57], [-20, 115], [-9, 190], [-4, 276], [-1.2, 300], [-1, 330]]
      poly('#9a7650', [...leg, ...leg.map(([a, b]) => [-a, b]).reverse()])
      g.fillStyle = css('--bg'); g.beginPath(); g.ellipse(x, y, 37 * k, 42 * k, 0, Math.PI, 0); g.fill()
      poly(css('--bg'), [[-20, 64], [20, 64], [10, 108], [-10, 108]])
      box('#6f5233', 0, 55, 80, 6); box('#6f5233', 0, 113, 44, 5); box('#6f5233', 0, 273, 12, 5)
    } else {
      poly('#cfe0ee', [[-35, 0], [35, 0], [33, 200], [22, 420], [9, 555], [3, 520], [-3, 520], [-9, 555], [-22, 420], [-33, 200]])
      poly('#8eaac4', [[4, 0], [35, 0], [33, 200], [22, 420], [9, 555], [4, 520]])
      for (let i = 1; i < 12; i++) box('#6f93b5', 0, i * 40, 66 - Math.max(0, i - 5) * 4.6, 2.5)
    }
    g.fillStyle = '#fff'; g.font = '600 14px "IBM Plex Sans KR",sans-serif'; g.textAlign = 'center'; g.fillText(`${m.name} ${m.h}m`, x, y - m.h * k - 9)
  }
  function fountain (t, dt) {
    const p = clamp(t * 1000 / job.dur, 0, 1), m = job.h * (1 - (1 - p) ** 2.4)
    if (p < 1) job.step(m); else if (!job.over) { job.over = true; job.end() }
    // 솟는 만큼 멀어진다. 화면에 담기는 높이(m)는 늘 물줄기보다 조금 크다.
    const ground = H * 0.80, view = Math.max(3.4, m * 1.12), top = H * 0.24, px = (ground - top) / view, Y = v => ground - v * px
    const mark = MARKS.findLast(k => job.h >= k.h)
    if (mark) landmark(mark, W * 0.77, ground, px)
    const bx = W * (mark ? 0.46 : 0.62), bw = mark ? Math.max(W * 0.08, 24 * px) : Math.max(W * 0.3, Math.min(W * 0.46, 12 * px)), F = 3 * px
    // 아파트
    const roof = Y(90)
    g.fillStyle = '#d8e4ee'; g.fillRect(bx, Math.max(-10, roof), bw, ground - Math.max(-10, roof))
    g.fillStyle = '#b4c6d6'; g.fillRect(bx, Math.max(-10, roof), bw * 0.1, ground - Math.max(-10, roof))
    if (roof > 0) { g.fillStyle = '#8fa6ba'; g.fillRect(bx - 3, roof - 6, bw + 6, 7) }
    const cols = 3, wet = m
    for (let f = 0; f < 30; f++) {
      const y = Y(f * 3 + 2.3); if (y < -F) break
      for (let k = 0; k < cols; k++) {
        g.fillStyle = f * 3 + 1 < wet ? '#3b1609' : '#5b88b3'
        g.fillRect(bx + bw * (0.17 + k * 0.275), y, bw * 0.2, 1.4 * px)
      }
      const every = mark ? 30 : F > 26 ? 1 : F > 12 ? 2 : 5
      if ((f + 1) % every === 0) { g.fillStyle = '#fff'; g.font = '600 13px "IBM Plex Sans KR",sans-serif'; g.textAlign = 'right'; mark ? (g.textAlign = 'center', g.fillText('30층', bx + bw / 2, Y(90) - 12)) : g.fillText(`${f + 1}층`, bx - 7, Y(f * 3 + 1.2)) }
    }
    g.fillStyle = css('--deep'); g.fillRect(0, ground, W, H)
    // 사람(1.7m)
    const hx = W * 0.09, hh = 1.7 * px
    if (hh > 9) {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(hx, Y(1.55), hh * 0.1, 0, 7); g.fill()
      g.beginPath(); g.roundRect(hx - hh * 0.12, Y(1.36), hh * 0.24, hh * 0.44, hh * 0.08); g.fill()
      g.fillRect(hx - hh * 0.1, Y(0.7), hh * 0.08, 0.7 * px); g.fillRect(hx + hh * 0.02, Y(0.7), hh * 0.08, 0.7 * px)
    }
    // 물줄기
    const cx = W * 0.31, w = clamp(W * 0.055, 14, 34), yTop = Y(m), wob = calmMotion ? 0 : Math.sin(t * 30) * 2
    if (m > 0.02) {
      g.fillStyle = COLA; g.beginPath(); g.moveTo(cx - w * 0.3, ground - 44); g.quadraticCurveTo(cx - w * 0.35 + wob, (ground + yTop) / 2, cx - w * 0.75, yTop + w)
      g.lineTo(cx + w * 0.75, yTop + w); g.quadraticCurveTo(cx + w * 0.35 + wob, (ground + yTop) / 2, cx + w * 0.3, ground - 44); g.fill()
      g.fillStyle = FOAM
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + t * 2; g.beginPath(); g.arc(cx + Math.cos(a) * w * 0.7, yTop + w * 0.5 + Math.sin(a) * w * 0.35, w * (0.5 + 0.1 * Math.sin(t * 9 + i)), 0, 7); g.fill() }
      if (!calmMotion) { const k = p < 1 ? 3 : 1; for (let i = 0; i < k; i++) drop(cx, yTop + 6, rnd(-130, 130), rnd(-190, 20), rnd(2, 6), Math.random() < 0.5 ? FOAM : COLA) }
    }
    drawDrops(dt, 620)
    // 글자 자리는 비워 둔다
    g.fillStyle = css('--bg'); g.fillRect(0, 0, W, H * 0.19)
    // 발밑의 캔
    if (cans[0].naturalWidth) g.drawImage(cans[0], cx - 22, ground - 52, 44, 65)
  }
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
  let still = false                        // 가만히 있는 배경은 한 번만 칠한다
  function room () { g.fillStyle = css('--bg'); g.fillRect(0, 0, W, H); g.fillStyle = css('--deep'); g.fillRect(0, H * 0.62, W, H) }
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { still = false })
  addEventListener('resize', () => { still = false })
  const start = (k, j) => { size(); kind = k; job = j; drops = []; t0 = last = performance.now() }
  // 분수는 글자 뒤에, 거품도 글자 뒤에 깔린다
  c.style.zIndex = 0; $('app').style.zIndex = 1
  return {
    flood: () => start('flood'),
    fountain: (h, dur, step, end) => start('fountain', { h, dur, step, end }),
    clear () { kind = ''; drops = []; still = false },
    frame (now) {
      if (!kind) { if (!still) { still = true; room() } return }
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      g.fillStyle = css('--bg'); g.fillRect(0, 0, W, H)
      ;(kind === 'flood' ? flood : fountain)((now - t0) / 1000, dt)
    }
  }
})()

function loop () {
  const now = performance.now()
  G.tick?.(now)
  if (screen === 'shake') {
    const pass = $('pass')
    if (pass) {
      const hide = !($('big').textContent.startsWith('+') && isStill())
      if (pass.hidden !== hide) { pass.hidden = hide; plates() }
    }
  }
  look.x *= 0.86; look.y *= 0.86; big *= 0.86
  const k = calmMotion ? 0 : 1
  $('can').style.transform = `translate(${clamp(-look.x * 1.3, -46, 46) * k}px,${clamp(look.y * 1.3, -46, 46) * k}px) rotate(${clamp(look.x * 0.35, -14, 14) * k}deg) scale(${1 + big * 0.04 * k})`
  $('big').style.transform = `scale(${1 + big * 0.16 * k})`
  fx.frame(now)
  requestAnimationFrame(loop)
}
home()
loop()
}
