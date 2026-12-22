'use client';
// [직접 골라 짜기] 탭: 맛집·관광지·카페(+ 숙소) 선택 카드에서 1~5곳(+ 숙소 1곳)을 고르면 그곳을 반드시 넣어 최단 무왕복 동선으로 다시 짠다.
// 카드 = 가게명 + 세부 업종 칩(카카오: 장칼국수·순두부·커피전문점) + AI 추천 수 + 핵심 한 줄 이유 → 따로 검색하지 않고 바로 고른다.
// 칸 수보다 많이 고를 수 없게 막는다(칸 수 = slotsFor, 관광지 후보가 있으면 관광지 칸 포함).
import { slotsFor, spotTypeOf } from '@/lib/trip-planner';
import type { Days, Kind, TripPlace } from '@/lib/trip-planner';

const MAX_PICK = 5;

function PickCard({ p, on, off, onToggle }: { p: TripPlace; on: boolean; off: boolean; onToggle: () => void }) {
  const spot = spotTypeOf(p);
  const chip = p.subCategory || (spot === 'beach' ? '바다·해변' : spot ? '시장·문화 명소' : '');
  return (
    <li>
      <button type="button" aria-pressed={on} disabled={off} onClick={onToggle}
        className={`flex h-full w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[#E5E8EB] bg-white hover:border-[#C9CED4]'}`}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-[11px] font-bold ${on ? 'bg-[#2563EB] text-white' : 'border border-[#D1D6DB] text-transparent'}`}>✓</span>
          <span className="min-w-0 truncate text-[14px] font-bold text-[#191F28]">{p.name}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {chip && <span className="rounded-md bg-[#F2F4F6] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#4E5968]">{chip}</span>}
          {p.ais.length > 0 && <span className="rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#1D4ED8]">AI {p.ais.length}곳 추천</span>}
        </span>
        {p.reason && <span className="line-clamp-2 break-words text-[12.5px] leading-snug text-[#4E5968]">{p.reason}</span>}
      </button>
    </li>
  );
}

function Group({ title, list, must, full, onToggle }: {
  title: string; list: TripPlace[]; must: string[]; full: (p: TripPlace) => boolean; onToggle: (p: TripPlace) => void;
}) {
  if (!list.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-semibold text-[#4E5968]">{title}</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {list.map((p) => {
          const on = must.includes(p.id);
          return <PickCard key={p.id} p={p} on={on} off={!on && full(p)} onToggle={() => onToggle(p)} />;
        })}
      </ul>
    </div>
  );
}

export function PlacePicker({ days, dining, cafes, stays, spots = [], must, onChange }: {
  days: Days; dining: TripPlace[]; cafes: TripPlace[]; stays: TripPlace[]; spots?: TripPlace[]; must: string[]; onChange: (ids: string[]) => void;
}) {
  const all = [...dining, ...cafes, ...stays, ...spots];
  const picked = must.map((id) => all.find((p) => p.id === id)).filter((p): p is TripPlace => !!p);
  const cap = (k: Kind) => slotsFor(days, true, spots.length > 0).filter((s) => s.kind === k).length;
  const count = (k: Kind) => picked.filter((p) => p.kind === k).length;
  const foodPicked = picked.filter((p) => p.kind !== 'stay').length;
  const full = (p: TripPlace) => p.kind !== 'stay' && (foodPicked >= MAX_PICK || count(p.kind) >= cap(p.kind));
  function toggle(p: TripPlace) {
    if (must.includes(p.id)) return onChange(must.filter((id) => id !== p.id));
    // 숙소는 한 곳만: 새로 고르면 앞 숙소를 바꾼다
    const rest = p.kind === 'stay' ? must.filter((id) => !stays.some((s) => s.id === id)) : must;
    onChange([...rest, p.id]);
  }
  return (
    <section aria-label="가고 싶은 곳 직접 고르기" className="mt-4 space-y-3 border-t border-[#F2F4F6] pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="break-keep text-[12.5px] leading-relaxed text-[#8B95A1]">
          가고 싶은 곳을 1~{MAX_PICK}곳 고르면 그곳을 꼭 넣어 되돌아가지 않는 가장 짧은 순서로 다시 짜요.
          {' '}{days === 2 ? '1박 2일은' : '당일치기는'} 맛집 {cap('dining')}곳·카페 {cap('cafe')}곳{spots.length > 0 && `·관광지 ${cap('spot')}곳`}까지 들어가요.
        </p>
        <span className="shrink-0 text-[12.5px] font-semibold text-[#2563EB]">{foodPicked}/{MAX_PICK}곳{picked.length > foodPicked ? ' + 숙소' : ''} 고름</span>
      </div>
      <Group title={`맛집 (${count('dining')}/${cap('dining')})`} list={dining} must={must} full={full} onToggle={toggle} />
      <Group title={`관광지 (${count('spot')}/${cap('spot')})`} list={spots} must={must} full={full} onToggle={toggle} />
      <Group title={`카페 (${count('cafe')}/${cap('cafe')})`} list={cafes} must={must} full={full} onToggle={toggle} />
      {days === 2 && <Group title="숙소 (1곳)" list={stays} must={must} full={full} onToggle={toggle} />}
      {picked.length > 0 && (
        <button type="button" onClick={() => onChange([])} className="h-9 rounded-lg border border-[#E5E8EB] px-3 text-[13px] font-semibold text-[#4E5968] hover:border-[#C9CED4]">
          고른 곳 모두 풀기
        </button>
      )}
    </section>
  );
}
