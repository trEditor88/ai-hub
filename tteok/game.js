// 떡국 한 살: 화면과 진행. 규칙은 rule.js, 그림은 art.js
(() => {
  'use strict';
  const T = window.TTEOK, A = window.ART, INK = window.INK, rng = Math.random;
  const $ = id => document.getElementById(id);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('tteok:' + k)) ?? d } catch { return d } },
    set(k, v) { try { localStorage.setItem('tteok:' + k, JSON.stringify(v)) } catch { /* 저장 못 해도 판은 돈다 */ } }
  };

  // ── 소리 ──
  let ac = null, muted = store.get('mute', false);
  const audio = () => { if (muted) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume() } catch { ac = null } return ac };
  function tone(f, t, d, type = 'sine', v = .16, to = f) { const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + d); o.connect(g).connect(c.destination); o.start(s); o.stop(s + d + .02) }
  let noiseBuf = null;
  function noise(t, d, f1, f2, v = .3, q = 3) { const c = audio(); if (!c) return; if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1 } const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), s = c.currentTime + t; n.buffer = noiseBuf; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f1, s); b.frequency.exponentialRampToValueAtTime(f2, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + d); n.connect(b).connect(g).connect(c.destination); n.start(s); n.stop(s + d) }
  const snd = {
    slurp: () => noise(0, .2, 500, 2600, .35, 5), clink: () => { tone(1900, 0, .12, 'sine', .07); tone(2850, 0, .08, 'sine', .04) },
    door: () => noise(0, .14, 700, 300, .3, 1.5), knock: () => { tone(150, 0, .09, 'sine', .5, 70); tone(150, .13, .09, 'sine', .5, 70) },
    nag: () => [0, .07, .14, .21, .28].forEach((t, i) => tone([330, 370, 340, 390, 300][i], t, .06, 'square', .05)),
    kind: () => [523, 659, 784].forEach((f, i) => tone(f, i * .07, .2, 'triangle', .14)),
    decade: () => { tone(220, 0, .9, 'sine', .3); tone(443, 0, .7, 'sine', .12); tone(660, 0, .5, 'sine', .06) },
    crash: () => { noise(0, .5, 3500, 500, .6, .7); [2100, 1500, 2700, 1200, 1800].forEach((f, i) => tone(f, .04 + i * .07, .16, 'triangle', .13)); tone(120, 0, .35, 'sine', .6, 45) },
    burp: () => tone(120, 0, .32, 'sawtooth', .13, 70), bow: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * .11, .3, 'triangle', .14))
  };
  const buzz = p => { if (!muted) try { navigator.vibrate && navigator.vibrate(p) } catch { /* 없는 폰 */ } };

  // ── 장면 ──
  const cv = $('cv'), cx = cv.getContext('2d');
  const S = { mode: 'home', hero: { age: 0, mood: 'idle', squash: 0, bow: 0 }, elder: null, guest: null, shadow: null, shadowIn: 0, door: 0, lift: 0, full: 1, bowls: 0, flip: 0, shake: 0, bits: [], tableOn: true };
  let VW = 360, VH = 300, K = 1, ox = 0, oy = 0, dpr = 1, spr = 1, night = false, wide = false, box = { left: 0, top: 0, width: 1, height: 1, bottom: 1 };
  const nightQ = matchMedia('(prefers-color-scheme: dark)');
  const stageEl = $('stage'), appEl = $('app');
  function fit() { // 캔버스는 화면 전체, 장면은 그 안의 #stage 자리
    const w = innerWidth, h = innerHeight; dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr), H = Math.round(h * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
    box = stageEl.getBoundingClientRect(); wide = box.top < 10; // 가로로 눕힌 폰: 장면이 오른쪽 반
    K = Math.min(box.width / VW, box.height / VH, 1.6) * dpr; ox = box.left * dpr + (box.width * dpr - VW * K) / 2; oy = box.bottom * dpr - VH * K;
    spr = Math.max(.5, Math.round(K * .75 * 4) / 4);
    if (night !== nightQ.matches) { night = nightQ.matches; INK.theme(night); ui.dirty(); dlg.dirty() }
  }
  const ui = INK.layer(appEl), dlg = INK.layer($('sheet')), dcv = $('dcv');
  new ResizeObserver(fit).observe(stageEl); nightQ.addEventListener('change', fit); addEventListener('resize', fit);

  const ease = t => 1 - (1 - t) ** 3, tweens = new Set();
  function tw(o, k, to, ms) {
    if (still) ms = Math.min(ms, 60);
    return new Promise(done => { const from = o[k], t0 = performance.now(); const f = now => { const t = Math.min(1, (now - t0) / ms); o[k] = from + (to - from) * ease(t); if (t >= 1) { tweens.delete(f); done() } }; tweens.add(f) });
  }
  function put(e, x, y, s, rot = 0, sy = 1, img) { // (x,y) = 발끝 가운데
    cx.save(); cx.translate(x, y); cx.rotate(rot); cx.scale(s, s * sy); cx.drawImage(img || e.c, -e.w / 2, -e.h, e.w, e.h); cx.restore();
  }
  const FLOOR = 214;
  const TOWERS = [[24, 246], [60, 262], [24, 288], [206, 262], [242, 256], [278, 262], [314, 256], [224, 290], [262, 292], [300, 290]];
  function rr(x, y, w, h, r) { cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h) }

  const snow = Array.from({ length: 16 }, (_, i) => ({ x: (i * 53) % 130, y: (i * 37) % 190, v: 12 + i % 5 * 4 }));
  function door(now) {
    const x = 208, y = 26, w = 140, h = FLOOR - y, L = A.C.L;
    cx.fillStyle = L; rr(x - 9, y - 9, w + 18, h + 9, 6); cx.fill();
    cx.save(); cx.beginPath(); cx.rect(x, y, w, h); cx.clip();
    cx.fillStyle = night ? '#0d1a33' : '#a9cdf2'; cx.fillRect(x, y, w, h); // 마당
    cx.fillStyle = '#fffdf6'; cx.fillRect(x, FLOOR - 16, w, 16);
    for (const s of snow) { cx.beginPath(); cx.arc(x + (s.x + Math.sin(now / 900 + s.v) * 6 + 140) % 140, y + (s.y + now / 1000 * s.v) % h, 2.6, 0, 7); cx.fill() }
    if (S.guest) put(A.guest(S.guest, spr), x + w / 2, FLOOR + 2, .72);
    // 창호지 두 짝
    const half = w / 2, slide = S.door * (half - 9);
    for (const side of [0, 1]) {
      const px = side ? x + half + slide : x - slide;
      cx.fillStyle = night ? '#ffe6ae' : '#fffdf6'; cx.fillRect(px, y, half, h);
    }
    if (S.shadow && S.door < .5) {
      const e = A.guest(S.shadow, spr), sh = A.shade(e, isNag(S.shadow) ? (night ? '#7d5a26' : '#6f86b3') : night ? '#c9a35c' : '#b9c6de'), nag = isNag(S.shadow);
      cx.save(); cx.globalAlpha = Math.max(0, S.shadowIn * (1 - S.door * 3));
      if (sh) put(e, x + half + (1 - S.shadowIn) * 40 + (nag ? Math.sin(now / 260) * 2.5 : 0), FLOOR + 2, nag ? .8 : .72, nag ? Math.sin(now / 260) * .03 : 0, 1, sh);
      cx.restore();
    }
    cx.strokeStyle = L; cx.lineWidth = 3;
    for (const side of [0, 1]) {
      const px = side ? x + half + slide : x - slide;
      cx.beginPath();
      for (let i = 1; i < 3; i++) { cx.moveTo(px + half * i / 3, y); cx.lineTo(px + half * i / 3, FLOOR - 40) }
      for (let j = 1; j < 5; j++) { cx.moveTo(px, y + (h - 40) * j / 4); cx.lineTo(px + half, y + (h - 40) * j / 4) }
      cx.stroke(); cx.lineWidth = 5; cx.strokeRect(px, y, half, h + 4); cx.lineWidth = 3;
    }
    cx.restore();
  }
  const isNag = k => k && k !== 'gran' && k !== 'mandu';
  function dishes() {
    const e = A.dish(spr);
    for (let i = 0; i < Math.min(S.bowls, 100); i++) { const [x, y] = TOWERS[Math.floor(i / 10)]; put(e, x + (i * 7 % 3 - 1) * 1.2, y - (i % 10) * 8, .52) }
  }
  function drawHero(h, x, y, s, now, seed = 0) {
    const e = A.hero(h.age, h.bow > .4 ? 'bow' : h.mood, spr), breathe = still ? 0 : Math.sin(now / 420 + seed) * .012;
    put(e, x, y - h.bow * s * 62, s, h.bow * 1.3, 1 + breathe - h.squash * .1);
  }
  // 첫 화면 가족사진: [나이, x, 발끝 y]
  const FAMILY = [[55, 72, 212], [70, 182, 206], [27, 290, 212], [14, 66, 278], [92, 184, 282], [3, 292, 278]], LINE = FAMILY.map(f => f[0]);
  function scene(now) {
    for (const f of [...tweens]) f(now);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = INK.pal.wall; cx.fillRect(0, 0, cv.width, cv.height);
    cx.save(); if (wide) { cx.beginPath(); cx.rect(box.left * dpr, 0, cv.width, cv.height); cx.clip() }
    const sx = S.shake && !still ? (Math.random() - .5) * S.shake : 0;
    cx.setTransform(K, 0, 0, K, ox + sx * K, oy + sx * K * .6);
    cx.fillStyle = INK.pal.floor; cx.fillRect(-2000, FLOOR, 4000, 1600);
    cx.fillStyle = A.C.L; cx.fillRect(-2000, FLOOR - 2, 4000, 4);
    if (S.mode === 'home') {
      FAMILY.forEach(([a, x, y], i) => { const t = still ? 0 : Math.max(0, Math.sin(now / 300 - i * 1.1)); drawHero({ age: a, mood: i === Math.floor(now / 1100) % 6 ? 'happy' : 'idle', squash: 0, bow: 0 }, x, y - t * 6, .6, now, i) });
    } else if (S.mode === 'bow') {
      put(A.cushion(spr), 286, 266, .56); drawHero(S.elder, 286, 252, .66, now, 2);
      put(A.cushion(spr), 104, 280, .66); drawHero(S.hero, 104 - S.hero.bow * 58, 266, .6, now);
    } else {
      door(now); dishes();
      const hx = 122;
      drawHero(S.hero, hx, 254, .74, now);
      if (S.tableOn) {
        cx.save(); cx.translate(hx, 292); cx.translate(S.flip * 60, -Math.sin(S.flip * Math.PI) * 130 + S.flip * 260); cx.rotate(S.flip * 3.6);
        put(A.table(spr), 0, 0, .66); cx.restore();
        if (!S.flip) {
          put(A.bowl(S.full, spr), hx + S.lift * 4, 248 - S.lift * 34, .54, -S.lift * .5);
        }
      }
    }
    if (S.bits.length) {
      const dt = Math.min(.04, (now - (scene.last || now)) / 1000);
      for (const b of S.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 620 * dt; b.r += b.vr * dt; if (b.k === 'dish') put(A.dish(spr), b.x, b.y, .52, b.r); else { cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = '#fffdf6'; cx.strokeStyle = A.C.L; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(0, 0, 9, 5.5, 0, 0, 7); cx.fill(); cx.stroke(); cx.restore() } }
      S.bits = S.bits.filter(b => b.y < 420);
    }
    scene.last = now; cx.restore();
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); ui.draw(cx, now);
    if ($('share').open) sheet(now);
  }
  function sheet(now) { // 보내기 창은 맨 위에 뜨는 층이라 캔버스가 따로 있다
    const r = $('share').getBoundingClientRect(), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr), x = dcv.getContext('2d');
    if (dcv.width !== W || dcv.height !== H) { dcv.width = W; dcv.height = H; dlg.dirty() }
    if (sheet.top !== r.top) { sheet.top = r.top; dlg.dirty() } // 자판이 올라오면 창이 움직인다
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height); x.fillStyle = INK.PAPER; INK.box(x, 0, 0, r.width, r.height, 22); x.fill();
    x.translate(-r.left, -r.top); dlg.draw(x, now);
  }
  const loop = now => { scene(now); requestAnimationFrame(loop) };
  // 처음 나올 그림은 미리 굽는다
  const warm = () => { for (const k of ['aunt', 'uncle', 'gran', 'mandu', 'kid1', 'kid2']) A.guest(k, spr); for (const a of LINE) for (const m of ['idle', 'eat', 'mad', 'happy', 'bow']) A.hero(a, m, spr); A.bowl(1, spr); A.bowl(0, spr) };

  // ── 상(기록) ──
  let base = store.get('me', null); if (!T.okId(base)) { base = T.newId(rng); store.set('me', base) }
  let me = base; // 이 상에서 내 번호. 다른 브라우저에서 먹던 내 자리를 찾으면 그 번호를 쓴다
  let myName = T.cleanName(store.get('name', ''));
  let table = null; // {tid, people}
  const saved = tid => { try { return T.decode(T.encode(tid, store.get('table:' + tid, null).people)) } catch { return null } };
  const seat = tid => { const a = store.get('as:' + tid, null); me = T.okId(a) ? a : base };
  function openTable() {
    const link = T.decode((location.hash.match(/^#s=([\w-]+)$/) || [])[1]);
    if (link) seat(link.tid);
    if (link) { const old = saved(link.tid); table = { tid: link.tid, people: old ? T.merge(old.people, link.people, me) : link.people }; store.set('table:' + table.tid, { people: table.people }) } // 먹기 전에는 내 상(last)을 바꾸지 않는다
    else { const tid = store.get('last', null); table = (tid && saved(tid)) || { tid: T.newId(rng), people: [] }; seat(table.tid) }
    sweep();
  }
  // 새 상: 지우지 않고 옆으로 치워 둔다. 누가 링크를 고쳐 100살을 넣어 보내도 여기서 빠져나온다
  const plain = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search) };
  function newTable() { store.set('prev', table.tid); store.set('last', null); plain(); G = null; openTable(); home() }
  function oldTable() { store.set('last', store.get('prev', null)); store.set('prev', null); plain(); G = null; openTable(); home() }
  // 이 상의 그 사람이 나다: 번호를 넘겨받고, 여기서 먹은 게 있으면 합친다
  const gone = () => { const a = store.get('gone:' + table.tid, []); return Array.isArray(a) ? a : [] }; // 합쳐서 없앤 내 옛 번호. 친구 링크에 남아 있어도 다시 안 앉힌다
  const sweep = () => { const a = gone(); table.people = table.people.filter(p => p.id === me || !a.includes(p.id)) };
  function claim(id) { store.set('gone:' + table.tid, [...gone().filter(x => x !== id), me].slice(-8)); table.people = T.unite(table.people, id, me); me = id; store.set('as:' + table.tid, id); const m = mine(); if (m && !myName) { myName = m.name; store.set('name', myName) } save() }
  const twin = () => myName && others().find(p => p.name === myName);
  const mine = () => table.people.find(p => p.id === me);
  const others = () => table.people.filter(p => p.id !== me);
  function record(age) {
    const disk = saved(table.tid); if (disk) table.people = T.merge(table.people, disk.people, me); sweep(); // 다른 탭에서 먹은 것
    const old = mine(), tries = Math.min(999, (old ? old.tries : 0) + 1);
    const p = { id: me, name: myName || '나', age: Math.max(age, old ? old.age : 0), tries, at: old && old.age >= age ? old.at : tries };
    table.people = T.trim([p, ...others()], me);
    save();
  }
  function save() { store.set('table:' + table.tid, { people: table.people }); store.set('last', table.tid) }
  function showRank(max) {
    const ol = $('rank'), list = T.rank(table.people); ol.textContent = '';
    if (!others().length) { ol.hidden = true; return }
    const i = list.findIndex(p => p.id === me); let show = list.slice(0, max), gap = false;
    if (i >= max) { show = [...list.slice(0, max - 1), list[i]]; gap = i > max - 1 }
    show.forEach((p, k) => {
      if (gap && k === show.length - 1) { const g = document.createElement('li'); g.className = 'gap'; g.textContent = '⋮'; ol.append(g) }
      const li = document.createElement('li'); if (p.id === me) li.className = 'me';
      const add = (t, s) => { const n = document.createElement(t); n.textContent = s; li.append(n) };
      add('span', String(list.indexOf(p) + 1)); add('span', p.id === me ? (myName || '나') : p.name); add('small', p.age ? p.at + '판 만에' : p.tries + '판'); add('b', p.age + '살'); ol.append(li);
    });
    ol.hidden = false;
  }

  // ── 화면 ──
  let G = null, busy = false, moved = false, shareLine = '';
  const btn = (text, fn, small) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sub'; b.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s) } b.onclick = fn; return b };
  function setMain(text, small, fn) { const b = $('main'); b.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s) } b.onclick = fn }
  const setMode = m => { document.body.dataset.s = m; $('wall').hidden = m !== 'play'; if (m === 'play') $('rank').hidden = true };
  const rankRows = () => innerHeight < 680 ? 3 : 5;

  function home() {
    setMode('home'); S.mode = 'home'; S.bits = [];
    $('title').textContent = '떡국 한 살'; $('hint').textContent = '';
    const top = others()[0], my = mine();
    const o = top && my ? T.older(my, top) : 1; // 음수면 내가 어른
    $('sub').textContent = !top ? '한 그릇에 한 살. 같은 잔소리를 두 번 들으면 상을 엎는다.' : o < 0 ? '아직 네가 제일 어른이야. 더 먹어 둘래?' : o === 0 ? `${top.name}, 너랑 동갑이야. 결판내자.` : `${top.name}, ${top.age}살. 이대로면 네가 세배해야 돼.`;
    showRank(rankRows());
    if (top) $('hint').textContent = '한 그릇에 한 살. 같은 잔소리를 두 번 들으면 상을 엎는다.';
    setMain('떡국 먹기', '', begin); const m = $('more'); m.textContent = ''; m.className = '';
    if (top && !my) { const t = twin(); m.append(btn(t ? `${t.name}, 나야` : '나 이미 있어', t ? () => { claim(t.id); home() } : pick)) }
    if (table.people.length) m.append(btn('새 상 차리기', newTable)); else if (saved(store.get('prev', ''))) m.append(btn('아까 상으로', oldTable));
    stageEl.setAttribute('aria-label', '세 살부터 아흔두 살까지 늙어 가는 떡국 떡 여섯이 줄 서 있다');
  }

  // 다른 브라우저에서 먹던 내 자리 찾기
  function pick() {
    $('sub').textContent = '카톡에서 먹다가 다른 데서 열면 딴사람이 돼. 너는 누구야?'; $('rank').hidden = true; $('hint').textContent = '';
    const m = $('more'); m.textContent = ''; m.className = 'many'; for (const p of others()) m.append(btn(p.name, () => { claim(p.id); home() }));
    setMain('나 여기 없어', '', home);
  }

  let naggerOf = null;
  function begin() {
    if (moved) { moved = false; openTable() }
    audio(); G = T.start(rng); busy = false; setMode('play');
    Object.assign(S, { mode: 'play', hero: { age: 0, mood: 'idle', squash: 0, bow: 0 }, elder: null, guest: null, shadow: null, shadowIn: 0, door: 0, lift: 0, full: 1, bowls: 0, flip: 0, shake: 0, bits: [], tableOn: true });
    $('say').hidden = true; wall(); arrive(); paint();
  }
  // 다음 손님 그림자가 문에 선다
  function arrive() {
    const n = G.next, young = G.age + 1 >= 60;
    naggerOf = n.kind === 'nag' ? A.NAGGERS[young ? 'young' : 'old'][n.word % 2] : null;
    S.shadow = n.kind === 'none' ? null : naggerOf || n.kind; S.shadowIn = 0;
    if (S.shadow) { tw(S, 'shadowIn', 1, 220); if (naggerOf) { snd.knock(); buzz(20) } }
  }
  const HAN = ['', '하나는', '둘은', '셋은', '넷은', '다섯은', '전부'];
  const TENS = ['', '열 살', '스무 살', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔', '백 살'];
  function wall(newWord, dupWord) {
    const ol = $('wall'), words = T.words(G), hot = T.danger(G) > 0; ol.textContent = '';
    for (let i = 0; i < T.RULE.SLOTS; i++) {
      const li = document.createElement('li'), w = G.wall[i];
      if (w != null) { li.textContent = words[w]; li.className = 'full' + (words[w].length > 10 ? ' long' : '') + (w === dupWord ? ' dup' : w === newWord ? ' new' : hot && dupWord == null ? ' hot' : '') }
      ol.append(li);
    }
  }
  function subline() {
    const top = others()[0], my = mine(), target = top && G.age <= top.age ? `${top.name} ${top.age}살` : my && my.age ? `내 최고 ${my.age}살` : '';
    $('sub').textContent = `떡국 ${G.bowls}그릇` + (target ? ` · ${target}` : '');
  }
  function paint() {
    $('title').textContent = G.age + '살';
    subline();
    if (G.over) return;
    const n = G.next, d = T.danger(G), add = n.kind === 'mandu' ? T.RULE.BIG : 1, who = A.NAMES[naggerOf];
    $('hint').textContent = n.kind === 'nag'
      ? (T.turnsDecade(G, 1) && G.wall.length ? `${who} 온다. 근데 먹으면 ${TENS[T.decade(G.age) + 1]}, 벽이 비워져.` : d ? `${who} 온다. 할 말 여섯 중 ${HAN[d]} 이미 들었어.` : `${who} 온다. 잔소리 하나 듣겠네.`)
      : n.kind === 'gran' ? (G.wall.length && T.turnsDecade(G, 1) ? `할머니다. 먹으면 ${TENS[T.decade(G.age) + 1]}, 벽도 비워져.` : G.wall.length ? '할머니다. 잔소리 하나 지워 주신다.' : '할머니다. 많이 먹으래.')
      : n.kind === 'mandu' ? '만두 넣은 떡국이다. 한 그릇에 세 살.' : G.bowls ? '문밖이 조용하다.' : '문밖이 조용하다. 먹자.';
    setMain('한 그릇 더', `+${add}살`, () => turn(false)); if (!G.bowls) $('main').firstChild.textContent = '한 그릇 먹기';
    const more = $('more'); more.textContent = ''; more.className = '';
    const q = btn('그만 먹기', quit); q.disabled = G.age < 1; more.append(q);
    if (n.kind === 'nag' && G.toilet) more.append(btn('화장실 찬스', () => turn(true), '잔소리 한 번 피하기'));
    stageEl.setAttribute('aria-label', `${G.age}살 떡국 떡. ${$('hint').textContent}`);
  }
  function say(t, bad) { const s = $('say'); s.textContent = t; s.className = bad ? 'bad' : ''; s._since = 0; s.hidden = !t }
  const bump = () => { $('title')._bump = performance.now() };

  async function turn(viaToilet) {
    if (busy || !G || G.over) return; busy = true;
    const g = G, who = naggerOf, ev = T.eat(g, rng, viaToilet); if (!ev) { busy = false; return }
    const line = ev.word >= 0 ? T.words(g, ev.age)[ev.word] : '';
    // 후루룩
    S.hero.mood = 'eat'; snd.slurp(); tw(S.hero, 'squash', 1, 90).then(() => tw(S.hero, 'squash', 0, 160));
    await tw(S, 'lift', 1, 110); S.full = 0; await wait(90);
    S.hero.age = ev.age; S.bowls = g.bowls; snd.clink(); buzz(10);
    $('title').textContent = ev.age + '살'; subline(); bump(); tw(S, 'lift', 0, 90);
    if (ev.cleared) { snd.decade(); $('wall').querySelectorAll('li').forEach(li => { li.className = ''; li.textContent = '' }) }
    if (ev.kind === 'none') {
      if (ev.cleared && !g.over) { say(`${TENS[T.decade(ev.age)]}! 잔소리도 새로 시작이다`); await wait(620) }
    } else if (ev.kind === 'toilet') {
      say('화장실 좀!'); tw(S, 'shadowIn', 0, 260); await wait(560);
    } else {
      S.guest = S.shadow; snd.door(); await tw(S, 'door', 1, 130); S.shadow = null;
      if (ev.kind === 'nag') {
        say(line, ev.dup); snd.nag();
        if (ev.dup) return bust(ev, line, who);
        S.hero.mood = 'mad'; await wait(480); wall(ev.word); await wait(170);
      } else if (ev.kind === 'gran') { say(ev.erased != null ? '애 밥 먹는데 놔둬라' : ev.cleared && !g.over ? `벌써 ${TENS[T.decade(ev.age)]}이네` : '아이고 잘 먹네'); snd.kind(); S.hero.mood = 'happy'; await wait(620); wall() }
      else { say('만두도 먹어!'); snd.kind(); S.hero.mood = 'happy'; await wait(520) }
      await tw(S, 'door', 0, 130); S.guest = null;
    }
    if (g !== G) return;
    S.hero.mood = 'idle'; S.full = 1; say('');
    if (g.over === 'goal') return finish('goal');
    arrive(); wall(ev.kind === 'nag' ? ev.word : null); paint();
    if (g.next.kind === 'nag') await wait(260); // 신나게 누르다 잔소리까지 눌러 버리지 않게
    busy = false;
  }

  async function bust(ev, line, who) {
    const g = G; wall(null, ev.word); S.hero.mood = 'mad'; $('hint').textContent = '또 그 소리!'; buzz([60, 60, 60]);
    S.shake = 3; await wait(780);
    S.shake = 12; snd.crash(); buzz(300);
    const n = Math.min(26, g.bowls); S.bits = [];
    for (let i = 0; i < n + 12; i++) S.bits.push({ k: i < n ? 'dish' : 'tteok', x: 60 + Math.random() * 120, y: 230 + Math.random() * 30, vx: (Math.random() - .4) * 340, vy: -180 - Math.random() * 330, r: Math.random() * 6, vr: (Math.random() - .5) * 14 });
    S.bowls = 0; tw(S, 'flip', 1, 900); tw(S, 'shake', 0, 700); await wait(1150);
    if (g === G) finish('bust', { line, who, age: ev.age });
  }
  function quit() {
    if (busy || !G || G.over || G.age < 1) return; busy = true;
    const r = T.stop(G); S.hero.mood = 'happy'; snd.burp(); say('잘 먹었습니다'); tw(S, 'shadowIn', 0, 300);
    const g = G; wait(850).then(() => { if (g === G) finish('stop', r) });
  }

  const GRADE = ['아직 유치원생이네', '세뱃돈 제일 많이 받을 나이', '세뱃돈 끊길 나이', '세뱃돈 나갈 나이', '상석이 슬슬 보이는 나이', '상석 바로 옆자리', '환갑잔치 할 나이', '절 받느라 바쁜 나이', '온 마을이 세배 오는 나이', '뉴스에 나올 나이'];
  const eun = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return (c >= 0 && c < 11172 ? c % 28 : /[013678lmnr]$/i.test(w)) ? '이' : '가' };
  async function finish(how, x) {
    const g = G, age = T.score(g), before = others()[0], was = mine() ? { ...mine() } : null, prev = was ? was.age : 0; record(age);
    setMode('end'); $('wall').hidden = true; say(''); $('say').hidden = true;
    const top = others()[0], best = mine().age;
    S.guest = null; S.door = 0; S.shadow = null; S.flip = 0; S.shake = 0; S.bits = []; S.hero.squash = 0; S.hero.bow = 0;
    if (how === 'bust') {
      $('title').textContent = '응애'; $('sub').textContent = `${x.age}살에 “${x.line}” 두 번 듣고 상을 엎었다. 다시 0살.`;
      shareLine = `나 떡국 ${g.bowls}그릇 먹고 ${x.age}살까지 갔다가 “${x.line}” 두 번 듣고 상 엎음`;
    } else {
      $('title').textContent = how === 'goal' ? '백 살!' : age + '살';
      $('sub').textContent = how === 'goal' ? `떡국 ${g.bowls}그릇. 동네 떡집이 문을 닫았다.` : `떡국 ${g.bowls}그릇. ${GRADE[T.decade(age)]}. ` + (x.wouldBust ? '한 그릇 더 먹었으면 상 엎었어.' : '한 그릇은 더 먹어도 됐는데.');
      shareLine = how === 'goal' ? `나 떡국 ${g.bowls}그릇 먹고 백 살 됨. 다들 세배하러 와라` : `나 떡국 ${g.bowls}그릇 먹고 ${age}살 됨. 세배하러 와라`;
    }
    const o = top ? T.older(mine(), top) : 0, tie = !!top && o === 0, lost = how !== 'bust' && !!top && o > 0, even = !!top && best === top.age; // 나이는 같아도 판 수로 갈린다
    if (tie && how !== 'bust') shareLine = `나 떡국 ${g.bowls}그릇 먹고 ${age}살. ${top.name}, 우리 동갑이다`;
    if (lost) shareLine = `나 떡국 ${g.bowls}그릇 먹고 ${age}살. ${top.name} ${top.age}살한테 세배해야 됨`;
    showRank(rankRows());
    S.hero.age = age; S.hero.mood = how === 'bust' ? 'mad' : 'happy'; S.bowls = how === 'bust' ? 0 : g.bowls; S.tableOn = how !== 'bust';
    let hint = '';
    if (top) {
      const iWin = o < 0, a = { age: best, mood: 'happy', squash: 0, bow: 0 }, b = { age: top.age, mood: 'happy', squash: 0, bow: 0 };
      S.mode = 'bow'; S.elder = iWin ? a : b; S.hero = iWin ? b : { ...a, age };
      const bow = `${top.name}${eun(top.name)} 세배한다.`, at = mine().at;
      hint = tie ? (best >= T.RULE.GOAL ? `${top.name}, 너랑 같이 백 살이네. 세배는 없던 걸로.` : `${top.name}, 너랑 동갑이야. 한 살만 더 먹으면 되는데.`)
        : iWin ? (even ? `둘 다 ${best}살인데 너는 ${at}판, ${top.name} ${top.at}판. ${bow}` : was && before && T.older(was, before) < 0 ? `아직 네가 제일 어른이야. ${bow}` : `네가 이제 제일 어른이야. ${bow}`)
        : even ? `둘 다 ${best}살인데 ${top.name} ${top.at}판, 너는 ${at}판. 네가 세배해야겠네.` : `${top.name} ${top.age}살. 네가 세배해야겠네.`;
    } else { S.mode = 'play'; hint = how === 'bust' ? '' : best > prev && prev ? '최고 기록이야.' : '친구한테 보내면 어린 쪽이 세배한다.' }
    $('hint').textContent = hint;
    setMain('다시 먹기', '', begin); const m = $('more'); m.textContent = ''; m.append(btn(how === 'bust' || tie ? '친구도 앉히기' : lost ? '세배하러 가기' : '세배 받으러 가기', openShare));
    if (o > 0 && top.age >= 90) m.append(btn('새 상 차리기', newTable)); // 사실상 못 이기는 상
    stageEl.setAttribute('aria-label', hint || $('sub').textContent);
    $('main').disabled = true; await wait(450); $('main').disabled = false; busy = false;
    if (S.mode === 'bow' && !tie && g === G) { snd.bow(); const h = S.hero; await tw(h, 'bow', 1, 650); await wait(1100); await tw(h, 'bow', 0, 500) }
  }

  // ── 보내기 ──
  const link = () => { const m = mine(); if (m) m.name = myName || '나'; return location.origin + location.pathname + '#s=' + T.encode(table.tid, table.people) };
  let asking = null; // 같은 이름이 이미 있을 때: 같은 사람인지 묻는 중
  function openShare() { asking = null; $('close').textContent = '닫기'; $('line').textContent = shareLine; $('name').value = myName; $('send').textContent = '링크 보내기'; $('share').showModal() }
  const openShare0 = () => { asking = null; $('line').textContent = shareLine; $('send').textContent = '링크 보내기'; $('close').textContent = '닫기' };
  const ROOM = '단톡방이면 제일 나중에 올라온 링크로 먹어. 그래야 한 상에 모여.'; // 상은 링크 안에만 있어서 옛 링크로 먹으면 갈라진다
  async function send() {
    myName = T.cleanName($('name').value); $('name').value = myName;
    if (!myName) { $('name').focus(); $('send').textContent = '이름부터 적어 줘'; return }
    const t = twin();
    if (asking && t && asking === t.id) { claim(t.id); asking = null; $('line').textContent = shareLine; $('close').textContent = '닫기' }
    else if (t) { asking = t.id; $('line').textContent = `이 상에 ${t.name}, ${t.age}살이 벌써 있어. 너야?`; $('send').textContent = '응, 나야'; $('close').textContent = '아니, 이름 바꿀게'; return }
    store.set('name', myName); const url = link(); save(); showRank(rankRows());
    const say = shareLine + '\n' + ROOM; // 받는 사람이 읽어야 해서 창이 아니라 보내는 글에 붙인다
    if (navigator.share) { try { await navigator.share({ text: say, url }); $('share').close(); return } catch (e) { if (e && e.name === 'AbortError') return } }
    const text = say + '\n' + url; let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true } catch { const t = document.createElement('textarea'); t.value = text; $('share').append(t); t.select(); try { ok = document.execCommand('copy') } catch { ok = false } t.remove() }
    $('send').textContent = ok ? '복사했어. 붙여 넣으면 돼' : '복사가 막혔어. 위 주소를 길게 눌러';
    if (!ok) $('line').textContent = text;
  }
  $('send').onclick = send; $('close').onclick = () => { if (asking) { openShare0(); $('name').select() } else $('share').close() };
  $('name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('name').blur() } });
  $('name').addEventListener('input', () => { if (asking) openShare0(); $('send').textContent = '링크 보내기' });

  const paintMute = () => { $('mute').setAttribute('aria-pressed', String(muted)); $('mute').setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기') };
  $('mute').onclick = () => { muted = !muted; store.set('mute', muted); paintMute(); if (muted && ac) ac.suspend(); else snd.clink() };
  addEventListener('hashchange', () => { if (busy || (G && !G.over)) moved = true; else { openTable(); home() } }); // 먹는 중이면 다음 판부터
  addEventListener('resize', () => { if (!$('rank').hidden) showRank(rankRows()) });

  paintMute(); openTable(); fit(); warm(); home(); requestAnimationFrame(loop);
})();
