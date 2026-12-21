import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '거품체크 · 전국 10개 진료과 AI 병원 추천 X-ray',
  description: '/check 는 메인(/)으로 넘어가요. 출처: GenRank.com',
};

export default function CheckLayout({ children }: { children: React.ReactNode }) {
  return children;
}
