'use client';
// 가로 리스트 카드(토스×캐치테이블형): 왼쪽 음식 일러스트 · 가운데 3줄(이름+배지 / 추천 이유 / 추천 AI·출처·근거 보기) · 오른쪽 '+ 담기'.
// '근거 보기'를 누르면 카드 아래로 4주 추세 · AI별 지난주 변동 · 한글 출처 링크가 펼쳐진다.
import { useId, useState } from 'react';
import type { Card } from '@/lib/scoring';
import { aiIndex, chipAiName, sourceSummary } from '@/lib/insights';
import { TrustBadge, RiseChip, TrendBars, DeltaBox, SourceLinks, Receipt, reasonOrFallback } from './EvidenceParts';
import { FoodArt } from './FoodIcons';
import type { FoodKind } from './FoodIcons';
import { Chevron } from './Icons';

/** 'AI 지수 84' 미니 점수 뱃지: 70 이상은 레드, 그 아래는 딥차콜. */
function IndexBadge({ value }: { value: number }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-white ${value >= 70 ? 'bg-rausch-dark' : 'bg-ink'}`}
      title="AI 추천 지수: 추천한 AI 수 · 평균 순위 · 4주 언급 · 출처 종류를 합친 0~100 점수">
      <span className="text-[11px] font-semibold text-white/80">AI 지수</span>
      <span className="text-[15px] font-extrabold leading-none tabular-nums">{value}</span>
    </span>
  );
}

/** 6대 AI 순위 칩 줄: 추천한 AI는 색 바탕 + 'Gemini 1위', 안 한 AI는 옅은 회색. */
function AiRankChips({ card }: { card: Card }) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label="6대 AI 추천 순위">
      {card.perModel.map((p) => (
        <li key={p.modelId}
          className={`inline-flex h-6 items-center rounded-md px-1.5 text-[11.5px] ${p.recommended ? 'bg-rausch-tint font-bold text-rausch-deep' : 'bg-soft-2 font-medium text-[#B0B8C1]'}`}>
          {chipAiName(p.name)}{p.recommended ? ` ${p.rank ? `${p.rank}위` : '추천'}` : ''}
          <span className="sr-only">{p.recommended ? '' : ' 추천 안 함'}</span>
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] font-semibold text-muted">{label}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

export function EvidenceCard({ card, picked, onToggle, canPick, week, region, menu, kind }: {
  card: Card; picked: boolean; onToggle: () => void; canPick: boolean; week: string; region: string; menu: string; kind: FoodKind;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const index = aiIndex(card);
  const mention = card.mentions > 0 ? `4주 ${card.mentions}회 언급` : '';
  const src = sourceSummary(card);
  const blocked = !picked && !canPick;
  return (
    <article className={`rounded-2xl border bg-white p-4 shadow-card transition-shadow hover:shadow-lift ${picked ? 'border-ink/70' : 'border-hairline'}`}>
      <div className="flex items-center gap-3">
        <FoodArt kind={kind} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate text-[16px] font-bold leading-snug tracking-[-0.01em] text-ink">{card.name}</h3>
            <TrustBadge card={card} />
            <RiseChip card={card} />
          </div>
          <p className="mt-0.5 truncate text-[13.5px] leading-snug text-body">{reasonOrFallback(card, region, menu)}</p>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[12px] text-muted">
            {mention && <span className="shrink-0 font-semibold tabular-nums text-body">{mention}</span>}
            {mention && src && <span aria-hidden="true">·</span>}
            {src && <span className="min-w-0 truncate">{src}</span>}
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId}
              className="-my-2 inline-flex h-8 shrink-0 items-center gap-0.5 rounded px-1 font-semibold text-body hover:text-ink">
              근거 보기<Chevron className={`h-3 w-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <IndexBadge value={index} />
          <button type="button" onClick={onToggle} disabled={blocked} aria-pressed={picked}
            aria-label={picked ? `${card.name} 투표 후보에서 빼기` : `${card.name} 투표 후보 담기`}
            title={blocked ? '후보는 5곳까지 담을 수 있어요' : undefined}
            className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${picked ? 'border border-ink bg-ink text-white' : 'border border-rausch/40 bg-white text-rausch-dark hover:bg-rausch-tint'}`}>
            {picked ? '✓ 담김' : '+ 담기'}
          </button>
        </div>
      </div>
      <div className="mt-2.5"><AiRankChips card={card} /></div>

      <div id={panelId} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        inert={!open} aria-hidden={!open}>
        <div className="overflow-hidden">
          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-hairline pt-4 sm:grid-cols-3">
            <Fact label="4주 추세"><TrendBars card={card} /></Fact>
            <Fact label="AI별 지난주 변동"><DeltaBox card={card} /></Fact>
            <Fact label="AI가 참고한 출처"><SourceLinks card={card} /></Fact>
          </div>
        </div>
      </div>

      {picked && <Receipt card={card} week={week} region={region} />}
    </article>
  );
}
