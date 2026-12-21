// 거품체크 화면용 출처 이름: 오늘픽 사전(insights.domainLabel)에 병원·돌봄 출처를 더하고,
// 그래도 모르는 도메인은 영어 그대로 쓰지 않고 '기타 웹문서'로 보여 준다.
import { domainLabel as baseLabel } from '@/lib/insights';
import { normDomain } from '@/lib/scoring';

const EXTRA_KO: [RegExp, string][] = [
  [/(^|\.)hira\.or\.kr$/, '건강보험심사평가원'],
  [/(^|\.)nhis\.or\.kr$/, '국민건강보험공단'],
  [/^kin\.naver\.com$/, '네이버 지식iN'],
  [/^cafe\.naver\.com$/, '네이버 카페'],
  [/^(n\.)?news\.naver\.com$/, '네이버 뉴스'],
  [/(^|\.)gangnamunni\.com$/, '강남언니'],
  [/(^|\.)babitalk\.com$/, '바비톡'],
  [/(^|\.)modoodoc\.com$/, '모두닥'],
  [/(^|\.)goodoc\.co\.kr$/, '굿닥'],
  [/(^|\.)hidoc\.co\.kr$/, '하이닥'],
  [/(^|\.)ddocdoc\.com$/, '똑닥'],
  [/^maps\.google\.(com|co\.kr)$/, '구글 지도'],
];

/** 한글 출처 이름. 사전에 없으면 '기타 웹문서'. */
export function domainLabel(domain: string): string {
  const d = normDomain(domain);
  const extra = EXTRA_KO.find(([re]) => re.test(d))?.[1];
  if (extra) return extra;
  const ko = baseLabel(d);
  return ko === d ? '기타 웹문서' : ko;
}
