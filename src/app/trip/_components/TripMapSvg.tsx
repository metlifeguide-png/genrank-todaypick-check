'use client';
// 요약 3칸(장소 수 · 이동 거리 · 이동 시간) + 실제 위도·경도 비율로 그린 동선 SVG.
// 1일차 파랑 · 2일차 초록 · 점선 경로 · 번호 핀(누르면 그 스톱 강조). 경도는 cos(위도)로 줄여 모양이 찌그러지지 않게 한다.
import { MODES, hasCoord } from '@/lib/trip-planner';
import type { TripPlan } from '@/lib/trip-planner';

export const DAY_COLOR = { 1: '#2563EB', 2: '#059669' } as const;
const W = 360, H = 230, PAD = 26;

function project(plan: TripPlan) {
  const pts = plan.stops.map((s) => (hasCoord(s.place) ? { lat: s.place.lat, lng: s.place.lng } : null));
  const geo = pts.filter((p): p is { lat: number; lng: number } => !!p);
  if (!geo.length) return null;
  const lat0 = geo.reduce((s, p) => s + p.lat, 0) / geo.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = geo.map((p) => p.lng * k), ys = geo.map((p) => p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const EPS = 0.004; // 한 점만 있거나 일직선이어도 0으로 나누지 않게(약 400m)
  const scale = Math.min((W - PAD * 2) / Math.max(maxX - minX, EPS), (H - PAD * 2) / Math.max(maxY - minY, EPS));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return pts.map((p) => (p ? { x: W / 2 + (p.lng * k - cx) * scale, y: H / 2 - (p.lat - cy) * scale } : null));
}

export function TripSummary({ plan }: { plan: TripPlan }) {
  const items = [
    { label: '방문 장소', value: `${plan.stops.length}곳` },
    { label: '총 이동 거리', value: `${plan.totalKm}km` },
    { label: `${MODES[plan.mode].label} 예상`, value: `${plan.totalMin}분` },
  ];
  return (
    <dl className="grid grid-cols-3 gap-1.5">
      {items.map((it) => (
        <div key={it.label} className="min-w-0 rounded-xl bg-[#F4F5F7] px-3 py-2.5">
          <dt className="truncate text-[12px] font-medium text-[#8B95A1]">{it.label}</dt>
          <dd className="mt-0.5 truncate text-[18px] font-bold tabular-nums tracking-[-0.02em] text-[#191F28]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TripMapSvg({ plan, selected, onSelect }: { plan: TripPlan; selected: number | null; onSelect: (i: number) => void }) {
  const xy = project(plan);
  if (!xy) return <p className="mt-3 rounded-xl bg-[#F4F5F7] px-4 py-8 text-center text-[13px] text-[#4E5968]">위치 정보가 없어 지도를 그리지 못했어요. 장소별 카카오맵 버튼으로 확인해 주세요.</p>;
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full rounded-xl bg-[#EEF2F7]" role="img" aria-label="동선 지도: 번호 순서대로 이동해요">
        <defs>
          <pattern id="trip-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M24 0H0V24" fill="none" stroke="#E2E8F0" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#trip-grid)" />
        {plan.stops.map((s, i) => {
          const a = xy[i - 1], b = xy[i];
          if (i === 0 || !a || !b) return null;
          return <line key={`l${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={DAY_COLOR[s.day]} strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" opacity="0.85" />;
        })}
        {plan.stops.map((s, i) => {
          const p = xy[i];
          if (!p) return null;
          const on = selected === i;
          return (
            <g key={`p${i}`} role="button" tabIndex={0} aria-label={`${i + 1}번 ${s.label} ${s.place.name}`} className="cursor-pointer outline-none"
              onClick={() => onSelect(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(i); } }}>
              {on && <circle cx={p.x} cy={p.y} r="18" fill={DAY_COLOR[s.day]} opacity="0.18" />}
              <circle cx={p.x} cy={p.y} r={on ? 13 : 11} fill={DAY_COLOR[s.day]} stroke="#fff" strokeWidth="2.5" />
              <text x={p.x} y={p.y + 4.2} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{i + 1}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#4E5968]">
        <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DAY_COLOR[1] }} />1일차</span>
        {plan.days === 2 && <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: DAY_COLOR[2] }} />2일차</span>}
        <span className="text-[#8B95A1]">핀을 누르면 그 장소로 이동해요</span>
      </figcaption>
    </figure>
  );
}
