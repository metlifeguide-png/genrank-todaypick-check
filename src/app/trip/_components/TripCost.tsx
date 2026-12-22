// 2인 예상 경비(참고): 코스 안 식사·카페의 업종별 1인 가격대 × 2 + 고른 숙소 예산 1박(호텔·펜션일 때만).
// 실제 결제 금액이 아니라 참고치라는 걸 늘 같이 적는다. 계산은 lib/trip-info.ts tripCost.
import { isNightOnly, menuGroupOf } from '@/lib/trip-planner';
import type { TripPlan } from '@/lib/trip-planner';
import { priceOf, tripCost, wonText } from '@/lib/trip-info';
import type { Won } from '@/lib/trip-info';

/** stay: 숙소 1박 예산(없으면 숙소비 빼고 셈). stayNote: 숙소비를 뺀 이유(캠핑·직접 입력 등). */
export function TripCost({ plan, stay, stayNote }: { plan: TripPlan; stay: Won | null; stayNote?: string }) {
  const c = tripCost(plan.stops.map((s) => priceOf(s.kind, menuGroupOf(s.place), isNightOnly(s.place))), stay);
  if (!c.count && !stay) return null;
  return (
    <div className="mt-3 rounded-xl border border-[#EAECEF] px-3.5 py-2.5">
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-[12.5px] font-semibold text-[#4E5968]">2인 예상 경비(참고)</span>
        <b className="text-[17px] font-bold tabular-nums tracking-[-0.02em] text-[#191F28]">약 {wonText(c.total)}</b>
      </p>
      <p className="mt-1 break-keep text-[12px] leading-relaxed tabular-nums text-[#6B7684]">
        {stay && <>숙소 1박 {wonText(stay)} · </>}식사·카페 {c.count}곳 {wonText(c.food)}
        {' — '}업종 평균으로 잡은 참고치예요. 교통비·입장료{stayNote ? `·${stayNote}` : ''}는 빠져 있어요.
      </p>
    </div>
  );
}
