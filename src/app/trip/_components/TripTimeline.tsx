'use client';
'use client';
// 1일차 / 2일차 타임라인: 스톱 카드 3단([헤더] 번호 · 시간대 · 이름 · 세부 업종(카카오 한식 · 칼국수)/주소 → [본문] 추천 이유 · AI 원문 토글 ·
// 메뉴/가격 · AI 추천 요약 1줄 → [액션] 카카오맵(영업시간·주차 1클릭) · 네이버지도 | 바꾸기 · 빼기(일행 거부권)) + 스톱 사이 이동 줄.
// 영업시간·주차는 지어내지 않고 카카오맵 원본으로 보낸다. 색은 날짜 색(번호 배지)만 쓰고 나머지는 뉴트럴(tripStyles.ts).
// AI 집중 · 웨이팅 예보: AI 추천이 몰린 곳(isAiHot) — 실제 대기 측정이 아닌 '예보(가설)'로만 표시.
// 대표 메뉴·브레이크타임 칩·1인 가격대(참고)는 StopExtras. otherNames = 다른 후보 이름(남의 가게 메뉴를 칩으로 붙이지 않게).
import { useState } from 'react';
import { MODES, kakaoPlaceUrl, kakaoRouteUrl, naverSearchUrl, waitForecast } from '@/lib/trip-planner';
import type { Stop, TripPlan } from '@/lib/trip-planner';
import { DAY_COLOR } from './TripMapSvg';
import { ModeIcon } from './TripIcons';
import { StopExtras } from './StopExtras';
import { ACT_BTN, ACT_DANGER, TAG } from './tripStyles';

const EXT = { target: '_blank', rel: 'noopener noreferrer' } as const;

function Connector({ stop, mode, from }: { stop: Stop; mode: TripPlan['mode']; from?: string }) {
  if (!stop.leg) return null;
  return (
    // 점선이 카드 번호 배지(28px) 가운데에 오도록: 카드 테두리 1 + 안쪽 여백(16 / sm 20) + 배지 반지름 14 - 선 반 두께 1
    <div className="flex items-center gap-2 py-1.5 pl-[30px] sm:pl-[34px]">
      <span aria-hidden="true" className="h-7 border-l-2 border-dashed" style={{ borderColor: `${DAY_COLOR[stop.day]}66` }} />
      <p className="min-w-0 text-[12.5px] text-[#4E5968]">
        {from && <span className="text-[#6B7684]">{from} · </span>}
        <ModeIcon mode={mode} className="mr-1 inline-block h-3.5 w-3.5 -translate-y-px align-middle" />{MODES[mode].label} 약 <b className="tabular-nums text-[#191F28]">{stop.leg.min}분</b>
        <span className="tabular-nums text-[#6B7684]"> ({stop.leg.km}km)</span>
        {' · '}<a {...EXT} href={kakaoRouteUrl(stop.place)} className="font-semibold text-[#333D4B] underline underline-offset-2 hover:text-[#191F28]">길찾기<span className="sr-only"> (카카오맵 새 창)</span></a>
      </p>
    </div>
  );
}

/** 스톱 카드 3단: [헤더] 번호·시간·이름·업종/주소 → [본문] 추천 이유·AI 원문·메뉴/가격·AI 요약 → [액션] 지도 확인 | 코스 조정. */
function StopCard({ stop, index, on, regionName, otherNames, onSelect, onSwap, onVeto }: {
  stop: Stop; index: number; on: boolean; regionName: string; otherNames: string[]; onSelect: () => void; onSwap: () => void; onVeto?: () => void;
}) {
  const p = stop.place;
  const color = DAY_COLOR[stop.day];
  const wait = waitForecast(stop);
  const [openWhy, setOpenWhy] = useState(false);
  const cat = p.categoryLabel || p.subCategory;
  const stop1 = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <article id={`stop-${index}`} onClick={onSelect}
      className={`scroll-mt-20 rounded-2xl border bg-white p-4 transition-shadow sm:p-5 ${on ? 'shadow-[0_4px_16px_rgba(0,0,0,0.06)]' : 'border-[#EAECEF]'}`}
      style={on ? { borderColor: color } : undefined}>
      {/* 1단 헤더 */}
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold tabular-nums text-white" style={{ background: color }}>{index + 1}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] font-semibold text-[#4E5968]">
            <span className="tabular-nums">{stop.time}</span> {stop.label}
            {stop.nearStay && <span className={TAG}>숙소 근처 · 도보/택시 이동 편함</span>}
            {wait && (
              <span title="AI 추천이 몰린 곳이라 붐빌 수 있다는 예보예요(실제 대기 시간 측정 아님)" className={TAG}>
                AI 집중 · 웨이팅 예보{wait === 'openrun' && ' · 오픈런 추천'}
              </span>
            )}
          </p>
          <h3 className="mt-1 break-words text-[17px] font-bold leading-snug tracking-tight text-[#191F28]">{p.name}</h3>
          <p className="mt-0.5 break-words text-[13px] text-[#6B7684]">
            {cat && <>{cat} · </>}
            {p.address || (p.coord === 'approx' ? '주소는 카카오맵에서 확인해 주세요' : '주소 정보 없음')}
            {p.phone && <> · <span className="tabular-nums">{p.phone}</span></>}
          </p>
        </div>
      </div>

      {/* 2단 본문 */}
      <div className="mt-3 space-y-2.5">
        <p className="break-words text-[14px] leading-relaxed text-[#4E5968]">
          {p.reason}
          {!!p.aiReasons?.length && (
            <>
              {' '}
              <button type="button" aria-expanded={openWhy} aria-controls={`why-${index}`} onClick={(e) => { stop1(e); setOpenWhy((v) => !v); }}
                className="whitespace-nowrap text-[13px] font-semibold text-[#333D4B] underline underline-offset-2 hover:text-[#191F28]">
                AI 원문 {openWhy ? '접기' : '보기'}(<span className="tabular-nums">{p.aiReasons.length}</span>)
              </button>
            </>
          )}
        </p>
        {openWhy && !!p.aiReasons?.length && (
          <ul id={`why-${index}`} className="space-y-1.5" onClick={stop1}>
            {p.aiReasons.map((r) => (
              <li key={r.ai} className="break-words border-l-2 border-[#EAECEF] pl-3 text-[13px] leading-relaxed text-[#4E5968]">
                <b className="font-semibold text-[#191F28]">{r.ai}</b> · {r.text}
              </li>
            ))}
          </ul>
        )}
        <StopExtras p={p} otherNames={otherNames} regionName={regionName} />
        <p className="text-[12.5px] leading-relaxed text-[#6B7684]">
          {p.ais.length === 0 && (p.kind === 'stay' || p.kind === 'spot')
            ? `카카오맵 검색 ${p.kind === 'stay' ? '숙소' : '관광명소'} · AI 추천 집계 대상 아님`
            : <>
              <span className="sr-only">추천한 AI {p.ais.length}곳: </span>
              <span className="font-medium text-[#4E5968]">{p.ais.length ? p.ais.join(' · ') : 'AI 0곳 추천'}</span>
              {p.mentions4w > 0 && <> · 4주 <span className="tabular-nums">{p.mentions4w}</span>회</>}
              {p.sourceKinds > 0 && <> · 출처 <span className="tabular-nums">{p.sourceKinds}</span>종</>}
            </>}
        </p>
      </div>

      {/* 3단 액션: 왼쪽 지도 확인 · 오른쪽 코스 조정 (390px = 2×2 균등 칸) */}
      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#F2F4F6] pt-3 sm:flex sm:items-center">
        <a {...EXT} href={kakaoPlaceUrl(p)} onClick={stop1} title="카카오맵 장소 화면에서 최신 영업시간·주차장 여부를 확인해요" className={ACT_BTN}>
          카카오맵<span className="sr-only"> — 영업시간·주차 확인 (새 창)</span>
        </a>
        <a {...EXT} href={naverSearchUrl(p, regionName)} onClick={stop1} className={ACT_BTN}>
          네이버지도<span className="sr-only"> (새 창)</span>
        </a>
        <button type="button" onClick={(e) => { stop1(e); onSwap(); }} disabled={!stop.alternatives.length}
          className={`${ACT_BTN} sm:ml-auto disabled:cursor-not-allowed disabled:opacity-40`}>
          바꾸기
        </button>
        {onVeto && (
          <button type="button" onClick={(e) => { stop1(e); onVeto(); }} className={ACT_DANGER}>
            빼기<span className="sr-only"> — {p.name} 빼고 동선 다시 짜기</span>
          </button>
        )}
      </div>
    </article>
  );
}

export function TripTimeline({ plan, regionName, otherNames = [], selected, onSelect, onSwap, onVeto }: {
  plan: TripPlan; regionName: string; otherNames?: string[]; selected: number | null; onSelect: (i: number) => void; onSwap: (i: number) => void; onVeto?: (i: number) => void;
}) {
  const days = plan.days === 2 ? [1, 2] : [1];
  return (
    <div className="space-y-6">
      {days.map((d) => {
        const mine = plan.stops.map((s, i) => ({ s, i })).filter((x) => x.s.day === d);
        if (!mine.length) return null;
        return (
          <section key={d} aria-labelledby={`day-${d}`}>
            <h2 id={`day-${d}`} className="mb-2 flex items-baseline gap-2 text-[17px] font-bold tracking-[-0.01em] text-[#191F28]">
              <span style={{ color: DAY_COLOR[d as 1 | 2] }}>{d}일차</span>
              <span className="text-[13px] font-medium text-[#8B95A1]">{mine.length}곳</span>
            </h2>
            <ol>
              {mine.map(({ s, i }, k) => (
                <li key={`${s.place.id}-${i}`}>
                  {(k > 0 || d === 2) && <Connector stop={s} mode={plan.mode} from={k === 0 ? `${plan.stops[i - 1]?.label}에서 출발` : undefined} />}
                  <StopCard stop={s} index={i} on={selected === i} regionName={regionName} otherNames={otherNames} onSelect={() => onSelect(i)} onSwap={() => onSwap(i)} onVeto={onVeto ? () => onVeto(i) : undefined} />
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
