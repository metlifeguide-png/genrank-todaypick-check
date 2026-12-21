'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FOOD_CATEGORIES, buildCards, excludeRecent, orderCategories, makeRoom, encodeRoom, nearest } from '@/lib/scoring';
import type { BoardInput, MealRecord, VoteOption } from '@/lib/scoring';
import { coordsFor } from '@/lib/region-coords';
import type { Region, Meta } from '@/lib/types';
import { pickDuel, applyAiFilter } from '@/lib/insights';
import type { AiFilter } from '@/lib/insights';
import { EvidenceCard } from './_components/EvidenceCard';
import { DuelCard } from './_components/DuelCard';
import { RegionPill, LocateButton, CategoryTabs, QuickFilters, PickDock } from './_components/ControlBar';
import { TopBar, Container, WeekBadge } from './_components/TopBar';
import type { WeekChip } from './_components/TopBar';
import { kindOf, TAB_LABEL } from './_components/FoodIcons';
import { loadMeals, todayKst } from './_lib/meals';

type Payload = {
  source: 'live' | 'fallback'; week_start: string; regions: Region[];
  region: string; category: string; board: BoardInput; meta: Meta;
};

const EMPTY_TEXT: Record<AiFilter, string> = {
  all: '이 조건으로 추천된 곳이 없어요. 다른 메뉴를 골라 보세요.',
  consensus: '여러 AI가 같이 고른 곳이 아직 없어요.',
  split: 'AI 의견이 갈린 곳이 없어요.',
  rising: '이번 주 순위가 오른 곳이 없어요.',
  noBlog: '블로그 편중이 아닌 곳이 없어요.',
};

/** '2026-12-14' → '12.14 주' */
function shortWeek(w: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(w);
  return m ? `${m[1]}.${m[2]} 주` : w;
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-[168px] animate-pulse rounded-2xl bg-white" />
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-[88px] animate-pulse rounded-2xl bg-white" />)}
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [data, setData] = useState<Payload | null>(null);
  const [query, setQuery] = useState({ region: '', category: 'places-dining' });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<AiFilter>('all');
  const [skipYesterday, setSkipYesterday] = useState(true);
  const [meals, setMeals] = useState<MealRecord[]>([]);
  const [picks, setPicks] = useState<VoteOption[]>([]);
  const [gpsMsg, setGpsMsg] = useState('');
  const today = todayKst();

  useEffect(() => { setMeals(loadMeals()); }, []);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setFailed(false);
    const qs = new URLSearchParams({ category: query.category, ...(query.region ? { region: query.region } : {}) });
    fetch(`/api/genrank?${qs}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((p: Payload) => { setData(p); setLoading(false); })
      .catch(() => { if (!ctl.signal.aborted) { setLoading(false); setFailed(true); } });
    return () => ctl.abort();
  }, [query]);

  const region = data?.regions.find((r) => r.slug === data.region);
  const tabs = useMemo(() => {
    const keys = FOOD_CATEGORIES.map((c) => c.key).filter((k) => !region || region.leaves.includes(k));
    return orderCategories(keys, meals, today);
  }, [region, meals, today]);

  const { kept, hidden } = useMemo(() => {
    if (!data) return { kept: [], hidden: [] };
    const cards = buildCards(data.board);
    return skipYesterday ? excludeRecent(cards, meals, today) : { kept: cards, hidden: [] };
  }, [data, skipYesterday, meals, today]);
  const duel = useMemo(() => pickDuel(kept), [kept]);
  const shown = useMemo(() => applyAiFilter(kept, filter), [kept, filter]);

  function choose(regionSlug: string, category = query.category) {
    setPicks([]);
    setQuery({ region: regionSlug, category });
  }

  function locate() {
    if (!navigator.geolocation || !data) return setGpsMsg('이 브라우저는 위치를 쓸 수 없어요.');
    setGpsMsg('위치 찾는 중…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const list = data.regions.flatMap((r) => {
          const c = coordsFor([r.name, ...r.aliases]);
          return c ? [{ ...c, r }] : [];
        });
        const best = nearest({ lat: pos.coords.latitude, lng: pos.coords.longitude }, list);
        if (!best) return setGpsMsg('가까운 상권을 못 찾았어요. 위 지역 목록에서 골라 주세요.');
        setGpsMsg(`내 위치에서 가까운 ${best.item.r.name}(약 ${best.km.toFixed(1)}km)로 바꿨어요.`);
        choose(best.item.r.slug);
      },
      () => setGpsMsg('위치 권한이 없어요. 위 지역 목록에서 골라 주세요.'),
      { timeout: 8000, maximumAge: 600000 },
    );
  }

  function togglePick(id: string, name: string, a: number) {
    setPicks((ps) => (ps.some((p) => p.i === id) ? ps.filter((p) => p.i !== id) : ps.length < 5 ? [...ps, { i: id, n: name, a }] : ps));
  }

  function makeVote(options: VoteOption[] = picks) {
    if (!data || options.length < 2) return;
    const room = makeRoom(data.region, data.category, data.week_start, today, options);
    router.push(`/vote?d=${encodeRoom(room)}`);
  }

  const sample = data?.source === 'fallback';
  const chip: WeekChip = data
    ? (sample ? { tone: 'sample', text: '샘플 자료', short: '샘플' } : { tone: 'live', text: `${data.week_start} 주 측정`, short: shortWeek(data.week_start) })
    : null;
  const category = data?.category || query.category;
  const kind = kindOf(category);
  const menu = kind === 'all' ? '식당' : TAB_LABEL[kind];
  const regionName = region?.name || '';

  return (
    <>
      <TopBar
        center={<RegionPill regions={data?.regions || []} region={data?.region || ''} onRegion={(s) => choose(s)} />}
        right={<><LocateButton onLocate={locate} />{chip && <WeekBadge chip={chip} />}</>}
        below={<CategoryTabs tabs={tabs} category={category} onCategory={(k) => choose(data?.region || '', k)} />}
      />

      <Container className={`pt-5 ${picks.length ? 'pb-28' : 'pb-10'}`}>
        <h1 className="text-[20px] font-bold leading-snug tracking-[-0.02em] text-ink">
          {regionName ? `${regionName} ` : ''}{menu}, AI 6곳이 고른 곳
        </h1>
        {gpsMsg && <p className="mt-1 text-[13px] text-body" role="status">{gpsMsg}</p>}

        {data && (sample || data.meta.notice) && (
          <p role="status" className={`mt-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed ${sample ? 'bg-warn-bg text-warn' : 'bg-white text-body ring-1 ring-inset ring-hairline'}`}>
            {sample ? `샘플 자료예요(실제 측정 아님).${data.meta.notice ? ` ${data.meta.notice}` : ''}` : data.meta.notice}
          </p>
        )}

        <div aria-live="polite" aria-busy={loading} className="mt-4 space-y-4">
          {loading && !data && <Skeleton />}
          {failed && (
            <div className="rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-inset ring-hairline">
              <p className="text-[15px] text-body">추천 자료를 불러오지 못했어요.</p>
              <button type="button" onClick={() => setQuery({ ...query })}
                className="mt-4 h-11 rounded-xl bg-ink px-5 text-[14px] font-semibold text-white hover:bg-black">
                다시 불러오기
              </button>
            </div>
          )}

          {data && duel && (
            <DuelCard safe={duel.safe} adventure={duel.adventure} region={regionName} menu={menu}
              onVote={() => makeVote([duel.safe, duel.adventure].map((c) => ({ i: c.id, n: c.name, a: c.aiCount })))} />
          )}

          {data && (
            <section aria-labelledby="list" className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              <div className="flex items-baseline justify-between gap-3 pt-2">
                <h2 id="list" className="text-[17px] font-bold tracking-[-0.01em] text-ink">추천 목록</h2>
                <p className="shrink-0 text-[13px] tabular-nums text-muted">{shown.length}곳</p>
              </div>
              <QuickFilters filter={filter} onFilter={setFilter} skipYesterday={skipYesterday} onSkip={setSkipYesterday} hiddenCount={hidden.length} />
              {shown.length === 0 ? (
                <p className="rounded-2xl bg-white px-5 py-10 text-center text-[14px] text-body ring-1 ring-inset ring-hairline">{EMPTY_TEXT[filter]}</p>
              ) : (
                <ul className="space-y-2.5">
                  {shown.map((c) => (
                    <li key={c.id}>
                      <EvidenceCard card={c} picked={picks.some((p) => p.i === c.id)} canPick={picks.length < 5}
                        onToggle={() => togglePick(c.id, c.name, c.aiCount)} week={data.week_start} region={regionName} menu={menu} kind={kind} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <footer className="mt-10 border-t border-hairline pt-5 text-[12px] leading-relaxed text-muted">
          출처: <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">GenRank.com<span className="sr-only"> (새 창)</span></a>
          {data && <> · {data.week_start} 주 측정</>}
          <span className="block">AI 답변을 모은 자료이며 GenRank.com이 특정 가게를 보증하지 않아요.</span>
        </footer>
      </Container>

      <PickDock names={picks.map((p) => p.n)} onVote={() => makeVote()} onClear={() => setPicks([])} />
    </>
  );
}
