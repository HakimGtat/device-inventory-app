import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeviceDetails, PROBLEMS, voice } from '../device';
import { DeviceApi } from '../device-api';
import { supportText } from './support-text';

@Component({
  imports: [DatePipe, RouterLink],
  selector: 'app-device-details',
  templateUrl: './device-details.html',
  styleUrl: './device-details.css',
})
export class DeviceDetailsPage implements OnInit {
  /** Filled by the router from the address: /devices/3 gives "3". */
  readonly id = input.required<string>();

  protected readonly device = signal<DeviceDetails | null>(null);
  protected readonly error = signal('');
  private readonly now = new Date();

  /** The page takes the colour of the most urgent problem. */
  protected readonly tone = computed(() => {
    const issues = this.device()?.summary.issues ?? [];
    return PROBLEMS.find((p) => issues.some((i) => i.code === p.code))?.code ?? 'FINE';
  });
  protected readonly voice = computed(() => {
    const device = this.device();
    return device ? voice(device.summary.lastSeen, this.now) : 800;
  });
  protected readonly support = computed(() => {
    const end = this.device()?.summary.supportEnds;
    return end ? `${end}, ${supportText(end, this.now)}` : 'Unknown';
  });
  protected readonly failed = computed(() => this.checksWith('fail'));
  protected readonly unknown = computed(() => this.checksWith('unknown'));
  protected readonly passed = computed(() => this.checksWith('pass'));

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
