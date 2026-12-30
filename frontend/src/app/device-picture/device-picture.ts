import { Component, computed, input } from '@angular/core';
import { DeviceRow, urgency } from '../device';

/**
 * Where the screen is in each picture, as an SVG matrix that lays a flat 100 by 60 box on it.
 * art/devices.py makes the pictures and prints these numbers.
 */
const SCREENS = {
  laptop: '0.8658 -0.1381 0.1225 0.9637 16.8903 19.6313',
  'laptop-small': '0.8629 -0.1377 0.1217 0.9573 17.1106 19.4835',
  'laptop-large': '0.8697 -0.1388 0.1197 0.9416 17.2043 21.1367',
  mini: '0.872 -0.1391 0.0251 0.8437 23.8719 25.7687',
  tower: '0.872 -0.1391 0.0251 0.8437 23.8719 25.7687',
};

/**
 * Shows a computer. The model name decides which one. The screen shows the number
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
  /** How wide the picture is on the page, so the browser can choose the small or large file. */
  readonly sizes = input('10rem');

  protected readonly count = computed(() => this.device().issues.length);
  protected readonly state = computed(() =>
    this.device().issues.some((i) => i.code === 'NOT_SEEN') ? 'asleep' : urgency(this.device()),
  );
  protected readonly kind = computed<keyof typeof SCREENS>(() => {
    const model = this.device().model.toLowerCase();
    if (/tower|workstation/.test(model)) return 'tower';
    if (/desktop|mini|micro|optiplex|prodesk/.test(model)) return 'mini';
    if (/\b1[123]\b/.test(model)) return 'laptop-small';
    if (/\b1[567]\b/.test(model)) return 'laptop-large';
    return 'laptop';
  });
  protected readonly file = computed(() => `devices/${this.kind()}-${this.state()}`);
  protected readonly screen = computed(() => `matrix(${SCREENS[this.kind()]})`);
}
