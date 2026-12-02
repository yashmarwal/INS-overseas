// The Christmas greeting (falling paper snow, a greeting card and sleigh bells) runs only from 1 to 25 December 2026, by each
// visitor's own calendar. From 26 December it never renders and its code is never downloaded, with nothing to deploy.
//
// To remove it for good: delete src/components/seasonal/ and this file, and the <ChristmasHost /> line (and its import) in
// routes/__root.tsx. To run it again next year, change `year`.
export const CHRISTMAS = { year: 2026, fromDay: 1, toDay: 25 } as const; // December

export function christmasActive(now: Date = new Date()): boolean {
  const d = now.getDate();
  return now.getFullYear() === CHRISTMAS.year && now.getMonth() === 11 && d >= CHRISTMAS.fromDay && d <= CHRISTMAS.toDay;
}

/** Milliseconds until the visitor's clock reaches the end of 25 December (0 when that has passed). */
export function msUntilEnd(now: Date = new Date()): number {
  return Math.max(0, new Date(CHRISTMAS.year, 11, CHRISTMAS.toDay + 1, 0, 0, 0, 0).getTime() - now.getTime());
}

// The visitor's choice about the bells: once they switch the sound off it stays off on later visits.
const MUTE_KEY = `ins_xmas_${CHRISTMAS.year}_muted`;
let mutedInMemory = false;
export function bellsMuted(): boolean {
  if (mutedInMemory) return true;
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}
export function setBellsMuted(muted: boolean): void {
  mutedInMemory = muted;
  try { if (muted) localStorage.setItem(MUTE_KEY, "1"); else localStorage.removeItem(MUTE_KEY); } catch { /* private mode: the choice holds for this visit */ }
}
