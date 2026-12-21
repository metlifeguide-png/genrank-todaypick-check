'use client';
// 카드 조각: 추천 AI 컬러 원 · 사람 말 신뢰 배지 · 상승 칩 · 4주 추세 미니 바 · AI별 변동 · 한글 출처 링크 · 막내 결재 영수증.
import { useEffect, useRef, useState } from 'react';
import type { Card } from '@/lib/scoring';
import { sourceMix, deltaLines, deltaHeadline, receiptText, domainDisplay } from '@/lib/insights';
import { copyText, shareText } from '../_lib/clipboard';

const COPIED_MS = 2500;

/** AI 서비스별 표시 색(장식). 이름 글자는 옆 문장이 맡는다. */
const AI_COLOR: Record<string, string> = {
  ChatGPT: '#10A37F', '네이버 AI 브리핑': '#03C75A', '네이버 AI탭': '#0B8F4A',
  Claude: '#D97757', Gemini: '#4F7DF3', '구글 AI 개요': '#EA4335',
};

/** 추천한 AI만 컬러 원으로 겹쳐 보여 준다(추천 안 한 AI는 그리지 않음). */
export function AiDots({ card, size = 'h-4 w-4' }: { card: Card; size?: string }) {
  const yes = card.perModel.filter((p) => p.recommended);
  if (!yes.length) return null;
  return (
    <span className="flex shrink-0 -space-x-1" aria-hidden="true">
      {yes.map((p) => <span key={p.modelId} className={`${size} rounded-full ring-2 ring-white`} style={{ background: AI_COLOR[p.name] || '#8B95A1' }} />)}
    </span>
  );
}

/** 신뢰 배지 1개: 출처가 고르면 '다양한 출처 검증', 네이버 블로그 위주면 '블로그 편중 주의', 그 밖엔 없음. */
export function TrustBadge({ card }: { card: Card }) {
  const { badge } = sourceMix(card);
  if (badge === 'solid') {
    return <span className="inline-flex h-[22px] shrink-0 items-center rounded-md bg-ok-bg px-1.5 text-[11.5px] font-semibold text-ok" title="서로 다른 출처 3곳 이상에 고루 나뉘어 있어요"><span className="sm:hidden">출처 다양</span><span className="hidden sm:inline">다양한 출처 검증</span></span>;
  }
  if (badge === 'blog-heavy') {
    return <span className="inline-flex h-[22px] shrink-0 items-center rounded-md bg-warn-bg px-1.5 text-[11.5px] font-semibold text-warn" title="AI가 참고한 출처 대부분이 네이버 블로그예요. 체험단 글일 수 있어요."><span className="sm:hidden">블로그 편중</span><span className="hidden sm:inline">블로그 편중 주의</span></span>;
  }
  return null;
}

/** 지난주보다 순위가 오른 만큼 '▲3' */
export function RiseChip({ card }: { card: Card }) {
  const n = card.delta.netSteps;
  if (!card.delta.from || n <= 0) return null;
  return (
    <span className="inline-flex h-[22px] shrink-0 items-center rounded-md bg-rausch-tint px-1.5 text-[11.5px] font-bold tabular-nums text-rausch-dark">
      <span aria-hidden="true">▲{n}</span><span className="sr-only">지난주보다 {n}계단 상승</span>
    </span>
  );
}

const TREND_TEXT = { up: '오르는 중', down: '내려가는 중', flat: '그대로', none: '자료 부족' } as const;

/** 4주 추세 미니 바: 주마다 추천한 AI 수. 마지막 주만 포인트 색. */
export function TrendBars({ card }: { card: Card }) {
  const s = card.trendSeries;
  const top = Math.max(card.aiTotal, ...s.map((x) => x.value), 1);
  return (
    <div className="flex items-end gap-3">
      {s.length >= 2 ? (
        <span className="flex h-8 items-end gap-1" aria-hidden="true">
          {s.map((x, i) => (
            <span key={x.week} className={`w-3 rounded-sm ${i === s.length - 1 ? 'bg-rausch' : 'bg-line'}`} style={{ height: `${Math.max(12, (x.value / top) * 100)}%` }} />
          ))}
        </span>
      ) : null}
      <span className="text-[13px] font-semibold text-ink">{TREND_TEXT[card.trend]}</span>
      {s.length >= 2 && <span className="sr-only">주별 추천 AI 수: {s.map((x) => `${x.week} ${x.value}곳`).join(', ')}</span>}
    </div>
  );
}

export function DeltaBox({ card }: { card: Card }) {
  const head = deltaHeadline(card.delta);
  if (!head) return <p className="text-[13px] text-muted">지난주와 비교할 자료가 아직 없어요</p>;
  return (
    <div>
      <p className="text-[13.5px] font-semibold text-ink">{head}</p>
      <ul className="mt-1 space-y-0.5 text-[13px] text-body">
        {deltaLines(card.delta).map((l) => <li key={l}>{l}</li>)}
      </ul>
    </div>
  );
}

export function SourceLinks({ card }: { card: Card }) {
  if (!card.links.length) return <p className="text-[13px] text-muted">AI가 인용한 링크가 없어요</p>;
  return (
    <ul className="space-y-1">
      {card.links.map((l) => (
        <li key={l.url} className="truncate">
          <a href={l.url} target="_blank" rel="noopener noreferrer nofollow"
            className="text-[13px] text-body underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
            {domainDisplay(l.domain)}<span className="sr-only"> (새 창)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

type CopyState = 'idle' | 'copied' | 'shared' | 'failed';

export function Receipt({ card, week, region }: { card: Card; week: string; region: string }) {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const text = receiptText(card, week, region);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function send() {
    let next: CopyState = 'failed';
    if (await copyText(text)) next = 'copied';
    else if (await shareText(text)) next = 'shared';
    setState(next);
    clearTimeout(timer.current);
    if (next !== 'failed') timer.current = setTimeout(() => setState('idle'), COPIED_MS);
  }

  const done = state === 'copied' || state === 'shared';
  const doneText = state === 'copied' ? '✓ 복사했어요!' : '✓ 공유 창을 열었어요';
  return (
    <div className="mt-3 rounded-xl bg-soft-2 p-4 ring-1 ring-inset ring-hairline">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13.5px] font-bold text-ink">막내 결재 영수증</p>
        <button type="button" onClick={send}
          className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${done ? 'bg-ok text-white' : 'bg-ink text-white hover:bg-black'}`}>
          {done ? doneText : '1클릭 복사'}
        </button>
      </div>
      <pre className="mt-2 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-body">{text}</pre>
      <p className="min-h-[18px] text-[12px] text-muted" role="status" aria-live="polite">
        {state === 'copied' && '단톡방에 붙여 넣으면 돼요.'}
        {state === 'failed' && '복사가 막혔어요. 위 글을 길게 눌러 복사해 주세요.'}
      </p>
    </div>
  );
}

/** 추천 이유가 비면 지역+메뉴로 자연스러운 한 줄 */
export function reasonOrFallback(card: Card, region: string, menu: string): string {
  return card.reason || `${region ? `${region} ` : ''}${menu} 중 이번 주 AI 추천에 오른 곳이에요`;
}
