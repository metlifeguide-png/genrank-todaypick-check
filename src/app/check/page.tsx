'use client';
// 거품체크(/check): 고관여 6개 카테고리의 AI 추천을 '출처 분포 · AI 교차 · 추천 문구 낱말' 3가지 사실로 보여 준다.
// 판독 규칙은 lib/bubble-check.ts 한 곳. 이 화면은 결과를 그리기만 한다.
import { useEffect, useMemo, useState } from 'react';
import { buildCards } from '@/lib/scoring';
import type { BoardInput } from '@/lib/scoring';
import { CHECK_CATEGORIES, DEFAULT_CHECK, VERDICT_LABEL, checkBoard } from '@/lib/bubble-check';
import type { CheckResult, Verdict } from '@/lib/bubble-check';
import type { Region, Meta } from '@/lib/types';
import { Chevron } from '../_components/Icons';
import { CheckHeader } from './_components/CheckHeader';
import { CheckCard } from './_components/CheckCard';
import { CompareBar, CompareModal } from './_components/CompareModal';

type Payload = { source: 'live' | 'fallback'; week_start: string; regions: Region[]; region: string; category: string; board: BoardInput; meta: Meta };
type Filter = 'all' | Verdict;

const FILTERS: Filter[] = ['all', 'balanced', 'concentrated', 'single'];
const EMPTY: Record<Filter, string> = {
  all: '이 지역에서 추천된 곳이 아직 없어요.',
  balanced: '여러 출처와 여러 AI가 함께 말한 곳이 아직 없어요.',
  concentrated: '한쪽 출처에 모인 곳이 없어요.',
  single: 'AI 1곳만 말한 곳이 없어요.',
};

function Skeleton() {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-[112px] animate-pulse rounded-2xl bg-white" />)}
    </div>
  );
}

function HowTo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="howto"
        className="inline-flex h-9 items-center gap-1 rounded-full text-[13px] font-semibold text-[#2563EB] hover:underline">
        어떻게 분석했나요?<Chevron className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="howto" className="mt-1 space-y-1.5 rounded-xl bg-[#F4F5F7] px-4 py-3 text-[13px] leading-relaxed text-[#4E5968]">
          <li>① <b className="text-[#191F28]">출처 분포</b>: AI 답변에 붙은 출처를 세어, 블로그가 대부분인지·서로 다른 출처 3종 이상에 나뉘는지 봐요.</li>
          <li>② <b className="text-[#191F28]">AI 교차</b>: 6대 AI 가운데 몇 곳이 같은 곳을 말했는지, 네이버 AI 밖(ChatGPT·Claude·Gemini·구글)도 함께 말했는지 봐요.</li>
          <li>③ <b className="text-[#191F28]">추천 문구 낱말</b>: 답변에 진료·실질 낱말과 이벤트·트렌드 낱말이 각각 몇 번 나오는지 세요.</li>
          <li className="text-[#8B95A1]">셋 다 AI 답변의 분포 사실이며, 업체의 품질이나 사실 여부를 판단하지 않아요.</li>
        </ul>
      )}
    </div>
  );
}

export default function CheckPage() {
  const [query, setQuery] = useState<{ region: string; category: string }>({ region: '', category: DEFAULT_CHECK });
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [picks, setPicks] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setFailed(false);
    const qs = new URLSearchParams({ category: query.category, ...(query.region ? { region: query.region } : {}) });
    fetch(`/api/check?${qs}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((p: Payload) => { setData(p); setLoading(false); })
      .catch(() => { if (!ctl.signal.aborted) { setLoading(false); setFailed(true); } });
    return () => ctl.abort();
  }, [query]);

  const cards = useMemo(() => (data ? buildCards(data.board) : []), [data]);
  const results = useMemo(() => (data ? checkBoard(cards, data.board.responses) : []), [data, cards]);
  const byId = useMemo(() => new Map(results.map((r) => [r.id, r])), [results]);
  const shown = useMemo(() => cards.filter((c) => filter === 'all' || byId.get(c.id)?.verdict === filter), [cards, byId, filter]);
  const count = (f: Filter) => (f === 'all' ? results.length : results.filter((r) => r.verdict === f).length);

  const category = data?.category || query.category;
  const cat = CHECK_CATEGORIES.find((c) => c.key === category) || CHECK_CATEGORIES[0];
  const region = data?.regions.find((r) => r.slug === data.region);
  const sample = data?.source === 'fallback';
  const pair = comparing && picks.length === 2 ? (picks.map((id) => byId.get(id)).filter(Boolean) as CheckResult[]) : [];

  function choose(regionSlug: string, key = category) {
    setPicks([]);
    setFilter('all');
    setQuery({ region: regionSlug, category: key });
  }
  function toggle(id: string) {
    setPicks((ps) => (ps.includes(id) ? ps.filter((p) => p !== id) : ps.length < 2 ? [...ps, id] : ps));
  }

  return (
    <div className="min-h-dvh bg-[#F4F5F7]">
      <CheckHeader regions={data?.regions || []} region={data?.region || ''} onRegion={(s) => choose(s)}
        category={category} available={region ? region.leaves : null} onCategory={(k) => choose(data?.region || '', k)} />

      <main className={`mx-auto w-full max-w-[880px] px-4 pt-5 ${picks.length ? 'pb-32' : 'pb-10'}`}>
        <section aria-labelledby="hero" className="rounded-2xl border border-[#ECEEF2] bg-white p-5 sm:p-6">
          <p className="text-[13px] font-semibold text-[#2563EB]">{region ? `${region.name} · ` : ''}{cat.label}</p>
          <h1 id="hero" className="mt-1 text-[21px] font-bold leading-snug tracking-[-0.02em] text-[#191F28] sm:text-[24px]">{cat.headline}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#4E5968]">6대 AI 답변이 어떤 출처를 보고, 몇 곳이 같이 말했는지 사실만 정리했어요.</p>
          <div role="group" aria-label="판독 신호로 거르기" className="no-scrollbar -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            {FILTERS.map((f) => {
              const on = filter === f;
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => setFilter(f)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${on ? 'bg-[#191F28] text-white' : 'border border-[#E5E8EB] bg-white text-[#4E5968] hover:border-[#C9CED4]'}`}>
                  {f === 'all' ? '전체' : VERDICT_LABEL[f]}
                  {data && <span className={`ml-1 tabular-nums ${on ? 'text-white/70' : 'text-[#8B95A1]'}`}>{count(f)}</span>}
                </button>
              );
            })}
          </div>
          <HowTo />
        </section>

        {data && (sample || data.meta.notice) && (
          <p role="status" className={`mt-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed ${sample ? 'bg-[#FFFBEB] text-[#92400E]' : 'bg-white text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]'}`}>
            {sample ? `샘플 자료예요(실제 측정 아님).${data.meta.notice ? ` ${data.meta.notice}` : ''}` : data.meta.notice}
          </p>
        )}

        <div aria-live="polite" aria-busy={loading} className="mt-4">
          {loading && !data && <Skeleton />}
          {failed && (
            <div className="rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-inset ring-[#ECEEF2]">
              <p className="text-[15px] text-[#4E5968]">자료를 불러오지 못했어요.</p>
              <button type="button" onClick={() => setQuery({ ...query })} className="mt-4 h-11 rounded-xl bg-[#191F28] px-5 text-[14px] font-semibold text-white hover:bg-black">다시 불러오기</button>
            </div>
          )}
          {data && (
            <section aria-labelledby="list" className={`space-y-2.5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="list" className="text-[17px] font-bold tracking-[-0.01em] text-[#191F28]">판독 목록</h2>
                <p className="shrink-0 text-[13px] tabular-nums text-[#8B95A1]">{shown.length}곳</p>
              </div>
              {shown.length === 0 ? (
                <p className="rounded-2xl bg-white px-5 py-10 text-center text-[14px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">{EMPTY[filter]}</p>
              ) : (
                <ul className="space-y-2.5">
                  {shown.map((c) => {
                    const r = byId.get(c.id)!;
                    return (
                      <li key={c.id}>
                        <CheckCard card={c} result={r} category={category} picked={picks.includes(c.id)} canPick={picks.length < 2} onToggle={() => toggle(c.id)} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>

        <footer className="mt-10 border-t border-[#ECEEF2] pt-5 text-[12px] leading-relaxed text-[#8B95A1]">
          출처: <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[#191F28]">GenRank.com<span className="sr-only"> (새 창)</span></a>
          {data && <> · {data.week_start} 주 측정</>}
          {' · '}본 정보는 AI 답변의 출처·분포를 객관적으로 정리한 참고 자료이며 특정 업체의 사실 여부를 단정하지 않습니다.
        </footer>
      </main>

      <CompareBar names={picks.map((id) => byId.get(id)?.name || '')} onOpen={() => setComparing(true)} onClear={() => setPicks([])} />
      <CompareModal pair={pair.length === 2 ? [pair[0], pair[1]] : null} onClose={() => setComparing(false)} />
    </div>
  );
}
