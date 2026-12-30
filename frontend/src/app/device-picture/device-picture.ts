import { Component, computed, input } from '@angular/core';
import { DeviceRow, urgency } from '../device';

/**
 * Draws a computer as seen from above. The model name decides the shape. The screen shows the number
 * of problems, or a check mark, and is off when the device has not reported lately.
 * It is hidden from screen readers, so always put the same facts in text beside it.
 */
@Component({
  selector: 'app-device-picture',
  templateUrl: './device-picture.html',
  styleUrl: './device-picture.css',
  host: { 'aria-hidden': 'true' },
})
export class DevicePicture {
  readonly device = input.required<DeviceRow>();

  protected readonly urgency = computed(() => urgency(this.device()));
  protected readonly count = computed(() => this.device().issues.length);
  protected readonly asleep = computed(() =>
    this.device().issues.some((i) => i.code === 'NOT_SEEN'),
  );
  protected readonly kind = computed(() => {
    const model = this.device().model.toLowerCase();
    if (/tower|workstation/.test(model)) return 'tower';
    if (/desktop|mini|micro|optiplex|prodesk/.test(model)) return 'mini';
    return 'laptop';
  });

  protected readonly keyRows = [0, 1, 2];
  protected readonly keyColumns = Array.from({ length: 12 }, (_, i) => i);
}
