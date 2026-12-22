'use client';
// 여행 동선 상단: 1줄 = 제목 · 전체 지역 알약(이 줄만 sticky), 그 아래 고정하지 않는 컨트롤 바 = 인기 여행지 칩(가로 스크롤) + 일정 2단 · 이동 수단 3단.
// 390px: 칩 줄만 그 안에서 가로로 밀리고 문서는 가로로 넘치지 않는다. 세그먼트 모양은 tripStyles.ts 한 곳.
import Link from 'next/link';
import type { Region } from '@/lib/types';
import { MODES, MODE_KEYS } from '@/lib/trip-planner';
import type { Days, Mode } from '@/lib/trip-planner';
import { POPULAR_TRIP } from '@/lib/trip-regions';
import { RegionPill } from '../../_components/ControlBar';
import { ModeIcon } from './TripIcons';
import { SEG_BOX, SEG_BTN, SEG_OFF, SEG_ON } from './tripStyles';

/** 칩 이름과 같은 지역(없으면 '시·구' 뗀 이름이 든 지역). 측정 안 된 곳은 칩을 빼고, 같은 지역은 한 번만. */
function popular(regions: Region[]): Region[] {
  const out: Region[] = [];
  for (const n of POPULAR_TRIP) {
    const stem = n.replace(/(특별자치도|광역시|시|구)$/, '');
    const r = regions.find((x) => x.name === n || x.aliases.includes(n)) || regions.find((x) => x.name.startsWith(stem));
    if (r && !out.some((o) => o.slug === r.slug)) out.push(r);
  }
  return out;
}

export function TripHeader({ regions, region, onRegion, days, onDays, mode, onMode }: {
  regions: Region[]; region: string; onRegion: (slug: string) => void;
  days: Days; onDays: (d: Days) => void; mode: Mode; onMode: (m: Mode) => void;
}) {
  const chips = popular(regions);
  return (
    <>
    <header className="sticky top-0 z-20 border-b border-[#EAECEF] bg-white">
      <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center gap-2 px-4">
        <Link href="/" className="flex min-w-0 shrink items-center gap-1.5 rounded-lg" aria-label="주말 여행 동선 처음 화면">
          <svg aria-hidden="true" viewBox="0 0 28 28" className="h-7 w-7 shrink-0">
            <rect width="28" height="28" rx="8" fill="#2563EB" />
            <path d="M8 19c3-6 9-4 12-10" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="2.5 2.5" strokeLinecap="round" />
            <circle cx="8" cy="19" r="2.6" fill="#fff" /><circle cx="20" cy="9" r="2.6" fill="#34D399" />
          </svg>
          <span className="truncate text-[17px] font-extrabold tracking-[-0.02em] text-[#191F28]">주말 여행 동선</span>
        </Link>
        <div className="ml-auto flex min-w-0 items-center"><RegionPill regions={regions} region={region} onRegion={onRegion} /></div>
      </div>
    </header>

    {/* 고정하지 않는 상단 컨트롤 바: 스크롤하면 같이 올라가 지도·일정표를 가리지 않는다. */}
    <div className="border-b border-[#EAECEF] bg-white">
      <div className="mx-auto w-full max-w-[1120px] space-y-2.5 py-3">
        <div role="group" aria-label="인기 여행지" className="no-scrollbar flex gap-1.5 overflow-x-auto px-4">
          {chips.map((r) => {
            const on = r.slug === region;
            return (
              <button key={r.slug} type="button" aria-pressed={on} onClick={() => onRegion(r.slug)}
                className={`h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors ${on ? 'bg-[#191F28] text-white' : 'border border-[#E5E8EB] bg-white text-[#4E5968] hover:border-[#C9CED4] hover:text-[#191F28]'}`}>
                {r.name}
              </button>
            );
          })}
        </div>
        {/* 390px: 일정 1줄 · 이동 수단 1줄(각각 전체 폭 균등 칸), sm 이상: 한 줄에 나란히 */}
        <div className="grid gap-2 px-4 sm:flex sm:items-center">
          <div role="radiogroup" aria-label="일정" className={`grid grid-cols-2 sm:w-[208px] ${SEG_BOX}`}>
            {([1, 2] as Days[]).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={days === d} onClick={() => onDays(d)}
                className={`${SEG_BTN} ${days === d ? SEG_ON : SEG_OFF}`}>
                {d === 1 ? '당일치기' : '1박 2일'}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="이동 수단" className={`grid grid-cols-3 sm:w-[336px] ${SEG_BOX}`}>
            {MODE_KEYS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => onMode(m)}
                className={`${SEG_BTN} ${mode === m ? SEG_ON : SEG_OFF}`}>
                <ModeIcon mode={m} className="h-4 w-4 shrink-0" />{MODES[m].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
