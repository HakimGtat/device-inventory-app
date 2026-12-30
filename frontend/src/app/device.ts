// These types mirror the records in DeviceController.java.
export interface Issue {
  code: string;
  text: string;
}

export interface DeviceRow {
  id: number;
  computerName: string;
  serialNumber: string;
  manufacturer: string;
  model: string;
  windows: string;
  supportEnds: string | null;
  lastSeen: string;
  baseline: { checkedAt: string; passed: number; failed: number; unknown: number } | null;
  issues: Issue[];
}

export interface Check {
  id: string;
  title: string;
  result: 'pass' | 'fail' | 'unknown';
  requirement: string | null;
  found: string | null;
}

export interface DeviceDetails {
  summary: DeviceRow;
  processor: string;
  memoryGb: number;
  diskTotalGb: number;
  diskFreeGb: number;
  firmwareDate: string | null;
  windowsBuild: number;
  checks: Check[];
}

/** Each problem as a sentence that follows a number: "1 is nearly full", "2 are nearly full". Most urgent first. */
export const PROBLEMS = [
  { code: 'WINDOWS_UNSUPPORTED', one: 'gets no Windows updates', many: 'get no Windows updates' },
  { code: 'BASELINE_FAILED', one: 'failed a security check', many: 'failed a security check' },
  { code: 'BASELINE_INCOMPLETE', one: 'was not fully checked', many: 'were not fully checked' },
  { code: 'WINDOWS_ENDING_SOON', one: 'loses updates soon', many: 'lose updates soon' },
  { code: 'WINDOWS_UNKNOWN', one: 'runs unknown Windows', many: 'run unknown Windows' },
  { code: 'LOW_DISK', one: 'is nearly full', many: 'are nearly full' },
  { code: 'NOT_SEEN', one: 'has gone quiet', many: 'have gone quiet' },
  { code: 'OLD_FIRMWARE', one: 'has old firmware', many: 'have old firmware' },
];

/**
 * How heavy a computer's name is drawn. It is boldest on the day the computer reports,
 * and gets thinner the longer it stays silent.
 */
export function voice(lastSeen: string, now: Date): number {
  const days = Math.max(0, (now.getTime() - Date.parse(lastSeen)) / (24 * 60 * 60 * 1000));
  return Math.round(Math.max(200, 800 - days * 13));
}
