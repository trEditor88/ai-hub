import * as T from 'three';
import { classroom, START, ROOM } from './classroom.js';
import { EVENTS, dateText, SKIES, pick, monday, NAMES_KO, DATE_LINE } from './events.js';
import * as snd from './sound.js';
import { look, use, setTier, volume, fog, SUN } from './look.js';
import { blobMat } from './kit.js';
const $ = i => document.getElementById(i), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t * t * (3 - 2 * t);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const LIMIT = 100, MISS = 5, HINT = 10, PEEK = 8, PEEK_LEN = 3; // 초
const DAYS = ['월요일', '화요일', '수요일', '목요일', '금요일'], SAVE = 'yesterday-room:v2';
const store = { get() { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } }, set(o) { try { localStorage.setItem(SAVE, JSON.stringify({ ...store.get(), ...o })); } catch { } } };

/* ---------- 그리기 준비 ---------- */
let ren; try { ren = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch { $('wait').textContent = '이 브라우저에서는 3D 화면을 열 수 없다. 크롬이나 사파리 최신판으로 열어 보자.'; throw new Error('no webgl'); }
const fonts = ['500 20px "Gothic A1"', '800 20px "Gothic A1"', '20px "Nanum Pen Script"'].map(f => document.fonts.load(f, '교실급훈시간표오늘떠든사람조용히진짜로월화수목금1교시자습3월9일요비둘기반장담임숙제집에가신호없음국영과사음악체약속지각안하우유마주않청소함앞뒷문가정통분실물급식동아당번육방송다시보내은어제도무사히뛰밥'));
await Promise.race([Promise.all(fonts), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
 ren.toneMapping = T.NeutralToneMapping; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
const touch = matchMedia('(pointer:coarse)').matches; let dpr = Math.min(devicePixelRatio || 1, 2), dirty = 3, anim = 0;
const cam = new T.PerspectiveCamera(24, 1, 1, 80), BACK = [new T.Color('#ecd9b4'), new T.Color('#a9d2ee')];
const LIGHT = { sun: ['#ffe0a6', 5, '#fffaf0', 3], cloud: ['#eef2f5', 1.6, '#f2f5f8', 3.2], rain: ['#cfdbe6', .8, '#dfe7ef', 3], snow: ['#eaf3ff', 2.6, '#f6f9fc', 3.3] };
// 교실 하나 = 장면 하나. 그림자는 바뀔 때만 한 번 굽는다.
const side = () => {
  const scene = new T.Scene(), hemi = new T.HemisphereLight('#fff', '#d8bc9e', 2), sun = new T.DirectionalLight('#fff', 4), fill = new T.DirectionalLight('#fff', .7);
  sun.position.set(...SUN); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 24 }); sun.shadow.normalBias = .02; sun.shadow.bias = -.0006; sun.shadow.autoUpdate = false; fill.position.set(3, 8, 5);
  scene.add(hemi, sun, fill); return { scene, hemi, sun, fill, room: null };
};
const S = [side(), side()];
// 화면 단계. 2 전부, 1 가볍게(번지는 그림자·비친 창·빛줄기 끔), 0 효과 넣기 전 그대로. 주소에 ?look=0 을 붙이면 그 단계로 고정한다.
const fixed = new URLSearchParams(location.search).get('look');
function tier(n) { setTier(n); ren.toneMappingExposure = n ? 1.08 : 1.02; blobMat().opacity = n ? .16 : .42; for (const s of S) if (s.room) { light(s); if (n && !s.room.vol) chart(s); } dirty = 3; }
function light(s) { const L = LIGHT[s.room.state.sky], n = look.tier; s.sun.color.set(L[0]); s.sun.intensity = L[1] * (n ? 1.4 : 1); s.hemi.color.set(L[2]); s.hemi.intensity = L[3] * (n ? .95 : 1); s.fill.intensity = n ? .45 : .7; }
// 칸 지도는 물건 배치가 같으면 다시 쓴다(오늘 교실이 내일의 "어제"가 되므로 하루에 하나만 새로 만든다)
const charts = [], mapKey = o => JSON.stringify({ ...START, ...o, sky: 0, date: 0 });
function chart(s) {
  const k = mapKey(s.room.state); let c = charts.find(c => c.k === k);
  if (c) charts.splice(charts.indexOf(c), 1); else { const old = charts.length > 2 ? charts.pop() : null; c = { k, t: volume(s.room.group, old?.t) }; }
  charts.unshift(c); s.room.vol = c.t; s.room.fog = fog(); s.room.group.add(s.room.fog); }
function setRoom(i, state, hot) {
  const s = S[i]; if (s.room) { s.scene.remove(s.room.group); s.room.group.traverse(o => o.geometry && o.geometry.type !== 'PlaneGeometry' && o.geometry.dispose()); }
  s.room = classroom(state, hot); s.scene.add(s.room.group); light(s); if (look.tier) chart(s); bake(s); busy = false;
}
function bake(s) { // 벽과 천장을 다 세운 채로 그림자만 다시 그린다
  const z = s.room.zones, old = {}; for (const k in z) { old[k] = [z[k].scale.y, z[k].visible]; z[k].scale.y = 1; z[k].visible = true; } s.room.roof.visible = true; s.sun.shadow.needsUpdate = true;
  ren.setScissorTest(true); ren.setScissor(0, 0, 1, 1); if (s.room.vol) use(s.room, 0, 0); ren.render(s.scene, cam); s.room.roof.visible = false; for (const k in z) { [z[k].scale.y, z[k].visible] = old[k]; } dirty = 3;
}

/* ---------- 화면 나누기와 카메라 ---------- */
let W = 0, H = 0, split = 0, splitTo = 0, tall = false, rects = [];
const view = { az: .62, el: .62, zoom: 1, px: 0, py: 0 }, to = { ...view }, HOME = { az: .62, el: .62, zoom: 1, px: 0, py: 0 }, mid = new T.Vector3(0, .68, 0), right = new T.Vector3(), up = new T.Vector3(), fwd = new T.Vector3(); let dist = 20;
function layout() {
  const top = mode === 'title' ? 0 : 56, h = H - top, s = ease(split); tall = W < h * 1.05;
  if (tall) { const a = h * (1 - s / 2); rects = [{ x: 0, y: top, w: W, h: a }, { x: 0, y: top + a, w: W, h: h / 2 }]; } else { const a = W * (1 - s / 2); rects = [{ x: 0, y: top, w: a, h }, { x: a, y: top, w: W / 2, h }]; }
  const r = rects[0], R = rects[1]; $('ta').style.cssText = `left:12px;top:${r.y + 12}px`; $('tb').style.cssText = `left:${R.x + 12}px;top:${R.y + 12}px`; $('reset').style.cssText = `right:12px;top:${r.y + 10}px`;
  $('toast').style.top = (mode === 'title' ? H * .5 : tall ? R.y + 6 : H - 26) + 'px'; $('sheet').style.top = (tall || $('sheet').classList.contains('week') ? 68 : Math.max(68, H * .14)) + 'px';
}
function size() { W = innerWidth; H = innerHeight; ren.setPixelRatio(dpr); ren.setSize(W, H, false); layout(); dirty = 3; }
function aim(r) {
  cam.aspect = r.w / r.h; const t = Math.tan(cam.fov * Math.PI / 360); // 어느 쪽에서 봐도 교실이 다 들어오게
  dist = Math.max(4.75 / (t * cam.aspect), 3.55 / t) + 1.5; if (mode === 'title') dist *= tall ? 1.02 : 1.3;
  const ce = Math.cos(view.el); fwd.set(Math.sin(view.az) * ce, Math.sin(view.el), Math.cos(view.az) * ce); right.set(Math.cos(view.az), 0, -Math.sin(view.az)); up.crossVectors(fwd, right);
  cam.zoom = view.zoom; cam.position.copy(mid).addScaledVector(fwd, dist).addScaledVector(right, view.px).addScaledVector(up, view.py); cam.up.copy(up);
  cam.lookAt(tv.copy(cam.position).sub(fwd)); 
  if (mode === 'title') tall ? cam.setViewOffset(r.w, r.h, 0, -r.h * .16, r.w, r.h) : cam.setViewOffset(r.w, r.h, -r.w * .17, 0, r.w, r.h); else cam.clearViewOffset();
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
const tv = new T.Vector3(), unit = r => 2 * dist * Math.tan(cam.fov * Math.PI / 360) / r.h / view.zoom; // 화면 1px 이 교실에서 몇 미터인지
const OUT = { front: [0, -1], back: [0, 1], window: [-1, 0], hall: [1, 0] };
const shown = z => z === 'floor' || OUT[z][0] * Math.sin(view.az) + OUT[z][1] * Math.cos(view.az) < .1; // 카메라 쪽 벽은 접는다
function walls(dt) { for (const s of S) { if (!s.room) continue; for (const k in OUT) { const g = s.room.zones[k], want = shown(k) ? 1 : 0, v = g.scale.y, n = calm ? want : v + clamp(want - v, -dt * 5, dt * 5); if (n !== v) { g.scale.y = Math.max(n, .001); dirty = Math.max(dirty, 2); } g.visible = n > .02; } } }
const box2 = (b, r) => { // Box3 → 화면 네모
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { tv.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam); const x = r.x + (tv.x + 1) / 2 * r.w, y = r.y + (1 - tv.y) / 2 * r.h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
};

/* ---------- 볼펜 동그라미 ---------- */
const NS = 'http://www.w3.org/2000/svg', LOOP = [[-.72, -.78], [.1, -1.22, 1.12, -.72, 1.03, .08], [.95, .9, -.1, 1.14, -.68, .8], [-1.2, .45, -1.14, -.5, -.45, -.9], [-.1, -1.08, .3, -1.02, .55, -.86]]
const loopPath = (x, y, rx, ry) => LOOP.map((p, i) => (i ? 'C' : 'M') + p.map((v, k) => (k % 2 ? y + v * ry : x + v * rx).toFixed(1)).join(' ')).join(''); let marks = [];
function ring(cls, get) { for (const i of [0, 1]) { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', cls); g.innerHTML = '<path class="halo" pathLength="1"/><path pathLength="1"/>'; $('ink').append(g); marks.push({ g, i, get, cls }); } dirty = 3; }
function wipe(sel) { marks = marks.filter(m => { if (sel && m.cls !== sel) return true; m.g.remove(); return false; }); }
function placeMarks(i, r, one) { for (const m of marks) { if (m.i !== i) { if (one) m.g.style.display = 'none'; continue; } const b = m.get(i); if (!b || !shown(b.zone) || split > 0 && split < 1) { m.g.style.display = 'none'; continue; } const q = box2(b.box, r), k = m.cls === 'look' ? 30 : 0, rx = Math.max(17, q.w * .6 + 7) + k, ry = Math.max(17, q.h * .6 + 7) + k; const inside = q.x > r.x - rx && q.x < r.x + r.w + rx && q.y > r.y - ry * .3 && q.y < r.y + r.h + ry * .3; m.g.style.display = inside ? '' : 'none'; if (inside) { const d = loopPath(q.x, q.y, rx, ry); for (const e of m.g.children) e.setAttribute('d', d); } } }
const spotOf = (key, i) => S[i].room.boxes[key] || S[1 - i].room.boxes[key];

/* ---------- 판 ---------- */
let mode = 'title', G = null, cur = null, last = 0, toastT = 0, nudge = 0;
const say = (t, s = 2.8) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); toastT = s; };
const zoneMap = (() => { const all = { ...START, doodle: 'cat', noisy: '반장', sleeper: 'sleep', newdesk: 'desk', slipper: 'floor', bag: 'red', pigeon: 'one' }, b = classroom(all).boxes; return k => b[k]?.zone || 'floor'; })();
// 교실은 하나다. 1주차만 화요일부터 시작하고, 그 뒤로는 지난 금요일 교실이 그대로 월요일의 "어제"가 된다.
const firstWeek = () => { const state = monday(START, 1); return { week: 1, day: 1, from: 1, state, base: { ...state }, history: [], lost: 0 }; }; // state = 어제 교실
const nextWeek = g => ({ week: g.week + 1, day: 0, from: 0, state: { ...g.state }, base: { ...g.state }, history: [], lost: 0 });
const sameWeek = g => ({ week: g.week, day: g.from, from: g.from, state: { ...g.base }, base: { ...g.base }, history: [], lost: 0 });
const MEMO = 4; // 금요일은 어제 교실 사진 없이 기억으로 찾는다
let solo = 0; // 교실을 하나만 보일 때 어느 쪽인지(0 어제, 1 오늘)
const idOf = d => d.key === 'date' ? 'date' : `${d.key}|${d.from}>${d.to}`;
const seen = () => store.get().seen || {};
function tags(day = G.day) {
  const y = day === 0 ? '지난 금요일' : `어제(${DAYS[day - 1][0]})`, t = `오늘(${DAYS[day][0]})`;
  $('ta').textContent = splitTo ? y : solo ? t : y; $('tb').textContent = t; $('ta').classList.toggle('old', !splitTo && !solo && mode !== 'title');
}
function begin() {
  const g = G; mode = 'play'; wipe(); $('album').hidden = true; $('title').hidden = $('sheet').hidden = $('back').hidden = $('wait').hidden = true; $('play').hidden = $('slots').hidden = $('time').hidden = $('hint').hidden = false;
  const diffs = g.todo || pick(g.state, g.week, g.day, g.history, zoneMap); g.todo = diffs; store.set({ game: g });
  const a = { ...g.state, sky: SKIES[g.day] }, b = { ...a, date: dateText(g.week, g.day) }; for (const d of diffs) b[d.key] = d.to;
  const hot = diffs.map(d => d.key); setRoom(0, a, hot); setRoom(1, b, hot);
  const memo = g.day === MEMO; cur = { a, b, diffs: diffs.map(d => ({ ...d, found: false })), left: LIMIT, used: 0, miss: 0, hints: 0, lock: 0, tick: 0, taps: [], idle: 0, memo, peek: 0, peeks: 0 };
  $('day').textContent = DAYS[g.day]; $('hint').disabled = false; $('hint').innerHTML = memo ? `어제 보기<small>−${PEEK}초</small>` : `힌트<small>−${HINT}초</small>`; slots(); clock();
  Object.assign(to, HOME); view.az = wrap(view.az); splitTo = memo ? 0 : 1; solo = 1; tags(); layout(); snd.page();
  const pr = g.prog; if (pr && Array.isArray(pr.found) && pr.left <= LIMIT) { // 하던 판 이어서
    Object.assign(cur, { left: +pr.left || 0, used: +pr.used || 0, miss: pr.miss | 0, hints: pr.hints | 0, peeks: pr.peeks | 0 });
    for (const d of cur.diffs) if (pr.found.includes(d.key)) { d.found = true; d.fresh = (pr.fresh || []).includes(d.key); d.pop = 1; ring('', i => spotOf(d.key, i)); }
    slots(); clock(); if (cur.diffs.every(d => d.found)) { mode = 'done'; $('hint').disabled = true; setTimeout(finish, 700); } return;
  }
  if (g.week === 1 && g.day === 1) say(touch ? '돌리고, 벌려서 당기고, 다른 데를 누르기' : '끌어서 돌리고, 휠로 당기고, 다른 데를 누르기', 5); else if (memo) say('어제 교실 사진이 없다. 기억으로 찾기', 5); else if (g.day === 0) say('주말 사이 4개가 달라졌다', 4); else if (g.week === 1 && g.day === 3) say('오늘은 안 바뀐 것도 수상하다', 4);
}
// 그날 하던 판(남은 시간·찾은 것)도 저장한다. 새로고침으로 시계가 다시 차지 않게.
function keep() { if (!cur || mode !== 'play' && mode !== 'done') return; G.prog = { left: cur.left, used: cur.used, miss: cur.miss, hints: cur.hints, peeks: cur.peeks, found: cur.diffs.filter(d => d.found).map(d => d.key), fresh: cur.diffs.filter(d => d.fresh).map(d => d.key) }; store.set({ game: G }); }
function slots() { $('slots').innerHTML = cur.diffs.slice().sort((a, b) => (b.found - a.found)).map(d => `<i class="${d.found ? 'on' : d.late ? 'late' : ''}"></i>`).join(''); const n = cur.diffs.filter(d => d.found).length; $('slots').setAttribute('aria-label', `${cur.diffs.length}개 중 ${n}개 찾음`); }
function clock() { const t = Math.max(0, Math.ceil(cur.left)); $('clock').textContent = `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`; $('time').classList.toggle('low', t <= 15); }
function pay(n) { cur.left -= n; cur.used += n; const e = $('cost'); e.textContent = `−${n}초`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clock(); }
function tap(i, x, y, pad) {
  if (mode !== 'play' || split !== splitTo || cur.lock > 0) return; if (cur.peek > 0) return say('이건 어제 교실이다', 1.6); aim(rects[i]); cur.idle = 0;
  const hit = (key, min) => { let best = 9; for (const j of [0, 1]) { const b = S[j].room.boxes[key]; if (!b || !shown(b.zone)) continue; const q = box2(b.box, rects[i]), rx = Math.max(min, q.w / 2 + pad), ry = Math.max(min, q.h / 2 + pad); best = Math.min(best, Math.max(Math.abs(x - q.x) / rx, Math.abs(y - q.y) / ry)); } return best; };
  let best = null, s = 1; for (const d of cur.diffs) if (!d.found) { const h = hit(d.key, 20); if (h < s) { best = d; s = h; } } if (best) return find(best);
  if (cur.diffs.some(d => d.found && hit(d.key, 20) < 1)) return say('그건 이미 찾았다');
  if (hit('date', 14) < 1) return say('날짜는 원래 바뀐다');
  cur.miss++; snd.miss(); pay(MISS); const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'x'); g.setAttribute('transform', `translate(${x} ${y})`); g.innerHTML = '<path class="halo" d="M-9-9L9 9M9-9L-9 9"/><path d="M-9-9L9 9M9-9L-9 9"/>'; $('ink').append(g); setTimeout(() => g.remove(), 800);
  const now = performance.now(); cur.taps = [...cur.taps.filter(t => now - t < 3500), now]; if (cur.taps.length > 2) { cur.lock = 2; cur.taps = []; say('찍지 말고 보기', 2); }
}
function find(d) {
  d.found = true; const id = idOf(d), sn = seen(); if (!sn[id]) { d.fresh = true; store.set({ seen: { ...sn, [id]: 1 } }); } const n = cur.diffs.filter(q => q.found).length; wipe('look'); ring('go', i => spotOf(d.key, i)); snd.found(n - 1); say(d.text, 3.6); slots(); d.pop = 0; anim = 1; keep();
  if (n === cur.diffs.length) { mode = 'done'; $('hint').disabled = true; setTimeout(finish, calm ? 900 : 1900); }
}
const FACE = { front: .5, back: Math.PI - .5, window: Math.PI / 2 - .45, hall: -Math.PI / 2 + .45 };
function face(key) { const b = spotOf(key, 1); if (b.zone !== 'floor') to.az = view.az + wrap(FACE[b.zone] - view.az); else to.az = view.az; Object.assign(to, { zoom: 1, px: 0, py: 0, el: b.zone === 'floor' ? .85 : .5 }); }
function hint() { if (mode !== 'play' || split !== splitTo) return; if (cur.memo) { if (cur.peek > 0) return; cur.peeks++; pay(PEEK); cur.peek = PEEK_LEN; solo = 0; tags(); snd.page(); $('toast').classList.remove('on'); dirty = 3; return; } const d = cur.diffs.find(d => !d.found); cur.hints++; snd.hint(); pay(HINT); face(d.key); wipe('look'); ring('look', i => spotOf(d.key, i)); $('toast').classList.remove('on'); }
function bell() { mode = 'done'; $('hint').disabled = true; snd.bell(); wipe('look'); cur.peek = 0; splitTo = 1; tags(); say('조회 종이 쳤다', 2.4); const miss = cur.diffs.filter(d => !d.found); miss.forEach(d => d.late = true); slots(); setTimeout(() => { face(miss[0].key); miss.forEach(d => ring('late go', i => spotOf(d.key, i))); }, 900); setTimeout(finish, 3600); }
function finish() {
  const g = G; g.history.push(cur.diffs.map(({ key, text, found, fresh }) => ({ key, text, found, fresh }))); g.lost += Math.min(LIMIT, cur.used); g.first ??= { ...(g.day === 0 ? cur.b : cur.a) }; g.state = { ...cur.b }; g.todo = null; g.prog = null; const was = g.day; g.day++; const over = g.day > 4; cur.peek = 0; splitTo = 1; tags(was);
  mode = 'sheet'; $('sheet').classList.toggle('week', over); if (over) $('slots').hidden = $('time').hidden = $('hint').hidden = true; layout(); store.set({ game: over ? nextWeek(g) : g }); Object.assign(to, { ...HOME, az: view.az, el: view.el });
  if (over) report(); else { const all = cur.diffs.every(d => d.found), cnt = cur.diffs.filter(d => d.found).length; $('sh').innerHTML = `${DAYS[g.day - 1]} 일지<small>${cur.memo ? (cur.peeks ? `${cnt}개 찾음, 어제를 ${cur.peeks}번 봄` : all ? '어제를 안 보고 다 찾음' : `${cnt}개 찾음`) : all ? `${Math.round(cur.used)}초 만에 다 찾음` : `${cnt}개 찾음`}</small>`; $('log').innerHTML = lines(cur.diffs) + (g.day === MEMO ? '<p class="note">내일은 어제 교실 사진이 없다. 넘어가기 전에 <b>교실 보기</b>로 오늘 교실을 눈에 담아 두기.</p>' : ''); $('next').textContent = `${DAYS[g.day]}로`; $('end').hidden = true; }
  $('sheet').hidden = false; $('sheet').scrollTop = 0; $('toast').classList.remove('on'); snd.page(); $('next').focus({ preventScroll: true });
}
const lines = (l, short) => l.map(d => `<p class="${d.found ? '' : 'late'}">${short ? d.text.split('. ')[0].replace(/\.$/, '') : d.text}${d.fresh && !short ? '<i class="new">새 일지</i>' : ''}</p>`).join('');
function report() {
  const g = G, all = g.history.flat(), n = all.filter(d => d.found).length, t = Math.round(g.lost), clean = n === all.length; if (clean) store.set({ clean: (store.get().clean || 0) + 1 });
  $('sh').innerHTML = `${g.week}주차 일지<small>${dateText(g.week, 0).slice(0, -4)} ~ ${dateText(g.week, 4).slice(0, -4)}</small>`;
  $('log').innerHTML = g.history.map((d, i) => `<div><h3>${DAYS[i + g.from]}</h3>${lines(d, true)}</div>`).join(''); $('next').textContent = '다음 주';
  $('score').textContent = `${all.length}개 중 ${n}개`; $('total').textContent = `걸린 시간 ${t / 60 | 0}분 ${t % 60}초. 이 교실은 다음 주 월요일로 이어진다.`;
  $('stamp').textContent = clean ? '참\n잘했어요' : n >= all.length * .8 ? '잘했어요' : n >= all.length * .55 ? '보통\n이에요' : '눈 뜨고\n다녀요'; $('end').hidden = false; setTimeout(snd.stamp, 520); wipe();
  setRoom(0, { ...g.first, sky: 'snow' }, []); setRoom(1, g.state, []); $('ta').textContent = '월요일'; $('tb').textContent = '금요일'; $('day').textContent = '한 주 끝';
}
$('start').onclick = () => { snd.wake(); begin(); };
$('fresh').onclick = () => { snd.wake(); G = sameWeek(G); begin(); };
$('next').onclick = () => { if (G.day > 4) G = nextWeek(G); begin(); };
const study = on => { if (G.day !== MEMO) return; splitTo = on ? 0 : 1; solo = 1; tags(G.day - 1); };
$('look').onclick = () => { $('sheet').hidden = true; $('back').hidden = false; study(true); $('back').focus({ preventScroll: true }); };
$('back').onclick = () => { $('sheet').hidden = false; $('back').hidden = true; study(false); };
$('hint').onclick = hint; $('reset').onclick = () => Object.assign(to, { zoom: 1, px: 0, py: 0 });
$('mute').onclick = () => { const m = $('mute').getAttribute('aria-pressed') !== 'true'; $('mute').setAttribute('aria-pressed', m); snd.mute(m); store.set({ muted: m }); }; if (store.get().muted) { $('mute').setAttribute('aria-pressed', true); snd.mute(true); }

/* ---------- 일지 모음: 지금까지 찾아서 읽은 일지 줄 ---------- */
const BOOK = [...Object.keys(EVENTS).map(k => ({ k, ids: EVENTS[k].map(e => [`${k}|${e[0]}>${e[1]}`, e[3]]) })), { k: 'date', ids: [['date', DATE_LINE]] }];
const TOTAL = BOOK.reduce((a, b) => a + b.ids.length, 0); let pickB = null;
function album(k) {
  const sn = seen(), n = BOOK.reduce((a, b) => a + b.ids.filter(i => sn[i[0]]).length, 0); pickB = k ?? pickB ?? (BOOK.find(b => b.ids.some(i => sn[i[0]])) || BOOK[0]).k;
  const cur = BOOK.find(b => b.k === pickB); $('ah').innerHTML = `일지 모음<small>${TOTAL}줄 중 ${n}줄</small>`;
  $('aline').innerHTML = `<h3>${NAMES_KO[cur.k]}</h3>` + cur.ids.map(i => sn[i[0]] ? `<p>${i[1]}</p>` : '<p class="no">아직 못 본 일</p>').join('');
  $('agrid').innerHTML = BOOK.map(b => { const c = b.ids.filter(i => sn[i[0]]).length; return `<button data-k="${b.k}" aria-pressed="${b.k === pickB}" class="${c === b.ids.length ? 'full' : c ? 'some' : ''}">${NAMES_KO[b.k]}<small>${c}/${b.ids.length}</small></button>`; }).join('');
  $('album').hidden = false;
}
$('agrid').onclick = e => { const b = e.target.closest('button'); if (b) album(b.dataset.k); };
$('albumB').onclick = $('albumB2').onclick = () => { pickB = null; album(); };
$('aclose').onclick = () => { $('album').hidden = true; };

/* ---------- 손 ---------- */
const cv = $('c'), P = new Map(); let moved = 0, grab = null, down = 0, pinch = null;
const which = (x, y) => split <= 0 ? 0 : split < 1 ? 0 : tall ? +(y > rects[1].y) : +(x > rects[1].x);
const limit = () => { to.zoom = clamp(to.zoom, 1, 5); const m = 3.6 * (1 - 1 / to.zoom); to.px = clamp(to.px, -m * 1.25, m * 1.25); to.py = clamp(to.py, -m, m); to.el = clamp(to.el, .16, 1.35); };
function zoomAt(k, x, y, i) { const r = rects[i], z = clamp(to.zoom * k, 1, 5), u = unit(r) * view.zoom, cx = x - r.x - r.w / 2, cy = y - r.y - r.h / 2; to.px += cx * u * (1 / to.zoom - 1 / z); to.py -= cy * u * (1 / to.zoom - 1 / z); to.zoom = z; limit(); }
cv.addEventListener('pointerdown', e => { if (mode === 'title') return; snd.wake(); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { cv.setPointerCapture(e.pointerId); } catch { } if (P.size === 1) { moved = 0; down = performance.now(); grab = { x: e.clientX, y: e.clientY, i: which(e.clientX, e.clientY) }; } else { moved = 99; pinch = null; } });
cv.addEventListener('pointermove', e => {
  const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (P.size > 1) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (pinch) { zoomAt(d / pinch.d, mx, my, grab.i); const u = unit(rects[grab.i]) * view.zoom / to.zoom; to.px -= (mx - pinch.x) * u; to.py += (my - pinch.y) * u; limit(); Object.assign(view, { zoom: to.zoom, px: to.px, py: to.py }); dirty = 2; } pinch = { d, x: mx, y: my }; return; }
  moved += Math.hypot(dx, dy); if (moved < 7) return; const u = unit(rects[grab.i]);
  if (e.buttons & 2 || e.shiftKey) { to.px -= dx * u; to.py += dy * u; } else { const k = .0085 / Math.sqrt(to.zoom); to.az -= dx * k; to.el += dy * k * .8; } limit(); if (mode === 'play') cur.idle = 0;
});
const lift = e => { if (!P.delete(e.pointerId)) return; pinch = null; if (e.type === 'pointerup' && P.size === 0 && moved < 7 && performance.now() - down < 700 && e.button === 0) tap(which(e.clientX, e.clientY), e.clientX, e.clientY, e.pointerType === 'mouse' ? 5 : 11); };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); addEventListener('contextmenu', e => e.target === cv && e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); if (mode !== 'title') zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * .0022), e.clientX, e.clientY, which(e.clientX, e.clientY)); }, { passive: false });
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || mode === 'title') return; const k = { ArrowLeft: () => to.az -= .3, ArrowRight: () => to.az += .3, ArrowUp: () => to.el += .15, ArrowDown: () => to.el -= .15, '+': () => to.zoom *= 1.3, '=': () => to.zoom *= 1.3, '-': () => to.zoom /= 1.3, h: () => e.repeat || hint(), 'ㅗ': () => e.repeat || hint(), 0: () => Object.assign(to, { zoom: 1, px: 0, py: 0 }) }[e.key]; if (k) { k(); limit(); if (e.key.startsWith('Arrow') && $('sheet').hidden) e.preventDefault(); } });
addEventListener('resize', size); addEventListener('pagehide', () => mode === 'play' && keep()); addEventListener('blur', () => P.clear()); document.addEventListener('visibilitychange', () => { last = 0; dirty = 3; });
cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => { S.forEach(s => s.room && bake(s)); dirty = 5; });

/* ---------- 매 장면 ---------- */
let acc = 0, cnt = 0, worst = 0, busy = false; // worst: 한 번 튄 프레임은 빼고 센다
// 느리면: 해상도 조금 → 효과 한 단계 → 예전 화면 → 해상도 더
function slower() { if (dpr > 1.45) { dpr = Math.max(1.4, dpr * .84); size(); } else if (look.tier && !fixed) tier(look.tier - 1); else if (dpr > .85) { dpr = Math.max(.8, dpr * .84); size(); } }
function step(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (mode === 'title') { view.az += calm ? 0 : dt * .16; to.az = view.az; if (!calm) dirty = 2; }
  if (split !== splitTo) { split = calm ? splitTo : split + clamp(splitTo - split, -dt * 1.7, dt * 1.7); layout(); dirty = 2; }
  if (cur && cur.peek > 0 && (cur.peek -= dt) <= 0 && mode === 'play') { solo = 1; tags(); snd.page(); dirty = 3; }
  const k = 1 - Math.exp(-dt * 13); for (const n in view) { const d = to[n] - view[n]; if (Math.abs(d) > .0004) { view[n] += d * k; dirty = Math.max(dirty, 1); } else if (d) { view[n] = to[n]; dirty = Math.max(dirty, 1); } }
  $('reset').hidden = to.zoom < 1.15 || mode === 'title'; walls(dt);
  if (mode === 'play' && split === splitTo) {
    cur.left -= dt; cur.used += dt; if (cur.lock > 0) cur.lock -= dt; const t = Math.ceil(cur.left); if (t !== cur.tick) { cur.tick = t; clock(); keep(); if (t <= 10 && t > 0) snd.tick(); } if (cur.left <= 0) bell();
  }
  if (cur && anim) { anim = 0; for (const d of cur.diffs) if (d.pop < 1) { d.pop = Math.min(1, d.pop + dt / .55); anim = 1; const s = 1 + Math.sin(d.pop * Math.PI * 2.5) * .28 * (1 - d.pop); for (const q of S) for (const g of q.room.movers[d.key] || []) { q.room.boxes[d.key].box.getCenter(tv); g.scale.setScalar(s); g.position.copy(tv).multiplyScalar(1 - s); } dirty = 2; } }
}
function draw() {
  ren.setScissorTest(true); const one = split <= 0; for (const i of one ? [0] : [0, 1]) { const r = rects[i], y = H - r.y - r.h, j = one && mode !== 'title' ? solo : i; aim(r); ren.setViewport(r.x, y, r.w, r.h); ren.setScissor(r.x, y, r.w, r.h); ren.setClearColor(BACK[mode === 'title' ? 1 : j]); if (S[j].room?.vol) use(S[j].room, r.x * dpr, y * dpr); if (S[j].room) ren.render(S[j].scene, cam); placeMarks(j, r, one); }
}
function loop(t) {
  requestAnimationFrame(loop); const raw = last ? (t - last) / 1000 : .016; last = t; if (document.hidden) return; step(Math.min(raw, .1)); if (dirty <= 0) { busy = false; return; } dirty--; draw();
  if (busy && raw < .8) { acc += raw; worst = Math.max(worst, raw); if (++cnt >= 40 || acc > 1.2 && cnt > 5) { const slow = (acc - worst) / (cnt - 1) > .025; if (slow) slower(); busy = !slow; acc = cnt = worst = 0; return; } } busy = true;
}

/* ---------- 시작 ---------- */
const saved = store.get(), kept = window.claude?.hot?.data?.game || saved.game;
G = kept?.state && kept.base && kept.day <= 4 ? kept : firstWeek(); try { window.claude?.hot?.snapshot?.(() => ({ game: G })); } catch { }
function titleText() { const s = store.get(), n = Object.keys(s.seen || {}).length; $('start').textContent = G.prog ? '하던 판 이어서' : G.day > G.from || G.week > 1 ? `${G.week > 1 ? G.week + '주차 ' : ''}${DAYS[G.day]}부터` : '시작'; $('fresh').hidden = G.day <= G.from; $('albumB').textContent = `일지 모음 ${Math.min(n, TOTAL)}/${TOTAL}`; $('best').hidden = !s.clean; $('best').textContent = `참 잘했어요 ${s.clean || 0}번`; }
titleText();
S[1].room = null; $('title').hidden = false; $('wait').hidden = true; size(); tier(fixed ? clamp(+fixed | 0, 0, 2) : 2); setRoom(0, G.state, []); requestAnimationFrame(loop);
window.__game = { tier, look, S, view, to, ren, EVENTS, ROOM, setRoom, draw, step, begin, tap, box2, spotOf, T, cam, rects: () => rects, get G() { return G; }, set G(v) { G = v; }, get cur() { return cur; }, get mode() { return mode; }, set dirty(v) { dirty = v; }, set split(v) { split = splitTo = v; layout(); } };
