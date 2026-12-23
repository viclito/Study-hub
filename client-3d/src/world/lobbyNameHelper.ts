import { HallSettings } from './types';

const ALT_SUFFIXES = ['Hub', 'Batch', 'Squad', 'Club', 'Circle', 'Study', 'Zone'];

export function isLobbyNameTaken(rawName: string, halls: HallSettings[]): boolean {
  const key = rawName.trim().toLowerCase();
  if (!key) return false;
  return halls.some((h) => h.name.trim().toLowerCase() === key);
}

/**
 * Generates up to 4 unique alternative lobby names guaranteed not to collide
 * with any existing lobby name (case-insensitive).
 */
export function suggestAlternativeLobbyNames(rawName: string, halls: HallSettings[]): string[] {
  const base = rawName.trim().replace(/\s+\d+$/, '').trim();
  if (!base) return [];
  const taken = new Set(halls.map((h) => h.name.trim().toLowerCase()));
  const suggestions: string[] = [];

  // First suggest the next free numbered slot (e.g., "Banking 2", "Banking 3")
  for (let n = 2; n <= 99; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) {
      suggestions.push(candidate);
      break;
    }
  }

  // Then suggest friendly group suffixes (e.g., "Banking Hub", "Banking Batch", "Banking Squad")
  for (const suffix of ALT_SUFFIXES) {
    if (suggestions.length >= 4) break;
    const candidate = `${base} ${suffix}`;
    if (!taken.has(candidate.toLowerCase()) && !suggestions.includes(candidate)) {
      suggestions.push(candidate);
    }
  }

  // Fallback numbered slots if all suffixes were somehow taken
  let k = 3;
  while (suggestions.length < 4 && k < 200) {
    const candidate = `${base} ${k}`;
    if (!taken.has(candidate.toLowerCase()) && !suggestions.includes(candidate)) {
      suggestions.push(candidate);
    }
    k++;
  }

  return suggestions;
}
