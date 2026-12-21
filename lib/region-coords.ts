// GPS → 가까운 상권 매칭용 근사 좌표표(역·상권 중심점, 소수 넷째 자리 근사).
// GenRank /regions 응답에는 좌표가 없어서, 상권 이름(name_ko·aliases)에 아래 낱말이 들어가면 그 좌표를 쓴다.
// 긴 낱말이 먼저 맞도록 정렬해서 쓴다(예: '강남구청'이 '강남'보다 먼저).

export const REGION_COORDS: { key: string; lat: number; lng: number }[] = [
  { key: '성수', lat: 37.5446, lng: 127.0559 },
  { key: '강남', lat: 37.4979, lng: 127.0276 },
  { key: '을지로', lat: 37.566, lng: 126.991 },
  { key: '홍대', lat: 37.5563, lng: 126.922 },
  { key: '홍익', lat: 37.5563, lng: 126.922 },
  { key: '여의도', lat: 37.5219, lng: 126.9245 },
  { key: '판교', lat: 37.3948, lng: 127.1112 },
  { key: '광화문', lat: 37.5759, lng: 126.9768 },
  { key: '종로', lat: 37.5704, lng: 126.9921 },
  { key: '명동', lat: 37.5636, lng: 126.9827 },
  { key: '이태원', lat: 37.5345, lng: 126.9946 },
  { key: '한남', lat: 37.534, lng: 127.0026 },
  { key: '잠실', lat: 37.5133, lng: 127.1 },
  { key: '신촌', lat: 37.5551, lng: 126.9368 },
  { key: '건대', lat: 37.5404, lng: 127.0692 },
  { key: '건국대', lat: 37.5404, lng: 127.0692 },
  { key: '압구정', lat: 37.527, lng: 127.0284 },
  { key: '신사', lat: 37.5207, lng: 127.023 },
  { key: '가로수길', lat: 37.5207, lng: 127.023 },
  { key: '삼성', lat: 37.5089, lng: 127.0631 },
  { key: '코엑스', lat: 37.5115, lng: 127.0595 },
  { key: '역삼', lat: 37.5006, lng: 127.0364 },
  { key: '선릉', lat: 37.5045, lng: 127.049 },
  { key: '공덕', lat: 37.5443, lng: 126.9516 },
  { key: '마포', lat: 37.5443, lng: 126.9516 },
  { key: '합정', lat: 37.5496, lng: 126.9139 },
  { key: '연남', lat: 37.5622, lng: 126.9255 },
  { key: '망원', lat: 37.556, lng: 126.91 },
  { key: '서울역', lat: 37.5547, lng: 126.9707 },
  { key: '용산', lat: 37.5299, lng: 126.9648 },
  { key: '시청', lat: 37.5658, lng: 126.9772 },
  { key: '구로디지털', lat: 37.4852, lng: 126.9015 },
  { key: '가산', lat: 37.4816, lng: 126.8826 },
  { key: '문래', lat: 37.5179, lng: 126.895 },
  { key: '영등포', lat: 37.5157, lng: 126.9076 },
  { key: '목동', lat: 37.5265, lng: 126.875 },
  { key: '노원', lat: 37.6551, lng: 127.0613 },
  { key: '왕십리', lat: 37.5612, lng: 127.0371 },
  { key: '마곡', lat: 37.5602, lng: 126.8254 },
  { key: '상암', lat: 37.5779, lng: 126.8899 },
  { key: '서현', lat: 37.385, lng: 127.1233 },
  { key: '분당', lat: 37.385, lng: 127.1233 },
  { key: '정자', lat: 37.367, lng: 127.1084 },
  { key: '수원', lat: 37.2659, lng: 127.0 },
  { key: '광교', lat: 37.285, lng: 127.056 },
  { key: '동탄', lat: 37.2005, lng: 127.0737 },
  { key: '일산', lat: 37.6584, lng: 126.77 },
  { key: '송도', lat: 37.3925, lng: 126.639 },
  { key: '부평', lat: 37.4894, lng: 126.7245 },
  { key: '해운대', lat: 35.1631, lng: 129.1636 },
  { key: '서면', lat: 35.1577, lng: 129.0596 },
  { key: '광안리', lat: 35.1532, lng: 129.1186 },
  { key: '동성로', lat: 35.8693, lng: 128.5955 },
  { key: '둔산', lat: 36.3518, lng: 127.3784 },
  { key: '충장로', lat: 35.1478, lng: 126.917 },
  { key: '상무', lat: 35.1527, lng: 126.853 },
  { key: '제주', lat: 33.4996, lng: 126.5312 },
];

const SORTED = [...REGION_COORDS].sort((a, b) => b.key.length - a.key.length);

/** 상권 이름·별칭으로 근사 좌표를 찾는다. 없으면 null(GPS 매칭 대상에서 빠짐). */
export function coordsFor(names: string[]): { lat: number; lng: number } | null {
  const hay = names.filter(Boolean).join(' ');
  const hit = SORTED.find((c) => hay.includes(c.key));
  return hit ? { lat: hit.lat, lng: hit.lng } : null;
}
