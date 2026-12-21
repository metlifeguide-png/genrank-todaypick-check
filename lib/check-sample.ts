// 거품체크용 내장 샘플(API 키 없음·429·장애 때만). 이름은 모두 지어낸 이름이고 화면에 '샘플' 표시가 붙는다.
// 오늘픽 샘플(sampleBoard)의 응답·인용·순위 뼈대를 그대로 쓰고, 이름과 답변 글만 카테고리에 맞게 바꾼다.
import type { BoardInput } from './scoring';
import { SAMPLE_REGIONS, sampleBoard } from './sample-data';
import { CHECK_CATEGORIES, CHECK_KEYS } from './bubble-check';
import type { Region } from './types';

export const CHECK_SAMPLE_REGIONS: Region[] = SAMPLE_REGIONS.map((r) => ({ ...r, leaves: CHECK_KEYS }));

const WORD: Record<string, string> = {
  'services-health-dermatology': '피부과', 'services-health-dental': '치과', 'services-care-postpartum': '산후조리원',
  'services-care-senior': '요양병원', 'services-pets-vets': '동물병원', 'places-dining': '식당',
};

// 진료·실질 낱말과 이벤트·트렌드 낱말이 섞여 있어 ③ 신호를 시험할 수 있다.
const CARE_BLURBS = [
  '전문의가 진료 전에 꼼꼼하게 설명해 준다는 말이 많습니다.',
  '연말 이벤트와 할인 프로모션 소식이 자주 나옵니다.',
  '대학병원 출신 원장이 치료 계획을 자세히 설명합니다.',
  '감성 인테리어와 인스타 소개로 많이 알려졌습니다.',
  '내돈내산 후기에서 필요한 진료만 권한다는 말이 나옵니다.',
  '프랜차이즈 지점이라 할인 행사가 잦습니다.',
  '상담 시간이 길고 설명이 꼼꼼하다는 평이 있습니다.',
  '핫플 근처라 찾기 쉽고 이벤트가 많습니다.',
];
const DINING_BLURBS = [
  '내돈내산 후기에서 맛과 양이 꾸준하다는 말이 많습니다.',
  '감성 인테리어로 인스타에 자주 나옵니다.',
  '사장님이 메뉴를 꼼꼼하게 설명해 줍니다.',
  '핫플 골목에 있어 할인 이벤트가 잦습니다.',
  '오래된 노포로 재료 설명이 자세합니다.',
  '프랜차이즈 매장이라 프로모션이 자주 바뀝니다.',
  '내돈내산 재방문 후기가 많습니다.',
  '감성 사진 명소로 알려졌습니다.',
];

export function checkSampleBoard(leaf: string, regionSlug: string): BoardInput {
  const base = sampleBoard('places-dining', regionSlug);
  const word = WORD[leaf] || '식당';
  const blurbs = leaf === 'places-dining' ? DINING_BLURBS : CARE_BLURBS;
  const label = CHECK_CATEGORIES.find((c) => c.key === leaf)?.label || word;
  const rename = (n: string) => n.replace(' 밥집 ', ` ${word} `);
  const blurbOf = (id: string) => blurbs[Number(id.split('-').pop()) % blurbs.length];
  return {
    ...base,
    question: { slug: base.question.slug.replace('places-dining', leaf), text: base.question.text.replace('밥집', label) },
    entities: base.entities.map((e) => ({ ...e, name: rename(e.name) })),
    responses: base.responses.map((r) => ({
      ...r,
      entities: r.entities.map((e) => ({ ...e, name: rename(e.name) })),
      response_text: r.entities.map((e) => `${rename(e.name)}: ${blurbOf(e.id)}`).join('\n'),
    })),
  };
}
