'use client';
// 코스 조건: 숙소 스타일(1박 2일만) + 숙소 예산 3단계(호텔·펜션만) · 내 숙소 직접 입력 · AI 성향별 3코스(만장일치/네이버/글로벌) · 블로그 쏠림 제외.
// 숙소 스타일·예산·입력은 서버(/api/trip)를 다시 부르고, AI 성향·블로그 토글은 화면에서 바로 다시 짠다.
import { useEffect, useState } from 'react';
import { AI_MODES, AI_MODE_KEYS, STAY_BUDGETS, STAY_BUDGET_KEYS, STAY_TYPES, STAY_TYPE_KEYS } from '@/lib/trip-planner';
import type { AiMode, Days, StayBudget, StayType } from '@/lib/trip-planner';
import { SEG_BOX, SEG_BTN, SEG_BTN2, SEG_OFF as OFF, SEG_ON as ON } from './tripStyles';

const LABEL = 'mb-2 text-[13px] font-semibold text-[#333D4B]';

export function TripOptions({ days, stayType, onStayType, stayBudget, onStayBudget, customStay, onCustomStay, aiMode, onAiMode, noBlog, onNoBlog, showMode = true }: {
  days: Days; stayType: StayType; onStayType: (s: StayType) => void; stayBudget: StayBudget; onStayBudget: (b: StayBudget) => void;
  customStay: string; onCustomStay: (q: string) => void;
  aiMode: AiMode; onAiMode: (m: AiMode) => void; noBlog: boolean; onNoBlog: (on: boolean) => void;
  /** [AI 추천 코스] 탭일 때만 AI 성향·블로그 토글을 보인다. */
  showMode?: boolean;
}) {
  const [draft, setDraft] = useState(customStay);
  useEffect(() => setDraft(customStay), [customStay]);
  if (days !== 2 && !showMode) return null;
  return (
    <section aria-label="코스 조건" className="mt-4 space-y-4">
      {days === 2 && (
        <div>
          <p className={LABEL}>숙소 스타일</p>
          <div role="radiogroup" aria-label="숙소 스타일" className={`grid grid-cols-2 sm:grid-cols-4 ${SEG_BOX}`}>
            {STAY_TYPE_KEYS.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={stayType === s} onClick={() => onStayType(s)} className={`${SEG_BTN} ${stayType === s ? ON : OFF}`}>
                {STAY_TYPES[s].label}
              </button>
            ))}
          </div>
          {(stayType === 'hotel' || stayType === 'pension') && (
            <div role="radiogroup" aria-label="숙소 예산(1박)" className={`mt-2 grid grid-cols-3 ${SEG_BOX}`}>
              {STAY_BUDGET_KEYS.map((b) => (
                <button key={b} type="button" role="radio" aria-checked={stayBudget === b} onClick={() => onStayBudget(b)}
                  className={`${SEG_BTN2} ${stayBudget === b ? ON : OFF}`}>
                  <span className="block text-[13.5px] font-bold">{STAY_BUDGETS[b].label}</span>
                  <span className="mt-0.5 block break-keep text-[11.5px] font-medium leading-tight">{STAY_BUDGETS[b].desc}</span>
                </button>
              ))}
            </div>
          )}
          {stayType === 'custom' && (
            <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); onCustomStay(draft.trim().slice(0, 40)); }}>
              <label htmlFor="custom-stay" className="sr-only">예약한 숙소 이름</label>
              <input id="custom-stay" value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} placeholder="예약한 숙소 이름 (예: 세인트존스호텔)"
                className="h-10 min-w-0 flex-1 rounded-lg border border-[#E5E8EB] px-3 text-[14px] text-[#191F28] outline-none focus:border-[#2563EB]" />
              <button type="submit" disabled={!draft.trim()} className="h-10 shrink-0 rounded-lg bg-[#191F28] px-4 text-[13.5px] font-semibold text-white hover:bg-black disabled:opacity-40">찾기</button>
            </form>
          )}
        </div>
      )}
      {showMode && <div>
        <p className={LABEL}>어느 AI 추천을 앞세울까요?</p>
        <div role="radiogroup" aria-label="AI 성향별 코스" className={`grid grid-cols-3 ${SEG_BOX}`}>
          {AI_MODE_KEYS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={aiMode === m} onClick={() => onAiMode(m)}
              className={`${SEG_BTN2} ${aiMode === m ? ON : OFF}`}>
              <span className="block break-keep text-[13.5px] font-bold">{AI_MODES[m].label}</span>
              <span className="mt-0.5 block break-keep text-[11.5px] font-medium leading-tight">{AI_MODES[m].desc}</span>
            </button>
          ))}
        </div>
        <label className="mt-2.5 flex cursor-pointer items-start gap-2 rounded-xl px-1 py-1 text-[13px] text-[#333D4B]">
          <input type="checkbox" checked={noBlog} onChange={(e) => onNoBlog(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#2563EB]" />
          <span><b>블로그 쏠림 제외</b><span className="text-[#8B95A1]"> · 네이버 블로그 출처 비중이 높거나 출처가 1종뿐인 곳은 뒤로 미뤄요(후보가 모자라면 넣어요)</span></span>
        </label>
      </div>}
    </section>
  );
}
