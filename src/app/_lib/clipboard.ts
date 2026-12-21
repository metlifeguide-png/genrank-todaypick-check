// 복사 한 곳: Clipboard API가 없거나(http·인앱 브라우저) 막히면 숨긴 textarea + execCommand('copy')로 다시 시도.
// 영수증·투표 링크 복사가 모두 이 함수를 쓴다. 성공 여부만 돌려준다.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한 거절 등 → 아래 방법으로
  }
  const prev = document.activeElement as HTMLElement | null;
  const ta = document.createElement('textarea');
  try {
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    Object.assign(ta.style, { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0' });
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    ta.remove();
    prev?.focus?.();
  }
}

/** 복사 실패 때만 쓰는 공유 창(모바일). 열렸으면 true. */
export async function shareText(text: string): Promise<boolean> {
  if (typeof navigator.share !== 'function') return false;
  try {
    await navigator.share({ text });
    return true;
  } catch {
    return false;
  }
}
