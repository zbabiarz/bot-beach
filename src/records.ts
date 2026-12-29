// Each bot's best at each game, kept in this browser.
export type Game = 'surf' | 'bench';
const KEY: Record<Game, string> = { surf: 'beach-surf', bench: 'beach-bench' };

function all(game: Game): Record<string, number> {
  try { const b: unknown = JSON.parse(localStorage.getItem(KEY[game]) ?? '{}'); return b && typeof b === 'object' ? b as Record<string, number> : {}; } catch { return {}; }
}
export const bestAt = (game: Game, id: string) => Number(all(game)[id]) || 0;
export function setBest(game: Game, id: string, n: number) {
  try { localStorage.setItem(KEY[game], JSON.stringify({ ...all(game), [id]: n })); } catch { /* private window */ }
}
