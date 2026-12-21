// 거품체크 전용 라인 SVG 아이콘. 모두 장식용(aria-hidden) — 이름은 옆 글자나 aria-label이 맡는다.
type P = { className?: string };
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** 브랜드 심볼: 방패 안에 돋보기 */
export function ShieldLens({ className = 'h-7 w-7' }: P) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 2.8 5.5 6.6v8.1c0 6.6 4.4 12.1 10.5 14.5 6.1-2.4 10.5-7.9 10.5-14.5V6.6L16 2.8Z" fill="#2563EB" />
      <circle cx="15" cy="14.6" r="4.6" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="m18.4 18 3.2 3.2" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function Derm({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <path d="M12 3.5c-3.9 0-6.5 3-6.5 7 0 4.6 3 9 6.5 9s6.5-4.4 6.5-9c0-4-2.6-7-6.5-7Z" />
      <path d="M9.5 13.5c.7.8 1.5 1.2 2.5 1.2s1.8-.4 2.5-1.2M9.3 10h.01M14.7 10h.01" />
      <path d="M19.5 3.5v3M18 5h3" />
    </svg>
  );
}

function Tooth({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <path d="M8 3.8c-2.6 0-4 2-4 4.6 0 2.4 1 4 1.6 6.2.6 2.3.9 5.6 2.6 5.6 1.6 0 1.6-4.4 3.8-4.4s2.2 4.4 3.8 4.4c1.7 0 2-3.3 2.6-5.6.6-2.2 1.6-3.8 1.6-6.2 0-2.6-1.4-4.6-4-4.6-1.6 0-2.6.9-4 .9S9.6 3.8 8 3.8Z" />
    </svg>
  );
}

function Baby({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M9.4 11h.01M14.6 11h.01M9.8 14.6c1.3 1 3.1 1 4.4 0M12 4c-1 1.2-1 2.6 0 3.4" />
    </svg>
  );
}

function Senior({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <path d="M12 20s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.7 12 20 12 20Z" />
      <path d="M9 12.5h2l1-2 1.5 4 1-2H16" />
    </svg>
  );
}

function Paw({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <path d="M12 12.5c-2.6 0-5 2.6-5 4.8 0 1.6 1.2 2.4 2.6 2.4 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.4 0 2.6-.8 2.6-2.4 0-2.2-2.4-4.8-5-4.8Z" />
      <circle cx="8.6" cy="7.6" r="1.6" /><circle cx="15.4" cy="7.6" r="1.6" />
      <circle cx="5" cy="11.4" r="1.4" /><circle cx="19" cy="11.4" r="1.4" />
    </svg>
  );
}

function Dining({ className }: P) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...line} aria-hidden="true">
      <path d="M6 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M8 12v9M17 21V3c-2 1.2-3 3.6-3 6.5V13h3" />
    </svg>
  );
}

export const CATEGORY_ICON: Record<string, (p: P) => React.ReactElement> = {
  'services-health-dermatology': Derm,
  'services-health-dental': Tooth,
  'services-care-postpartum': Baby,
  'services-care-senior': Senior,
  'services-pets-vets': Paw,
  'places-dining': Dining,
};

/** 파스텔 타일 색(배경·선). 판독 신호등 색(초록·호박·회색)과 겹치지 않게 고른다. */
const TILE: Record<string, string> = {
  'services-health-dermatology': 'bg-[#FDF2F8] text-[#DB2777]',
  'services-health-dental': 'bg-[#EFF6FF] text-[#2563EB]',
  'services-care-postpartum': 'bg-[#FFF1F2] text-[#E11D48]',
  'services-care-senior': 'bg-[#ECFEFF] text-[#0E7490]',
  'services-pets-vets': 'bg-[#F5F3FF] text-[#7C3AED]',
  'places-dining': 'bg-[#FFF7ED] text-[#C2410C]',
};

export function CategoryLine({ category, className = 'h-[18px] w-[18px]' }: { category: string; className?: string }) {
  const Icon = CATEGORY_ICON[category] || Dining;
  return <Icon className={className} />;
}

/** 카드 왼쪽 52×52 파스텔 타일 */
export function CategoryTile({ category }: { category: string }) {
  return (
    <span className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl ${TILE[category] || TILE['places-dining']}`} aria-hidden="true">
      <CategoryLine category={category} className="h-6 w-6" />
    </span>
  );
}
