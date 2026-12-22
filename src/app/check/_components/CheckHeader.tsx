'use client';
// 거품체크 Sticky 헤더: 1줄 = 방패 로고 · 지역 알약 + 내 위치, 2줄 = 주요 진료과 탭 5개 + '더 보기 ▾'(나머지 5개 과).
// 390px: 탭 줄은 그 안에서만 가로로 밀리고(문서 가로 넘침 없음), '더 보기'는 탭 줄 밖에 고정 → 팝오버가 잘리지 않는다.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CHECK_CATEGORIES } from '@/lib/bubble-check';
import type { Region } from '@/lib/types';
import { RegionPill, LocateButton } from '../../_components/ControlBar';
import { Chevron } from '../../_components/Icons';
import { ShieldLens, CategoryLine } from './CheckIcons';

const MAIN = CHECK_CATEGORIES.filter((c) => c.main);
const MORE = CHECK_CATEGORIES.filter((c) => !c.main);

export function CheckHeader({ regions, region, onRegion, onLocate, category, available, onCategory }: {
  regions: Region[]; region: string; onRegion: (slug: string) => void; onLocate: () => void;
  category: string; available: string[] | null; onCategory: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const moreOn = MORE.find((c) => c.key === category);
  const off = (key: string) => !!available && !available.includes(key);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  function pick(key: string) {
    setOpen(false);
    onCategory(key);
  }

  return (
    <header className="sticky top-0 z-20 border-b border-[#ECEEF2] bg-white">
      <div className="mx-auto flex h-14 w-full max-w-[880px] items-center gap-2 px-4">
        <Link href="/check" className="flex shrink-0 items-center gap-1.5 rounded-lg" aria-label="거품체크 처음 화면">
          <ShieldLens className="h-7 w-7" />
          <span className="text-[18px] font-extrabold tracking-[-0.02em] text-[#191F28]">거품체크</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1">
          <RegionPill regions={regions} region={region} onRegion={onRegion} />
          <LocateButton onLocate={onLocate} />
        </div>
      </div>
      <div ref={boxRef} className="relative mx-auto flex w-full max-w-[880px] items-stretch">
        <div role="tablist" aria-label="진료과" className="no-scrollbar flex min-w-0 flex-1 gap-4 overflow-x-auto pl-4 pr-2 sm:gap-5">
          {MAIN.map((c) => {
            const on = category === c.key;
            return (
              <button key={c.key} role="tab" type="button" aria-selected={on} disabled={off(c.key)} onClick={() => pick(c.key)}
                title={off(c.key) ? '이 지역은 아직 측정되지 않았어요' : undefined}
                className={`relative flex h-12 shrink-0 items-center gap-1.5 text-[15px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'font-bold text-[#191F28]' : 'font-medium text-[#8B95A1] hover:text-[#191F28]'}`}>
                <span className="hidden sm:inline"><CategoryLine category={c.key} /></span>
                {c.label}
                <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${on ? 'bg-[#2563EB]' : 'bg-transparent'}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true" aria-controls="more-depts"
          className={`relative mr-4 flex h-12 max-w-[9.5em] shrink-0 items-center gap-1 border-l border-[#ECEEF2] pl-3 text-[15px] transition-colors ${moreOn ? 'font-bold text-[#191F28]' : 'font-medium text-[#8B95A1] hover:text-[#191F28]'}`}>
          <span className="truncate">{moreOn ? moreOn.label : '더 보기'}</span>
          <Chevron className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
          <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${moreOn ? 'bg-[#2563EB]' : 'bg-transparent'}`} aria-hidden="true" />
        </button>
        {open && (
          <div id="more-depts" role="group" aria-label="다른 진료과"
            className="absolute right-4 top-full z-30 mt-1 grid w-[min(300px,calc(100vw-32px))] grid-cols-2 gap-1.5 rounded-2xl border border-[#ECEEF2] bg-white p-2 shadow-[0_8px_24px_rgba(0,0,0,0.10)]">
            {MORE.map((c) => {
              const on = category === c.key;
              return (
                <button key={c.key} type="button" aria-pressed={on} disabled={off(c.key)} onClick={() => pick(c.key)}
                  title={off(c.key) ? '이 지역은 아직 측정되지 않았어요' : undefined}
                  className={`flex h-10 min-w-0 items-center gap-1.5 rounded-xl px-2.5 text-[13.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'bg-[#191F28] text-white' : 'bg-[#F4F5F7] text-[#4E5968] hover:text-[#191F28]'}`}>
                  <CategoryLine category={c.key} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{c.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}
