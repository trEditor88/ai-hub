// 미니어처 교실 모델. three.js 만 있으면 다른 게임에서도 그대로 쓸 수 있다.
//   import { classroom, START, ROOM } from './classroom.js'
//   const c = classroom({ ...START, plant: 'dead' });  scene.add(c.group)
//   c.zones.front/back/window/hall/floor : 벽마다 묶은 그룹(카메라 쪽 벽을 접을 때 쓴다)
//   c.boxes.plant.box : 물건이 차지한 자리(Box3),  classroom(state, ['plant']).movers.plant : 따로 움직일 수 있는 물건
// 단위는 대충 미터. 칠판이 -z, 창문이 -x, 사물함이 +z, 복도가 +x.
import * as T from 'three';
import { Kit, picture } from './kit.js';
import { kinds } from './look.js';

export const ROOM = { w: 6.8, d: 6.2, h: 2.7 }, ZONES = ['floor', 'front', 'back', 'window', 'hall'];
const X = ROOM.w / 2, Z = ROOM.d / 2, H = ROOM.h, th = .14;
export const START = {
  date: '3월 9일 월요일', sky: 'sun',
  plant: 'fresh', clock: '828', doodle: '', noisy: '', motto: '오늘도', tv: 'off', coffee: 1, chair: 'in', desk: 'ok', bag: 'none', locker: 'shut', ball: 'basket',
  umbrella: 1, broom: 'stand', bin: 'empty', curtain: 'open', pigeon: 'none', table: '수학', papers: 'ok', slipper: 'none', sleeper: 'none', books: 2, eraser: 'tray',
  door: 'shut', globe: 'ok', fish: 1, newdesk: 'none', milk: 1, calendar: '3월'
};
const C = { cream: '#f3e7cc', mint: '#8dbfae', trim: '#7a5236', cut: '#fffaf0', wood: '#dba662', wood2: '#c98d4e', leg: '#6f8088', board: '#2d5a4a', frame: '#c08a4c', white: '#f7f4ec', steel: '#b8c0c4', dark: '#33373d', red: '#d8432f', blue: '#2d6fc4', yellow: '#f0bb3c', green: '#4f9a4a', pot: '#c8663d' };
kinds(1, C.wood, C.wood2, C.frame, C.trim, '#b97e42', '#8a5a34', '#e9b45f'); kinds(2, C.cream, C.cut); kinds(3, C.mint);
kinds(4, C.leg, C.steel, '#7fb3d5', '#f2d28b', '#eaa48f', '#e9e2d2', '#b9c4c6', '#5c6a73', '#4a86b8'); kinds(5, '#f2c25b', '#3f5f9e', '#4a4f5a', '#e8894a', '#5f93b8');
const pen = '"Nanum Pen Script",cursive', bold = '"Gothic A1",sans-serif';
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* ---------- 그림 ---------- */
const floorPic = () => picture('floor', 1024, 1024, (g, w, h) => {
  const R = rnd(7), n = 18, l = 5; for (let i = 0; i < n; i++) for (let j = -1; j < l; j++) {
    const x = i * w / n, y = (j + (i % 2) * .5) * h / l; g.fillStyle = `hsl(${29 + R() * 5} ${50 + R() * 8}% ${66 + R() * 7}%)`; g.fillRect(x, y, w / n, h / l);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(110,60,20,${R() * .09})`; g.fillRect(x + R() * w / n, y, 1 + R() * 2, h / l); }
    g.fillStyle = '#6b411c66'; g.fillRect(x, y, 2, h / l); g.fillRect(x, y, w / n, 2);
  }
  for (const [a, b, c, d] of [[0, 0, 1, 0], [w, 0, -1, 0], [0, 0, 0, 1], [0, h, 0, -1]]) { const s = g.createLinearGradient(a, b, a + c * 90, b + d * 90); s.addColorStop(0, '#3a1e0a3c'); s.addColorStop(1, '#3a1e0a00'); g.fillStyle = s; g.fillRect(0, 0, w, h); }
}, { floor: true });
const text = (g, s, x, y, size, color, font = pen, align = 'center', rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `${font === bold ? '800 ' : ''}${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, 0, 0); if (font === pen) { g.strokeStyle = color; g.lineWidth = size * .035; g.lineJoin = 'round'; g.strokeText(s, 0, 0); } g.restore(); };
const chalk = '#f4f1e4';
const boardPic = () => picture('board', 1024, 340, (g, w, h) => {
  g.fillStyle = C.board; g.fillRect(0, 0, w, h); const R = rnd(3);
  for (let i = 0; i < 26; i++) { g.save(); g.translate(R() * w, R() * h); g.rotate(-.5 + R() * .4); g.fillStyle = `rgba(230,240,230,${R() * .035})`; g.fillRect(-120, -22, 240, 44); g.restore(); }
  text(g, '1교시 자습', w * .49, h * .38, 108, chalk); text(g, '조용히. 진짜로.', w * .49, h * .7, 62, '#f3d774');
});
const datePic = d => picture('date' + d, 256, 96, g => { text(g, d.split(' ').slice(0, 2).join(' '), 128, 30, 50, chalk); text(g, d.split(' ')[2], 128, 72, 40, chalk); }, { clear: 1 });
const noisyPic = s => picture('noisy' + s, 256, 160, g => { text(g, '떠든 사람', 128, 32, 46, '#f3a9a0'); g.strokeStyle = '#f3a9a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 58); g.lineTo(206, 58); g.stroke(); s.split(',').forEach((t, i) => text(g, t, 128, 84 + i * 42, 46, chalk)); }, { clear: 1 });
const doodlePic = s => picture('doodle' + s, 256, 256, g => {
  g.strokeStyle = chalk; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; const L = (...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }, O = (x, y, a, b = a, s = 0, t = 7) => { g.beginPath(); g.ellipse(x, y, a, b, 0, s, t); g.stroke(); };
  if (s === 'ufo') { O(128, 110, 88, 28); O(128, 88, 42, 36, Math.PI, 2 * Math.PI); for (const x of [80, 128, 176]) O(x, 114, 5); g.strokeStyle = '#f3d774'; L([90, 142], [60, 226]); L([166, 142], [196, 226]); text(g, '집에 가자', 128, 200, 44, '#f3d774'); return; }
  O(118, 160, 66, 56); L([62, 132], [58, 72], [98, 108]); L([138, 108], [180, 72], [174, 132]); O(94, 152, 5); O(142, 152, 5); L([110, 172], [118, 178], [126, 172]); L([40, 158], [70, 164]); L([40, 184], [70, 178]); L([166, 164], [198, 158]); L([166, 178], [198, 184]);
  if (s === 'catsay') { g.strokeStyle = '#f3d774'; O(190, 40, 58, 32); L([160, 66], [150, 84], [182, 71]); text(g, '숙제?', 190, 42, 48, '#f3d774'); }
}, { clear: 1 });
const paper = (g, w, h, c = '#fffdf5') => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
const mottoPic = s => picture('motto' + s, 512, 128, (g, w, h) => { paper(g, w, h); g.strokeStyle = '#c9a24b'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); text(g, s + ' 무사히', w / 2, h / 2 + 5, 78, '#1f2430', bold); });
const clockPic = s => picture('clock' + s, 256, 256, g => {
  g.translate(128, 128); g.fillStyle = '#fffef8'; g.beginPath(); g.arc(0, 0, 127, 0, 7); g.fill(); g.fillStyle = '#222'; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillRect(-4, -112, i % 3 ? 7 : 12, i % 3 ? 16 : 30); g.restore(); }
  const [hh, mm] = { 828: [8, 28], three: [3, 28] }[s], hand = (a, l, w, c) => { g.save(); g.rotate(a); g.fillStyle = c; g.fillRect(-w / 2, -l, w, l + 12); g.restore(); };
  hand((hh + mm / 60) * Math.PI / 6, 64, 21, '#222'); hand(mm * Math.PI / 30, 98, 13, '#222'); g.fillStyle = C.red; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
}, { clear: 1 });
const tvPic = s => picture('tv' + s, 384, 224, (g, w, h) => {
  if (s === 'off') { const a = g.createLinearGradient(0, 0, w, h); a.addColorStop(0, '#2a2f36'); a.addColorStop(.5, '#14171b'); a.addColorStop(1, '#1d2127'); g.fillStyle = a; g.fillRect(0, 0, w, h); }
  else if (s === 'nosig') { paper(g, w, h, '#1c4fd6'); text(g, '신호 없음', w / 2, h / 2, 60, '#fff', bold); }
  else { paper(g, w, h, '#f7e08a'); g.fillStyle = '#7cc3e8'; g.fillRect(0, 0, w, 120); g.fillStyle = '#e4572e'; g.beginPath(); g.arc(190, 118, 46, 0, 7); g.fill(); g.fillStyle = '#111c'; g.fillRect(0, h - 48, w, 48); text(g, '교육방송 다시보기', w / 2, h - 23, 32, '#fff', bold); g.fillStyle = '#fffd'; g.beginPath(); g.moveTo(168, 82); g.lineTo(226, 114); g.lineTo(168, 146); g.fill(); }
}, { basic: 1 });
const tablePic = s => picture('table' + s, 320, 384, (g, w, h) => {
  paper(g, w, h); g.fillStyle = C.blue; g.fillRect(0, 0, w, 62); text(g, '시간표', w / 2, 34, 42, '#fff', bold);
  const T5 = [['국어', '영어', '수학', '과학', '국어'], ['수학', '국어', '영어', '사회', '영어'], ['영어', '수학', '과학', '국어', '사회'], ['사회', '과학', '국어', '수학', '과학'], ['과학', '사회', '음악', '영어', s]];
  '월화수목금'.split('').forEach((d, i) => text(g, d, 32 + i * 64, 84, 28, '#666', bold)); g.strokeStyle = '#c9c2b0'; g.lineWidth = 2;
  T5.forEach((r, j) => r.forEach((t, i) => { const x = i * 64, y = 104 + j * 55; if (t === '체육') { g.fillStyle = '#ffd54a'; g.fillRect(x, y, 64, 55); } g.strokeRect(x, y, 64, 55); text(g, t, x + 32, y + 29, 25, '#222', bold); }));
});
const calPic = s => picture('cal' + s, 224, 288, (g, w, h) => { paper(g, w, h); g.fillStyle = s === '3월' ? C.red : '#3f8f5a'; g.fillRect(0, 0, w, 92); text(g, s, w / 2, 50, 64, '#fff', bold); g.fillStyle = '#444'; const o = s === '3월' ? 0 : 3; for (let i = 0; i < 30; i++) { const k = i + o; g.fillStyle = k % 7 ? '#555' : C.red; g.fillRect(16 + (k % 7) * 28, 110 + (k / 7 | 0) * 34, 15, 18); } });
const sheets = [['#fff', '가정통신문'], ['#ffe9a8', '분실물'], ['#d6ecff', '급식표'], ['#ffd9d4', '동아리'], ['#e3f3d6', '청소당번']];
const sheetPic = i => picture('sheet' + i, 160, 208, (g, w, h) => { paper(g, w, h, sheets[i][0]); text(g, sheets[i][1], w / 2, 32, 28, '#222', bold); g.fillStyle = '#0003'; if (i === 2) { g.fillStyle = '#e4572e'; g.beginPath(); g.arc(80, 124, 42, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(80, 124, 26, 0, 7); g.fill(); } else for (let k = 0; k < 7; k++) g.fillRect(20, 62 + k * 19, k % 3 === 2 ? 70 : 120, 7); });
const skyPic = s => picture('sky' + s, 1024, 384, (g, w, h) => {
  const R = rnd(11), [a, b, hill, ground] = { sun: ['#6fb7ea', '#dff2f5', '#6aa06f', '#d8a968'], cloud: ['#9fb4c2', '#dfe5e6', '#6c8f7a', '#b99b72'], rain: ['#6d8093', '#aebbc4', '#4f7266', '#8d7a62'], snow: ['#a9bccd', '#eef3f6', '#e6eef2', '#f4f7f8'] }[s];
  const l = g.createLinearGradient(0, 0, 0, h * .8); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = s === 'sun' ? '#fffd' : '#ffffff55';
  for (let i = 0; i < 6; i++) { const x = R() * w, y = 40 + R() * 90; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + k * 26, y + Math.sin(k * 1.4) * 9, 20 + R() * 16, 0, 7); g.fill(); } }
  g.fillStyle = hill; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * .7 - Math.sin(x / 110) * 30 - Math.sin(x / 31) * 8); g.lineTo(w, h); g.fill(); g.fillStyle = ground; g.fillRect(0, h * .86, w, h);
  if (s === 'rain') { g.strokeStyle = '#e8f1f799'; g.lineWidth = 2; for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 26); g.stroke(); } }
  if (s === 'snow') { g.fillStyle = '#fff'; for (let i = 0; i < 260; i++) { g.beginPath(); g.arc(R() * w, R() * h, 2 + R() * 4, 0, 7); g.fill(); } }
}, { basic: 1 });
const label = (t, c, bg = '#fffdf5') => picture('lb' + t, 256, 96, (g, w, h) => { paper(g, w, h, bg); text(g, t, w / 2, h / 2 + 3, 54, c, bold); });

/* ---------- 물건 ---------- */
function desk(k) {
  k.blob(0, 0, 1.15, .85); k.box(.86, .045, .54, C.wood, 0, .73, 0); k.box(.76, .13, .44, C.leg, 0, .64, 0);
  for (const s of [-1, 1]) { for (const t of [-1, 1]) k.box(.045, .6, .045, C.leg, s * .35, .3, t * .2); k.box(.05, .045, .5, C.leg, s * .35, .035, 0); }
}
function chair(k) { // 앉으면 -z 를 본다
  k.box(.46, .045, .42, C.wood2, 0, .43, 0); k.box(.46, .26, .04, C.wood2, 0, .76, .21);
  for (const s of [-1, 1]) { k.box(.04, .43, .04, C.leg, s * .19, .21, -.17); k.box(.04, .86, .04, C.leg, s * .19, .43, .19); }
}
function mug(k, x, y, z, c) { k.cyl(.052, .044, .11, c, x, y + .055, z); k.cyl(.043, .043, .006, '#4a2a18', x, y + .109, z); k.ring(.032, .009, c, x + .062, y + .055, z); }
function bird(k, c = '#8f98a6') { // +x 를 본다
  k.ball(.115, c, 0, .16, 0, 1.35, 1, .9, 0, 0, .25); k.ball(.066, '#5d7a78', .13, .3, 0); k.ball(.07, '#6d7f92', .1, .24, 0, .9, 1.1, .9); k.mesh(new T.ConeGeometry(.02, .06, 8), '#e8a33a', .205, .295, 0, 0, 0, -Math.PI / 2);
  for (const s of [-1, 1]) { k.ball(.013, '#111', .165, .32, s * .05); k.ball(.09, '#747d8c', -.03, .17, s * .08, 1.35, .7, .35, 0, 0, .3); k.cyl(.008, .008, .08, '#d9614a', .02, .04, s * .035); } k.box(.13, .018, .09, '#5b6472', -.19, .13, 0);
}
function eraser(k) { k.box(.2, .045, .085, '#efe6d2', 0, .022, 0); k.box(.2, .035, .085, C.blue, 0, .062, 0); }
function slipper(k) { k.box(.115, .03, .27, C.white, 0, .015, 0, .012); k.ball(.066, '#e8564a', 0, .035, -.055, .92, .6, 1.15); }
function plant(k, s) {
  k.cyl(.12, .085, .18, C.pot, 0, .09, 0); k.cyl(.135, .135, .04, C.pot, 0, .17, 0); k.cyl(.11, .11, .01, '#4a2f1c', 0, .19, 0);
  if (s === 'cactus') { k.ball(.085, '#4d9552', 0, .32, 0, 1, 1.75, 1); k.ball(.036, '#4d9552', .1, .36, 0, 1, 1.8, 1); k.cyl(.02, .02, .08, '#4d9552', .07, .31, 0, 0, 1.57); k.ball(.034, '#4d9552', -.1, .32, 0, 1, 1.6, 1); k.cyl(.02, .02, .08, '#4d9552', -.07, .28, 0, 0, 1.57); k.ball(.034, '#ef6f9a', 0, .48, 0, 1, .7, 1); return; }
  if (s === 'dead') { k.cyl(.007, .01, .3, '#7a5a38', .02, .33, 0, 0, -.15); k.cyl(.005, .006, .13, '#7a5a38', .07, .4, 0, 0, -.9); k.cyl(.005, .006, .11, '#7a5a38', -.02, .37, .01, .3, .8); for (const [x, z] of [[.17, .1], [-.16, .12], [.1, .17]]) k.ball(.035, '#9a6b34', x, .012, z, 1.3, .25, .8); return; }
  if (s === 'wilt') { for (let i = 0; i < 11; i++) { const a = i * 2.4, u = i / 11, r = .13 + u * .03; k.ball(.075, i % 2 ? '#a99a45' : '#8f7f35', Math.sin(a) * r, .2 + u * .06, Math.cos(a) * r, .62, 1.15, .3, 1.9, a, 0); } k.cyl(.01, .012, .12, '#5f7f3a', 0, .22, 0); return; }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, u = i / 25, y = 1 - u * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)) * .15; k.ball(.07, i % 3 ? '#4c9b47' : '#74bd58', Math.sin(a) * r, .34 + y * .13, Math.cos(a) * r, .7, 1.1, .3, 1.1 - y * .9, a, 0); }
  for (const [x, y, z] of [[.02, .5, .04], [.14, .4, .06], [-.13, .42, .08], [.05, .36, .17], [.08, .43, -.13], [-.12, .38, -.1]]) { for (let i = 0; i < 5; i++) k.ball(.03, '#ff7fa8', x + Math.sin(i * 1.257) * .032, y + .01, z + Math.cos(i * 1.257) * .032, 1, .6, 1); k.ball(.02, C.yellow, x, y + .022, z); }
}
function sleeper(k, s) { // 책상 앞 의자에 앉아 -z 로 엎드림
  const c = s === 'blanket' ? '#e8894a' : '#3f5f9e'; k.ball(.25, c, 0, .74, -.03, .95, 1.05, .8, -.5); k.ball(.21, c, 0, .84, -.2, 1.1, .7, .9, -.3);
  for (const t of [-1, 1]) { k.ball(.075, '#3f5f9e', t * .24, .81, -.38, 1, .85, 2, 0, t * .7); k.box(.14, .13, .4, '#4a4f5a', t * .11, .51, -.16, .05); k.box(.12, .45, .12, '#4a4f5a', t * .11, .24, -.34, .04); k.box(.12, .08, .22, C.white, t * .11, .045, -.38, .03); }
  k.ball(.155, '#2b2320', 0, .93, -.44, 1, .92, 1.05); k.ball(.13, '#f0c39c', .045, .9, -.47, .9, .8, .9);
  if (s === 'blanket') { k.ball(.33, c, 0, .72, .02, 1, 1.05, .8, -.45); for (let i = 0; i < 9; i++) k.ball(.055, i % 2 ? '#fff1d6' : c, -.27 + i * .0675, .5 - Math.abs(i - 4) * -.012, .2 - Math.abs(i - 4) * .03); }
}

/* ---------- 교실 ---------- */
export function classroom(state = START, hot = []) {
  const s = { ...START, ...state }, k = new Kit(hot), P = (key, fn) => k.part(key, fn);
  // 바닥
  k.box(ROOM.w + th * 2, .16, ROOM.d + th * 2, '#8a5a34', 0, -.085, 0, .03);
  k.at(0, 0, 0, 0, () => k.flat(ROOM.w, ROOM.d, floorPic(), 0, 0, .003), -Math.PI / 2);
  // 책상과 의자
  const col = [-2.15, -.75, .65, 2.05], row = [-.85, .4, 1.65];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    const x = col[c], z = row[r], at = `${c}${r}`; if (at === '32') continue;
    if (at === '21') P('desk', () => k.at(x, 0, z, s.desk === 'turn' ? Math.PI * .8 : 0, () => { desk(k); k.at(0, 0, .5, 0, () => chair(k)); }));
    else {
      k.at(x, 0, z, 0, () => desk(k));
      if (at === '12') P('chair', () => { if (s.chair === 'up') k.at(x, 1.18, z + .02, 0, () => chair(k), Math.PI); else if (s.chair === 'in') k.at(x, 0, z + .5, 0, () => { k.blob(0, 0, .7, .7); chair(k); }); });
      else k.at(x, 0, z + .5, 0, () => { k.blob(0, 0, .7, .7); chair(k); });
    }
  }
  P('newdesk', () => { if (s.newdesk !== 'none') k.at(col[3], 0, row[2], 0, () => { desk(k); k.at(0, 0, .5, 0, () => chair(k)); if (s.newdesk === 'gift') { k.box(.3, .22, .3, C.red, 0, .865, 0); k.box(.31, .225, .06, C.yellow, 0, .866, 0); k.box(.06, .225, .31, C.yellow, 0, .866, 0); k.ring(.05, .016, C.yellow, .05, 1.01, 0, 0, 0, .5); k.ring(.05, .016, C.yellow, -.05, 1.01, 0, 0, 0, -.5); } }); });
  P('sleeper', () => { if (s.sleeper !== 'none') k.at(col[0], 0, row[2] + .46, 0, () => sleeper(k, s.sleeper)); });
  P('books', () => { const cs = [C.blue, C.yellow, C.red, '#63a375', '#8b6fc0', '#e98f3c', C.white]; for (let i = 0; i < s.books; i++) k.at(col[2] - .1, .755 + i * .062, row[0], (i * 1.7 % 1 - .5) * .5, () => { k.box(.36, .055, .27, cs[i], 0, .028, 0, .008); k.box(.345, .04, .262, '#fffbef', .012, .028, .008, .004); }); });
  P('milk', () => { for (let i = 0; i < s.milk; i++) k.at(col[1] + [.18, .02, .31, .16][i], .755 + (i === 3 ? .19 : 0), row[1] + [.05, .08, .1, .07][i], i * .4, () => { k.box(.115, .15, .115, '#f7f9fb', 0, .075, 0, .008); k.box(.118, .05, .118, C.blue, 0, .06, 0, .008); k.box(.115, .045, .03, C.blue, 0, .17, 0, .008); }); });
  P('bag', () => { if (s.bag !== 'none') k.at(col[3] + .53, .4, row[1], 0, () => { const c = s.bag === 'red' ? C.red : C.yellow; k.box(.17, .4, .34, c, 0, 0, 0, .05); k.box(.07, .2, .26, c, .1, -.06, 0, .03); k.ring(.05, .013, c, 0, .22, 0, 0, 1.57); }); });
  k.at(col[0] + .1, .757, row[0], .2, () => k.box(.3, .02, .22, C.white, 0, .01, 0, .004)); k.at(col[1] - .15, .757, row[2], -.3, () => k.box(.24, .04, .1, '#7d6bb8', 0, .02, 0)); // 공책, 필통
  // 교탁
  k.at(-.15, 0, -2.05, 0, () => {
    k.blob(0, 0, 1.3, .9); k.box(.95, .92, .52, C.wood2, 0, .46, 0, .025); k.box(1.05, .05, .62, C.wood, 0, .945, 0); k.box(.7, .6, .02, '#b97e42', 0, .46, .262);
    P('coffee', () => { for (let i = 0; i < s.coffee; i++) k.at(.12 + (i % 2) * .24, .97, -.06 + (i > 1 ? .22 : 0), 0, () => mug(k, 0, 0, 0, [C.white, C.blue, C.red][i]), 0, 0, 1.5); });
    k.box(.28, .02, .2, '#3f6fb0', -.25, .98, .08, .005);
  });
  // 슬리퍼, 비둘기는 자리를 옮겨 다닌다
  P('slipper', () => { if (s.slipper === 'floor') k.at(1.35, 0, 1.05, .7, () => { k.blob(0, 0, .26, .4); slipper(k); }, 0, 0, 1.5); });
  if (s.pigeon === 'podium') P('pigeon', () => k.at(-.42, .99, -1.98, -1.2, () => bird(k), 0, 0, 1.25));

  k.zone('front', () => {
    k.box(ROOM.w + th * 2, .95, th, C.mint, 0, .475, -Z - th / 2, .01); k.box(ROOM.w + th * 2, H - .95, th, C.cream, 0, .95 + (H - .95) / 2, -Z - th / 2, .01); k.box(ROOM.w + th * 2, .05, th + .02, C.cut, 0, H + .02, -Z - th / 2); k.box(ROOM.w, .1, .02, C.trim, 0, .05, -Z + .01);
    k.box(3.86, 1.36, .05, C.frame, -.15, 1.5, -Z + .02); k.flat(3.7, 1.23, boardPic(), -.15, 1.5, -Z + .047); k.box(3.7, .04, .13, C.frame, -.15, .84, -Z + .09);
    k.box(.09, .02, .02, '#fff', -.7, .87, -Z + .1); k.box(.09, .02, .02, C.yellow, -.5, .87, -Z + .11);
    P('date', () => k.flat(1.2, .45, datePic(s.date), 1.12, 1.86, -Z + .052, { order: 2 }));
    P('noisy', () => { if (s.noisy) k.flat(1.2, .75, noisyPic(s.noisy), 1.12, 1.26, -Z + .052, { order: 2 }); });
    P('doodle', () => { if (s.doodle) k.flat(1, 1, doodlePic(s.doodle), -1.5, 1.45, -Z + .052, { order: 2 }); });
    P('eraser', () => { if (s.eraser === 'tray') k.at(.45, .86, -Z + .1, 0, () => eraser(k), 0, 0, 1.6); });
    P('motto', () => { k.box(1.76, .47, .04, C.frame, -.85, 2.44, -Z + .03); k.flat(1.68, .42, mottoPic(s.motto), -.85, 2.44, -Z + .055); });
    P('clock', () => k.at(.75, 2.43, -Z + .03, 0, () => { k.cyl(.27, .27, .05, C.dark, 0, 0, 0, Math.PI / 2, 0, 28); k.flat(.48, .48, clockPic(s.clock === 'tilt' ? '828' : s.clock), 0, 0, .031); k.ring(.255, .022, C.dark, 0, 0, .03); }, 0, s.clock === 'tilt' ? .6 : 0));
    P('tv', () => k.at(2.62, 1.85, -Z + .1, -.12, () => { k.box(1.12, .68, .07, '#22262b', 0, 0, 0); k.flat(1.04, .6, tvPic(s.tv), 0, 0, .038); }));
    P('calendar', () => { k.flat(.5, .643, calPic(s.calendar), -2.6, 1.98, -Z + .012); });
    // 스탠드 에어컨
    k.at(-2.85, 0, -Z + .3, .35, () => { k.blob(0, 0, .85, .7); k.box(.52, 1.55, .36, C.white, 0, .775, 0, .05); k.box(.4, .3, .02, '#cfd6d9', 0, 1.3, .18); for (let i = 0; i < 4; i++) k.box(.38, .02, .02, '#9aa5aa', 0, 1.21 + i * .06, .19); k.box(.1, .03, .01, C.blue, 0, 1.03, .182); });
    if (s.slipper === 'ac') P('slipper', () => k.at(-2.83, 1.555, -Z + .3, .9, () => slipper(k), 0, 0, 1.7));
  });

  k.zone('back', () => k.at(0, 0, 0, Math.PI, () => { // 돌려 놓았으니 여기서는 앞면이 +z, 왼쪽(-x)이 복도
    k.box(ROOM.w + th * 2, .95, th, C.mint, 0, .475, -Z - th / 2, .01); k.box(ROOM.w + th * 2, H - .95, th, C.cream, 0, .95 + (H - .95) / 2, -Z - th / 2, .01); k.box(ROOM.w + th * 2, .05, th + .02, C.cut, 0, H + .02, -Z - th / 2);
    // 사물함 8칸 x 2단
    const cs = ['#7fb3d5', '#f2d28b', '#7fb3d5', '#eaa48f']; k.blob(.35, -Z + .25, 4.5, .9); k.box(4.1, 1.06, .42, '#e9e2d2', .35, .53, -Z + .21, .02);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const x = .35 - 1.785 + i * .51, y = .29 + j * .49, no = i + 1 + (1 - j) * 8;
      const door = () => { k.box(.47, .45, .025, cs[(i + j) % 4], 0, 0, 0); k.box(.03, .1, .03, C.dark, .17, 0, .02); };
      if (no === 7) P('locker', () => { if (s.locker === 'shut') k.at(x, y, -Z + .425, 0, door); else { k.box(.44, .42, .02, '#4b4038', x, y, -Z + .425); k.at(x - .235, y, -Z + .43, -1.9, () => k.at(.235, 0, 0, 0, door)); k.box(.2, .16, .1, C.red, x - .06, y - .12, -Z + .45); k.box(.16, .1, .1, C.white, x + .1, y - .15, -Z + .45);
        if (s.locker === 'spill') { k.at(x + .1, 0, -Z + .85, .5, () => { k.box(.34, .05, .3, C.blue, 0, .03, 0, .02); k.box(.2, .05, .22, C.white, .16, .06, .1, .02); }); k.at(x - .25, 0, -Z + .95, 0, () => { k.cyl(.075, .055, .12, C.red, 0, .06, 0, 0, 0); k.cyl(.078, .078, .012, C.white, 0, .12, 0); }); k.at(x + .35, 0, -Z + .78, -.4, () => k.cyl(.075, .055, .12, C.yellow, 0, .07, 0, 1.57, 0)); } } });
      else k.at(x, y, -Z + .425, 0, door); }
    P('ball', () => { const x = -1.3, y = 1.06, z = -Z + .22; if (s.ball === 'basket') { k.ball(.17, '#e07a2c', x, y + .17, z); for (const [a, b] of [[0, 0], [0, 1.57], [1.57, 0]]) k.ring(.169, .006, '#3a2013', x, y + .17, z, a, b, 0); } else if (s.ball === 'soccer') { k.ball(.16, '#fbfbf7', x, y + .16, z); for (const [a, b, c] of [[0, 1, 0], [.9, .3, .3], [-.9, .3, .3], [0, .1, 1], [.5, .6, -.7], [-.6, .6, -.6], [0, -.5, .9]]) { const l = Math.hypot(a, b, c); k.ball(.05, '#23262b', x + a / l * .125, y + .16 + b / l * .125, z + c / l * .125); } } else if (s.ball === 'melon') { k.ball(.21, '#3f8f45', x, y + .19, z, 1.15, .95, 1); for (let i = 0; i < 4; i++) k.ring(.205, .012, '#1f5a2c', x, y + .19, z, 0, i * .785, 0); k.cyl(.012, .012, .06, '#6f8a3c', x, y + .41, z); } });
    P('globe', () => { if (s.globe === 'none') return; k.at(1.95, 1.06, -Z + .22, 0, () => { k.cyl(.1, .12, .03, C.dark, 0, .015, 0); k.cyl(.012, .012, .1, C.dark, 0, .07, 0); k.at(0, .27, 0, 0, () => { k.ring(.185, .012, C.yellow, 0, 0, 0, 0, 0, 1.2, 3.6); k.ball(.155, '#3b83c9', 0, 0, 0); const f = s.globe === 'flip' ? -1 : 1; for (const [a, b, c, t] of [[.4, .5, .8, 1.2], [-.6, .55, .5, 1], [.1, -.2, 1, .8], [-.75, -.5, .4, .7], [.8, -.1, .4, .7]]) { const l = Math.hypot(a, b, c); k.ball(.07 * t, '#66b04f', a / l * .105, f * b / l * .105, c / l * .105); } k.ball(.075, '#fff', 0, f * .095, 0, 1, .85, 1); }); }); });
    P('fish', () => k.at(.75, 1.06, -Z + .22, 0, () => { k.cyl(.17, .15, .2, '#a9dcef', 0, .1, 0, 0, 0, 24); k.cyl(.175, .175, .012, '#e4f6fb', 0, .235, 0, 0, 0, 24); k.ring(.17, .008, '#e4f6fb', 0, .26, 0, 1.57); const f = (x, y, z, d) => { k.ball(.04, '#ff7a2b', x, y, z, 1.4, .9, .5); k.mesh(new T.ConeGeometry(.035, .05, 6), '#ff7a2b', x - d * .065, y, z, 0, 0, -d * 1.57, 1, 1, .4); k.ball(.008, '#111', x + d * .035, y + .01, z + .02); }; if (s.fish === 'duck') { k.ball(.075, '#ffd23c', 0, .27, 0, 1.25, .8, 1); k.ball(.05, '#ffd23c', .055, .35, 0); k.box(.04, .014, .04, '#f08a24', .112, .345, 0); for (const t of [-1, 1]) k.ball(.008, '#111', .085, .365, t * .03); } else { f(.03, .12, .15, 1); if (s.fish > 1) { f(-.07, .06, .145, -1); f(.09, .05, .13, 1); } } }, 0, 0, 1.5));
    // 게시판
    k.box(3.3, 1.02, .04, C.frame, .55, 1.95, -Z + .02); k.box(3.18, .9, .02, '#5f93b8', .55, 1.95, -Z + .04);
    for (let i = 0; i < 5; i++) { const f = () => k.flat(.46, .6, sheetPic(i), 0, 0, 0), x = -.72 + i * .635, z = -Z + .057, r = [.03, -.04, .02, -.02, .04][i]; if (i === 2) P('papers', () => { if (s.papers !== 'gone') k.at(x, 1.95, z, 0, f, 0, s.papers === 'flip' ? Math.PI : r); }); else k.at(x, 1.95, z, 0, f, 0, r); }
    // 청소함(복도 쪽 구석)
    k.at(-2.55, 0, -Z + .28, 0, () => { k.blob(0, 0, 1, .8); k.box(.72, 1.6, .5, '#b9c4c6', 0, .8, 0, .02); k.box(.012, 1.46, .01, '#7e8b8e', 0, .82, .253); for (const t of [-1, 1]) k.box(.03, .14, .03, C.dark, t * .06, .85, .26); k.flat(.4, .15, label('청소함', '#333'), 0, 1.35, .256); });
    // 우산꽂이(창가 구석)
    k.at(2.85, 0, -Z + .33, 0, () => { k.blob(0, 0, .6, .6); k.box(.34, .4, .34, '#5c6a73', 0, .2, 0, .02); P('umbrella', () => { for (let i = 0; i < s.umbrella; i++) k.at([-.05, .08, .02][i], .3, [.05, .02, -.09][i], i, () => { const c = [C.blue, C.red, C.yellow][i]; k.cyl(.045, .012, .5, c, 0, .28, 0); k.cyl(.01, .01, .18, C.dark, 0, .6, 0); k.ring(.035, .011, C.wood2, .035, .69, 0, 0, 0, 0, 3.14); }, .16, -.1 + i * .1); }); }, 0, 0, 1.35);
  }));

  k.zone('window', () => {
    const x = -X - th / 2, win = [-1.95, 0, 1.95], sill = .95, top = 2.3;
    k.box(th, sill, ROOM.d, C.mint, x, sill / 2, 0, .01); k.box(th, H - top, ROOM.d, C.cream, x, (H + top) / 2, 0, .01); k.box(th + .02, .05, ROOM.d, C.cut, x, H + .02, 0); k.box(.02, .1, ROOM.d, C.trim, -X + .01, .05, 0);
    for (const [a, b] of [[-Z, -2.75], [-1.15, -.8], [.8, 1.15], [2.75, Z]]) k.box(th, top - sill, b - a, C.cream, x, (top + sill) / 2, (a + b) / 2, .01);
    k.box(.3, .05, ROOM.d - .1, C.white, -X + .08, sill, 0);
    for (const z of win) { for (const t of [-1, 1]) { k.box(.06, .06, 1.6, C.white, x, t > 0 ? top - .03 : sill + .05, z); k.box(.06, top - sill, .06, C.white, x, (top + sill) / 2, z + t * .77); } k.box(.05, top - sill, .06, C.white, x, (top + sill) / 2, z); k.at(x, (top + sill) / 2, z, Math.PI / 2, () => k.flat(1.5, 1.3, 'glass')); }
    k.at(-X - .22, 1.62, 0, Math.PI / 2, () => k.flat(ROOM.d - .5, 1.5, skyPic(s.sky)));
    const drape = (z, w, c = '#f2c25b') => { const n = Math.max(3, Math.round(w / .1)); for (let i = 0; i < n; i++) k.cyl(w / n * .62, w / n * .68, 1.5, c, -X + .1 + (i % 2) * .035, 1.66, z - w / 2 + (i + .5) * w / n, 0, 0, 10); };
    k.cyl(.016, .016, ROOM.d - .2, C.wood2, -X + .12, 2.42, 0, Math.PI / 2); drape(-2.85, .3); drape(-.98, .34); drape(.98, .34); // 묶어 둔 커튼
    P('curtain', () => s.curtain === 'open' ? drape(2.85, .3) : drape(2.1, 1.75));
    P('plant', () => k.at(-X + .13, .975, -.35, 0, () => plant(k, s.plant), 0, 0, 1.15));
    if (s.pigeon === 'one' || s.pigeon === 'two') P('pigeon', () => { k.at(-X + .12, .975, .3, .25, () => bird(k), 0, 0, 1.15); if (s.pigeon === 'two') k.at(-X + .12, .975, .62, -.3, () => bird(k, '#c9cdd3'), 0, 0, 1.15); });
  });

  k.zone('hall', () => k.at(0, 0, 0, -Math.PI / 2, () => { // 돌려 놓았으니 앞면이 +z, 왼쪽(-x)이 칠판
    const wall = (a, b, y0, y1, c) => k.box(b - a, y1 - y0, th, c, (a + b) / 2, (y0 + y1) / 2, -X - th / 2, .01), D = 2.05, d1 = [-2.6, -1.6], d2 = [1.7, 2.7];
    for (const [a, b] of [[-Z, d1[0]], [d1[1], d2[0]], [d2[1], Z]]) { wall(a, b, 0, .95, C.mint); wall(a, b, .95, D, C.cream); k.box(b - a, .1, .02, C.trim, (a + b) / 2, .05, -X + .01); }
    wall(-Z, Z, D, H, C.cream); k.box(ROOM.d, .05, th + .02, C.cut, 0, H + .02, -X - th / 2);
    for (const [a, b] of [d1, d2]) { k.box(.07, D, .2, C.trim, a, D / 2, -X - .05); k.box(.07, D, .2, C.trim, b, D / 2, -X - .05); k.box(b - a + .07, .07, .2, C.trim, (a + b) / 2, D, -X - .05); }
    const leaf = () => { k.box(.94, 1.98, .05, '#e9b45f', 0, .99, 0); k.box(.46, .5, .056, '#dff0f3', 0, 1.42, 0); k.box(.05, .16, .09, C.dark, .36, .98, 0); };
    k.at(2.2, 0, -X - .06, 0, leaf); k.box(1, 2, .02, '#6f6a5e', 2.2, 1, -X - .13); k.box(1, 2, .02, '#6f6a5e', -2.1, 1, -X - .13);
    k.flat(.36, .135, label('뒷문', '#fff', C.blue), 2.2, 2.2, -X + .012);
    P('door', () => { const a = s.door === 'shut' ? 0 : -.62; k.at(-2.57, 0, -X - .05, a, () => k.at(.47, 0, 0, 0, leaf)); if (s.door === 'trap') k.at(-2.57, 0, -X - .05, a, () => k.at(.8, 1.985, .02, .1, () => eraser(k), 0, 0, 1.7)); });
    k.flat(.36, .135, label('앞문', '#fff', C.blue), -2.1, 2.2, -X + .012);
    P('table', () => { k.box(1.16, 1.38, .03, C.wood2, -.7, 1.62, -X + .015); k.flat(1.1, 1.32, tablePic(s.table), -.7, 1.62, -X + .034); });
    k.box(.7, .9, .03, C.wood2, .55, 1.62, -X + .015); k.flat(.64, .84, picture('rule', 320, 420, (g, w, h) => { paper(g, w, h); text(g, '우리 반 약속', w / 2, 52, 44, C.blue, bold); ['지각 안 하기', '뛰지 않기', '우유 마시기', '비둘기', '밥 주지 않기'].forEach((t, i) => text(g, t, w / 2, 128 + i * 60, 46, '#222')); }), .55, 1.62, -X + .034);
    // 쓰레기통, 빗자루
    k.at(1.25, 0, -X + .3, 0, () => P('bin', () => { const can = () => { k.cyl(.19, .15, .42, '#4a86b8', 0, .21, 0); k.ring(.19, .016, '#386a94', 0, .42, 0, 1.57); k.cyl(.17, .17, .01, '#24384a', 0, .415, 0); }, junk = l => l.forEach(([x, y, z, c, r]) => k.ball(r, c, x, y, z, 1, .85, 1.1)); if (s.bin === 'over') { k.blob(0, .15, .8, .6); k.at(.12, .17, .1, .6, () => k.at(0, -.2, 0, 0, can), 0, -1.45); junk([[.5, .06, .2, C.white, .07], [.62, .05, .02, '#f2d28b', .06], [.48, .05, -.05, C.red, .05], [.72, .06, .22, C.white, .065]]); } else { k.blob(0, 0, .6, .6); can(); if (s.bin === 'full') junk([[0, .46, 0, C.white, .1], [.1, .45, .06, '#f2d28b', .08], [-.09, .46, .05, C.red, .07], [.02, .56, .02, C.white, .075], [-.05, .47, -.08, '#7fb3d5', .08]]); } }));
    P('broom', () => { const b = () => { k.cyl(.016, .016, 1.05, C.wood2, 0, .75, 0); k.box(.26, .07, .06, C.red, 0, .25, 0); k.box(.27, .2, .055, '#e8cf8d', 0, .12, 0); }; if (s.broom === 'stand') k.at(.72, 0, -X + .16, 0, b, -.09); else if (s.broom === 'fall') k.at(.95, .04, -X + .62, 1.25, b, Math.PI / 2); });
  }));

  const r = k.build(ZONES);
  // 햇빛이 창문으로만 들어오게 하는 뚜껑. 그림자를 구울 때만 켠다.
  r.roof = new T.Mesh(new T.BoxGeometry(ROOM.w + .6, .1, ROOM.d + .6), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); r.roof.position.y = H + .1; r.roof.castShadow = true; r.roof.visible = false; r.group.add(r.roof);
  r.state = s; return r;
}
