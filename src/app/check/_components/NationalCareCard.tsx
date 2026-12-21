// 전국 질환 진료 보너스 카드: GenRank 전국 질문(예: 아토피·건선 치료 피부과) 상위 5곳. 지역 목록 아래에 놓는다.
import type { NationalCare } from '@/lib/bubble-check';
import { CategoryTile } from './CheckIcons';

export function NationalCareCard({ care, category }: { care: NationalCare; category: string }) {
  return (
    <section aria-labelledby="sec-national" className="mt-6 rounded-2xl border border-[#ECEEF2] bg-white p-5">
      <p className="text-[13px] font-semibold text-[#047857]">{care.title} TOP {care.items.length}</p>
      <h2 id="sec-national" className="mt-0.5 text-[17px] font-bold tracking-[-0.01em] text-[#191F28]">
        멀더라도 진짜 치료 잘하는 곳 — 전국 6대 AI 추천
      </h2>
      <p className="mt-0.5 text-[13px] text-[#8B95A1]">지역과 상관없이 전국 질문에서 AI가 추천한 순서예요.</p>
      <ol className="mt-3 divide-y divide-[#ECEEF2]">
        {care.items.map((it, i) => (
          <li key={it.name} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <div className="relative">
              <CategoryTile category={category} />
              <span className="absolute -left-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-[#191F28] text-[11px] font-bold tabular-nums text-white">{i + 1}</span>
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[15px] font-bold text-[#191F28]">{it.name}</h3>
              <p className="mt-0.5 text-[12px] font-semibold text-[#1D4ED8]">AI {it.aiTotal}곳 중 {it.aiCount}곳 추천</p>
              <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-[#4E5968]">{it.reason}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
