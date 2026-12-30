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

/** Names for the filter, in the order they are shown. */
export const ISSUE_NAMES: Record<string, string> = {
  WINDOWS_UNSUPPORTED: 'Windows out of support',
  WINDOWS_ENDING_SOON: 'Windows support ending soon',
  WINDOWS_UNKNOWN: 'Windows build not recognized',
  BASELINE_FAILED: 'Failed security checks',
  BASELINE_INCOMPLETE: 'Security checks incomplete',
  LOW_DISK: 'Low disk space',
  NOT_SEEN: 'Not seen lately',
  OLD_FIRMWARE: 'Old firmware',
};
