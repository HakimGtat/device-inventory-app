import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceRow, isSerious, ISSUE_NAMES, urgency } from '../device';
import { DeviceApi } from '../device-api';
import { DevicePicture } from '../device-picture/device-picture';

@Component({
  imports: [DatePipe, DevicePicture, RouterLink],
  selector: 'app-device-list',
  templateUrl: './device-list.html',
  styleUrl: './device-list.css',
})
export class DeviceListPage {
  /** A large fleet would fill the bench, so each tray shows its worst devices and counts the rest. */
  private static readonly TRAY_LIMIT = 12;

  protected readonly isSerious = isSerious;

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

  /** The bench on top of the page: the devices in the list, sorted into trays, worst first. */
  protected readonly trays = computed(() =>
    (
      [
        { urgency: 'first', name: 'Fix first' },
        { urgency: 'next', name: 'Look into' },
        { urgency: 'none', name: 'No problems found' },
      ] as const
    ).map((tray) => {
      const devices = this.shown()
        .filter((d) => urgency(d) === tray.urgency)
        .sort((a, b) => b.issues.length - a.issues.length);
      return {
        ...tray,
        total: devices.length,
        devices: devices.slice(0, DeviceListPage.TRAY_LIMIT),
      };
    }),
  );

  /** What a screen reader says for a picture on the bench. */
  protected summary(d: DeviceRow): string {
    return `${d.computerName}: ${d.issues.map((i) => i.text).join(', ') || 'no problems found'}`;
  }

  constructor() {
    inject(DeviceApi)
      .list()
      .subscribe({
        next: (devices) => this.devices.set(devices),
        error: () => this.error.set(true),
      });
  }
}
