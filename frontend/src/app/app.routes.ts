import { Routes } from '@angular/router';
import { DeviceDetailsPage } from './device-details/device-details';
import { DeviceListPage } from './device-list/device-list';

export const routes: Routes = [
  { path: '', component: DeviceListPage, title: 'Device inventory' },
  { path: 'devices/:id', component: DeviceDetailsPage, title: 'Device details' },
  { path: '**', redirectTo: '' },
];
