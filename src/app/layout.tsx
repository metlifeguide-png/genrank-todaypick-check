import type { Metadata, Viewport } from 'next';
import './globals.css';

// 메인(/) = 주말 여행 동선. 미리보기 그림은 같은 폴더 opengraph-image.tsx(= trip/opengraph-image.tsx 공유).
// /check · /lunch 는 각자 layout 에서 제목·설명·openGraph 문구를 덮어쓴다.
const OG_TITLE = '주말 1박 2일 AI 여행 자동 동선표';
const OG_DESC = '6대 AI 합의 + 카카오맵 실좌표 무왕복 최단 동선';
export const metadata: Metadata = {
  title: '주말 여행 동선 · 6대 AI 추천으로 짠 1박 2일 코스',
  description: '맛집·카페 6대 AI 추천과 카카오맵 숙소·명소를 이동이 가장 짧은 순서로 이은 주말 여행 코스. 숙소 예산·이번 주말 최저가 비교·카톡방 일정표 공유. 출처: GenRank.com · 위치: Kakao Local API',
  openGraph: { title: OG_TITLE, description: OG_DESC, type: 'website', locale: 'ko_KR' },
  twitter: { card: 'summary_large_image', title: OG_TITLE, description: OG_DESC },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFFFFF' };

// 페이지마다 TopBar(화면 전체 폭) + Container(max-w-[820px])를 직접 놓는다.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
