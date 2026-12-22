// 여행 동선(/trip) 지역 자료: 인기 여행지 칩 · 여행 지역 중심 좌표 · 키 없을 때 쓰는 샘플 지역.
// 중심 좌표는 시청·도청 근처 근사값(소수 넷째 자리). 카카오 좌표 검증(엉뚱한 동명 장소 거르기)과 대략 위치에 쓴다.
// 규칙: 값 import 금지(node --test 가 확장자 없는 import 를 못 읽음). 상권 좌표표 대체는 라우트에서 한다.
import type { Region } from './types';

export const TRIP_LEAVES = { dining: 'places-dining', cafe: 'places-cafes', stay: 'places-campsites' } as const;

/** 상단 원클릭 칩(이 이름이 든 지역이 측정돼 있을 때만 보인다). */
export const POPULAR_TRIP = ['강릉시', '제주특별자치도', '부산광역시', '해운대구', '여수시', '전주시', '춘천시'];

const CENTERS: { key: string; lat: number; lng: number }[] = [
  { key: '강릉', lat: 37.7519, lng: 128.8761 }, { key: '속초', lat: 38.207, lng: 128.5918 },
  { key: '양양', lat: 38.0754, lng: 128.619 }, { key: '춘천', lat: 37.8813, lng: 127.7298 },
  { key: '가평', lat: 37.8315, lng: 127.5097 }, { key: '평창', lat: 37.3705, lng: 128.3903 },
  { key: '홍천', lat: 37.697, lng: 127.8888 }, { key: '서귀포', lat: 33.2541, lng: 126.56 },
  { key: '제주', lat: 33.4996, lng: 126.5312 }, { key: '해운대', lat: 35.1631, lng: 129.1636 },
  { key: '부산', lat: 35.1796, lng: 129.0756 }, { key: '여수', lat: 34.7604, lng: 127.6622 },
  { key: '순천', lat: 34.9507, lng: 127.4872 }, { key: '목포', lat: 34.8118, lng: 126.3922 },
  { key: '전주', lat: 35.8242, lng: 127.148 }, { key: '경주', lat: 35.8562, lng: 129.2247 },
  { key: '통영', lat: 34.8544, lng: 128.4331 }, { key: '남해', lat: 34.8376, lng: 127.8924 },
  { key: '포항', lat: 36.019, lng: 129.3435 }, { key: '안동', lat: 36.5684, lng: 128.7294 },
  { key: '단양', lat: 36.9845, lng: 128.3655 }, { key: '태안', lat: 36.7456, lng: 126.298 },
  { key: '대구', lat: 35.8714, lng: 128.6014 }, { key: '광주', lat: 35.1595, lng: 126.8526 },
  { key: '대전', lat: 36.3504, lng: 127.3845 }, { key: '인천', lat: 37.4563, lng: 126.7052 },
];
const SORTED = [...CENTERS].sort((a, b) => b.key.length - a.key.length);

/** 여행 지역 중심 좌표. 표에 없으면 null. */
export function tripCenter(names: string[]): { lat: number; lng: number } | null {
  const hay = names.filter(Boolean).join(' ');
  const hit = SORTED.find((c) => hay.includes(c.key));
  return hit ? { lat: hit.lat, lng: hit.lng } : null;
}

/** 키 없음·장애 때 쓰는 샘플 지역(이름은 실제 지명, 가게는 지어낸 이름). */
export const TRIP_SAMPLE_REGIONS: Region[] = [
  ['gangneung', '강릉시'], ['jeju', '제주특별자치도'], ['busan', '부산광역시'], ['haeundae', '해운대구'],
  ['yeosu', '여수시'], ['jeonju', '전주시'], ['chuncheon', '춘천시'],
].map(([slug, name]) => ({ id: `sample-${slug}`, slug, name, aliases: [], leaves: Object.values(TRIP_LEAVES) }));

/** 같은 id면 늘 같은 자리: 지역 중심에서 0.4~2.6km 안의 대략 위치(카카오 미연결 표시용). */
export function approxCoord(id: string, center: { lat: number; lng: number }): { lat: number; lng: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const u = (h >>> 0) / 4294967296, v = ((Math.imul(h, 2654435761) >>> 0) / 4294967296);
  const km = 0.4 + 2.2 * u, ang = v * 2 * Math.PI;
  const lat = center.lat + (km * Math.cos(ang)) / 111;
  const lng = center.lng + (km * Math.sin(ang)) / (111 * Math.cos((center.lat * Math.PI) / 180));
  return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
}
