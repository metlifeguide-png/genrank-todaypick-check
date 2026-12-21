import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '거품체크 · AI 추천의 출처 분포 보기',
  description: '피부과·치과·산후조리원·요양병원·동물병원·식당을 6대 AI가 어떤 출처로 추천했는지 객관적으로 정리해요. 출처: GenRank.com',
};

export default function CheckLayout({ children }: { children: React.ReactNode }) {
  return children;
}
