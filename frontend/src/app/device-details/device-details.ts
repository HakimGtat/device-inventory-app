import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceDetails, isSerious } from '../device';
import { DeviceApi } from '../device-api';
import { DevicePicture } from '../device-picture/device-picture';
import { supportRuler } from './support-ruler';

@Component({
  imports: [DatePipe, DevicePicture, NgTemplateOutlet, RouterLink],
  selector: 'app-device-details',
  templateUrl: './device-details.html',
  styleUrl: './device-details.css',
})
export class DeviceDetailsPage implements OnInit {
  /** Filled by the router from the address: /devices/3 gives "3". */
  readonly id = input.required<string>();

  protected readonly device = signal<DeviceDetails | null>(null);
  protected readonly error = signal('');
  protected readonly isSerious = isSerious;
  protected readonly resultNames: Record<string, string> = {
    fail: 'Fail',
    unknown: 'Unknown',
    pass: 'Pass',
  };

  /** Failed checks come first, then the ones that could not be read. */
  protected readonly openChecks = computed(() =>
    ['fail', 'unknown'].flatMap((result) => this.checksWith(result)),
  );
  /** Folded away on the page, because nobody has to act on them. */
  protected readonly passedChecks = computed(() => this.checksWith('pass'));

  /** The back end decides what counts as low, so the limit lives in one place. */
  protected readonly lowDisk = computed(() =>
    this.device()?.summary.issues.some((i) => i.code === 'LOW_DISK'),
  );

  protected readonly ruler = computed(() => {
    const end = this.device()?.summary.supportEnds;
    return end ? supportRuler(end, new Date()) : null;
  });

  private readonly api = inject(DeviceApi);

  ngOnInit(): void {
    this.api.details(this.id()).subscribe({
      next: (device) => this.device.set(device),
      error: (e: { status: number }) =>
        this.error.set(
          e.status === 404
            ? 'This device is not in the inventory.'
            : 'The device could not be loaded. Check that the back end is running, then refresh.',
        ),
    });
  }

  private checksWith(result: string) {
    return (this.device()?.checks ?? []).filter((c) => c.result === result);
  }
}
