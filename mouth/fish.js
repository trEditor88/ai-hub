// 붕어 한 마리. 입모양 숫자(o, w)를 받아 캔버스에 그린다.
const TAU = Math.PI * 2;
const bubbles = Array.from({ length: 14 }, (_, i) => ({ x: (i * .381) % 1, r: .008 + (i * 7 % 5) * .004, s: .05 + (i * 3 % 7) * .012, p: i * .73 }));

export function water(c, W, H, t) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b8fe6'); g.addColorStop(1, '#0057b0');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 4; i++) {
    const x = W * (.05 + i * .29) + Math.sin(t * .4 + i) * W * .02;
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x + W * .1, 0); c.lineTo(x - W * .06, H); c.lineTo(x - W * .26, H); c.fill();
  }
  // 바닥 모래와 물풀
  c.fillStyle = '#004a99';
  c.beginPath(); c.moveTo(0, H * .93); c.quadraticCurveTo(W * .3, H * .86, W * .6, H * .93); c.quadraticCurveTo(W * .82, H * .98, W, H * .91); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  c.lineCap = 'round';
  for (const [x, h, k] of [[.06, .34, 0], [.12, .24, 1], [.9, .3, 2], [.95, .42, 3]]) {
    c.strokeStyle = k % 2 ? '#003f85' : '#00468f'; c.lineWidth = Math.min(W, H) * .035;
    const s = Math.sin(t * .9 + k) * W * .025;
    c.beginPath(); c.moveTo(W * x, H); c.bezierCurveTo(W * x - s, H * (1 - h * .4), W * x + s * 2, H * (1 - h * .7), W * x + s, H * (1 - h)); c.stroke();
  }
  c.lineWidth = Math.max(1, W * .003); c.strokeStyle = 'rgba(255,255,255,.55)';
  for (const b of bubbles) {
    const y = 1.05 - ((t * b.s + b.p) % 1.15);
    c.beginPath(); c.arc(W * (b.x + Math.sin(t + b.p * 5) * .01), H * y, Math.min(W, H) * b.r * 1.6, 0, TAU); c.stroke();
  }
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const INK = '#4b2420', ORANGE = '#ff7a3d', LIGHT = '#ffa468', DEEP = '#dd5420', WHITE = '#fffaf3';

/** 입. 입술과 이빨 없이 어두운 모양 하나로, 다물면 웃는 선 */
function mouth(c, r, m) {
  const open = clamp(m.o, 0, 1.15), pout = clamp(-m.w), grin = clamp(m.w);
  if (open < .07 && pout < .2 && grin < .2) { c.strokeStyle = INK; c.lineWidth = r * .1; c.beginPath(); c.moveTo(-r * .27, -r * .03); c.quadraticCurveTo(0, r * .2, r * .27, -r * .03); c.stroke(); return; }
  const a = r * (.6 + .24 * grin - .34 * pout), h = r * (.08 + .58 * open + .12 * grin * (1 - open) + .1 * pout), up = -h * .3 * grin - r * .07 * grin;
  const top = -h * mix(.9, .3, grin), bot = h * 1.1, k = mix(.56, .62, grin), q = mix(.56, .9, grin);
  c.beginPath(); c.moveTo(-a, up);
  c.bezierCurveTo(-a, mix(up, top, q), -a * k, top, 0, top); c.bezierCurveTo(a * k, top, a, mix(up, top, q), a, up);
  c.bezierCurveTo(a, mix(up, bot, .6), a * .56, bot, 0, bot); c.bezierCurveTo(-a * .56, bot, -a, mix(up, bot, .6), -a, up); c.closePath();
  if (pout > .3) { c.strokeStyle = '#ffd3bf'; c.lineWidth = r * .34 * pout; c.stroke(); }
  c.strokeStyle = INK; c.lineWidth = r * .12; c.stroke(); c.fillStyle = '#8c2a35'; c.fill();
  if (open > .3 || grin > .5) { c.save(); c.clip(); c.fillStyle = '#ff9a94'; c.beginPath(); c.ellipse(0, bot + h * .14, a * .62, h * .62, 0, 0, TAU); c.fill(); c.restore(); }
}

/** 지느러미. 뿌리 (0,0) 에서 +x 로 펼쳐진다. lens = 끝 물결 마디의 길이, spread = 벌어진 각, base = 뿌리 두께, bulge 가 크면 둥글고 작으면 나팔처럼 벌어진다 */
function fin(c, lens, spread, base, line, sway = 0, bulge = 1.15) {
  const n = lens.length - 1, pt = (i, k = 1) => { const q = mix(-spread, spread, i / n) + sway * (.5 + Math.abs(i / n - .5)); return [Math.cos(q) * lens[i] * k, Math.sin(q) * lens[i] * k]; };
  const big = Math.max(...lens), shape = () => {
    let p = pt(0); c.beginPath(); c.moveTo(0, -base); c.quadraticCurveTo(p[0] * .5, p[1] * bulge - base * .5, p[0], p[1]);
    for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1), l = Math.hypot(a[0] + b[0], a[1] + b[1]) / 2, k = 1 + big * .13 / l; c.quadraticCurveTo((a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k, b[0], b[1]); }
    p = pt(n); c.quadraticCurveTo(p[0] * .5, p[1] * bulge + base * .5, 0, base); c.closePath();
  };
  shape(); c.fillStyle = LIGHT; c.fill(); c.save(); c.clip(); c.fillStyle = ORANGE; c.beginPath(); c.arc(0, 0, big * .66, 0, TAU); c.fill(); c.restore();
  c.strokeStyle = DEEP; c.lineWidth = line * .5; for (let i = 1; i < n; i++) { const a = pt(i, .42), b = pt(i, .84); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
  shape(); c.strokeStyle = INK; c.lineWidth = line; c.stroke();
}

/** 굵은 테두리의 흰·주황 붕어. m = {o,w}, hide 면 지느러미로 입을 가린다, happy 는 눈웃음 */
export function fish(c, W, H, t, m, { hide = 0, happy = false, size = 1 } = {}) {
  const r = Math.min(W * .34, H * .43) * size, L = r * .07, wag = Math.sin(t * 2.4) * .09, blink = t % 4.1 > 3.98;
  c.save(); c.lineJoin = c.lineCap = 'round';
  c.translate(W / 2 - r * .32, H * .54 + Math.sin(t * 1.4) * r * .025); c.rotate(Math.sin(t * .9) * .025);
  const put = (x, y, q, f) => { c.save(); c.translate(r * x, r * y); c.rotate(q); f(); c.restore(); };
  // 몸 뒤: 꼬리, 등지느러미, 배지느러미
  put(.84, .0, wag * .8, () => fin(c, [.72, .84, .76, .5, .76, .84, .72].map(k => k * r), .86, r * .13, L, wag, .3));
  const sail = () => { // 등지느러미: 등 곡선을 따라 솟았다가 뒤로 눕는다
    const d = wag * r * .3; c.beginPath(); c.moveTo(-r * .46, -r * .66); c.bezierCurveTo(-r * .3, -r * .98, -r * .08, -r * 1.2, r * .26 + d, -r * 1.2);
    c.quadraticCurveTo(r * .4 + d, -r * 1.17, r * .36 + d, -r * 1.05); c.quadraticCurveTo(r * .54 + d, -r * 1.02, r * .48 + d, -r * .88); c.quadraticCurveTo(r * .66 + d, -r * .84, r * .6, -r * .68); c.lineTo(r * .5, -r * .4); c.lineTo(-r * .3, -r * .5); c.closePath();
  };
  sail(); c.fillStyle = LIGHT; c.fill(); c.save(); c.clip(); c.fillStyle = ORANGE; c.beginPath(); c.ellipse(-r * .02, -r * .56, r * .56, r * .5, .1, 0, TAU); c.fill(); c.restore();
  c.strokeStyle = DEEP; c.lineWidth = L * .5; for (const [a, b, e, f] of [[-.02, -.9, .1, -1.09], [.18, -.84, .32, -.99], [.34, -.74, .47, -.83]]) { c.beginPath(); c.moveTo(r * a, r * b); c.lineTo(r * e, r * f); c.stroke(); }
  sail(); c.strokeStyle = INK; c.lineWidth = L; c.stroke();
  put(.12, .62, 1.0 - wag * .4, () => fin(c, [.38, .42, .4, .34].map(k => k * r), .46, r * .1, L * .9));
  const body = () => {
    c.beginPath(); c.moveTo(-r * .14, -r * .81);
    c.bezierCurveTo(r * .42, -r * .83, r * .72, -r * .44, r * 1.0, -r * .17); c.quadraticCurveTo(r * 1.08, 0, r * 1.0, r * .17);
    c.bezierCurveTo(r * .72, r * .5, r * .42, r * .83, -r * .14, r * .81);
    c.bezierCurveTo(-r * .7, r * .8, -r * 1.02, r * .46, -r * 1.02, 0); c.bezierCurveTo(-r * 1.02, -r * .46, -r * .7, -r * .8, -r * .14, -r * .81); c.closePath();
  };
  body(); c.fillStyle = WHITE; c.fill(); c.save(); body(); c.clip();
  // 배 쪽 그늘 한 겹
  c.fillStyle = '#f8e2d2'; c.beginPath(); c.rect(-r * 1.2, -r, r * 2.6, r * 2.2); c.ellipse(-r * .1, -r * .16, r * 1.06, r * .86, 0, 0, TAU, true); c.fill('evenodd');
  // 주황 무늬: 머리와 꼬리 쪽
  c.fillStyle = ORANGE; c.beginPath(); c.moveTo(-r * .82, -r * .95); c.bezierCurveTo(-r * .84, -r * .5, -r * .5, -r * .38, -r * .24, -r * .5); c.bezierCurveTo(-r * .02, -r * .6, r * .1, -r * .36, r * .34, -r * .44); c.bezierCurveTo(r * .52, -r * .5, r * .5, -r * .8, r * .42, -r); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(r * 1.2, -r * .5); c.lineTo(r * .8, -r * .5); c.bezierCurveTo(r * .56, -r * .28, r * .74, -r * .1, r * .62, r * .06); c.bezierCurveTo(r * .52, r * .24, r * .7, r * .3, r * .66, r * .52); c.lineTo(r * 1.2, r * .5); c.closePath(); c.fill();
  c.strokeStyle = LIGHT; c.lineWidth = r * .07; c.beginPath(); c.arc(-r * .14, -r * .02, r * .69, -2.12, -1.72); c.stroke();
  // 비늘 몇 개
  c.strokeStyle = '#f3b596'; c.lineWidth = L * .5; for (const [x, y] of [[.46, -.2], [.46, .06], [.32, .2], [.46, .32], [.32, .46]]) { c.beginPath(); c.arc(r * x, r * y, r * .095, -1.2, 1.2); c.stroke(); }
  c.restore(); body(); c.strokeStyle = INK; c.lineWidth = L; c.stroke();
  c.fillStyle = ORANGE; c.beginPath(); c.ellipse(r * 1.0, 0, r * .12, r * .115, 0, 0, TAU); c.fill(); // 몸과 꼬리를 잇는다
  // 얼굴
  const ey = -r * .12, k = r * .1, look = hide ? .4 : 0;
  c.fillStyle = '#ffb3a1'; for (const x of [-.86, .3]) { c.beginPath(); c.ellipse(r * x, r * .1, r * .105, r * .065, 0, 0, TAU); c.fill(); }
  for (const x of [-r * .7, r * .16]) {
    c.fillStyle = c.strokeStyle = INK; c.lineWidth = k * .55; c.beginPath();
    if (happy) { c.moveTo(x - k * 1.05, ey + k * .4); c.quadraticCurveTo(x, ey - k * 1.3, x + k * 1.05, ey + k * .4); c.stroke(); continue; }
    if (blink) { c.moveTo(x - k, ey); c.lineTo(x + k, ey); c.stroke(); continue; }
    c.ellipse(x + look * k, ey, k, k * 1.18, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x + look * k - k * .28, ey - k * .42, k * .36, 0, TAU); c.fill(); c.beginPath(); c.arc(x + look * k + k * .34, ey + k * .45, k * .16, 0, TAU); c.fill();
  }
  if (!hide) put(-.27, .28, 0, () => mouth(c, r * .56, m));
  // 옆지느러미: 평소엔 살랑, 가릴 땐 입 앞으로
  hide ? put(.42, .42, Math.PI + .12 + wag * .2, () => fin(c, [.86, .98, 1.02, .98, .86].map(k => k * r), .34, r * .05, L))
    : put(.4, .36, .62 + wag, () => fin(c, [.34, .4, .39, .32].map(k => k * r), .52, r * .03, L * .85));
  c.restore();
}
