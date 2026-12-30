import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { ReferenceData } from './reference-data';

describe('Reference data', () => {
  stubLayoutApis();
  const url = '/api/people/reference-data';
  const directory = {
    faculties: [
      { id: 'f1', name: 'Science', isActive: true },
      { id: 'f2', name: 'Arts', isActive: true },
    ],
    departments: [
      { id: 'd1', name: 'Physics', facultyId: 'f1', programmeDurationYears: 4, isActive: true },
    ],
    halls: [{ id: 'h1', name: 'Test Hall', residenceType: 'PRIVATE_HALL', isActive: true }],
  };

  async function setup(manage = true) {
    const permissions = ['people.reference_data.read'];
    if (manage) permissions.push('people.reference_data.manage');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { state: () => ({ status: AuthStateEnum.READY, identity: { permissions } }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(ReferenceData);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(url).flush(directory);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      const button = [...page.querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
      );
      expect(button).toBeDefined();
      button!.click();
      await fixture.whenStable();
    };
    return { fixture, http, page, click };
  }

  it('derives faculty names, switches tabs and hides edits from readers', async () => {
    const { page, click } = await setup(false);
    expect(page.querySelector('tbody')?.textContent).toContain('Science');
    expect(page.textContent).not.toContain('Add department');
    await click('Faculties');
    expect(page.querySelector('tbody')?.textContent).toContain('Arts');
    await click('Residence halls');
    expect(page.querySelector('tbody')?.textContent).toContain('Private hall');
  });

  it('filters by faculty and submits its ID with a whole programme duration', async () => {
    const { page, fixture, http, click } = await setup();
    document.getElementById('faculty-filter')!.click();
    await fixture.whenStable();
    const arts = [...document.querySelectorAll<HTMLElement>('hlm-select-item')].find(
      (item) => item.textContent?.trim() === 'Arts',
    );
    arts!.click();
    await fixture.whenStable();
    expect(document.getElementById('faculty-filter')?.textContent).toContain('Arts');
    expect(page.textContent).toContain('No matching records');
    await click('Add department');
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    for (const [name, value] of [
      ['name', 'History'],
      ['programmeDurationYears', '4'],
    ]) {
      const input = form.querySelector<HTMLInputElement>('[formControlName="' + name + '"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    form.requestSubmit();
    const request = http.expectOne({ method: 'POST', url });
    expect(request.request.body).toEqual({
      kind: 'departments',
      name: 'History',
      facultyId: 'f2',
      programmeDurationYears: 4,
    });
    request.flush({ id: 'd2' });
    await Promise.resolve();
    fixture.detectChanges();
    http.expectOne(url).flush(directory);
    await fixture.whenStable();
    http.verify();
  });
});
