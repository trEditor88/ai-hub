// 치트키: 게임 화면에서 그냥 치면 먹힌다 (입력칸 제외, 띄어쓰기는 있어도 없어도 됨).
// 두 글자째부터 치트를 치는 중으로 보고 그 글자들은 단축키로 가지 않게 삼킨다. 첫 글자는 그대로 지나가므로 평소 단축키는 늦어지지 않는다.
// 첫 글자(s = 화면 이동)가 밀어 놓은 화면은 두 글자째에 되돌린다.
import { MILESTONES } from './config.js';

const MONEY = 1e9;
const CHEATS = {
  showmethemoney: (app) => { app.game.state.money += MONEY; return `💰 치트: ₩${MONEY.toLocaleString()} 들어왔습니다`; },
  modifythephasevariance: (app) => {
    const st = app.game.state, top = MILESTONES.length - 1;
    if (st.milestone >= top) return '🔓 치트: 이미 모든 건물이 열려 있습니다';
    st.milestone = top;
    return '🔓 치트: 모든 건물을 열었습니다';
  },
};
// 짧은 별명. 첫 글자 m·u 에는 단축키가 없어서 평소 조작을 막지 않는다
CHEATS.money = CHEATS.showmethemoney;
CHEATS.unlock = CHEATS.modifythephasevariance;
const WORDS = Object.keys(CHEATS), GAP = 2500; // 글자 사이가 이보다 벌어지면 처음부터
const isPrefix = (s) => WORDS.some((w) => w.startsWith(s));

export function installCheats(app) {
  let buf = '', last = 0, cam = null;
  const view = () => (app.v3d && app.v3d.on ? app.v3d.goal : app.renderer.cam);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !app.game || !document.getElementById('start').classList.contains('hidden')) { buf = ''; return; }
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) { buf = ''; return; }
    if (e.key === 'Shift' || e.key === 'CapsLock') return;
    // 한글 상태에서도 먹히게 글쇠 자리(code)로 읽는다
    const c = /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.code === 'Space' ? ' ' : /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : '';
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.timeStamp - last > GAP) buf = '';
    if (e.repeat || c === ' ') { if (buf.length > 1) eat(); return; } // 치는 중의 띄어쓰기·꾹 누름은 무시
    last = e.timeStamp;
    if (!c) { buf = ''; return; }
    buf += c;
    while (buf && !isPrefix(buf)) buf = buf.slice(1);
    if (buf.length === 1) { const v = view(); cam = { v, at: { ...v } }; return; }
    if (buf.length < 2) return;
    eat();
    if (buf.length === 2) {
      app.input.keys.clear();
      if (app.v3d && app.v3d.keys) app.v3d.keys.clear();
      if (cam && cam.v === view()) Object.assign(cam.v, cam.at);
    }
    const run = CHEATS[buf];
    if (!run) return;
    buf = '';
    app.ui.toast(run(app), 'milestone');
    app.ui.update(true);
    app.save();
  }, true);
}
