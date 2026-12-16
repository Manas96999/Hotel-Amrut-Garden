export interface SearchableMenuItem {
  id: string;
  name?: string;
  category?: string;
  isVeg?: boolean;
  short_code?: string;
  short_code_2?: string;
  _cartKey?: string;
}

const collapseRepeats = (value: string) => value.replace(/(.)\1+/g, '$1');

/**
 * Scores a menu item against a trimmed lowercase query (0 = no match).
 * Higher scores rank first so exact short-code matches always appear #1.
 */
export function scoreMenuSearchMatch(item: SearchableMenuItem, normalizedSearch: string): number {
  if (!normalizedSearch) return 1;

  const nameLower = String(item.name || '').trim().toLowerCase();
  const collapsedName = collapseRepeats(nameLower);
  const collapsedQuery = collapseRepeats(normalizedSearch);
  const sc1 = String(item.short_code || '').trim().toLowerCase();
  const sc2 = String(item.short_code_2 || '').trim().toLowerCase();

  if (sc1 === normalizedSearch || sc2 === normalizedSearch) return 100;
  if (nameLower === normalizedSearch || collapsedName === collapsedQuery) return 90;
  if (sc1.startsWith(normalizedSearch) || sc2.startsWith(normalizedSearch)) return 80;
  if (nameLower.startsWith(normalizedSearch)) return 70;
  if (nameLower.includes(normalizedSearch)) return 55;
  if (collapsedQuery && collapsedName.includes(collapsedQuery)) return 45;

  const words = normalizedSearch.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every((w) => nameLower.includes(w) || collapsedName.includes(collapseRepeats(w)))) {
    return 40;
  }

  if ((sc1 && sc1.includes(normalizedSearch)) || (sc2 && sc2.includes(normalizedSearch))) return 35;
  return 0;
}

export function filterAndRankMenuItems<T extends SearchableMenuItem>(
  menuItems: T[],
  activeCategory: string,
  vegFilter: 'ALL' | 'VEG' | 'NON_VEG',
  normalizedSearch: string,
): { exactShortCodeMatch: T | undefined; items: T[] } {
  const exactShortCodeMatch = normalizedSearch
    ? menuItems.find((item) => scoreMenuSearchMatch(item, normalizedSearch) === 100)
    : undefined;

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of menuItems) {
    const matchesVeg =
      vegFilter === 'ALL' ? true : vegFilter === 'VEG' ? item.isVeg === true : item.isVeg === false;
    if (!matchesVeg) continue;

    const score = normalizedSearch ? scoreMenuSearchMatch(item, normalizedSearch) : 1;
    if (score === 0) continue;

    const matchesCategory = activeCategory === 'ALL' || item.category === activeCategory;
    if (!matchesCategory && score < 100) continue;

    scored.push({ item, score });
  }

  if (normalizedSearch) {
    scored.sort((a, b) => b.score - a.score);
  }

  return {
    exactShortCodeMatch,
    items: scored.map((entry) => entry.item),
  };
}
