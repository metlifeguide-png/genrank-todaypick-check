import Link from 'next/link';
import { PinSpoon } from './Icons';
import { ShieldLens } from '../check/_components/CheckIcons';

/** 측정 주차 칩. short = 좁은 화면용 짧은 글자('12.14 주'). */
export type WeekChip = { tone: 'live' | 'sample'; text: string; short: string } | null;

export function WeekBadge({ chip }: { chip: NonNullable<WeekChip> }) {
  const live = chip.tone === 'live';
  return (
    <p className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold tabular-nums ${live ? 'bg-mint-bg text-mint-text' : 'bg-warn-bg text-warn'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-mint-text' : 'bg-warn'}`} aria-hidden="true" />
      <span className="sm:hidden">{chip.short}</span>
      <span className="hidden sm:inline">{chip.text}</span>
    </p>
  );
}

/**
 * 화면 전체 폭 Sticky 상단 바(흰 바탕 + 아래 선). 왼쪽 로고, 가운데 center(지역 셀렉트), 오른쪽 right(내 위치·주차 칩).
 * below 를 주면 같은 sticky 묶음 안에 둘째 줄(카테고리 탭)로 붙는다.
 */
export function TopBar({ center, right, below }: { center?: React.ReactNode; right?: React.ReactNode; below?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-white">
      <div className="mx-auto grid h-14 w-full max-w-[820px] grid-cols-[auto_1fr_auto] items-center gap-2 px-4">
        <Link href="/lunch" className="flex items-center gap-1.5 rounded-lg" aria-label="오늘픽 처음 화면">
          <PinSpoon className="h-7 w-7" />
          <span className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">오늘픽</span>
        </Link>
        <div className="flex min-w-0 justify-center">{center}</div>
        <div className="flex items-center gap-1.5">
          {right}
          {/* 390px 에서는 지역 이름 자리를 지키려고 방패 아이콘만, sm 이상에서 글자까지 */}
          <Link href="/check" title="거품체크 · 전국 10개 진료과 AI 병원 추천 X-ray"
            className="flex h-8 shrink-0 items-center gap-1 rounded-full border border-line bg-white px-1.5 text-[12px] font-semibold text-body transition-colors hover:border-[#C9CED4] hover:text-ink sm:px-2.5">
            <ShieldLens className="h-[18px] w-[18px]" />
            <span className="sr-only sm:not-sr-only">거품체크</span>
          </Link>
        </div>
      </div>
      {below}
    </header>
  );
}

export function Container({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[820px] px-4 ${className}`}>{children}</div>;
}
