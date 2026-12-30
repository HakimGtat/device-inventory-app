import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeviceRow } from './device';
import { DeviceDetailsPage } from './device-details/device-details';
import { DeviceListPage } from './device-list/device-list';

function device(id: number, name: string, codes: string[]): DeviceRow {
  return {
    id,
    computerName: name,
    serialNumber: `S${id}`,
    manufacturer: 'Example',
    model: 'Laptop',
    windows: 'Windows 11 25H2 Enterprise',
    supportEnds: '2028-10-10',
    lastSeen: '2026-12-29T12:00:00Z',
    baseline: null,
    issues: codes.map((code) => ({ code, text: code })),
  };
}

describe('pages', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function list(devices: DeviceRow[]) {
    const fixture = TestBed.createComponent(DeviceListPage);
    http.expectOne('/api/devices').flush(devices);
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  const names = (page: HTMLElement) =>
    [...page.querySelectorAll('tbody a')].map((a) => a.textContent);

  it('counts devices that need attention, not problems', async () => {
    const { page } = await list([device(1, 'A', ['LOW_DISK', 'NOT_SEEN']), device(2, 'B', [])]);
    expect(page.querySelector('h1')?.textContent).toBe('1 of 2 devices need attention');
  });

  it('applies the search and the problem filter together', async () => {
    const { fixture, page } = await list([
      device(1, 'OTT-1', ['LOW_DISK']),
      device(2, 'OTT-2', []),
      device(3, 'TOR-1', ['LOW_DISK']),
    ]);
    const search = page.querySelector('input')!;
    search.value = 'ott';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(names(page)).toEqual(['OTT-1', 'OTT-2']);

    const select = page.querySelector('select')!;
    select.value = 'LOW_DISK';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(names(page)).toEqual(['OTT-1']);
  });

  it('sorts devices into trays, worst first', async () => {
    const { page } = await list([
      device(1, 'FINE', []),
      device(2, 'FAILED', ['BASELINE_FAILED']),
      device(3, 'WORST', ['WINDOWS_UNSUPPORTED', 'LOW_DISK']),
      device(4, 'MINOR', ['LOW_DISK']),
    ]);
    const trays = [...page.querySelectorAll('.tray')].map((tray) =>
      [...tray.querySelectorAll('li span')].map((name) => name.textContent),
    );
    expect(trays).toEqual([['WORST', 'FAILED'], ['MINOR'], ['FINE']]);
  });

  it('shows the picture that fits the model and its state', async () => {
    const { page } = await list([
      { ...device(1, 'A', ['BASELINE_FAILED']), model: 'Desktop Mini' },
      { ...device(2, 'B', ['LOW_DISK']), model: 'Laptop 15' },
      { ...device(3, 'C', ['LOW_DISK', 'NOT_SEEN']), model: 'Laptop 13' },
      { ...device(4, 'D', []), model: 'Something new' },
    ]);
    const files = [...page.querySelectorAll('app-device-picture img')].map((i) =>
      i.getAttribute('src'),
    );
    expect(files).toEqual([
      'devices/mini-first-480.webp',
      'devices/laptop-small-asleep-480.webp',
      'devices/laptop-large-next-480.webp',
      'devices/laptop-none-480.webp',
    ]);
  });

  it('keeps the bench short for a large fleet', async () => {
    const { page } = await list(
      Array.from({ length: 40 }, (_, i) => device(i, `PC-${i}`, ['LOW_DISK'])),
    );
    const tray = page.querySelectorAll('.tray')[1];
    expect(tray.querySelectorAll('li').length).toBe(12);
    expect(tray.textContent).toContain('28 more in the list below');
    expect(names(page).length).toBe(40);
  });

  it('says so when the back end cannot be reached', async () => {
    const fixture = TestBed.createComponent(DeviceListPage);
    http.expectOne('/api/devices').error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
  });

  it('explains an unknown device', async () => {
    const fixture = TestBed.createComponent(DeviceDetailsPage);
    fixture.componentRef.setInput('id', '9');
    fixture.detectChanges();
    http.expectOne('/api/devices/9').flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('not in the inventory');
  });
});
