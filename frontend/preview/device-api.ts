import { Injectable } from '@angular/core';
import { delay, Observable, of, throwError } from 'rxjs';
import { DeviceDetails, DeviceRow } from '../src/app/device';
import devices from './devices.json';

/** Stands in for the real DeviceApi in the preview build: made-up devices, no back end. */
@Injectable({ providedIn: 'root' })
export class DeviceApi {
  private readonly devices = devices as DeviceDetails[];

  list(): Observable<DeviceRow[]> {
    return of(this.devices.map((d) => d.summary)).pipe(delay(0));
  }

  details(id: string): Observable<DeviceDetails> {
    const device = this.devices.find((d) => String(d.summary.id) === id);
    return device ? of(device).pipe(delay(0)) : throwError(() => ({ status: 404 }));
  }
}
