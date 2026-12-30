import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeviceRow, voice } from './device';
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
    [...page.querySelectorAll('.panel strong')].map((name) => name.textContent);
  const lines = (page: HTMLElement) =>
    [...page.querySelectorAll('button')].map((b) => b.textContent.trim());

  it('says each problem as a sentence, most urgent first', async () => {
    const { page } = await list([
      device(1, 'A', ['LOW_DISK', 'NOT_SEEN']),
      device(2, 'B', ['LOW_DISK', 'WINDOWS_UNSUPPORTED']),
      device(3, 'C', []),
    ]);
    expect(page.querySelector('h1')?.textContent).toBe('2 of 3 computers need attention');
    expect(lines(page)).toEqual([
      '1 gets no Windows updates',
      '2 are nearly full',
      '1 has gone quiet',
      '1 is fine',
      '3 in total',
    ]);
    expect(names(page)).toEqual(['B']);
  });

  it('applies the search and the chosen problem together', async () => {
    const { fixture, page } = await list([
      device(1, 'OTT-1', ['LOW_DISK']),
      device(2, 'OTT-2', []),
      device(3, 'TOR-1', ['LOW_DISK']),
    ]);
    page.querySelector('button')!.click();
    await fixture.whenStable();
    expect(names(page)).toEqual(['OTT-1', 'TOR-1']);

    const search = page.querySelector('input')!;
    search.value = 'ott';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(names(page)).toEqual(['OTT-1']);
  });

  it('draws a computer thinner the longer it is silent', () => {
    const now = new Date('2026-12-30T12:00:00Z');
    expect(voice('2026-12-30T12:00:00Z', now)).toBe(800);
    expect(voice('2026-12-20T12:00:00Z', now)).toBe(670);
    expect(voice('2026-01-01T12:00:00Z', now)).toBe(200);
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
