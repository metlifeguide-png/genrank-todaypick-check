'use client';
// 가로형 판독 카드: 왼쪽 52px 카테고리 타일 · 가운데 이름 · 오른쪽 판독 배지+'비교 담기'+'상세 신호 보기'.
// 그 아래 3단계 검증 X-ray 바(① AI 교차 칩 ② 출처 분산 ③ 추천 문구 형광펜)가 늘 보인다.
// 펼치면 화해식 3줄 성분표(① 출처 ② AI ③ 자주 나오는 말). 화면에 영어 도메인·% 숫자를 쓰지 않는다.
import { useId, useState } from 'react';
import type { Card } from '@/lib/scoring';
import { domainLabel } from '../_lib/source-name';
import { VERDICT_LABEL, CLINIC_NAME_CHIP, FRANCHISE_CHIP, highlightSegments, keywordChip, toneLabels } from '@/lib/bubble-check';
import type { CheckResult, Verdict, SourceSignal } from '@/lib/bubble-check';
import { chipAiName } from '@/lib/insights';
import { Chevron } from '../../_components/Icons';
import { CategoryTile } from './CheckIcons';

// 글자색은 배경 대비 4.5:1 이상이 되게 한 단계 진한 색, 점·테두리는 시안 색 그대로.
const TONE: Record<Verdict, { box: string; dot: string }> = {
  balanced: { box: 'bg-[#ECFDF5] text-[#047857] ring-[#059669]/25', dot: 'bg-[#059669]' },
  concentrated: { box: 'bg-[#FFFBEB] text-[#B45309] ring-[#D97706]/30', dot: 'bg-[#D97706]' },
  single: { box: 'bg-[#F1F5F9] text-[#475569] ring-[#475569]/20', dot: 'bg-[#475569]' },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const t = TONE[verdict];
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-bold ring-1 ring-inset ${t.box}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} aria-hidden="true" />
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

export function SignalChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex h-6 items-center rounded-md bg-[#F2F4F6] px-2 text-[12px] font-medium text-[#4E5968]">{children}</span>;
}

// ---------- 3단계 검증 X-ray 바(펼치지 않아도 보임) ----------
function XLine({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[76px_1fr] items-start gap-2 sm:grid-cols-[92px_1fr]">
      <p className="pt-[3px] text-[12px] font-bold text-[#191F28]"><span className="text-[#2563EB]">{n}</span> {title}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const SRC_TONE: Record<SourceSignal, string> = {
  diverse: 'bg-[#ECFDF5] text-[#047857]',
  mixed: 'bg-[#F1F5F9] text-[#475569]',
  'blog-heavy': 'bg-[#FFFBEB] text-[#B45309]',
  'one-sided': 'bg-[#FFFBEB] text-[#B45309]',
  few: 'bg-[#F2F4F6] text-[#8B95A1]',
};
function sourceText(r: CheckResult): string {
  const s = r.source;
  if (s.signal === 'diverse') return `출처 ${s.kinds}종 분산`;
  if (s.signal === 'mixed') return `출처 ${s.kinds}종`;
  if (s.signal === 'blog-heavy') return '블로그 중심 쏠림';
  if (s.signal === 'one-sided') return '한 곳 출처 중심 쏠림';
  return '출처 정보 적음';
}

const MARK = { care: 'bg-[#D1FAE5] text-[#065F46]', event: 'bg-[#FEF3C7] text-[#92400E]' };
const FACT_CHIP = { care: 'bg-[#ECFDF5] text-[#047857]', event: 'bg-[#FFFBEB] text-[#B45309]' };

function XRay({ card, r, category }: { card: Card; r: CheckResult; category: string }) {
  const tone = r.keywords.tone === 'even' ? null : r.keywords.tone;
  const toneText = keywordChip(r.keywords.tone, category);
  const yes = card.perModel.filter((p) => p.recommended).length;
  const no = card.perModel.length - yes;
  const aiNote = yes === 1 ? `1곳만 단독 언급 · 다른 AI ${no}곳 미추천`
    : yes >= 2 ? `${yes}곳 교차 일치${no ? ` · ${no}곳 미추천` : ''}` : '이번 주 추천 AI 없음';
  const segs = highlightSegments(r.reason, category);
  const inReason = new Set(segs.filter((s) => s.tone).map((s) => s.text));
  const extra = [...r.keywords.care.map((w) => ({ w, t: 'care' as const })), ...r.keywords.event.map((w) => ({ w, t: 'event' as const }))]
    .filter((x) => !inReason.has(x.w));
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-[#F9FAFB] px-3 py-2.5" aria-label="3단계 검증">
      <XLine n="①" title="AI 교차">
        <ul className="flex flex-wrap gap-1">
          {card.perModel.map((p) => (
            <li key={p.modelId} className={`inline-flex h-6 items-center rounded-md px-1.5 text-[11.5px] ${p.recommended ? 'bg-[#DBEAFE] font-bold text-[#1D4ED8]' : 'bg-[#F2F4F6] font-medium text-[#B0B8C1]'}`}>
              {p.recommended ? '✓ ' : ''}{chipAiName(p.name)}{p.recommended && p.rank ? ` ${p.rank}위` : ''}
              <span className="sr-only">{p.recommended ? ' 추천' : ' 추천 안 함'}</span>
            </li>
          ))}
        </ul>
        <p className={`mt-1 text-[12px] font-semibold ${yes >= 2 ? 'text-[#1D4ED8]' : 'text-[#B45309]'}`}>{aiNote}</p>
      </XLine>
      <XLine n="②" title="출처 분산">
        <span className={`inline-flex h-6 items-center rounded-md px-2 text-[12px] font-bold ${SRC_TONE[r.source.signal]}`}>{sourceText(r)}</span>
      </XLine>
      <XLine n="③" title="추천 문구">
        {(tone || r.clinicName || r.franchise) && (
          <div className="mb-1 flex flex-wrap gap-1">
            {tone && <span className={`inline-flex h-6 items-center rounded-md px-2 text-[12px] font-bold ${FACT_CHIP[tone]}`}>{toneText}</span>}
            {r.franchise && <span className={`inline-flex h-6 items-center rounded-md px-2 text-[12px] font-bold ${FACT_CHIP.event}`}>{FRANCHISE_CHIP}</span>}
            {r.clinicName && <span className={`inline-flex h-6 items-center rounded-md px-2 text-[12px] font-bold ${FACT_CHIP.event}`}>{CLINIC_NAME_CHIP}</span>}
          </div>
        )}
        <p className="text-[13px] leading-relaxed text-[#4E5968]">
          {segs.map((s, i) => (s.tone
            ? <mark key={i} className={`rounded px-0.5 font-semibold ${MARK[s.tone]}`}>{s.text}</mark>
            : <span key={i}>{s.text}</span>))}
        </p>
        {extra.length > 0 && (
          <p className="mt-1 flex flex-wrap items-center gap-1 text-[11.5px] text-[#8B95A1]">
            다른 답변에서:
            {extra.map((x) => <mark key={x.w} className={`rounded px-1 font-semibold ${MARK[x.t]}`}>{x.w}</mark>)}
          </p>
        )}
      </XLine>
    </div>
  );
}

function Row({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[22px_1fr] gap-2.5 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-[#EFF6FF] text-[12px] font-bold text-[#2563EB]" aria-hidden="true">{n}</span>
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-[#191F28]">{title}</p>
        <div className="mt-1.5 text-[13px] leading-relaxed text-[#4E5968]">{children}</div>
      </div>
    </div>
  );
}

/** 출처를 한글 이름으로 묶어 건수 표시: '네이버 블로그 3건 · 카카오맵 1건' */
function sourceCounts(card: Pick<Card, 'domains'>): { name: string; n: number }[] {
  const m = new Map<string, number>();
  for (const d of card.domains) m.set(domainLabel(d.domain), (m.get(domainLabel(d.domain)) || 0) + d.count);
  return Array.from(m.entries()).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
}

function Detail({ card, r, category }: { card: Card; r: CheckResult; category: string }) {
  const counts = sourceCounts(card);
  const lb = toneLabels(category);
  const words = [...r.keywords.care.map((w) => ({ w, k: lb.care })), ...r.keywords.event.map((w) => ({ w, k: lb.event }))];
  return (
    <div className="mt-4 divide-y divide-[#ECEEF2] border-t border-[#ECEEF2] pt-4">
      <Row n="1" title="어디서 보고 추천했나요?">
        {counts.length ? (
          <>
            <p>{counts.map((c) => `${c.name} ${c.n}건`).join(' · ')}</p>
            {card.links.length > 0 && (
              <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                {card.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-[#2563EB] underline-offset-2 hover:underline">
                      {domainLabel(l.domain)} 원문<span className="sr-only"> (새 창)</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : <p>AI 답변에 붙은 출처가 아직 없어요.</p>}
      </Row>
      <Row n="2" title="어느 AI가 말하나요?">
        <p>답한 AI {r.ai.answered}곳 중 {r.ai.recommenders.length}곳이 추천했어요.</p>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {card.perModel.map((p) => (
            <li key={p.modelId} className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${p.recommended ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'bg-[#F2F4F6] text-[#8B95A1]'}`}>
              {p.recommended ? '✓ ' : ''}{p.name}<span className="sr-only">{p.recommended ? ' 추천' : ' 추천 안 함'}</span>
            </li>
          ))}
        </ul>
      </Row>
      <Row n="3" title="추천 이유에 자주 나오는 말">
        {words.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {words.map((x) => (
              <li key={x.w} className="rounded-md bg-[#F2F4F6] px-2 py-0.5 text-[12px] text-[#4E5968]">
                “{x.w}”<span className="ml-1 text-[11px] text-[#8B95A1]">{x.k}</span>
              </li>
            ))}
          </ul>
        ) : <p>눈에 띄는 {lb.care}·{lb.event} 낱말이 없어요.</p>}
      </Row>
    </div>
  );
}

export function CheckCard({ card, result, category, picked, canPick, onToggle }: {
  card: Card; result: CheckResult; category: string; picked: boolean; canPick: boolean; onToggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const blocked = !picked && !canPick;
  return (
    <article className={`rounded-2xl border bg-white p-4 transition-shadow hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)] ${picked ? 'border-[#2563EB]/60' : 'border-[#ECEEF2]'}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 gap-3">
          <CategoryTile category={category} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[16px] font-bold leading-snug tracking-[-0.01em] text-[#191F28]">{result.name}</h3>          </div>
        </div>
        <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
          <VerdictBadge verdict={result.verdict} />
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId}
              className="inline-flex h-9 items-center gap-0.5 rounded-full px-2.5 text-[13px] font-semibold text-[#4E5968] hover:bg-[#F2F4F6] hover:text-[#191F28]">
              상세 신호 보기<Chevron className={`h-3 w-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
            <button type="button" onClick={onToggle} disabled={blocked} aria-pressed={picked}
              aria-label={picked ? `${result.name} 비교에서 빼기` : `${result.name} 비교 담기`}
              title={blocked ? '비교는 2곳까지 담을 수 있어요' : undefined}
              className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${picked ? 'bg-[#2563EB] text-white' : 'border border-[#2563EB]/40 bg-white text-[#2563EB] hover:bg-[#EFF6FF]'}`}>
              {picked ? '✓ 담김' : '비교 담기'}
            </button>
          </div>
        </div>
      </div>

      <XRay card={card} r={result} category={category} />

      <div id={panelId} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        inert={!open} aria-hidden={!open}>
        <div className="overflow-hidden"><Detail card={card} r={result} category={category} /></div>
      </div>
    </article>
  );
}
