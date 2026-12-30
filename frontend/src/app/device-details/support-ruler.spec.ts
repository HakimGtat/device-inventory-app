import { supportRuler } from './support-ruler';

describe('supportRuler', () => {
  const now = new Date(2026, 11, 30, 23, 30);

  it('counts whole days whatever the time of day', () => {
    expect(supportRuler('2027-01-01', now).text).toBe('2 days of updates left');
    expect(supportRuler('2026-12-31', now).text).toBe('1 day of updates left');
    expect(supportRuler('2026-12-30', now).text).toBe('Updates end today');
    expect(supportRuler('2026-12-29', now).text).toBe('Updates ended 1 day ago');
  });

  it('keeps far-away dates on the ruler', () => {
    expect(supportRuler('2010-01-01', now).end).toBe(0);
    expect(supportRuler('2050-01-01', now).end).toBe(100);
  });
});
