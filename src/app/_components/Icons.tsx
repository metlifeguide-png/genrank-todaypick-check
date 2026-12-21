// 직접 그린 작은 SVG 아이콘. 모두 장식용(aria-hidden) — 이름은 버튼의 글자나 aria-label이 맡는다.
type P = { className?: string };

/** 브랜드 심볼: 지도 핀 안에 숟가락 */
export function PinSpoon({ className = 'h-8 w-8' }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 2.5c-5.9 0-10.5 4.6-10.5 10.4 0 7.4 8.9 15 9.6 15.6a1.4 1.4 0 0 0 1.8 0c.7-.6 9.6-8.2 9.6-15.6C26.5 7.1 21.9 2.5 16 2.5Z" fill="#FF385C" />
      <ellipse cx="16" cy="10.6" rx="2.9" ry="3.6" fill="#fff" />
      <rect x="15" y="13.4" width="2" height="7.6" rx="1" fill="#fff" />
    </svg>
  );
}

/** 내 위치(조준점) */
export function Locate({ className = 'h-5 w-5' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

export function Chevron({ className = 'h-4 w-4' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function ChevronLeft({ className = 'h-4 w-4' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 6-6 6 6 6" />
    </svg>
  );
}

export function Check({ className = 'h-4 w-4' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function Close({ className = 'h-4 w-4' }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
