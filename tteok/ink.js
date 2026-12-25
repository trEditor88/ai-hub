// 떡국 한 살: 화면 칠하기. 글자·단추·칸을 전부 캔버스에 칠한다.
// 까닭: 삼성 인터넷 강제 다크는 color-scheme 선언을 무시하고 CSS 색을 뒤집는다. 캔버스는 안 건드린다.
// HTML 은 자리 잡기·누르기·화면 읽기만 맡고 색은 투명이다. 색을 CSS 에 넣지 말 것(여기 PAL 에 넣는다).
(function (root) {
  'use strict';
  const NAVY = '#1b2f55', PAPER = '#fffdf6', RED = '#c5283d';
  const PAL = {
    day: { wall: '#dfe9f6', floor: '#f4e0b9', ink: NAVY, soft: '#44587f', slot: '#8fa5c8', blue: '#0066cc', deep: '#004a99' },
    night: { wall: '#16243f', floor: '#33415f', ink: '#f3f6fc', soft: '#b9c8e4', slot: '#5d74a0', blue: '#1c74d8', deep: '#0b3f80' }
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let P = PAL.day;

  // 글자가 놓인 자리를 브라우저한테 물어 그대로 옮긴다(줄바꿈도 같다)
  const range = document.createRange(), meter = document.createElement('canvas').getContext('2d');
  function texts(el, color, out) {
    for (const n of el.childNodes) {
      if (n.nodeType === 1) { if (n.tagName !== 'CANVAS' && n.tagName !== 'svg') texts(n, color, out); continue }
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      const s = getComputedStyle(n.parentNode), font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, fill = typeof color === 'function' ? color(n.parentNode) : color;
      meter.font = font; const up = meter.measureText('가').fontBoundingBoxAscent;
      const add = (from, to) => {
        range.setStart(n, from); range.setEnd(n, to); const r = [...range.getClientRects()].filter(q => q.width > 0);
        if (r.length > 1 && to - from > 1) { for (let i = from; i < to; i++) add(i, i + 1) } // 낱말 가운데서 줄이 바뀐 것
        else if (r.length) out.push({ t: n.data.slice(from, to), x: r[0].left, y: r[0].top + up, w: r[0].width, font, fill });
      };
      for (const m of n.data.matchAll(/\S+/g)) add(m.index, m.index + m[0].length);
    }
    return out;
  }
  const box = (x, l, t, w, h, r) => { x.beginPath(); r = Math.min(r, w / 2, h / 2); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath() };

  // 칠할 것 목록: 자리(rect)와 글자를 한 번만 재고, 바뀌면 다시 잰다
  function measure(host) {
    const list = [];
    for (const el of host.querySelectorAll('h1,h2,p,label,li,button')) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.id === 'say' && !el.textContent) continue;
      const kind = el.classList.contains('btn') ? 'btn' : el.classList.contains('icon') ? 'icon' : el.id === 'say' ? 'say' : el.tagName === 'LI' ? el.parentNode.id : 'text';
      const sub = el.classList.contains('sub'), me = el.classList.contains('me'), bad = el.classList.contains('bad') || el.classList.contains('dup'), paper = !!host.closest('dialog');
      const color = kind === 'btn' ? (sub ? NAVY : '#fff') : kind === 'say' || kind === 'wall' ? (bad ? '#fff' : NAVY)
        : kind === 'rank' ? (el.classList.contains('gap') ? P.soft : me ? '#fff' : n => n.tagName === 'SMALL' ? '#44587f' : NAVY)
        : paper ? NAVY : el.id === 'sub' ? P.soft : P.ink;
      list.push({ el, kind, sub, me, bad, l: r.left, t: r.top, w: r.width, h: r.height, since: el._since || (el._since = performance.now()), words: texts(el, color, []) });
    }
    return list;
  }
  function paint(x, list, now) {
    for (const i of list) {
      const { el, l, t, w, h } = i, cl = el.classList, age = now - i.since; let dy = 0;
      x.save(); x.globalAlpha = el.disabled ? .45 : 1;
      const about = (cx, cy, s, rot = 0) => { x.translate(cx, cy); x.rotate(rot); x.scale(s, s); x.translate(-cx, -cy) };
      if (!still) {
        if (i.kind === 'say') about(l + w / 2, t + h / 2, spring(age / 220, .7));
        else if (cl.contains('new')) about(l + w / 2, t + h / 2, spring(age / 280, .6));
        else if (cl.contains('dup')) x.translate(Math.sin(now / 14) * 4, 0);
        else if (cl.contains('hot')) about(l + w / 2, t + h / 2, 1, Math.sin(now / 160) * .014);
        else if (el._bump) { const b = (now - el._bump) / 220; if (b < 1) about(l, t + h * .8, 1 + Math.sin(b * Math.PI) * .09) }
      }
      if (i.kind === 'btn') {
        const down = !el.disabled && el.matches(':active'), d = i.sub ? 4 : 5; dy = down ? d - 1 : 0;
        x.fillStyle = i.sub ? '#a9b6cc' : P.deep; box(x, l, t + d, w, h, 18); x.fill();
        x.fillStyle = i.sub ? PAPER : P.blue; box(x, l, t + dy, w, h, 18); x.fill();
      } else if (i.kind === 'wall') {
        if (cl.contains('full')) { x.fillStyle = i.bad ? RED : PAPER; x.strokeStyle = i.bad ? RED : NAVY; x.lineWidth = 3; box(x, l + 1.5, t + 1.5, w - 3, h - 3, 19); x.fill(); x.stroke() }
        else { x.strokeStyle = P.slot; x.lineWidth = 2; x.setLineDash([6, 5]); box(x, l + 1, t + 1, w - 2, h - 2, 19); x.stroke(); x.setLineDash([]) }
      } else if (i.kind === 'rank' && !cl.contains('gap')) { x.fillStyle = i.me ? P.blue : PAPER; box(x, l, t, w, h, 12); x.fill() }
      else if (i.kind === 'say') { x.fillStyle = i.bad ? RED : PAPER; x.strokeStyle = i.bad ? RED : NAVY; x.lineWidth = 3; box(x, l + 1.5, t + 1.5, w - 3, h - 3, 22); x.fill(); x.stroke() }
      else if (i.kind === 'icon') {
        x.translate(l + 10, t + 10); x.strokeStyle = P.soft; x.lineWidth = 2.2; x.lineCap = x.lineJoin = 'round';
        const off = el.getAttribute('aria-pressed') === 'true';
        for (const p of el.querySelectorAll('path')) if (!(p.classList.contains('on') && off) && !(p.classList.contains('off') && !off)) x.stroke(new Path2D(p.getAttribute('d')));
      }
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      for (const g of i.words) { x.font = g.font; x.fillStyle = g.fill; const real = x.measureText(g.t).width; x.save(); x.translate(g.x, g.y + dy); if (real > g.w + .5) x.scale(g.w / real, 1); x.fillText(g.t, 0, 0); x.restore() }
      x.restore();
    }
  }
  const spring = (t, from) => t >= 1 ? 1 : from + (1 - from) * (1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

  // 바뀐 게 있을 때만 다시 잰다
  function layer(host) {
    let list = null; const dirty = () => { list = null };
    new MutationObserver(ms => { for (const m of ms) if (m.type === 'attributes' && m.attributeName === 'class' && m.target.id !== 'title') m.target._since = 0; dirty() }).observe(host, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'disabled', 'aria-pressed', 'open'] });
    new ResizeObserver(dirty).observe(host); addEventListener('resize', dirty);
    if (document.fonts) { document.fonts.ready.then(dirty); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', dirty) }
    return { draw: (x, now) => paint(x, list || (list = measure(host)), now), dirty };
  }
  root.INK = { PAPER, layer, theme: night => (P = night ? PAL.night : PAL.day), get pal() { return P }, box };
})(window);
