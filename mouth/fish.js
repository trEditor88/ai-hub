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

export function lips(c, r, o, w) {
  const pout = Math.max(0, -w), grin = Math.max(0, w);
  o = Math.min(o, 1.25);
  const a = r * (1 + .3 * grin - .5 * pout - .1 * Math.min(1, o)), h = r * (.03 + .95 * o), th = r * (.27 + .13 * pout);
  const up = -r * .16 * grin * (1 - Math.min(1, o) * .4); // 웃으면 입꼬리가 올라간다
  const shape = (x, top, bot, bow) => {
    c.beginPath(); c.moveTo(-x, up);
    c.bezierCurveTo(-x * .72, -top + up * .3, -x * .3, -top - bow, 0, -top + bow * .6);
    c.bezierCurveTo(x * .3, -top - bow, x * .72, -top + up * .3, x, up);
    c.bezierCurveTo(x * .8, bot, x * .35, bot * 1.12, 0, bot * 1.12);
    c.bezierCurveTo(-x * .35, bot * 1.12, -x * .8, bot, -x, up); c.closePath();
  };
  c.fillStyle = '#a81626'; shape(a + th * .75, h * .62 + th, h * .95 + th * 1.35, th * .16); c.fill();
  c.fillStyle = '#e5283c'; c.save(); c.translate(0, -th * .1); shape(a + th * .68, h * .62 + th * .9, h * .95 + th * 1.08, th * .16); c.fill(); c.restore();
  if (o > .06) {
    c.save(); shape(a * .92, h * .62, h * .9, 0); c.fillStyle = '#4d0713'; c.fill(); c.clip();
    c.fillStyle = '#f0798a'; c.beginPath(); c.ellipse(0, h * 1.05, a * .55, h * .5, 0, 0, TAU); c.fill();
    if (pout < .55) { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-a * .62, -h * .62 - r * .06, a * 1.24, r * .24, r * .06); c.fill(); }
    c.restore();
  } else {
    c.strokeStyle = '#7d0d1a'; c.lineWidth = r * .05; c.beginPath(); c.moveTo(-a, up); c.quadraticCurveTo(0, -up * .9 + r * .04, a, up); c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-a * .3, h * .95 + th * .55, a * .26, th * .13, .12, 0, TAU); c.fill();
}

function fin(c, r, flip, lift, wave) {
  c.save(); c.scale(flip, 1); c.rotate(-lift + wave);
  c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(0, -r * .16);
  c.bezierCurveTo(r * .3, -r * .42, r * .74, -r * .36, r * .8, -r * .06); c.bezierCurveTo(r * .84, r * .2, r * .4, r * .34, 0, r * .16); c.fill();
  c.strokeStyle = '#ef7d1a'; c.lineWidth = r * .03; c.lineCap = 'round';
  for (const k of [-.16, 0, .14]) { c.beginPath(); c.moveTo(r * .2, k * r * .5); c.lineTo(r * .64, k * r); c.stroke(); }
  c.restore();
}

/** m = {o,w}, hide 0~1 이면 지느러미로 입을 가린다, happy 는 눈웃음 */
export function fish(c, W, H, t, m, { hide = 0, happy = false, size = 1 } = {}) {
  const r = Math.min(W * .4, H * .41) * size, x = W / 2, y = H * .5 + Math.sin(t * 1.4) * r * .025;
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * .9) * .025);
  // 꼬리와 등지느러미
  c.fillStyle = '#ef7d1a';
  c.beginPath(); c.moveTo(-r * .5, -r * .7); c.quadraticCurveTo(-r * .3, -r * 1.28, r * .06 + Math.sin(t * 2) * r * .04, -r * 1.2); c.quadraticCurveTo(r * .42, -r * 1.12, r * .52, -r * .68); c.fill();
  const wave = Math.sin(t * 3.2) * .12;
  if (hide < .5) { c.save(); c.translate(-r * .92, r * .12); fin(c, r * .75, -1, -.25, wave); c.restore(); c.save(); c.translate(r * .92, r * .12); fin(c, r * .75, 1, -.25, wave); c.restore(); }
  // 몸
  c.fillStyle = '#e8650f'; c.beginPath(); c.ellipse(0, 0, r * 1.02, r * .96, 0, 0, TAU); c.fill();
  c.save(); c.beginPath(); c.ellipse(0, 0, r * 1.02, r * .96, 0, 0, TAU); c.clip();
  c.fillStyle = '#ff8a24'; c.beginPath(); c.ellipse(-r * .1, -r * .12, r * 1.0, r * .93, 0, 0, TAU); c.fill();
  c.fillStyle = '#ffd9a0'; c.beginPath(); c.ellipse(0, r * .62, r * .82, r * .68, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(200,80,5,.35)'; c.lineWidth = r * .025;
  for (const [sx, sy] of [[-.2, -.78], [.02, -.82], [.24, -.78], [-.1, -.67], [.13, -.67]]) { c.beginPath(); c.arc(r * sx, r * sy, r * .1, .25, Math.PI - .25); c.stroke(); }
  c.restore();
  // 볼
  c.fillStyle = 'rgba(240,80,60,.28)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * r * .73, r * .13, r * .14, r * .09, 0, 0, TAU); c.fill(); }
  // 눈
  const blink = (t % 3.7) < .13, big = 1 + Math.min(m.o, 1) * .1;
  for (const s of [-1, 1]) {
    c.save(); c.translate(s * r * .5, -r * .34);
    c.fillStyle = '#e8650f'; c.beginPath(); c.arc(0, 0, r * .3 * big, 0, TAU); c.fill();
    if (happy || blink) {
      c.strokeStyle = '#1b1d22'; c.lineWidth = r * .055; c.lineCap = 'round'; c.beginPath();
      happy ? c.arc(0, r * .07, r * .16, Math.PI * 1.12, Math.PI * 1.88) : (c.moveTo(-r * .16, 0), c.lineTo(r * .16, 0)); c.stroke();
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r * .255 * big, 0, TAU); c.fill();
      c.fillStyle = '#1b1d22'; c.beginPath(); c.arc(-s * r * .03, r * .03, r * .145, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-s * r * .03 - r * .05, -r * .03, r * .05, 0, TAU); c.fill();
    }
    c.restore();
  }
  c.save(); c.translate(0, r * .33); lips(c, r * .36, m.o, m.w); c.restore();
  if (hide > 0) for (const s of [-1, 1]) { c.save(); c.translate(s * r * (1.1 - hide * .32), r * (.75 - hide * .32)); fin(c, r * 1.12, -s, .02 * s, wave * .3); c.restore(); }
  c.restore();
}
