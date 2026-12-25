// 삼성 인터넷의 강제 다크는 CSS 색과 SVG 를 멋대로 뒤집고, 뒤집지 말라는 선언(color-scheme)도 무시한다.
// 캔버스와 밝은 글자만 그대로 둔다. 그래서 그림·바탕·단추·어두운 글자를 전부 캔버스로 칠한다.
import { sock, coalIn, GOODS, eyeMark, C } from './art.js?v=2';

const DARK = '#17352C', GOLD = '#F4B942';
const PAGE = { pass: DARK, hide: DARK, peek: DARK, boom: GOLD };
const FILL = { cream: C.cream, green: C.green, red: C.red, field: '#8A1F18' };

const img = {};
const svgs = { eye: eyeMark, coal: `<svg viewBox="16 -46 88 88">${coalIn}</svg>`, 'in:bad': `<svg viewBox="10 -60 100 104">${coalIn}</svg>` };
GOODS.forEach((g, i) => { svgs['in:' + i] = `<svg viewBox="10 -60 100 104">${g}</svg>`; });
for (let i = 0; i < 8; i++) { svgs['sock:' + i] = sock(i); svgs['open:' + i] = sock(i, ' '); }

export async function load() {
  const pics = Object.entries(svgs).map(async ([k, s]) => {
    const [, , , w, h] = s.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/), im = new Image();
    im.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 6}" height="${h * 6}"`));
    await im.decode(); img[k] = im;
  });
  const fonts = Promise.all(['40px BH', '20px DH'].map(f => document.fonts.load(f, '꽝 1'))).catch(() => {});
  await Promise.all([...pics, Promise.race([fonts, new Promise(r => setTimeout(r, 2500))])]);
  document.fonts.addEventListener?.('loadingdone', () => paint());
}

/* 그림 자리. 문자열로 끼워 넣고 paint() 가 칠한다 */
const cv = (art, cls = '') => `<canvas class="${cls}" data-art="${art}" aria-hidden="true"></canvas>`;
export const coal = cv('coal');
export const eye = cv('eye');
/** what: undefined = 닫힌 양말, 'bad' 또는 선물 번호 = 속에 든 것(.out 이 붙으면 솟는다) */
export const artSock = (i, what) => `<span class="art">${what === undefined ? '' : `<span class="well">${cv('in:' + what, 'inside')}</span>`}${cv((what === undefined ? 'sock:' : 'open:') + i, 'leg')}</span>`;

function fit(c, w, h) {
  const r = Math.min(devicePixelRatio || 1, 3), W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
  c.width = W; c.height = H;
  const g = c.getContext('2d'); g.setTransform(W / w, 0, 0, H / h, 0, 0); return g;
}
export function rope(c, w, h, paths) {
  const g = fit(c, w, h); g.strokeStyle = C.cream; g.lineWidth = 3;
  for (const d of paths) g.stroke(new Path2D(d));
}

// 어두운 글자: 진짜 글자는 투명하게 두고(읽어 주기·줄바꿈은 그대로) 같은 자리에 캔버스로 그린다
function inkText(g, el, box) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const pa = n.parentElement;
    if (pa.closest('[data-ink],[data-plate]') !== el) continue;
    const cs = getComputedStyle(pa); g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = el.dataset.ink;
    const up = g.measureText('가').fontBoundingBoxAscent;
    const edge = cs.overflowX === 'hidden' ? pa.getBoundingClientRect().right + 1 : Infinity;
    for (const m of n.data.matchAll(/\S+/g)) {
      const R = document.createRange(); R.setStart(n, m.index); R.setEnd(n, m.index + m[0].length);
      const rs = [...R.getClientRects()]; if (!rs.length) continue;
      if (rs.some(q => Math.abs(q.top - rs[0].top) > 4)) { // 한 낱말이 줄에 걸쳐 꺾였으면 글자마다
        [...m[0]].reduce((k, ch) => { R.setStart(n, k); R.setEnd(n, k + ch.length); const q = R.getBoundingClientRect(); g.fillText(ch, q.left - box.left, q.top - box.top + up); return k + ch.length; }, m.index); continue;
      }
      let t = m[0];
      if (rs[0].left + g.measureText(t).width > edge) { while (t && rs[0].left + g.measureText(t + '…').width > edge) t = t.slice(0, -1); t += '…'; }
      g.fillText(t, rs[0].left - box.left, rs[0].top - box.top + up);
    }
  }
}
export function paint(root = document.body) {
  const page = document.querySelector('#bg'), g0 = fit(page, 4, 4);
  g0.fillStyle = PAGE[document.body.dataset.at] || C.red; g0.fillRect(0, 0, 4, 4);
  root.querySelectorAll('canvas[data-art]').forEach(c => { const w = c.offsetWidth, h = c.offsetHeight; if (w) fit(c, w, h).drawImage(img[c.dataset.art], 0, 0, w, h); });
  root.querySelectorAll('[data-plate],[data-ink]').forEach(el => {
    const w = el.offsetWidth, h = el.offsetHeight; if (!w) return;
    let c = el.querySelector(':scope>.plate');
    if (!c) { c = document.createElement('canvas'); c.className = 'plate'; c.setAttribute('aria-hidden', 'true'); el.prepend(c); }
    const g = fit(c, w, h);
    if (el.dataset.plate) { g.fillStyle = FILL[el.dataset.plate]; g.beginPath(); g.roundRect(0, 0, w, h, Math.min(h / 2, +el.dataset.r || 99)); g.fill(); }
    if (el.dataset.ink) inkText(g, el, el.getBoundingClientRect());
  });
}
