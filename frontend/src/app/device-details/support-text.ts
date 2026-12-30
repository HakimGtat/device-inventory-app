const DAY = 24 * 60 * 60 * 1000;

/** Says how far away the last day of Windows updates is. */
export function supportText(supportEnds: string, now: Date): string {
  // Whole days in UTC, so a change to daylight saving time cannot shift the count.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((Date.parse(supportEnds) - today) / DAY);
  const unit = Math.abs(days) === 1 ? 'day' : 'days';
  if (days > 0) return `${days} ${unit} left`;
  return days === 0 ? 'ends today' : `ended ${-days} ${unit} ago`;
}
