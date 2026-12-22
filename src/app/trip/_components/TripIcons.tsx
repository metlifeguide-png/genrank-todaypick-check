// 여행 화면 단색 라인 아이콘(stroke=currentColor, 장식용 aria-hidden). 이름은 옆 글자가 맡는다.
import type { Mode } from '@/lib/trip-planner';

const BASE = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

/** 이동 수단: 자동차 · 버스 · 걷는 사람 */
export function ModeIcon({ mode, className = 'h-4 w-4' }: { mode: Mode; className?: string }) {
  if (mode === 'car') return (
    <svg {...BASE} className={className}>
      <path d="M5 16V12.5l1.6-4.3A2 2 0 0 1 8.5 7h7a2 2 0 0 1 1.9 1.2l1.6 4.3V16" />
      <path d="M3.5 16h17M4.5 12.5h15" />
      <circle cx="7.5" cy="17.5" r="1.5" /><circle cx="16.5" cy="17.5" r="1.5" />
    </svg>
  );
  if (mode === 'transit') return (
    <svg {...BASE} className={className}>
      <rect x="5" y="3.5" width="14" height="14" rx="2.5" />
      <path d="M5 11h14M8 17.5V20M16 17.5V20" />
      <circle cx="8.5" cy="14.3" r=".6" fill="currentColor" /><circle cx="15.5" cy="14.3" r=".6" fill="currentColor" />
    </svg>
  );
  return (
    <svg {...BASE} className={className}>
      <circle cx="13" cy="4.5" r="1.6" />
      <path d="m10 21 2-6 3 3v3M9 11l3-3 2.5 2.5L17 12M12 8l-1 5" />
    </svg>
  );
}
