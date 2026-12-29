// 누른 글쇠를 한 가지 이름으로 읽는다. 한글 상태에서는 e.key 가 'ㅈ' 이나 'Process' 로 오므로 글쇠 자리(code)로 바꿔 읽는다
// → 누른 채 한/영을 바꿔도 뗀 것을 놓치지 않고, 한글 상태에서도 단축키가 먹는다.
export function keyOf(e) {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return /^Key[A-Z]$/.test(e.code) && !/^[a-z]$/.test(k) ? e.code[3].toLowerCase() : k;
}
// 떼는 신호가 오지 않는 때(입력칸으로 옮김·창을 벗어남)에는 누르고 있던 것을 모두 놓는다
export const isField = (t) => !!(t && t.closest && t.closest('input, textarea, select, [contenteditable]'));
export function releaseKeys(clear) {
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  document.addEventListener('focusin', (e) => { if (isField(e.target)) clear(); });
}
