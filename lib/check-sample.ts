// 거품체크용 내장 샘플(API 키 없음·429·장애 때만). 이름은 모두 지어낸 이름이고 화면에 '샘플' 표시가 붙는다.
// 오늘픽 샘플(sampleBoard)의 응답·인용·순위 뼈대를 그대로 쓰고, 이름과 답변 글만 카테고리에 맞게 바꾼다.
import type { BoardInput } from './scoring';
import { SAMPLE_REGIONS, sampleBoard } from './sample-data';
import { CHECK_CATEGORIES, CHECK_KEYS } from './bubble-check';
import type { Region } from './types';

export const CHECK_SAMPLE_REGIONS: Region[] = SAMPLE_REGIONS.map((r) => ({ ...r, leaves: CHECK_KEYS }));

/** 그 진료과 사전 낱말로 만든 답변 글: 질환·진료 쪽과 상업·이벤트 쪽이 번갈아 나와 ③ 신호를 시험할 수 있다. */
function blurbsOf(leaf: string): string[] {
  const c = CHECK_CATEGORIES.find((x) => x.key === leaf) || CHECK_CATEGORIES[0];
  const w = (ws: string[], i: number) => ws[i % ws.length];
  return [0, 1, 2, 3].flatMap((i) => [
    `${w(c.care, i * 2)}·${w(c.care, i * 2 + 1)} 진료를 자세히 본다는 말이 많습니다.`,
    `${w(c.event, i * 2)}·${w(c.event, i * 2 + 1)} 소식이 자주 나옵니다.`,
  ]);
}

export function checkSampleBoard(leaf: string, regionSlug: string): BoardInput {
  const base = sampleBoard('places-dining', regionSlug);
  const cat = CHECK_CATEGORIES.find((c) => c.key === leaf) || CHECK_CATEGORIES[0];
  const word = cat.label;
  const blurbs = blurbsOf(cat.key);
  const label = cat.label;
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
