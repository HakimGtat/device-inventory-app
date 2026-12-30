import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DeviceDetails, DeviceRow } from './device';

/** The only place that talks to the Java back end. */
@Injectable({ providedIn: 'root' })
export class DeviceApi {
  private readonly http = inject(HttpClient);

  list(): Observable<DeviceRow[]> {
    return this.http.get<DeviceRow[]>('/api/devices');
  }

  details(id: string): Observable<DeviceDetails> {
    return this.http.get<DeviceDetails>(`/api/devices/${encodeURIComponent(id)}`);
  }
}
