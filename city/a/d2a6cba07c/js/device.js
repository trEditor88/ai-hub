// 기기 프로필: PC · 크롬북 · 모바일 — 화면 배치(CSS), 조작 방식(입력), 기본 그래픽을 기기에 맞춘다
// 자동 감지 결과를 설정에서 바꿀 수 있고, 선택은 이 브라우저에 저장된다
const KEY = 'gridopolis.device';

export const PROFILES = {
  pc: { name: 'PC', icon: '🖥️', desc: '마우스·키보드 — 휠 확대, 우클릭 이동, 단축키, 호버 툴팁' },
  chromebook: { name: '크롬북', icon: '💻', desc: '터치패드·터치스크린 — 두 손가락 스크롤 이동, 핀치 확대, 큰 버튼' },
  mobile: { name: '모바일', icon: '📱', desc: '터치 — 하단 탭·시트, 놓기 전 확인 버튼, 한 손 조작' },
};

export function detectProfile() {
  const ua = navigator.userAgent || '';
  if (/CrOS/.test(ua)) return 'chromebook';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fine = matchMedia('(any-pointer: fine)').matches;
  const small = Math.min(screen.width, screen.height) < 600;
  const uaMobile = navigator.userAgentData ? navigator.userAgentData.mobile : /Android|iPhone|iPad|Mobile/i.test(ua);
  if (coarse && (small || uaMobile)) return 'mobile';
  if (coarse && !fine) return 'chromebook'; // 태블릿 등 큰 터치 화면
  return 'pc';
}

export function loadDevice() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* 없음 */ }
  const detected = detectProfile();
  const mode = PROFILES[s.mode] ? s.mode : 'auto';
  const profile = mode === 'auto' ? detected : mode;
  return {
    mode, detected, profile,
    uiScale: s.uiScale || 'normal',                      // small | normal | large
    wheel: s.wheel || (profile === 'chromebook' ? 'pan' : 'zoom'), // 휠/두 손가락 스크롤 동작
    confirm: s.confirm ?? profile === 'mobile',          // 터치로 놓기 전에 ✓ 확인
    haptics: s.haptics ?? true,
    edgePan: s.edgePan ?? false,                         // 화면 가장자리에 마우스를 대면 이동 (PC)
  };
}

export function saveDevice(d) {
  const { mode, uiScale, wheel, confirm, haptics, edgePan } = d;
  try { localStorage.setItem(KEY, JSON.stringify({ mode, uiScale, wheel, confirm, haptics, edgePan })); } catch { /* 저장 불가 */ }
}

// <body data-device data-orient data-ui> 를 갱신 → CSS가 배치를 바꾼다
export function applyDevice(d) {
  const b = document.body;
  b.dataset.device = d.profile;
  b.dataset.ui = d.uiScale;
  const portrait = innerHeight > innerWidth;
  b.dataset.orient = portrait ? 'portrait' : 'landscape';
}

export function vibrate(d, ms = 12) {
  if (d.haptics && d.profile !== 'pc' && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* 미지원 */ } }
}
