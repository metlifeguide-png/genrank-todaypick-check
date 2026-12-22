'use client';
// '이 장소 바꾸기' 아래 서랍: 지금 스톱에서 가까운 다른 AI 추천 후보 최대 3곳 → 1클릭 교체. Esc·바깥 누르면 닫힘.
import { useEffect, useRef } from 'react';
import type { Stop } from '@/lib/trip-planner';
import { DAY_COLOR } from './TripMapSvg';

export function SwapDrawer({ stop, index, onPick, onClose }: { stop: Stop | null; index: number; onPick: (id: string) => void; onClose: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!stop) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stop, onClose]);
  if (!stop) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="swap-title" onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E5E8EB] sm:hidden" aria-hidden="true" />
        <p className="text-[12.5px] font-semibold" style={{ color: DAY_COLOR[stop.day] }}>{index + 1}번 · {stop.day}일차 {stop.time} {stop.label}</p>
        <h2 id="swap-title" className="mt-0.5 break-words text-[18px] font-bold tracking-[-0.02em] text-[#191F28]">{stop.place.name} 대신 갈 곳</h2>
        <p className="mt-1 text-[13px] text-[#4E5968]">지금 장소에서 가까운 다른 AI 추천 장소예요.</p>
        <ul className="mt-4 space-y-2">
          {stop.alternatives.map((a, k) => (
            <li key={a.id}>
              <button ref={k === 0 ? first : undefined} type="button" onClick={() => onPick(a.id)}
                className="w-full rounded-2xl border border-[#ECEEF2] p-3.5 text-left transition-colors hover:border-[#2563EB] hover:bg-[#F8FAFF]">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 break-words text-[15px] font-bold text-[#191F28]">{a.name}</span>
                  {a.km !== null && <span className="shrink-0 text-[12.5px] tabular-nums text-[#8B95A1]">{a.km}km</span>}
                </span>
                <span className="mt-1 block break-words text-[13px] leading-relaxed text-[#4E5968]">{a.reason}</span>
                {a.ais.length > 0 && <span className="mt-1.5 block text-[12px] font-semibold text-[#1D4ED8]">{a.ais.slice(0, 3).join(' · ')}{a.ais.length > 3 ? ` 외 ${a.ais.length - 3}곳` : ''}</span>}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="mt-4 h-12 w-full rounded-xl bg-[#F4F5F7] text-[14px] font-semibold text-[#4E5968] hover:text-[#191F28]">그대로 둘게요</button>
      </div>
    </div>
  );
}
