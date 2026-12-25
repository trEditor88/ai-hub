// 떡국 한 살: 그림. SVG 글자로 적되 브라우저의 SVG 그리기는 쓰지 않고, 읽어서 캔버스 선으로 직접 긋는다.
// 까닭: 삼성 인터넷 강제 다크가 SVG 를 그림(Image)으로 불러도 색을 뒤집어 떡이 까매졌다(2026-12-25 폰 캡처).
// 규칙: 평면 색 두세 개, 굵은 남색 테두리, 점 눈. 이빨·입술·눈꺼풀·입체 음영 금지.
(function (root) {
  'use strict';
  const L = '#1b2f55', W = '#fffdf6', H = '#2b2b33', G = '#a9b0bd', Y = '#f5b82e', B = '#2f6fd0', BL = '#ffb3a3', RED = '#c5283d';
  const st = (w = 7) => `stroke="${L}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  const p = (d, f = 'none', w = 7) => `<path d="${d}" fill="${f}" ${st(w)}/>`;
  const el = (x, y, a, b, f, w = 7, t = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${st(w)} ${t}/>`;
  const dot = (x, y, r = 6.5, f = L) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  // 겉모습 여덟 단계. 첫 판은 35살에 벗어져서 "넘 빨리 늙는다"(사용자)고 했다. 백 살까지 고르게 늙는다
  //  아기 | 앞머리 8 | 청년 20 | 가르마 35 | 옆머리 희끗+안경 50 | 정수리 벗어짐 63 | 흰머리 76 | 수염 88
  const FROM = [0, 8, 20, 35, 50, 63, 76, 88], stage = a => FROM.findLastIndex ? FROM.findLastIndex(f => a >= f) : FROM.filter(f => a >= f).length - 1;

  // 얼굴: mood = idle | eat | mad | bow | happy
  function face(x, y, gap, mood, low) {
    const m = y + (low ? 26 : 13), blush = mood === 'mad' ? '#ff7a66' : BL;
    let o = '';
    if (mood === 'eat' || mood === 'happy') o += p(`M${x - gap - 8} ${y + 3}q8-10 16 0M${x + gap - 8} ${y + 3}q8-10 16 0`, 'none', 5);
    else if (mood === 'bow') o += p(`M${x - gap - 8} ${y}h16M${x + gap - 8} ${y}h16`, 'none', 5);
    else o += dot(x - gap, y) + dot(x + gap, y);
    if (mood === 'mad') o += p(`M${x - gap - 9} ${y - 19}l17 7M${x + gap + 9} ${y - 19}l-17 7`, 'none', 6);
    const by = low ? 21 : 15;
    o += [x - gap - 13, x + gap + 13].map(c => `<ellipse cx="${c}" cy="${y + by}" rx="9" ry="6" fill="${blush}"/>`).join('');
    if (mood === 'mad') o += p(`M${x - 11} ${m + 4}q5.5-8 11 0t11 0`, 'none', 5);
    else if (mood !== 'nomouth') o += p(`M${x - 7} ${m}q7 7 14 0`, 'none', 5);
    return o;
  }
  const glasses = (x, y, g) => [x - g, x + g].map(c => `<circle cx="${c}" cy="${y}" r="17" fill="none" ${st(5)}/>`).join('') + p(`M${x - g + 17} ${y}h${2 * g - 34}`, 'none', 5);

  // 주인공: 떡국 떡. 칸 240×250, 발끝 (120,235)
  function hero(age, mood = 'idle') {
    const s = stage(age), sc = [.74, .88, 1, 1.02, 1.04, 1.03, .99, .94][s], spec = s >= 4 && s <= 6;
    let o = el(120, 140, 70, 92, mood === 'mad' ? '#ffd9d0' : W, 7, 'transform="rotate(14 120 140)"');
    if (s === 0) o += p('M124 52q-2-18 10-22M124 52q-10-14-20-10');
    if (s === 1) o += p('M70 104C80 66 112 46 142 51C174 56 190 84 189 116C174 112 164 102 160 90C138 104 102 108 70 104Z', H);
    if (s === 2) o += p('M66 114C70 66 108 42 144 50C178 56 194 88 189 126C178 118 172 106 169 92C146 96 128 88 116 74C110 94 92 108 66 114Z', H);
    if (s === 3 || s === 4) { // 가르마. 쉰부터는 옆머리만 희끗
      o += p('M64 120C66 74 102 44 142 49C178 54 195 90 189 130C179 120 175 104 170 90C148 90 124 82 104 66C98 90 84 108 64 120Z', H) + p('M104 66q6-10 16-14', 'none', 4).replace(L, '#6b6f7d');
      if (s === 4) o += p('M64 120C66 96 76 78 92 68C98 90 86 112 64 120Z', G) + p('M189 130C195 106 190 88 178 74C164 92 174 118 189 130Z', G);
    }
    if (s >= 5) { const c = s === 5 ? G : W; o += p('M60 130C50 108 62 84 84 78C88 98 80 120 60 130Z', c) + p('M188 136C202 114 194 84 174 74C168 96 172 120 188 136Z', c) }
    if (s === 5) o += p('M122 48q10-14 20 0');
    o += face(120, 124, 24, s === 7 && mood === 'idle' ? 'nomouth' : mood, spec);
    if (spec) o += glasses(120, 124, 24);
    if (s === 7) o += p('M84 158C90 146 108 146 118 152C128 146 146 148 150 162C150 196 128 226 112 232C96 214 84 188 84 158Z', W);
    if (s >= 6 && mood !== 'mad') o += s === 6 ? p('M86 100q10-7 20-2M134 98q10-5 20 4', 'none', 5) : p('M88 104q10-8 20-2M134 102q10-6 20 4');
    return `<g transform="translate(120 235) scale(${sc}) translate(-120 -235)">${o}</g>`;
  }

  // 손님도 다 떡집 식구. 칸 200×230, 발끝 y 222
  const curl = (list, r, f) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${st()}/>`).join('') + list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r - 3}" fill="${f}"/>`).join('');
  const talk = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="7.5" fill="${L}"/>`;
  const GUEST = {
    // 고모: 쑥떡 + 파마
    aunt: () => curl([[52, 84], [46, 58], [62, 34], [90, 22], [118, 24], [142, 38], [154, 62], [148, 88]], 21, H) + `<ellipse cx="100" cy="62" rx="50" ry="36" fill="${H}"/>` +
      p('M50 84Q50 62 72 62H128Q150 62 150 84V200Q150 222 128 222H72Q50 222 50 200Z', '#9cc78f') + p('M52 84Q100 104 148 84V78Q146 60 128 60H72Q54 60 52 78Z', H) + face(100, 120, 23, 'nomouth') + talk(100, 142) + p('M69 107l16 4M131 107l-16 4', 'none', 5),
    // 삼촌: 인절미 + 안경
    uncle: () => p('M34 78Q34 54 58 54H142Q166 54 166 78V198Q166 222 142 222H58Q34 222 34 198Z', '#ecc887') + [[56, 180], [80, 200], [140, 188], [118, 204], [150, 160], [50, 150]].map(([x, y]) => dot(x, y, 4, '#b98a3c')).join('') +
      p('M34 84C32 54 44 40 70 38L88 48L100 36L114 48L134 38C158 42 168 56 166 84C140 74 60 74 34 84Z', H) + face(100, 118, 26, 'nomouth') + glasses(100, 118, 26) + talk(100, 146),
    // 할머니: 조랭이떡 + 쪽머리
    gran: () => el(146, 34, 20, 18, G) + p('M150 18l24-10', 'none', 9) + `<path d="M150 18l24-10" fill="none" stroke="${Y}" stroke-width="4" stroke-linecap="round"/>` + el(100, 168, 62, 54, W) + el(100, 82, 54, 52, W) + `<path d="M68 112h64l2 24H66Z" fill="${W}"/>` +
      p('M47 78C48 44 74 28 100 28C128 28 152 46 153 78C136 70 114 58 100 40C86 58 66 70 47 78Z', G) + face(100, 88, 22, 'happy'),
    // 만두: 만둣국 한 그릇 더
    mandu: () => p('M14 196C14 128 52 92 100 92C148 92 186 128 186 196C186 216 160 222 100 222C40 222 14 216 14 196Z', W) +
      p('M22 160Q14 142 32 136Q28 116 50 114Q52 94 74 98Q84 80 100 92Q116 80 126 98Q148 94 150 114Q172 116 168 136Q186 142 178 160', W) + p('M50 114l10 14M74 98l6 16M126 98l-6 16M150 114l-10 14M32 136l13 9M168 136l-13 9', 'none', 5) + face(100, 168, 25, 'happy'),
    // 조카: 꿀떡
    kid1: () => curl([[42, 118], [158, 118]], 16, H) + el(100, 158, 60, 62, '#ffc7d1') + p('M42 146C44 112 70 94 100 94C132 94 156 114 158 146C130 142 112 128 104 112C96 130 72 144 42 146Z', H) + face(100, 160, 22, 'nomouth') + talk(100, 182),
    // 조카: 모자 쓴 꿀떡
    kid2: () => el(100, 158, 60, 62, '#c9e2b8') + p('M42 142C42 106 68 90 100 90C132 90 158 106 158 142Z', B) + p('M40 142H176', 'none', 9) + face(100, 164, 22, 'nomouth') + talk(100, 186)
  };
  const NAGGERS = { old: ['aunt', 'uncle'], young: ['kid1', 'kid2'] };
  const NAMES = { aunt: '고모', uncle: '삼촌', kid1: '손주', kid2: '손주', gran: '할머니', mandu: '만두' };

  // 떡국 한 그릇. 칸 120×84
  const pattern = p('M22 52q8 8 16 0t16 0t16 0t16 0t14 0', 'none', 4).replace(L, B);
  const bowl = full => (full ? p('M10 30C10 14 110 14 110 30Z', '#fff3cf') : '') + p('M8 30H112C112 58 94 74 80 74H40C26 74 8 58 8 30Z', W) + pattern + p('M44 74h32v6h-32z', W, 5) +
    (full ? el(42, 25, 14, 6, W, 4) + el(72, 23, 14, 6, W, 4) + `<path d="M52 18l14 5M82 27l12-5" stroke="${Y}" stroke-width="6" stroke-linecap="round"/><path d="M58 28l10-2" stroke="${H}" stroke-width="5" stroke-linecap="round"/>` : '');
  const dish = () => p('M4 6H72C70 20 60 26 54 26H22C16 26 6 20 4 6Z', W, 5) + p('M18 15h40', 'none', 3).replace(L, B);
  const table = () => p('M14 14H226Q234 14 234 24Q234 34 226 34H14Q6 34 6 24Q6 14 14 14Z', '#c98a4b') + p('M36 34Q30 56 40 70M204 34Q210 56 200 70M36 34h168', 'none', 9);
  const cushion = () => p('M10 24Q10 8 30 8H190Q210 8 210 24Q210 38 190 38H30Q10 38 10 24Z', B) + p('M40 23h140', 'none', 4);

  // SVG 글자 → 캔버스. 여기서 쓰는 g·path·ellipse·circle 과 translate·scale·rotate 만 안다
  function trace(x, node) {
    x.save();
    for (const [, f, v] of (node.getAttribute('transform') || '').matchAll(/(\w+)\(([^)]*)\)/g)) {
      const a = v.trim().split(/[\s,]+/).map(Number);
      if (f === 'translate') x.translate(a[0], a[1] || 0);
      else if (f === 'scale') x.scale(a[0], a[1] ?? a[0]);
      else if (f === 'rotate') { x.translate(a[1] || 0, a[2] || 0); x.rotate(a[0] * Math.PI / 180); x.translate(-a[1] || 0, -a[2] || 0) }
    }
    const n = k => +node.getAttribute(k), t = node.tagName; let path = null;
    if (t === 'path') path = new Path2D(node.getAttribute('d'));
    else if (t === 'ellipse') { path = new Path2D(); path.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2) }
    else if (t === 'circle') { path = new Path2D(); path.arc(n('cx'), n('cy'), n('r'), 0, Math.PI * 2) }
    if (path) {
      const f = node.getAttribute('fill'), k = node.getAttribute('stroke');
      if (f && f !== 'none') { x.fillStyle = f; x.fill(path) }
      if (k) { x.strokeStyle = k; x.lineWidth = n('stroke-width'); x.lineCap = node.getAttribute('stroke-linecap') || 'butt'; x.lineJoin = node.getAttribute('stroke-linejoin') || 'miter'; x.stroke(path) }
    }
    for (const c of node.children) trace(x, c);
    x.restore();
  }
  // 굽기: 이름마다 한 번
  const cache = new Map();
  function sprite(key, w, h, svg, scale) {
    const k = key + '@' + scale;
    if (!cache.has(k)) {
      const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
      const x = c.getContext('2d'); x.scale(scale, scale);
      trace(x, new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`, 'image/svg+xml').documentElement);
      cache.set(k, { c, w, h });
    }
    return cache.get(k);
  }
  // 문에 비치는 그림자: 손님 그림을 한 색으로
  function shade(src, color) {
    if (!src.shade || src.shadeColor !== color) {
      const c = document.createElement('canvas'); c.width = src.c.width; c.height = src.c.height;
      const x = c.getContext('2d'); x.drawImage(src.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
      src.shade = c; src.shadeColor = color;
    }
    return src.shade;
  }
  root.ART = {
    C: { L, W, Y, B, RED }, stage, NAGGERS, NAMES,
    hero: (age, mood, s) => sprite('h' + stage(age) + mood, 240, 250, hero(age, mood), s),
    guest: (k, s) => sprite('g' + k, 200, 230, GUEST[k](), s),
    bowl: (full, s) => sprite('b' + (full ? 1 : 0), 120, 84, bowl(full), s),
    dish: s => sprite('d', 76, 30, dish(), s),
    table: s => sprite('t', 240, 80, table(), s),
    cushion: s => sprite('c', 220, 46, cushion(), s),
    shade, raw: { hero, GUEST, bowl, dish, table, cushion }
  };
})(typeof window !== 'undefined' ? window : globalThis);
