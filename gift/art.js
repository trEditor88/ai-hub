// 양말·꽝·선물 그림. 평면, 테두리 없음. 색: 빨강 바탕 + 초록·크림·분홍
export const C = { green: '#2E7D62', cream: '#FFF1DA', pink: '#F3B8A8', ink: '#231A18', red: '#C9362C' };
let uid = 0;

const PAT = {
  dot: c => `width="16" height="16"><circle cx="4" cy="4" r="3" fill="${c}"/><circle cx="12" cy="12" r="3" fill="${c}"/>`,
  big: c => `width="26" height="26"><circle cx="7" cy="7" r="5.5" fill="${c}"/><circle cx="20" cy="20" r="5.5" fill="${c}"/>`,
  diag: c => `width="16" height="16" patternTransform="rotate(45)"><rect width="8" height="16" fill="${c}"/>`,
  line: c => `width="18" height="18"><rect width="18" height="6" y="3" fill="${c}"/>`,
  zig: c => `width="16" height="14"><path d="M-3 11L3 4L11 11L19 4" fill="none" stroke="${c}" stroke-width="3.5"/>`,
  check: c => `width="22" height="22"><rect width="11" height="11" fill="${c}"/><rect x="11" y="11" width="11" height="11" fill="${c}"/>`,
};
// [바탕, 무늬, 무늬색, 발끝, 목]
const WRAP = [
  [C.green, '', '', C.cream, C.cream],
  [C.cream, 'line', C.green, C.green, C.green],
  [C.pink, 'dot', C.cream, C.cream, C.cream],
  [C.green, 'zig', C.cream, C.cream, C.cream],
  [C.cream, 'big', C.green, C.green, C.green],
  [C.pink, '', '', C.green, C.green],
  [C.cream, 'diag', C.pink, C.pink, C.pink],
  [C.pink, 'check', C.green, C.cream, C.cream],
];
const LEG = 'M38 26H82V74C82 84 78 88 72 94L52 112C40 122 20 118 16 104C13 94 20 88 28 82C36 76 38 74 38 66Z';

/** 양말 하나. inside 를 주면 목 위로 내용물이 솟는다(처음엔 숨어 있고 .out 이 붙으면 올라옴) */
export function sock(i, inside = '') {
  const [base, kind, pc, toe, cuff] = WRAP[i % 8];
  const p = 'p' + uid, clip = 'c' + uid, top = 't' + uid++;
  return `<svg viewBox="0 0 120 124" aria-hidden="true"><defs>${kind ? `<pattern id="${p}" patternUnits="userSpaceOnUse" ${PAT[kind](pc)}</pattern>` : ''}
<clipPath id="${clip}"><path d="${LEG}"/></clipPath><clipPath id="${top}"><rect x="-60" y="-140" width="240" height="168"/></clipPath></defs>
${inside ? `<g clip-path="url(#${top})"><g class="inside">${inside}</g></g>` : `<path class="loop" d="M76 24C76 4 88 4 86 20" fill="none" stroke="${C.cream}" stroke-width="4"/>`}
<path d="${LEG}" fill="${base}"/><g clip-path="url(#${clip})">${kind ? `<rect width="120" height="124" fill="url(#${p})"/>` : ''}<circle cx="16" cy="112" r="24" fill="${toe}"/><circle cx="86" cy="84" r="17" fill="${toe}"/></g>
<rect x="32" y="16" width="56" height="21" rx="9" fill="${cuff}"/></svg>`;
}

// 내용물은 다 가운데 x=60, 아래쪽은 양말 목에 가려진다. 솟았을 때 보이는 부분은 y -52 ~ 18
const burr = (() => { let d = ''; for (let k = 0; k < 36; k++) { const r = k % 2 ? 31 : 41, a = k * Math.PI / 18 - Math.PI / 2; d += `${k ? 'L' : 'M'}${(60 + r * Math.cos(a)).toFixed(1)} ${(-2 + r * Math.sin(a)).toFixed(1)}`; } return d + 'Z'; })();
export const coalIn = `<path d="${burr}" fill="${C.ink}"/><circle cx="48" cy="-6" r="7" fill="#fff"/><circle cx="72" cy="-6" r="7" fill="#fff"/><circle cx="49.5" cy="-5" r="3" fill="${C.ink}"/><circle cx="70.5" cy="-5" r="3" fill="${C.ink}"/>`;
export const coal = `<svg viewBox="16 -46 88 88" aria-hidden="true">${coalIn}</svg>`;

const eye = (x, y, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.ink}"/>`;
export const GOODS = [
  // 지팡이 사탕
  `<path d="M52 40V-20C52 -46 84 -46 84 -22V-16" fill="none" stroke="${C.cream}" stroke-width="14"/><path d="M52 40V-20C52 -46 84 -46 84 -22V-16" fill="none" stroke="${C.green}" stroke-width="14" stroke-dasharray="8 10"/>`,
  // 곰
  `<circle cx="38" cy="-28" r="11" fill="${C.pink}"/><circle cx="82" cy="-28" r="11" fill="${C.pink}"/><circle cx="60" cy="-6" r="31" fill="${C.pink}"/><ellipse cx="60" cy="3" rx="13" ry="10" fill="${C.cream}"/><ellipse cx="60" cy="-1" rx="4.5" ry="3.4" fill="${C.ink}"/>${eye(48, -10, 3)}${eye(72, -10, 3)}`,
  // 별
  `<rect x="57" y="0" width="6" height="40" fill="${C.green}"/><path d="M60 -50L69.4 -23L98 -22.4L75.2 -5L83.5 22.4L60 6L36.5 22.4L44.8 -5L22 -22.4L50.6 -23Z" fill="${C.cream}" stroke="${C.cream}" stroke-width="5" stroke-linejoin="round" transform="translate(9 -4) scale(.85)"/>`,
  // 나무
  `<rect x="55" y="8" width="10" height="30" fill="${C.cream}"/><path d="M60 -52L78 -24H70L88 0H76L94 22H26L44 0H32L50 -24H42Z" fill="${C.green}" transform="translate(6 -4) scale(.9)"/><g fill="${C.cream}"><circle cx="54" cy="-22" r="3.4"/><circle cx="67" cy="-8" r="3.4"/><circle cx="50" cy="4" r="3.4"/></g>`,
  // 눈사람
  `<circle cx="60" cy="24" r="27" fill="${C.cream}"/><circle cx="60" cy="-14" r="20" fill="${C.cream}"/><path d="M42 -30H78V-24H42ZM48 -48H72V-29H48Z" fill="${C.green}"/>${eye(53, -15)}${eye(67, -15)}<path d="M60 -10L74 -7L60 -4Z" fill="${C.pink}"/>`,
  // 과자 사람
  `<g fill="${C.pink}"><circle cx="60" cy="-26" r="19"/><rect x="24" y="-6" width="72" height="16" rx="8"/><rect x="43" y="-14" width="34" height="56" rx="12"/></g>${eye(53, -28)}${eye(67, -28)}<g fill="${C.cream}"><circle cx="60" cy="0" r="3.4"/><circle cx="60" cy="11" r="3.4"/></g>`,
  // 컵
  `<path d="M84 -26C104 -28 104 6 82 6" fill="none" stroke="${C.cream}" stroke-width="7"/><path d="M34 -36H86V20C86 32 34 32 34 20Z" fill="${C.cream}"/><rect x="34" y="-18" width="52" height="12" fill="${C.green}"/>`,
  // 장갑
  `<path d="M36 40V-24C36 -54 76 -54 76 -24V-14C84 -26 100 -18 93 -6L76 20V40Z" fill="${C.green}"/><path d="M36 -22L46 -30L56 -22L66 -30L76 -22M36 -8L46 -16L56 -8L66 -16L76 -8" fill="none" stroke="${C.cream}" stroke-width="5"/>`,
];
export const eyeMark = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${C.ink}"/><path d="M3 12C8 5 16 5 21 12C16 19 8 19 3 12Z" fill="#fff"/><circle cx="12" cy="12" r="3.6" fill="${C.ink}"/></svg>`;
