/**
 * Returns local calendar date in YYYY-MM-DD format so daily timers, study plans,
 * and exam records roll over at the user's local midnight instead of UTC midnight.
 */
export function getLocalDateIso(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
