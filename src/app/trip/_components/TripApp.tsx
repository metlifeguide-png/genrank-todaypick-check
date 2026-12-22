'use client';
// 주말 1박 2일 AI 여행 자동 동선표 화면 본체. 메인(/)과 옛 주소(/trip)가 이 컴포넌트 하나를 그대로 렌더한다.
// 자료는 /api/trip(GenRank 맛집·카페·캠핑 + 카카오 좌표), 동선 계산은 lib/trip-planner.ts 한 곳. 이 화면은 결과를 그리고, 바꾸기·빼기·공유만 다룬다.
// 공유: ?c=<encodeTrip> 로 들어오면 그 코스를 복원한다(빠진 곳만 새로 채움 — restoreTrip). 새 공유 링크는 메인(/?c=...) 기준,
//       예전에 보낸 /trip?c=... 링크도 같은 화면이 같은 쿼리를 읽으므로 그대로 열린다.
// 카톡방: [일정표 복사] = 요약 일정표 + 수정 링크 · 일행은 카드의 [빼기]로 고쳐 [수정본 카톡 복사]로 되돌려 보낸다.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MODES, STAY_BUDGETS, STAY_TYPES, changedFrom, decodeTrip, encodeTrip, planTrip, restoreTrip, swapIds, tripShareText, vetoStop } from '@/lib/trip-planner';
import type { AiMode, Days, Mode, StayBudget, StayType, TripPlace } from '@/lib/trip-planner';
import type { Meta, Region } from '@/lib/types';
import { copyText, shareText } from '../../_lib/clipboard';
import { TripHeader } from './TripHeader';
import { TripSummary } from './TripMapSvg';
import { TripRealMap } from './TripRealMap';
import { TripTimeline } from './TripTimeline';
import { SwapDrawer } from './SwapDrawer';
import { TripOptions } from './TripOptions';
import { PlacePicker } from './PlacePicker';
import { TripCost } from './TripCost';
import { SEG_BOX, SEG_BTN, SEG_OFF, SEG_ON } from './tripStyles';

type Payload = {
  source: 'live' | 'fallback'; kakaoLinked: boolean; week_start: string; regions: Region[]; region: string; regionName: string;
  stayType: StayType; dining: TripPlace[]; cafes: TripPlace[]; stays: TripPlace[]; spots?: TripPlace[]; meta: Meta;
};

type Copied = 'text' | 'link' | null;

/** 공유 2버튼(지도 요약 카드 아래 · 일정표 맨 아래 같은 모양): 주 = 카톡방 일정표 복사, 보조 = 링크 복사. */
function ShareButtons({ onShare, copied }: { onShare: (what: 'text' | 'link') => void; copied: Copied }) {
  return (
    <div className="flex gap-2" aria-live="polite">
      <button type="button" onClick={() => onShare('text')}
        className="h-12 min-w-0 flex-1 truncate rounded-xl bg-[#191F28] px-4 text-[14.5px] font-semibold text-white transition-colors hover:bg-black">
        {copied === 'text' ? '✓ 복사했어요 · 카톡방에 붙여넣기' : '카톡방에 일정표 복사'}
      </button>
      <button type="button" onClick={() => onShare('link')}
        className="h-12 shrink-0 rounded-xl border border-[#E5E8EB] bg-white px-4 text-[14px] font-semibold text-[#191F28] transition-colors hover:bg-[#F7F8FA]">
        {copied === 'link' ? '✓ 복사됨' : '링크 복사'}
      </button>
    </div>
  );
}

export function TripApp() {
  const [ready, setReady] = useState(false);
  const [region, setRegion] = useState('');
  const [days, setDays] = useState<Days>(2);
  const [mode, setMode] = useState<Mode>('car');
  const [ids, setIds] = useState<string[] | null>(null);
  const [fromShare, setFromShare] = useState(false);
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [swapping, setSwapping] = useState<number | null>(null);
  const [copied, setCopied] = useState<Copied>(null);
  const [stayType, setStayType] = useState<StayType>('hotel');
  const [customStay, setCustomStay] = useState('');
  const [stayBudget, setStayBudget] = useState<StayBudget>('budget');
  const [aiMode, setAiMode] = useState<AiMode>('consensus');
  const [noBlog, setNoBlog] = useState(false);
  const [must, setMust] = useState<string[]>([]);
  const [tab, setTab] = useState<'ai' | 'pick'>('ai');
  const [origIds, setOrigIds] = useState<string[] | null>(null); // 공유받은 원본 코스
  const [vetoed, setVetoed] = useState<string[]>([]); // ✕ 여긴 빼기로 뺀 곳
  const budgeted = stayType === 'hotel' || stayType === 'pension'; // 숙소 예산 3단계는 호텔·펜션만

  // 공유 링크로 들어왔으면 그 코스부터
  useEffect(() => {
    const s = decodeTrip(new URLSearchParams(window.location.search).get('c'));
    if (s) {
      setRegion(s.r); setDays(s.d); setMode(s.m); setIds(s.ids); setOrigIds(s.ids); setFromShare(true);
      if (s.s) setStayType(s.s);
      if (s.q) setCustomStay(s.q);
      if (s.b) setStayBudget(s.b);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const ctl = new AbortController();
    setLoading(true);
    setFailed(false);
    const q: Record<string, string> = {
      stayType, ...(region ? { region } : {}), ...(stayType === 'custom' && customStay ? { customStay } : {}),
      ...(budgeted ? { stayBudget } : {}),
    };
    fetch(`/api/trip?${new URLSearchParams(q)}`, { cache: 'no-store', signal: ctl.signal })
      .then((r) => r.json())
      .then((p: Payload) => { setData(p); setLoading(false); })
      .catch(() => { if (!ctl.signal.aborted) { setLoading(false); setFailed(true); } });
    return () => ctl.abort();
  }, [ready, region, retry, stayType, customStay, budgeted, stayBudget]);

  const places = useMemo(() => {
    const all = data ? [...data.dining, ...data.cafes, ...data.stays, ...(data.spots || [])] : [];
    return vetoed.length ? all.filter((p) => !vetoed.includes(p.id)) : all;
  }, [data, vetoed]);
  const opts = useMemo(() => ({ aiMode, noBlogBias: noBlog }), [aiMode, noBlog]);
  const restored = useMemo(() => (ids && places.length ? restoreTrip(places, ids, days, mode, opts) : null), [ids, places, days, mode, opts]);
  const plan = useMemo(
    () => restored?.plan || (places.length ? planTrip(places, days, mode, { ...opts, mustIncludeIds: must }) : null),
    [restored, places, days, mode, opts, must],
  );
  const missing = fromShare && restored ? restored.missing : 0;
  const changed = origIds && plan ? changedFrom(origIds, plan.stops.map((s) => s.place.id)) : 0;
  const regionSlug = region || data?.region || '';

  function reset(next: () => void) {
    next();
    setIds(null);
    setFromShare(false);
    setOrigIds(null);
    setVetoed([]);
    setSelected(null);
    setCopied(null);
  }
  function select(i: number) {
    setSelected(i);
    document.getElementById(`stop-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const closeSwap = useCallback(() => setSwapping(null), []);
  function pickSwap(id: string) {
    if (plan && swapping !== null) { setIds(swapIds(plan, swapping, id)); setSelected(swapping); setCopied(null); }
    setSwapping(null);
  }
  /** ✕ 여긴 빼기: 그 곳을 후보에서 지우고, 나머지는 그대로 둔 채 그 칸만 최적 대안으로 다시 짠다. */
  function veto(i: number) {
    if (!plan) return;
    const out = plan.stops[i].place.id;
    const next = vetoStop(places, plan, i, opts);
    setVetoed((v) => [...v, out]);
    setMust((m) => m.filter((x) => x !== out));
    setIds(next.stops.map((s) => s.place.id));
    setSelected(Math.min(i, next.stops.length - 1));
    setCopied(null);
  }
  async function share(what: 'text' | 'link') {
    if (!plan || !data) return;
    const c = encodeTrip({
      r: data.region, d: days, m: mode, ids: plan.stops.map((s) => s.place.id), s: stayType,
      q: stayType === 'custom' ? customStay : undefined, b: budgeted ? stayBudget : undefined,
    });
    const link = `${window.location.origin}/?c=${c}`; // 메인(/) 기준. 예전 /trip?c= 링크도 같은 화면이 읽는다.
    const text = what === 'text' ? tripShareText(plan, data.regionName, link) : link;
    if (await copyText(text)) { setCopied(what); window.setTimeout(() => setCopied(null), 2500); }
    else await shareText(text);
  }

  const sample = data?.source === 'fallback';
  const noStay = days === 2 && !!data && data.stays.length === 0;
  const noStayText = stayType === 'camp' ? '이 지역은 캠핑 추천 자료가 없어 숙소 칸은 비웠어요.'
    : stayType === 'custom' && !customStay ? '예약한 숙소 이름을 넣고 [찾기]를 누르면 그 숙소를 기준으로 다시 짜요.'
      : `카카오맵에서 ${STAY_TYPES[stayType].label} 숙소를 찾지 못해 숙소 칸은 비웠어요. 다른 숙소 스타일을 골라 보세요.`;
  // 제목에 적을 카카오맵 자료: 실제 코스에 든 카카오 숙소(캠핑은 GenRank)·관광지만
  const kakaoParts = plan ? [
    ...(plan.stops.some((s) => s.kind === 'stay' && s.place.ais.length === 0) ? ['숙소'] : []),
    ...(plan.stops.some((s) => s.kind === 'spot') ? ['명소'] : []),
  ].join('·') : '';
  // 2인 예상 경비: 코스에 숙소가 들어 있고 호텔·펜션이면 고른 예산 1박을 더한다(캠핑·직접 입력은 요금을 몰라 뺀다).
  const hasStayStop = !!plan?.stops.some((s) => s.kind === 'stay');
  const stayWon = hasStayStop && budgeted ? STAY_BUDGETS[stayBudget] : null;
  const stayNote = hasStayStop && !budgeted ? '숙소비' : undefined;
  const otherNames = useMemo(() => places.map((p) => p.name), [places]);
  const nearIdx = plan ? plan.stops.findIndex((s) => s.nearStay) : -1;
  const nearDinner = plan && nearIdx >= 0 ? { place: plan.stops[nearIdx].place, km: plan.stops[nearIdx + 1]?.leg?.km } : null; // 저녁 → 숙소 구간

  return (
    // overflow-x-clip: hidden 은 이 칸을 스크롤 상자로 만들어 상단·왼쪽 패널의 sticky 가 풀린다(clip 은 잘라내기만 함).
    <div className="min-h-dvh overflow-x-clip bg-[#F7F8FA]">
      <TripHeader regions={data?.regions || []} region={regionSlug}
        onRegion={(s) => reset(() => { setRegion(s); setMust([]); })} days={days} onDays={(d) => reset(() => setDays(d))} mode={mode} onMode={(m) => reset(() => setMode(m))} />

      <main className="mx-auto w-full max-w-[1120px] px-4 pb-12 pt-5">
        {data && (sample || data.meta.notice) && (
          <p role="status" className={`mb-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed ${sample ? 'bg-[#FFFBEB] text-[#92400E]' : 'bg-white text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]'}`}>
            {sample ? `샘플 자료예요(실제 측정 아님).${data.meta.notice ? ` ${data.meta.notice}` : ''}` : data.meta.notice}
          </p>
        )}
        {origIds && (
          <p role="status" className="mb-3 rounded-xl bg-[#EFF6FF] px-4 py-3 text-[13.5px] font-semibold leading-relaxed text-[#1D4ED8]">
            일행이 보낸 코스예요 — 마음에 안 드는 곳의 [빼기]를 누르면 동선이 바로 다시 짜여요.
          </p>
        )}
        {missing > 0 && <p role="status" className="mb-3 rounded-xl bg-white px-4 py-3 text-[13px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">공유받은 코스 중 {missing}곳이 이번 주 추천에서 빠져서, 나머지는 그대로 두고 그 칸만 새로 채웠어요.</p>}
        {origIds && changed > 0 && (
          <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#191F28] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]">
            <span>원본 대비 {changed}곳 교체됨</span>
            <button type="button" onClick={() => share('text')} className="h-9 rounded-lg bg-white px-3 text-[13px] font-semibold text-[#191F28] transition-colors hover:bg-[#F2F4F6]">
              {copied === 'text' ? '✓ 복사했어요' : '수정본 카톡 복사'}
            </button>
          </div>
        )}

        {/* 코스 조건 카드: 코스 방식 탭 + 숙소·AI 성향(또는 직접 고르기)을 흰 카드 한 장에 */}
        <div className="mb-4 rounded-2xl border border-[#EAECEF] bg-white p-4 sm:p-5">
          <div role="tablist" aria-label="코스 짜는 방법" className={`grid grid-cols-2 ${SEG_BOX}`}>
            {([['ai', 'AI 성향별 코스'], ['pick', '직접 골라 짜기']] as const).map(([t, label]) => (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="trip-tabpanel" onClick={() => setTab(t)}
                className={`${SEG_BTN} ${tab === t ? SEG_ON : SEG_OFF}`}>
                {label}{t === 'pick' && must.length > 0 && <span className="tabular-nums text-[#2563EB]">({must.length})</span>}
              </button>
            ))}
          </div>
          <div id="trip-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            <TripOptions days={days} stayType={stayType} onStayType={(s) => reset(() => setStayType(s))}
              stayBudget={stayBudget} onStayBudget={(b) => reset(() => setStayBudget(b))}
              customStay={customStay} onCustomStay={(q) => reset(() => setCustomStay(q))}
              aiMode={aiMode} onAiMode={(m) => reset(() => setAiMode(m))} noBlog={noBlog} onNoBlog={(on) => reset(() => setNoBlog(on))} showMode={tab === 'ai'} />
            {tab === 'pick' && data && !loading && (
              <PlacePicker days={days} dining={data.dining} cafes={data.cafes} stays={data.stays} spots={data.spots || []} must={must}
                onChange={(next) => reset(() => setMust(next))} />
            )}
          </div>
        </div>

        {loading && <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]" aria-hidden="true">{[0, 1].map((i) => <div key={i} className="h-[360px] animate-pulse rounded-2xl bg-white" />)}</div>}
        {failed && (
          <div className="rounded-2xl bg-white px-5 py-10 text-center ring-1 ring-inset ring-[#ECEEF2]">
            <p className="text-[15px] text-[#4E5968]">자료를 불러오지 못했어요.</p>
            <button type="button" onClick={() => setRetry((n) => n + 1)} className="mt-4 h-11 rounded-xl bg-[#191F28] px-5 text-[14px] font-semibold text-white hover:bg-black">다시 불러오기</button>
          </div>
        )}
        {data && !loading && !plan && <p className="rounded-2xl bg-white px-5 py-10 text-center text-[14px] text-[#4E5968] ring-1 ring-inset ring-[#ECEEF2]">이 지역은 아직 추천된 맛집·카페가 없어요. 다른 여행지를 골라 주세요.</p>}

        {data && !loading && plan && (
          <div className="grid items-start gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
            {/* PC: 오른쪽 일정을 내려도 지도·요약이 따라온다(고정 헤더 h-14 아래 72px). 화면보다 길면 패널 안에서만 스크롤(아래가 잘리지 않게). */}
            <section aria-labelledby="hero" className="min-w-0 rounded-2xl border border-[#EAECEF] bg-white p-5 lg:sticky lg:top-[72px] lg:max-h-[calc(100dvh-88px)] lg:self-start lg:overflow-y-auto lg:overscroll-contain">
              <p className="text-[13px] font-semibold text-[#2563EB]">{data.regionName} · {days === 1 ? '당일치기' : '1박 2일'} · {MODES[mode].label}</p>
              <h1 id="hero" className="mt-1 break-keep text-[21px] font-bold leading-snug tracking-[-0.02em] text-[#191F28]">
                6대 AI 추천 맛집·카페{kakaoParts && ` + 카카오맵 ${kakaoParts}`}를 무왕복 동선으로 이은 {data.regionName} {days === 1 ? '당일' : '주말'} 코스
              </h1>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#4E5968]">
                {days === 2 && data.stays.length
                  ? '숙소를 먼저 정하고 1일차 저녁은 숙소에서 가장 가까운 맛집으로, 같은 동네는 한 날에 묶어 되돌아가지 않는 가장 짧은 순서로 이었어요.'
                  : '맛집·카페 추천이 가장 많이 모인 곳을 거점으로, 이동이 가장 짧은 순서로 이었어요.'}
                {must.length > 0 && ' 직접 고른 곳은 꼭 넣었어요.'}
              </p>
              {nearDinner && (
                <p className="mt-2 rounded-xl bg-[#ECFDF5] px-3 py-2 text-[13px] font-semibold leading-relaxed text-[#047857]">
                  1일차 저녁({nearDinner.place.name})은 숙소에서 약 {nearDinner.km ?? ''}km —차는 숙소에 두고 걸어가거나 택시로 편하게 다녀오세요.
                </p>
              )}
              <div className="mt-4"><TripSummary plan={plan} /></div>
              <TripCost plan={plan} stay={stayWon} stayNote={stayNote} />
              <TripRealMap plan={plan} selected={selected} onSelect={select} />
              <ul className="mt-3 space-y-1 text-[12.5px] leading-relaxed text-[#8B95A1]">
                {plan.skippedFinale && <li>2일차 마무리 카페는 마지막 장소 가까이에 AI 추천 카페가 없어 뺐어요. 1일차 쪽으로 되돌아가지 않고 마지막 장소에서 바로 출발하면 돼요.</li>}
                {!data.kakaoLinked && <li>카카오 위치 연결 전이라 핀은 지역 중심 근처 대략 위치예요. 길찾기는 장소 이름으로 검색해요.</li>}
                {plan.outOfRange > 0 && <li>{plan.outOfRange}곳은 {MODES[mode].label} 반경({MODES[mode].radiusKm}km) 밖이라 이동이 조금 길어요.</li>}
                {noStay && <li>{noStayText}</li>}
              </ul>
              <div className="mt-4"><ShareButtons onShare={share} copied={copied} /></div>
            </section>

            <div className="min-w-0">
              <TripTimeline plan={plan} regionName={data.regionName} otherNames={otherNames} selected={selected} onSelect={select} onSwap={setSwapping} onVeto={veto} />
              <div className="mt-6"><ShareButtons onShare={share} copied={copied} /></div>
            </div>
          </div>
        )}

        <footer className="mt-10 border-t border-[#ECEEF2] pt-5 text-[12px] leading-relaxed text-[#8B95A1]">
          출처: <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[#191F28]">GenRank.com<span className="sr-only"> (새 창)</span></a>
          {data?.week_start && <> · {data.week_start} 주 측정</>}
          {' · '}위치·주소: Kakao Local API{data && !data.kakaoLinked && ' (연결 전)'}
          {' · '}이동 시간은 직선거리에 길 보정을 더한 예상치예요. 영업시간·예약은 방문 전에 확인해 주세요.
        </footer>
      </main>

      <SwapDrawer stop={plan && swapping !== null ? plan.stops[swapping] || null : null} index={swapping ?? 0} onPick={pickSwap} onClose={closeSwap} />
    </div>
  );
}
