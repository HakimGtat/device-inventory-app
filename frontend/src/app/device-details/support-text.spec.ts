import { supportText } from './support-text';

it('counts whole days whatever the time of day', () => {
  const now = new Date(2026, 11, 30, 23, 30);
  expect(supportText('2027-01-01', now)).toBe('2 days left');
  expect(supportText('2026-12-31', now)).toBe('1 day left');
  expect(supportText('2026-12-30', now)).toBe('ends today');
  expect(supportText('2026-12-29', now)).toBe('ended 1 day ago');
});
