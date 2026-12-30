import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceRow, PROBLEMS, voice } from '../device';
import { DeviceApi } from '../device-api';

/** One sentence on the page, and the computers it is about. */
interface Line {
  code: string;
  count: number;
  text: string;
  devices: DeviceRow[];
}

/** Remembered while the app is open, so coming back from a device shows the same sentence. */
const chosen = signal('');

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-device-list',
  templateUrl: './device-list.html',
  styleUrl: './device-list.css',
})
export class DeviceListPage {
  protected readonly devices = signal<DeviceRow[] | null>(null);
  protected readonly error = signal(false);
  protected readonly search = signal('');
  private readonly now = new Date();

  protected readonly needAttention = computed(
    () => (this.devices() ?? []).filter((d) => d.issues.length > 0).length,
  );

  protected readonly found = computed(() => {
    const words = this.search().trim().toLowerCase();
    return (this.devices() ?? []).filter((d) =>
      [d.computerName, d.serialNumber, d.manufacturer, d.model, d.windows]
        .join(' ')
        .toLowerCase()
        .includes(words),
    );
  });

  /** The page itself: a sentence for every problem that at least one computer has. */
  protected readonly lines = computed<Line[]>(() => {
    const all = this.found();
    const lines = PROBLEMS.map(({ code, one, many }) => {
      const devices = all.filter((d) => d.issues.some((i) => i.code === code));
      return { code, count: devices.length, text: devices.length === 1 ? one : many, devices };
    });
    const fine = all.filter((d) => d.issues.length === 0);
    lines.push({
      code: 'FINE',
      count: fine.length,
      text: fine.length === 1 ? 'is fine' : 'are fine',
      devices: fine,
    });
    return [
      ...lines.filter((line) => line.count > 0),
      { code: 'ALL', count: all.length, text: 'in total', devices: all },
    ];
  });

  /** The chosen sentence, or the most urgent one when nothing (or nothing left) is chosen. */
  protected readonly open = computed(
    () => this.lines().find((line) => line.code === chosen()) ?? this.lines()[0],
  );

  constructor() {
    inject(DeviceApi)
      .list()
      .subscribe({
        next: (devices) => this.devices.set(devices),
        error: () => this.error.set(true),
      });
  }

  protected choose(line: Line): void {
    chosen.set(line.code);
  }

  protected voice(d: DeviceRow): number {
    return voice(d.lastSeen, this.now);
  }

  /** The detail that belongs to the open sentence, such as "Only 18 GB free of 237 GB". */
  protected reason(d: DeviceRow, line: Line): string {
    const issue = d.issues.find((i) => i.code === line.code);
    if (issue) return issue.text;
    const count = d.issues.length;
    return count === 0 ? 'No problems found' : count === 1 ? d.issues[0].text : `${count} problems`;
  }

  /** For example ", 9 of 12 checks passed", or nothing when the checker has not run. */
  protected checks(d: DeviceRow): string {
    const b = d.baseline;
    return b ? `, ${b.passed} of ${b.passed + b.failed + b.unknown} checks passed` : '';
  }
}
