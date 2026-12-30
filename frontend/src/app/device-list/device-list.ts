import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceRow, ISSUE_NAMES } from '../device';
import { DeviceApi } from '../device-api';

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-device-list',
  templateUrl: './device-list.html',
})
export class DeviceListPage {
  // Signals hold what can change. The page redraws the parts that read them.
  protected readonly devices = signal<DeviceRow[] | null>(null);
  protected readonly error = signal(false);
  protected readonly search = signal('');
  protected readonly issue = signal('');

  protected readonly needAttention = computed(
    () => (this.devices() ?? []).filter((d) => d.issues.length > 0).length,
  );

  /** Each issue found at least once, with how many devices have it. */
  protected readonly issueCounts = computed(() =>
    Object.entries(ISSUE_NAMES)
      .map(([code, name]) => ({
        code,
        name,
        count: (this.devices() ?? []).filter((d) => d.issues.some((i) => i.code === code)).length,
      }))
      .filter((entry) => entry.count > 0),
  );

  protected readonly shown = computed(() => {
    const words = this.search().trim().toLowerCase();
    const issue = this.issue();
    return (this.devices() ?? []).filter(
      (d) =>
        (!issue || d.issues.some((i) => i.code === issue)) &&
        [d.computerName, d.serialNumber, d.manufacturer, d.model, d.windows]
          .join(' ')
          .toLowerCase()
          .includes(words),
    );
  });

  constructor() {
    inject(DeviceApi)
      .list()
      .subscribe({
        next: (devices) => this.devices.set(devices),
        error: () => this.error.set(true),
      });
  }
}
