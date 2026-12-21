// 브라우저 localStorage에 '먹은 기록'을 둔다(서버로 보내지 않음).
import { addDays } from '@/lib/scoring';
import type { MealRecord } from '@/lib/scoring';

const KEY = 'genrank-lunch:meals';

export function todayKst(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function loadMeals(): MealRecord[] {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(x) ? x.filter((r) => r && typeof r.entityId === 'string') : [];
  } catch {
    return [];
  }
}

export function saveMeal(rec: MealRecord): void {
  const kept = loadMeals().filter((r) => r.date >= addDays(rec.date, -14)); // 2주치만 유지
  const next = [...kept.filter((r) => !(r.date === rec.date && r.entityId === rec.entityId)), rec].slice(-60);
  localStorage.setItem(KEY, JSON.stringify(next));
}
