'use client';
// 메인(/) = 거품체크: 전국 10개 진료과 병원의 AI 추천을 '출처 분포 · AI 교차 · 추천 문구 낱말' 3가지 사실로 보여 준다.
// 판독 규칙은 lib/bubble-check.ts 한 곳. 이 화면은 결과를 그리기만 한다. (/check 는 여기로 넘긴다. 오늘픽은 /lunch)
// '전체'는 2섹션: ① 질환·진료 중심 · 교차 검증 우선 ② 미용·시술·프랜차이즈 성격 또는 단독 AI 언급(처음 10곳 + 더 보기)
// + 피부과·치과는 맨 아래 '전국 6대 AI 추천' 질환 진료 상위 5곳.
import { useEffect, useMemo, useState } from 'react';
import { buildCards } from '@/lib/scoring';
import type { BoardInput, Card } from '@/lib/scoring';
import { CHECK_CATEGORIES, DEFAULT_CHECK, VERDICT_LABEL, careOnly, checkBoard, splitSections, toneLabels } from '@/lib/bubble-check';
import type { CheckResult, NationalCare, Verdict } from '@/lib/bubble-check';
import type { Region, Meta } from '@/lib/types';
import { Chevron } from './_components/Icons';
import { locateNearest } from './_lib/locate';
import { CheckHeader } from './check/_components/CheckHeader';
import { CheckCard } from './check/_components/CheckCard';
import { CompareBar, CompareModal } from './check/_components/CompareModal';
import { NationalCareCard } from './check/_components/NationalCareCard';

type Payload = {
  source: 'live' | 'fallback'; week_start: string; regions: Region[]; region: string; category: string;
  board: BoardInput; meta: Meta; franchiseNames?: string[]; nationalCare?: NationalCare | null;
};
type Filter = 'all' | Verdict;

const FILTERS: Filter[] = ['all', 'balanced', 'concentrated', 'single'];
const REST_FIRST = 10; // 2섹션은 처음 10곳만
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

/** 히어로 안 3칸 범례: 카드의 X-ray 바 ①②③ 과 같은 순서·같은 색. */
const STEPS = [
  { n: '①', title: 'AI 교차 일치', desc: '6대 AI 중 2곳 이상 겹침' },
  { n: '②', title: '출처 채널 분산', desc: '서로 다른 출처 3종 이상' },
  { n: '③', title: '추천 문구 키워드', desc: null },
];
function Legend({ category }: { category: string }) {
  const lb = toneLabels(category);
  return (
    <ol className="mt-4 grid grid-cols-3 gap-1.5" aria-label="3단계 검증 기준">
      {STEPS.map((s) => (
        <li key={s.n} className="min-w-0 rounded-xl bg-[#F4F5F7] px-2.5 py-2.5 sm:px-3">
          <p className="text-[12.5px] font-bold leading-snug text-[#191F28]"><span className="text-[#2563EB]">{s.n}</span> {s.title}</p>
          <p className="mt-1 text-[11.5px] leading-snug text-[#4E5968]">
            {s.desc ?? (<><mark className="rounded bg-[#D1FAE5] px-0.5 text-[#065F46]">{lb.care}</mark> vs <mark className="rounded bg-[#FEF3C7] px-0.5 text-[#92400E]">{lb.event}</mark></>)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function HowTo({ category }: { category: string }) {
  const [open, setOpen] = useState(false);
  const lb = toneLabels(category);
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="howto"
        className="inline-flex h-9 items-center gap-1 rounded-full text-[13px] font-semibold text-[#2563EB] hover:underline">
        어떻게 분석했나요?<Chevron className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="howto" className="mt-1 space-y-1.5 rounded-xl bg-[#F4F5F7] px-4 py-3 text-[13px] leading-relaxed text-[#4E5968]">
          <li>① <b className="text-[#191F28]">AI 교차</b>: 6대 AI 가운데 몇 곳이 같은 곳을 말했는지, 네이버 AI 밖(ChatGPT·Claude·Gemini·구글)도 함께 말했는지 봐요.</li>
          <li>② <b className="text-[#191F28]">출처 분포</b>: AI 답변에 붙은 출처를 세어, 블로그가 대부분인지·서로 다른 출처 3종 이상에 나뉘는지 봐요.</li>
          <li>③ <b className="text-[#191F28]">추천 문구 낱말</b>: 답변에 {lb.care} 낱말과 {lb.event} 낱말이 각각 몇 번 나오는지 진료과별 사전으로 세요.</li>
          <li>④ <b className="text-[#191F28]">명칭 확인</b>: 진료과 이름 없이 '의원·클리닉'으로 끝나는 이름, GenRank 전국 질문의 프랜차이즈·네트워크 브랜드와 겹치는 이름을 표시해요.</li>
          <li className="text-[#8B95A1]">모두 AI 답변과 이름의 분포 사실이며, 업체의 품질이나 사실 여부를 판단하지 않아요.</li>
        </ul>
      )}
    </div>
  );
}

function SectionHead({ id, title, count, note }: { id: string; title: string; count: number; note?: string }) {
  return (
    <div className="pt-2">
      <h2 id={id} className="text-[17px] font-bold tracking-[-0.01em] text-[#191F28]">
        {title} <span className="tabular-nums text-[#2563EB]">({count}곳)</span>
      </h2>
      {note && <p className="mt-0.5 text-[13px] text-[#8B95A1]">{note}</p>}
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
  const [gpsMsg, setGpsMsg] = useState('');
  const [showRest, setShowRest] = useState(false);
  const [careOn, setCareOn] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setFailed(false);
    setShowRest(false);
    const qs = new URLSearchParams({ category: query.category, ...(query.region ? { region: query.region } : {}) });
    fetch(`/api/check?${qs}`, { cache: 'no-store', signal: ctl.signal })
      .then((r) => r.json())
      .then((p: Payload) => { setData(p); setLoading(false); })
      .catch(() => { if (!ctl.signal.aborted) { setLoading(false); setFailed(true); } });
    return () => ctl.abort();
  }, [query]);

  const cards = useMemo(() => (data ? buildCards(data.board) : []), [data]);
  const all = useMemo(() => (data ? checkBoard(cards, data.board.responses, data.category, data.franchiseNames || []) : []), [data, cards]);
  const results = useMemo(() => (careOn ? careOnly(all) : all), [all, careOn]);
  const byId = useMemo(() => new Map(results.map((r) => [r.id, r])), [results]);
  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const shown = useMemo(() => results.filter((r) => filter === 'all' || r.verdict === filter), [results, filter]);
  const groups = useMemo(() => splitSections(results), [results]);
  const count = (f: Filter) => (f === 'all' ? results.length : results.filter((r) => r.verdict === f).length);

  const category = data?.category || query.category;
  const cat = CHECK_CATEGORIES.find((c) => c.key === category) || CHECK_CATEGORIES[0];
  const lb = toneLabels(category);
  const regionSlug = query.region || data?.region || '';
  const region = data?.regions.find((r) => r.slug === data.region);
  const sample = data?.source === 'fallback';
  const national = data && !loading ? data.nationalCare || null : null;
  const pair = comparing && picks.length === 2 ? (picks.map((id) => byId.get(id)).filter(Boolean) as CheckResult[]) : [];
  const restVisible = showRest ? groups.check : groups.check.slice(0, REST_FIRST);
  const restMore = groups.check.length - restVisible.length;

  function choose(slug: string, key = category) {
    setPicks([]);
    setFilter('all');
    if (key !== category) setCareOn(false);
    setQuery({ region: slug, category: key });
  }
  function toggle(id: string) {
    setPicks((ps) => (ps.includes(id) ? ps.filter((p) => p !== id) : ps.length < 2 ? [...ps, id] : ps));
  }
  function locate() {
    setFilter('all');
    setGpsMsg('위치 찾는 중…');
    setLoading(true);
    locateNearest(data?.regions || [], (r) => {
      setGpsMsg(r.message);
      if (r.ok) choose(r.region.slug);
      else setLoading(false);
    });
  }

  function list(items: CheckResult[]) {
    return (
      <ul className="space-y-2.5">
        {items.map((r) => {
          const c = cardById.get(r.id) as Card;
          return (
            <li key={r.id}>
              <CheckCard card={c} result={r} category={category} picked={picks.includes(r.id)} canPick={picks.length < 2} onToggle={() => toggle(r.id)} />
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F4F5F7]">
      <CheckHeader regions={data?.regions || []} region={regionSlug} onRegion={(s) => choose(s)} onLocate={locate}
        category={category} available={region ? region.leaves : null} onCategory={(k) => choose(regionSlug, k)} />

      <main className={`mx-auto w-full max-w-[880px] px-4 pt-5 ${picks.length ? 'pb-32' : 'pb-10'}`}>
        <section aria-labelledby="hero" className="rounded-2xl border border-[#ECEEF2] bg-white p-5 sm:p-6">
          <p className="text-[13px] font-semibold text-[#2563EB]">{region ? `${region.name} · ` : ''}{cat.label}</p>
          <h1 id="hero" className="mt-1 text-[21px] font-bold leading-snug tracking-[-0.02em] text-[#191F28] sm:text-[24px]">{cat.headline}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#4E5968]">6대 AI 답변을 아래 3단계 기준으로 나눠, 카드마다 바로 보이게 정리했어요.</p>
          {gpsMsg && <p className="mt-1 text-[13px] text-[#4E5968]" role="status">{gpsMsg}</p>}
          <Legend category={category} />
          <div role="group" aria-label="판독 신호로 거르기" className="no-scrollbar -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
            <button type="button" aria-pressed={careOn} onClick={() => { setCareOn((v) => !v); setPicks([]); }}
              className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${careOn ? 'bg-[#047857] text-white' : 'border border-[#059669]/40 bg-[#ECFDF5] text-[#047857] hover:border-[#059669]'}`}>
              {careOn ? '✓ ' : ''}{lb.care} 중심만
              {data && <span className={`ml-1 tabular-nums ${careOn ? 'text-white/70' : 'text-[#059669]'}`}>{careOnly(all).length}</span>}
            </button>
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
          <HowTo category={category} />
        </section>

        {data && (sample || data.meta.notice) && (
          <p role="status" className={`mt-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed ${sample ? 'bg-[#FFFBEB] text-[#92400E]' : 'bg-white text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]'}`}>
            {sample ? `샘플 자료예요(실제 측정 아님).${data.meta.notice ? ` ${data.meta.notice}` : ''}` : data.meta.notice}
          </p>
        )}

        <div aria-live="polite" aria-busy={loading} className="mt-4">
          {loading && <Skeleton />}
          {failed && (
            <div className="rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-inset ring-[#ECEEF2]">
              <p className="text-[15px] text-[#4E5968]">자료를 불러오지 못했어요.</p>
              <button type="button" onClick={() => setQuery({ ...query })} className="mt-4 h-11 rounded-xl bg-[#191F28] px-5 text-[14px] font-semibold text-white hover:bg-black">다시 불러오기</button>
            </div>
          )}

          {data && !loading && results.length === 0 && (
            <p className="rounded-2xl bg-white px-5 py-10 text-center text-[14px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">{careOn && all.length ? `${lb.care} 언급이 중심인 곳이 아직 없어요.` : EMPTY.all}</p>
          )}

          {data && !loading && results.length > 0 && filter === 'all' && (
            <div className="space-y-6">
              <section aria-labelledby="sec-care" className="space-y-2.5">
                <SectionHead id="sec-care" title="질환·진료 중심 · 교차 검증 우선" count={groups.care.length}
                  note={`AI 2곳 이상 교차 일치 또는 ${lb.care} 낱말이 우세한 곳이에요. 교차 일치한 곳을 먼저 보여 줘요.`} />
                {groups.care.length
                  ? list(groups.care)
                  : <p className="rounded-2xl bg-white px-5 py-8 text-center text-[14px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">이 지역은 아직 이 조건에 맞는 곳이 없어요.</p>}
              </section>
              {groups.check.length > 0 && (
                <section aria-labelledby="sec-check" className="space-y-2.5">
                  <SectionHead id="sec-check" title="미용·시술·프랜차이즈 성격 또는 단독 AI 언급 — 방문 전 확인" count={groups.check.length}
                    note="프랜차이즈·일반의원 명칭, 미용·이벤트 낱말 우세, 또는 AI 1곳만 말한 곳이에요." />
                  {list(restVisible)}
                  {restMore > 0 && (
                    <button type="button" onClick={() => setShowRest(true)}
                      className="h-12 w-full rounded-2xl border border-[#E5E8EB] bg-white text-[14px] font-semibold text-[#4E5968] transition-colors hover:border-[#C9CED4] hover:text-[#191F28]">
                      나머지 <span className="tabular-nums">{restMore}</span>곳 더 보기
                    </button>
                  )}
                </section>
              )}
            </div>
          )}

          {data && !loading && results.length > 0 && filter !== 'all' && (
            <section aria-labelledby="list" className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="list" className="text-[17px] font-bold tracking-[-0.01em] text-[#191F28]">{VERDICT_LABEL[filter]}</h2>
                <p className="shrink-0 text-[13px] tabular-nums text-[#8B95A1]">{shown.length}곳</p>
              </div>
              {shown.length === 0
                ? <p className="rounded-2xl bg-white px-5 py-10 text-center text-[14px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">{EMPTY[filter]}</p>
                : list(shown)}
            </section>
          )}

          {national && <NationalCareCard care={national} category={category} />}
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
