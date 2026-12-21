import type { Config } from 'tailwindcss';

// 색·글꼴은 app/DESIGN.md 2장 토큰과 1:1 (시안 A · 토스×캐치테이블형, 2026-12-21).
// 글자가 올라가는 붉은 버튼 바탕·붉은 글자는 대비 4.9:1인 rausch.dark(#E00B41), #FF385C는 로고·그래픽에만.
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F4F5F7',
        soft: { DEFAULT: '#F2F4F6', 2: '#F9FAFB' },
        ink: '#191F28',
        body: '#4E5968',
        muted: '#8B95A1',
        hairline: '#ECEEF2',
        line: '#E5E8EB',
        rausch: { DEFAULT: '#FF385C', dark: '#E00B41', deep: '#C2093A', tint: '#FFF0F3' },
        mint: { bg: '#E6F6EE', text: '#0B7A53' },
        apricot: { bg: '#FFE8D1', text: '#A34A06', panel: '#FFF8F0' },
        ok: { DEFAULT: '#13804A', bg: '#E9F8EF', line: '#BDE8CE' },
        warn: { DEFAULT: '#9A5B00', bg: '#FFF4DB', line: '#FBE2A8' },
      },
      fontFamily: {
        sans: ['"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont', 'Apple SD Gothic Neo', 'Noto Sans KR', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 4px rgba(0,0,0,0.03)',
        lift: '0 4px 16px rgba(0,0,0,0.06)',
        dock: '0 -4px 24px rgba(0,0,0,0.08)',
      },
    },
  },
  plugins: [],
} satisfies Config;
