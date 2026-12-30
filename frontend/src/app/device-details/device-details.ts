import { DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceDetails } from '../device';
import { DeviceApi } from '../device-api';

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-device-details',
  templateUrl: './device-details.html',
})
export class DeviceDetailsPage implements OnInit {
  /** Filled by the router from the address: /devices/3 gives "3". */
  readonly id = input.required<string>();

  protected readonly device = signal<DeviceDetails | null>(null);
  protected readonly error = signal('');
  protected readonly resultNames = { pass: 'Pass', fail: 'Fail', unknown: 'Unknown' };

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
}
