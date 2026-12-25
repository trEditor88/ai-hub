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

const mix = (a, b, k) => a + (b - a) * k;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** 입. 가운데가 (0,0), r 은 입 크기. 모양이 바로 읽히도록 입술은 고른 굵기의 테두리로 그린다 */
export function mouth(c, r, o, w) {
  const pout = clamp(-w), grin = clamp(w), open = clamp(o, 0, 1.2);
  const a = r * (.74 + .4 * grin - .42 * pout - .02 * open), h = r * (.8 * open + .12 * pout);
  const lift = -r * .2 * grin * (1 - open * .5) - r * .05 * (1 - pout), th = r * (.17 + .11 * pout - .04 * (1 - clamp(open * 4)));
  const shape = () => {
    const top = lift * .2 - h * .72, bot = h * 1.12 + r * (.05 + .1 * (1 - clamp(open * 4))) * (1 - pout), k = mix(.62, .56, pout), shut = 1 - clamp(open * 4), thin = Math.max(grin * (1 - open * .6), shut), tx = a * (1 - .4 * thin), bx = a * (1 - .25 * thin);
    c.beginPath(); c.moveTo(-a, lift);
    c.bezierCurveTo(-tx, mix(lift, top, .72), -a * k, top, 0, top); c.bezierCurveTo(a * k, top, tx, mix(lift, top, .72), a, lift);
    c.bezierCurveTo(bx, mix(lift, bot, .62), a * k, bot, 0, bot); c.bezierCurveTo(-a * k, bot, -bx, mix(lift, bot, .62), -a, lift); c.closePath();
  };
  c.lineJoin = c.lineCap = 'round';
  // 입술 아래 그늘, 입술, 입술 윗면 빛
  c.save(); c.translate(0, r * .06); shape(); c.strokeStyle = 'rgba(150,45,5,.35)'; c.lineWidth = th * 2.1; c.stroke(); c.restore();
  shape(); c.strokeStyle = '#d93a2b'; c.lineWidth = th * 2; c.stroke();
  c.save(); c.translate(0, -th * .12); shape(); c.strokeStyle = '#f4604a'; c.lineWidth = th * 1.45; c.stroke(); c.restore();
  if (h > r * .05) {
    c.save(); shape(); const g = c.createLinearGradient(0, -h, 0, h); g.addColorStop(0, '#3a0610'); g.addColorStop(1, '#7c1526'); c.fillStyle = g; c.fill(); c.clip();
    const tongue = clamp((open - .25) * 1.6);
    if (tongue) {
      c.fillStyle = '#f2788a'; c.beginPath(); c.ellipse(0, h * 1.2 + r * .1 * (1 - tongue), a * .66, h * .58, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(190,60,85,.55)'; c.lineWidth = r * .035; c.beginPath(); c.moveTo(0, h * .82); c.lineTo(0, h * 1.1); c.stroke();
    }
    const teeth = 1 - clamp(pout * 1.7);
    if (teeth > .05) {
      const y = lift * .2 - h * .72, d = Math.max(r * .2, h * .32) * teeth;
      c.fillStyle = '#fffdf8'; c.beginPath(); c.roundRect(-a * .8, y - r * .1, a * 1.6, d + r * .1, r * .09); c.fill();
      if (grin > .3 && open < .35) { c.beginPath(); c.roundRect(-a * .7, h * 1.12 - r * .1, a * 1.4, r * .4, r * .08); c.fill(); }
      c.strokeStyle = 'rgba(190,170,160,.5)'; c.lineWidth = r * .022;
      for (const k of [-.4, 0, .4]) { c.beginPath(); c.moveTo(a * k, y); c.lineTo(a * k, y + d - r * .03); c.stroke(); }
    }
    c.restore();
  } else {
    c.strokeStyle = '#8f1f1c'; c.lineWidth = r * .05; c.beginPath(); c.moveTo(-a * .96, lift); c.quadraticCurveTo(0, r * .16 - lift * .5, a * .96, lift); c.stroke();
  }
  // 아랫입술 반짝임과 오므릴 때 잡히는 주름
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = th * .3; c.beginPath();
  c.ellipse(0, lift * .3, a * .82, h * 1.12 + r * .05 + th * .38, 0, Math.PI * .56, Math.PI * .72); c.stroke();
  if (pout > .45) {
    c.strokeStyle = `rgba(150,30,20,${(pout - .45) * .9})`; c.lineWidth = r * .035;
    for (let i = 0; i < 10; i++) { const q = i / 10 * TAU + .16, x = Math.cos(q), y = Math.sin(q); c.beginPath(); c.moveTo(x * (a + th * .25), y * (h + th * .25)); c.lineTo(x * (a + th * .75), y * (h + th * .75)); c.stroke(); }
  }
}

/** 부채꼴 지느러미. 뿌리가 (0,0), +x 쪽으로 펼쳐진다 */
function fan(c, len, wide, n, sway) {
  const g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, '#ff7d1c'); g.addColorStop(.55, '#ffa53d'); g.addColorStop(1, '#ffe0a3');
  const tip = i => { const q = mix(-wide, wide, i / n) + sway * (.4 + i / n * .6); return [Math.cos(q) * len, Math.sin(q) * len]; };
  c.beginPath(); c.moveTo(0, 0); let p = tip(0);
  c.quadraticCurveTo(p[0] * .45, p[1] * .75, p[0], p[1]);
  for (let i = 0; i < n; i++) { const a = tip(i), b = tip(i + 1), k = 1.2; c.quadraticCurveTo((a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k, b[0], b[1]); }
  p = tip(n); c.quadraticCurveTo(p[0] * .45, p[1] * .75, 0, 0); c.closePath(); c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(226,92,12,.45)'; c.lineWidth = len * .022; c.lineCap = 'round';
  for (let i = 1; i < n; i++) { const a = tip(i); c.beginPath(); c.moveTo(a[0] * .3, a[1] * .3); c.lineTo(a[0] * .9, a[1] * .9); c.stroke(); }
}

const body = (c, r) => {
  c.beginPath(); c.moveTo(0, -r * .93);
  c.bezierCurveTo(r * .56, -r * .93, r * .98, -r * .5, r * 1.02, r * .06);
  c.bezierCurveTo(r * 1.05, r * .62, r * .62, r * .94, 0, r * .94);
  c.bezierCurveTo(-r * .62, r * .94, -r * 1.05, r * .62, -r * 1.02, r * .06);
  c.bezierCurveTo(-r * .98, -r * .5, -r * .56, -r * .93, 0, -r * .93); c.closePath();
};

/** m = {o,w}, hide 0~1 이면 지느러미로 입을 가린다, happy 는 눈웃음 */
export function fish(c, W, H, t, m, { hide = 0, happy = false, size = 1 } = {}) {
  const r = Math.min(W * .4, H * .405) * size, x = W / 2, y = H * .525 + Math.sin(t * 1.4) * r * .02;
  const open = clamp(m.o), pout = clamp(-m.w), grin = clamp(m.w);
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * .9) * .02);
  // 뒤쪽: 꼬리 두 갈래와 등지느러미
  const sway = Math.sin(t * 1.8) * .1;
  for (const s of [-1, 1]) { c.save(); c.translate(s * r * .5, -r * .3); c.scale(s, 1); c.rotate(-.72); fan(c, r * .98, .42, 4, sway * s); c.restore(); }
  c.save(); c.translate(0, -r * .5); c.rotate(-Math.PI / 2); fan(c, r * .72, .72, 5, sway * .7); c.restore();
  // 옆지느러미
  if (!hide) for (const s of [-1, 1]) { c.save(); c.translate(s * r * .86, r * .36); c.scale(s, 1); c.rotate(.32 + Math.sin(t * 3 + s) * .12 - open * .3); fan(c, r * .5, .55, 3, 0); c.restore(); }
  // 몸: 왼쪽 위에서 빛
  let g = c.createRadialGradient(-r * .35, -r * .5, r * .1, 0, 0, r * 1.25);
  g.addColorStop(0, '#ffb545'); g.addColorStop(.42, '#ff8d22'); g.addColorStop(.8, '#f56a12'); g.addColorStop(1, '#d94c08');
  body(c, r); c.fillStyle = g; c.fill();
  c.save(); body(c, r); c.clip();
  g = c.createRadialGradient(0, r * .62, r * .1, 0, r * .62, r * .86); g.addColorStop(0, '#fff0d2'); g.addColorStop(.55, 'rgba(255,226,175,.85)'); g.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = g; c.fillRect(-r * 1.1, -r * .4, r * 2.2, r * 1.5);
  c.lineWidth = r * .02; c.lineCap = 'round'; // 비늘은 옆면에만 옅게
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    c.strokeStyle = `rgba(190,62,0,${.3 - j * .09})`; const px = s * r * (.95 - j * .13 - Math.abs(i - 2) * .035), py = r * (-.3 + i * .17 + (j % 2) * .085);
    c.beginPath(); c.arc(px, py, r * .085, s > 0 ? Math.PI * .6 : -Math.PI * .4, s > 0 ? Math.PI * 1.4 : Math.PI * .4); c.stroke();
  }
  c.restore();
  c.fillStyle = 'rgba(255,255,255,.38)'; c.save(); c.rotate(-.5); c.beginPath(); c.ellipse(0, -r * .855, r * .17, r * .035, 0, 0, TAU); c.fill(); c.restore();
  // 볼
  for (const s of [-1, 1]) { const bx = s * r * (.7 + grin * .02), by = r * (.16 - grin * .05); g = c.createRadialGradient(bx, by, 0, bx, by, r * .2); g.addColorStop(0, 'rgba(255,70,70,.5)'); g.addColorStop(1, 'rgba(255,70,70,0)'); c.fillStyle = g; c.fillRect(bx - r * .2, by - r * .2, r * .4, r * .4); }
  // 눈: 입모양 따라 표정이 바뀐다 (아 = 번쩍, 우 = 가운데로 몰림, 이 = 실눈)
  const blink = (t % 4.1) < .12, peek = hide ? .5 : 0;
  const upper = blink ? 1 : clamp(.09 - open * .09 + grin * (1 - open) * .22 + pout * .14 + peek * .36), lower = blink ? 0 : clamp(grin * .26 * (1 - open * .6));
  const ew = r * .25, eh = r * (.29 + open * .035);
  for (const s of [-1, 1]) {
    c.save(); c.translate(s * r * .36, -r * .3);
    const ring = () => { c.beginPath(); c.ellipse(0, 0, ew, eh, 0, 0, TAU); };
    if (happy) {
      c.strokeStyle = '#43180a'; c.lineWidth = r * .06; c.lineCap = 'round'; c.beginPath(); c.moveTo(-ew * .8, r * .06); c.quadraticCurveTo(0, -r * .24, ew * .8, r * .06); c.stroke();
    } else {
      c.fillStyle = 'rgba(170,52,0,.35)'; c.beginPath(); c.ellipse(0, r * .02, ew * 1.1, eh * 1.08, 0, 0, TAU); c.fill();
      ring(); c.fillStyle = '#fff'; c.fill(); c.save(); ring(); c.clip();
      const look = Math.sin(t * .55) > .82 ? .05 : 0, ix = -s * r * (.035 + pout * .07) + r * (look + peek * .16), iy = r * (.03 + pout * .05 - peek * .02), ir = r * (.185 - open * .02);
      g = c.createRadialGradient(ix, iy + ir * .5, ir * .1, ix, iy, ir); g.addColorStop(0, '#a4551c'); g.addColorStop(1, '#4a1d08'); c.fillStyle = g; c.beginPath(); c.arc(ix, iy, ir, 0, TAU); c.fill();
      c.fillStyle = '#1c0b05'; c.beginPath(); c.arc(ix, iy, ir * .62, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ix - ir * .34, iy - ir * .4, ir * .3, 0, TAU); c.fill(); c.beginPath(); c.arc(ix + ir * .36, iy + ir * .36, ir * .14, 0, TAU); c.fill();
      g = c.createLinearGradient(0, -eh, 0, -eh * .1); g.addColorStop(0, 'rgba(90,50,80,.28)'); g.addColorStop(1, 'rgba(90,50,80,0)'); c.fillStyle = g; c.fillRect(-ew, -eh, ew * 2, eh);
      // 눈꺼풀
      const ly = -eh + eh * 2 * upper; c.fillStyle = '#f97b1b'; c.beginPath(); c.moveTo(-ew * 1.2, -eh * 1.2); c.lineTo(ew * 1.2, -eh * 1.2); c.lineTo(ew * 1.2, ly); c.quadraticCurveTo(0, ly - eh * .16 * (1 - upper), -ew * 1.2, ly); c.fill();
      if (upper > .02) { c.strokeStyle = '#8c3206'; c.lineWidth = r * .03; c.beginPath(); c.moveTo(-ew * 1.2, ly); c.quadraticCurveTo(0, ly - eh * .16 * (1 - upper), ew * 1.2, ly); c.stroke(); }
      if (lower) { const by = eh - eh * 2 * lower * .6; c.fillStyle = '#ffa13a'; c.beginPath(); c.moveTo(-ew * 1.2, eh * 1.2); c.lineTo(-ew * 1.2, by); c.quadraticCurveTo(0, by - eh * .22, ew * 1.2, by); c.lineTo(ew * 1.2, eh * 1.2); c.fill(); }
      c.restore();
    }
    // 눈썹
    const by = -r * (.37 + open * .1 - pout * .045 + (happy ? .02 : 0) + peek * .05), tilt = s * (pout * .32 - open * .12 - (s > 0 ? peek * .3 : 0));
    c.translate(0, by); c.rotate(tilt); c.strokeStyle = '#a53d06'; c.lineWidth = r * .062; c.lineCap = 'round'; c.beginPath(); c.moveTo(-ew * .55, r * .02); c.quadraticCurveTo(0, -r * .05, ew * .55, r * .02); c.stroke();
    c.restore();
  }
  c.save(); c.translate(0, r * (.42 - open * .02)); mouth(c, r * .42, hide ? 0 : m.o, hide ? 0 : m.w); c.restore();
  if (hide) for (const s of [-1, 1]) { c.save(); c.translate(s * r * 1.02, r * .7); c.scale(-s, 1); c.rotate(-.2 - s * .05 + Math.sin(t * 2.4) * .02); fan(c, r * 1.2, .36, 3, 0); c.restore(); }
  c.restore();
}
