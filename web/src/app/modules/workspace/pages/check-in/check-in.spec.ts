import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { CheckIn } from './check-in';

describe('CheckIn', () => {
  stubLayoutApis();
  let fixture: ComponentFixture<CheckIn>;
  let http: HttpTestingController;
  let page: HTMLElement;
  const input = (element: HTMLInputElement, value: string) => {
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  async function search(term: string, rows: unknown[]) {
    input(page.querySelector('input')!, term);
    await vi.waitFor(() =>
      expect(
        http.match('/api/attendance/search').map((request) => {
          expect(request.request.body.query).toBe(term);
          request.flush(rows);
          return true;
        }),
      ).toEqual([true]),
    );
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CheckIn);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  it('shows only search in the check-in area before typing', () => {
    expect(page.querySelectorAll('main input')).toHaveLength(1);
    expect(page.querySelector('main button')).toBeNull();
    expect(page.querySelector('main section, main ul, main form')).toBeNull();
  });

  it('prefills a missing name, validates the phone and resets after saving', async () => {
    await search('Ada', []);
    expect(page.textContent).toContain('No matching person found');
    expect(page.textContent).not.toContain('Register Person');
    page.querySelector<HTMLButtonElement>('section button')!.click();
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    const fields = form.querySelectorAll('input');
    expect(fields[0].value).toBe('Ada');
    form.requestSubmit();
    http.expectNone('/api/attendance/quick-check-ins');
    input(fields[0], '  ');
    input(fields[2], '08031234567');
    form.requestSubmit();
    http.expectNone('/api/attendance/quick-check-ins');
    input(fields[1], 'Bello');
    form.requestSubmit();
    const request = http.expectOne('/api/attendance/quick-check-ins');
    expect(request.request.body).toEqual({
      firstName: null,
      lastName: 'Bello',
      phoneNumber: '08031234567',
    });
    request.flush({ id: 'visit' });
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.querySelector('input')!.value).toBe('');
    expect(page.textContent).toContain('Bello checked in');
    expect(page.querySelector('[role="status"] ng-icon[name="lucideCheck"]')).not.toBeNull();
  });

  it('returns to search for a known phone instead of adding a second record', async () => {
    await search('Ada', []);
    page.querySelector<HTMLButtonElement>('section button')!.click();
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    input(form.querySelector<HTMLInputElement>('[type="tel"]')!, '08031234567');
    form.requestSubmit();
    http
      .expectOne('/api/attendance/quick-check-ins')
      .flush({}, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() => {
      const request = http.expectOne('/api/attendance/search');
      expect(request.request.body).toEqual({ query: '08031234567' });
      request.flush([
        { kind: 'registered', id: 'person', name: 'Ada', phoneSuffix: '4567', checkedIn: true },
      ]);
    });
    await fixture.whenStable();
    expect(page.querySelector('li')?.textContent).toContain('Checked in');
    expect(page.querySelector('li button')).toBeNull();
    http.expectNone('/api/attendance/check-ins');
  });

  it.each(['registered', 'provisional'])('checks in a %s result once', async (kind) => {
    await search('08031234567', [
      { kind, name: 'Ada', phoneSuffix: '4567', id: 'contact', checkedIn: false },
    ]);
    expect(page.textContent).not.toContain('Quick check-in');
    const action = page.querySelector<HTMLButtonElement>('li button')!;
    action.click();
    fixture.detectChanges();
    if (kind === 'provisional') {
      http.expectNone('/api/attendance/check-ins');
      expect(action.textContent).toContain('Confirm match');
      action.click();
    }
    const request = http.expectOne('/api/attendance/check-ins');
    expect(request.request.body).toEqual({ id: 'contact', kind });
    request.flush({ id: 'visit' });
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.textContent).toContain('Ada checked in');
    expect(page.querySelector('[role="status"] ng-icon[name="lucideCheck"]')).not.toBeNull();
    expect(page.querySelector('input')!.value).toBe('');
  });
});
