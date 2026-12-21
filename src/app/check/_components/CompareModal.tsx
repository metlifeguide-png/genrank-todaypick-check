'use client';
// 2곳 담으면 뜨는 하단 다크 바 + A vs B 비교 모달(네이티브 <dialog>: 포커스 가두기·Esc 닫기를 브라우저가 맡는다).
import { useEffect, useRef } from 'react';
import { compareTwo, sourcePhrase } from '@/lib/bubble-check';
import type { CheckResult } from '@/lib/bubble-check';
import { Close } from '../../_components/Icons';
import { VerdictBadge, SignalChip } from './CheckCard';

export function CompareBar({ names, onOpen, onClear }: { names: string[]; onOpen: () => void; onClear: () => void }) {
  if (names.length === 0) return null;
  const ready = names.length >= 2;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
      <div role="region" aria-label="비교에 담은 곳"
        className="mx-auto flex w-full max-w-[880px] items-center gap-2 rounded-2xl bg-[#191F28] px-4 py-3 text-white shadow-[0_8px_28px_rgba(0,0,0,0.25)]">
        <p className="min-w-0 flex-1 truncate text-[14px]" aria-live="polite">
          <b className="font-bold tabular-nums">{names.length}곳 담김</b>
          <span className="text-white/60"> · {names.join(', ')}</span>
        </p>
        <button type="button" onClick={onClear} className="h-11 shrink-0 rounded-xl px-3 text-[14px] font-semibold text-white/80 hover:bg-white/10">비우기</button>
        <button type="button" onClick={onOpen} disabled={!ready}
          className="h-11 shrink-0 rounded-xl bg-[#2563EB] px-4 text-[14px] font-bold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/60">
          {ready ? '2곳 신호 비교하기' : '1곳 더 담기'}
        </button>
      </div>
    </div>
  );
}

function srcText(r: CheckResult): string {
  return `${sourcePhrase(r.source)} (인용 ${r.source.total}건)`;
}
function aiText(r: CheckResult): string {
  return r.ai.recommenders.length ? `${r.ai.recommenders.join(', ')} (${r.ai.answered}곳 중 ${r.ai.recommenders.length}곳)` : '이번 주 추천 AI 없음';
}
function wordText(r: CheckResult): string {
  const ws = [...r.keywords.care, ...r.keywords.event].slice(0, 4);
  return ws.length ? ws.map((w) => `“${w}”`).join(' ') : '눈에 띄는 낱말 없음';
}

const ROWS: { title: string; get: (r: CheckResult) => string }[] = [
  { title: '① 어디서 보고 추천했나요?', get: srcText },
  { title: '② 어느 AI가 말하나요?', get: aiText },
  { title: '③ 추천 이유에 자주 나오는 말', get: wordText },
];

export function CompareModal({ pair, onClose }: { pair: [CheckResult, CheckResult] | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (pair && !d.open) d.showModal();
    if (!pair && d.open) d.close();
  }, [pair]);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="cmp-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 text-[#191F28] backdrop:bg-black/45 sm:m-auto sm:max-w-[600px] sm:rounded-3xl">
      {pair && (
        <div className="max-h-[85dvh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="cmp-title" className="text-[18px] font-bold tracking-[-0.02em]">2곳 신호 비교</h2>
            <button type="button" onClick={onClose} aria-label="비교 닫기" className="-mr-2 -mt-1 grid h-10 w-10 place-items-center rounded-full text-[#4E5968] hover:bg-[#F2F4F6]">
              <Close className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-3 rounded-2xl bg-[#EFF6FF] px-4 py-3 text-[14px] font-semibold leading-relaxed text-[#1E3A8A]">{compareTwo(pair[0], pair[1])}</p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {pair.map((r) => (
              <div key={r.id} className="min-w-0 rounded-2xl border border-[#ECEEF2] p-3">
                <p className="truncate text-[15px] font-bold">{r.name}</p>
                <div className="mt-2"><VerdictBadge verdict={r.verdict} /></div>
                <div className="mt-2 flex flex-wrap gap-1">{r.chips.map((c) => <SignalChip key={c}>{c}</SignalChip>)}</div>
              </div>
            ))}
          </div>

          <dl className="mt-4 space-y-3">
            {ROWS.map((row) => (
              <div key={row.title}>
                <dt className="text-[13px] font-bold">{row.title}</dt>
                <dd className="mt-1.5 grid grid-cols-2 gap-3 text-[13px] leading-relaxed text-[#4E5968]">
                  {pair.map((r) => <p key={r.id} className="min-w-0 rounded-xl bg-[#F4F5F7] px-3 py-2">{row.get(r)}</p>)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[12px] leading-relaxed text-[#8B95A1]">AI 답변의 출처·분포를 정리한 비교이며, 어느 곳이 더 낫다는 판단이 아니에요.</p>
        </div>
      )}
    </dialog>
  );
}
