'use client';
// 거품체크 Sticky 헤더: 1줄 = 방패 로고 · 지역 알약 + 내 위치 · '오늘픽' 링크, 2줄 = 6개 카테고리 탭(라인 아이콘).
import Link from 'next/link';
import { CHECK_CATEGORIES } from '@/lib/bubble-check';
import type { Region } from '@/lib/types';
import { RegionPill, LocateButton } from '../../_components/ControlBar';
import { ShieldLens, CategoryLine } from './CheckIcons';

export function CheckHeader({ regions, region, onRegion, onLocate, category, available, onCategory }: {
  regions: Region[]; region: string; onRegion: (slug: string) => void; onLocate: () => void;
  category: string; available: string[] | null; onCategory: (key: string) => void;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#ECEEF2] bg-white">
      <div className="mx-auto flex h-14 w-full max-w-[880px] items-center gap-2 px-4">
        <Link href="/check" className="flex shrink-0 items-center gap-1.5 rounded-lg" aria-label="거품체크 처음 화면">
          <ShieldLens className="h-7 w-7" />
          <span className="text-[18px] font-extrabold tracking-[-0.02em] text-[#191F28]">거품체크</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
          <RegionPill regions={regions} region={region} onRegion={onRegion} />
          <LocateButton onLocate={onLocate} />
        </div>
        <Link href="/" className="flex h-8 shrink-0 items-center rounded-full border border-[#E5E8EB] px-2.5 text-[12px] font-semibold text-[#4E5968] transition-colors hover:border-[#C9CED4] hover:text-[#191F28]">
          오늘픽
        </Link>
      </div>
      <div className="mx-auto w-full max-w-[880px]">
        <div role="tablist" aria-label="카테고리" className="no-scrollbar flex gap-5 overflow-x-auto px-4">
          {CHECK_CATEGORIES.map((c) => {
            const on = category === c.key;
            const off = !!available && !available.includes(c.key);
            return (
              <button key={c.key} role="tab" type="button" aria-selected={on} disabled={off} onClick={() => onCategory(c.key)}
                title={off ? '이 지역은 아직 측정되지 않았어요' : undefined}
                className={`relative flex h-12 shrink-0 items-center gap-1.5 text-[15px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'font-bold text-[#191F28]' : 'font-medium text-[#8B95A1] hover:text-[#191F28]'}`}>
                <CategoryLine category={c.key} />
                {c.label}
                <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${on ? 'bg-[#2563EB]' : 'bg-transparent'}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
