'use client';
// 상단 스포트라이트: 흰 카드 하나를 58:42로 나눠 왼쪽 '안전한 선택'(여러 AI 합의) · 오른쪽 '의견 갈린 화제집'(AI별 순위 편차 최대).
// 모바일은 1열로 쌓인다. 출처 표기는 페이지 푸터 1곳에서만.
import type { Card } from '@/lib/scoring';
import { aiPickLine, dissentLine, shortAiName } from '@/lib/insights';
import { AiDots, reasonOrFallback } from './EvidenceParts';

/** 'Gemini · 구글 AI 공통 추천' · 'Gemini 단독 추천' · 'AI 6곳 모두 추천' */
function agreeLine(card: Card): string {
  const yes = card.perModel.filter((p) => p.recommended);
  if (yes.length === 1) return `${shortAiName(yes[0].name)} 단독 추천`;
  const line = aiPickLine(card);
  return line.endsWith('추천') ? line : `${line} 공통 추천`;
}

function Side({ chip, chipTone, card, reason, foot }: {
  chip: string; chipTone: string; card: Card; reason: string; foot: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className={`inline-flex h-6 self-start items-center rounded-md px-2 text-[12px] font-bold ${chipTone}`}>{chip}</span>
      <h3 className="mt-2.5 truncate text-[18px] font-bold leading-snug tracking-[-0.01em] text-ink">{card.name}</h3>
      <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-body">{reason}</p>
      <div className="mt-3 flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-body">{foot}</div>
    </div>
  );
}

export function DuelCard({ safe, adventure, region, menu, onVote }: {
  safe: Card; adventure: Card; region: string; menu: string; onVote: () => void;
}) {
  return (
    <section aria-labelledby="duel" className="overflow-hidden rounded-2xl border border-hairline bg-white shadow-card">
      <h2 id="duel" className="sr-only">오늘의 추천 2곳</h2>
      <div className="grid grid-cols-1 md:grid-cols-[58fr_42fr]">
        <div className="p-5">
          <Side chip="안전한 선택" chipTone="bg-mint-bg text-mint-text" card={safe} reason={reasonOrFallback(safe, region, menu)}
            foot={<><AiDots card={safe} /><span className="truncate">{agreeLine(safe)}</span></>} />
        </div>
        <div className="flex flex-col gap-4 border-t border-hairline bg-apricot-panel p-5 md:border-l md:border-t-0">
          <Side chip="의견 갈린 화제집" chipTone="bg-apricot-bg text-apricot-text" card={adventure} reason={reasonOrFallback(adventure, region, menu)}
            foot={<><AiDots card={adventure} /><span className="truncate">{dissentLine(adventure)}</span></>} />
          <button type="button" onClick={onVote}
            className="mt-auto h-10 self-start rounded-xl bg-rausch-dark px-4 text-[14px] font-bold text-white transition-colors hover:bg-rausch-deep md:self-end">
            이 2곳으로 투표 만들기
          </button>
        </div>
      </div>
    </section>
  );
}
