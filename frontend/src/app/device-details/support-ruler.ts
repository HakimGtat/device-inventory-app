const DAY = 24 * 60 * 60 * 1000;

export interface SupportRuler {
  /** Positions along the ruler, from 0 to 100. */
  today: number;
  end: number;
  years: { label: number; at: number }[];
  text: string;
}

/** Places today and the end of Windows updates on a ruler that starts 15 months ago and spans 5 years. */
export function supportRuler(supportEnds: string, now: Date): SupportRuler {
  // Whole days in UTC, so a change to daylight saving time cannot shift the count.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const end = Date.parse(supportEnds);
  const start = Date.UTC(now.getFullYear(), now.getMonth() - 15, now.getDate());
  const finish = Date.UTC(now.getFullYear(), now.getMonth() + 45, now.getDate());
  const place = (time: number) =>
    Math.min(100, Math.max(0, ((time - start) / (finish - start)) * 100));

  const years = [];
  for (let year = new Date(start).getUTCFullYear() + 1; Date.UTC(year, 0, 1) < finish; year++) {
    years.push({ label: year, at: place(Date.UTC(year, 0, 1)) });
  }

  const days = Math.round((end - today) / DAY);
  const unit = Math.abs(days) === 1 ? 'day' : 'days';
  const text =
    days > 0
      ? `${days} ${unit} of updates left`
      : days === 0
        ? 'Updates end today'
        : `Updates ended ${-days} ${unit} ago`;
  return { today: place(today), end: place(end), years, text };
}
