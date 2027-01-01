import { PeopleService } from '../../services/people.service';
import { sampleMembers } from '../../../../testing/people.fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { AuthStateEnum } from '../../../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../../../platform/identity/services/auth/auth.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { stubLayoutApis } from '../../../../testing/stub-layout-apis';
import { People } from './people';

describe('People', () => {
  stubLayoutApis();

  const permissions = signal<string[]>([]);
  let fixture: ComponentFixture<People>;
  let page: HTMLElement;

  beforeEach(async () => {
    permissions.set([]);
    await TestBed.configureTestingModule({
      imports: [People],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: { roles: [{ code: 'leadership' }], permissions: permissions() },
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(People);
    await fixture.whenStable();
    page = fixture.nativeElement;
  });

  it('shows the first page and finds members by ID', () => {
    vi.spyOn(TestBed.inject(PeopleService), 'members').mockReturnValue(sampleMembers);
    permissions.set(['people.persons.read']);
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('People');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);

    const search = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'fvcu-0842';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(page.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(page.querySelector('tbody')?.textContent).toContain('Oluwaseun Adeyemi');
  });

  it('does not offer registration to leadership without operational permission', () => {
    expect(page.textContent).toContain('Directory unavailable');
    expect(page.textContent).not.toContain('You can still register new people.');
    expect(page.querySelector('tbody')).toBeNull();
    expect(page.textContent).not.toContain('Register Person');
    expect(page.querySelector('app-register-person')).toBeNull();
  });

  it('registers a visitor only after the API confirms registration', async () => {
    permissions.set(['people.persons.register', 'people.reference_data.read']);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    expect(page.textContent).toContain('You can still register new people.');
    const choose = async (id: string, label: string) => {
      document.getElementById(id)!.click();
      await fixture.whenStable();
      const options = document.querySelectorAll<HTMLElement>('hlm-select-item[role="option"]');
      const option = Array.from(options).find((item) => item.textContent?.trim() === label);
      expect(option).toBeDefined();
      option!.click();
      await fixture.whenStable();
    };

    page.querySelector<HTMLButtonElement>('app-register-person button')!.click();
    fixture.detectChanges();
    http
      .expectOne('/api/people/reference-data')
      .flush({ faculties: [], departments: [], halls: [] });
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    expect(form.textContent).not.toContain('Classification');
    expect(form.textContent).not.toContain('Unit / Group');
    await choose('registration-gender', 'Female');
    await choose('registration-residence', 'Off campus');
    for (const [field, value] of [
      ['firstName', 'Ada'],
      ['lastName', 'Test'],
      ['phone', '08012345678'],
      ['address', 'Ibadan'],
    ]) {
      const input = form.querySelector<HTMLInputElement>('[formControlName="' + field + '"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    form.requestSubmit();
    const request = http.expectOne({ method: 'POST', url: '/api/people/persons' });
    expect(request.request.body).toEqual({
      firstName: 'Ada',
      lastName: 'Test',
      gender: 'FEMALE',
      phoneNumbers: [{ phoneNumber: '08012345678', isPrimary: true }],
      academic: { isUiStudent: false },
      residence: { residenceType: 'OFF_CAMPUS', address: 'Ibadan' },
    });
    expect(page.textContent).not.toContain('Ada Test');
    request.flush({
      id: 'visitor-id',
      firstName: 'Ada',
      lastName: 'Test',
      createdAt: new Date().toISOString(),
    });
    await fixture.whenStable();
    const row = page.querySelector('tbody tr');
    expect(row?.textContent).toContain('Ada Test');
    expect(row?.querySelector('[data-classification="Visitor"]')).toBeTruthy();
    http.verify();
  });

  it('keeps the pressed category in sync with the directory', () => {
    vi.spyOn(TestBed.inject(PeopleService), 'members').mockReturnValue(sampleMembers);
    permissions.set(['people.persons.read']);
    fixture.detectChanges();
    const group = page.querySelector('[aria-label="Member categories"]')!;
    const buttons = Array.from(group.querySelectorAll('button'));
    const pressed = () =>
      buttons.filter((button) => button.getAttribute('aria-pressed') === 'true');
    const initialRows = page.querySelector('tbody')!.textContent;
    expect(pressed()).toEqual([buttons[0]]);

    for (const [label, selector] of [
      ['Workers', '[data-classification="Worker"]'],
      ['Leaders', '[data-classification="Leader"]'],
      ['Inactive', '[data-status="Inactive"]'],
      ['All People', ''],
    ]) {
      const button = buttons.find((item) => item.textContent?.trim() === label)!;
      button.click();
      fixture.detectChanges();
      expect(pressed()).toEqual([button]);
      const rows = Array.from(page.querySelectorAll('tbody tr'));
      expect(rows.length).toBeGreaterThan(0);
      if (selector) expect(rows.every((row) => row.querySelector(selector))).toBe(true);
    }
    expect(page.querySelector('tbody')!.textContent).toBe(initialRows);
  });

  it('resets pagination when switching to workers', () => {
    vi.spyOn(TestBed.inject(PeopleService), 'members').mockReturnValue(sampleMembers);
    permissions.set(['people.persons.read']);
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('footer [role="status"]')?.textContent).toContain('Showing 11');

    const categoryButtons = page.querySelectorAll<HTMLButtonElement>('button[aria-pressed]');
    Array.from(categoryButtons)
      .find((button) => button.textContent?.trim() === 'Workers')!
      .click();
    fixture.detectChanges();

    const rows = Array.from(page.querySelectorAll('tbody tr'));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.querySelector('[data-classification="Worker"]'))).toBe(true);
    expect(page.querySelector('footer [role="status"]')?.textContent).toContain('Showing 1');
  });
});
