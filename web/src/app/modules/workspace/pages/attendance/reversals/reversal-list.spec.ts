import { toast } from '@spartan-ng/brain/sonner';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../../testing/stub-layout-apis';
import { ReversalList } from './reversal-list';

describe('Correction review', () => {
  stubLayoutApis();
  const row = {
    id: 'request',
    checkInId: 'visit',
    serviceName: 'Meeting',
    attendeeName: 'Ada',
    initiatedBy: 'op',
    recordedBy: 'op',
    recordedByName: 'Sam',
    occurrenceId: 'event',
    initiatedByName: 'Sam',
    recordedAt: '2026-12-30T16:11:00Z',
    initiatedAt: '2027-01-01T12:00:00Z',
    reason: 'Wrong attendee',
    status: 'PENDING',
    isEffective: true,
  };
  const url = '/api/attendance/reversals';
  async function setup(operator = false, oversight = false) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: {
                id: 'me',
                permissions: oversight
                  ? ['attendance.reversals.read']
                  : ['attendance.reversals.review', 'attendance.reversals.request_own'],
              },
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ReversalList);
    fixture.componentRef.setInput('operator', operator);
    fixture.componentRef.setInput('occurrences', [{ id: 'event', date: '2026-12-30' }]);
    const page: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne(url)
      .flush([row, { ...row, id: 'self', initiatedBy: 'me', attendeeName: 'Only me' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, page, http };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('shows request and decision details without decision controls for oversight', async () => {
    const { page, fixture } = await setup(false, true);
    const details = page.querySelector<HTMLButtonElement>('tbody button')!;
    expect(details.textContent.trim()).toBe('Details');
    details.click();
    await fixture.whenStable();
    const sheet = document.querySelector('hlm-sheet-content')!;
    expect(sheet.textContent).toContain('Wrong attendee');
    expect(sheet.textContent).not.toContain('your own request');
    expect(sheet.querySelector('textarea, hlm-sheet-footer')).toBeNull();
  });

  it('defaults to all outcomes and filters oversight records locally', async () => {
    const { page, fixture, http } = await setup(false, true);
    const filters = [
      ...page.querySelectorAll<HTMLButtonElement>('[aria-label="Correction status"] button'),
    ];
    expect(filters[0].getAttribute('aria-pressed')).toBe('true');
    filters[2].click();
    fixture.detectChanges();
    expect(page.textContent).toContain('No matching corrections');
    filters[0].click();
    [...page.querySelectorAll('button')].find((b) => b.textContent.includes('Refresh'))!.click();
    fixture.detectChanges();
    http.expectOne(url).flush(
      ['DIRECT', 'PENDING', 'APPROVED', 'REJECTED'].map((status) => ({
        ...row,
        id: status,
        status,
        attendeeName: status,
      })),
    );
    await fixture.whenStable();
    for (const [index, expected] of [
      ['DIRECT', 'PENDING', 'APPROVED', 'REJECTED'],
      ['PENDING'],
      ['DIRECT', 'APPROVED'],
      ['REJECTED'],
    ].entries()) {
      filters[index].click();
      fixture.detectChanges();
      expect([...page.querySelectorAll('tbody strong')].map((el) => el.textContent.trim())).toEqual(
        expected,
      );
    }
  });

  it.each(['DIRECT', 'APPROVED', 'REJECTED'])(
    'shows read-only %s history with original recorder',
    async (status) => {
      const { page, fixture, http } = await setup(false, true);
      const buttons = [...page.querySelectorAll('button')];
      buttons
        .find((b) => b.textContent.trim() === (status === 'REJECTED' ? 'Rejected' : 'Removed'))!
        .click();
      buttons.find((b) => b.textContent.includes('Refresh'))!.click();
      fixture.detectChanges();
      http.expectOne(url).flush([
        {
          ...row,
          status,
          isEffective: status === 'REJECTED',
          ...(status === 'DIRECT'
            ? { initiatedBy: 'manager', initiatedByName: 'Mary' }
            : {
                reviewedByName: 'Mary',
                reviewedAt: '2027-01-02T12:00:00Z',
                reviewReason: 'Verified',
              }),
        },
      ]);
      await fixture.whenStable();
      page.querySelector<HTMLButtonElement>('tbody button')!.click();
      await fixture.whenStable();
      const sheet = document.querySelector('hlm-sheet-content')!;
      expect([...sheet.querySelectorAll('h3')].map((h) => h.textContent.trim())).toEqual(
        status === 'DIRECT' ? ['Manager correction'] : ['Correction request', 'Decision'],
      );
      for (const text of [
        'Sam',
        'Mary',
        'Wrong attendee',
        'Dec 30, 2026',
        'Jan 1, 2027',
        status === 'DIRECT' ? 'Manager correction' : 'Verified',
      ])
        expect(sheet.textContent).toContain(text);
      expect(sheet.querySelector('textarea, hlm-sheet-footer')).toBeNull();
    },
  );

  it('keeps operator activity private and never offers decisions', async () => {
    const { page } = await setup(true);
    expect(page.textContent).not.toContain('Ada');
    expect(page.textContent).toContain('Only me');
    expect(page.textContent).toContain('Pending approval');
    expect(page.textContent).toContain('Dec 30, 2026 · 5:11 PM');
    expect(page.textContent).toContain('Jan 1, 2027 · 1:00 PM');
    expect(page.textContent).toContain('Attendance remains valid until approved.');
    expect(page.querySelector('article button')).toBeNull();
  });
  it('refreshes the operator outcome and displays the review reason', async () => {
    const { fixture, page, http } = await setup(true);
    page.querySelector<HTMLButtonElement>('header button')!.click();
    fixture.detectChanges();
    http.expectOne(url).flush([
      {
        ...row,
        initiatedBy: 'me',
        status: 'REJECTED',
        reviewedAt: '2027-01-01T13:30:00Z',
        reviewedByName: 'Manager',
        reviewReason: 'Visit confirmed',
      },
    ]);
    await fixture.whenStable();
    expect(page.textContent).toContain('Rejected by Manager');
    expect(page.textContent).toContain('Visit confirmed');
    expect(page.textContent).not.toContain('until approved');
  });
  it.each(['approve', 'reject'])(
    'requires a reason to %s another officer’s request',
    async (action) => {
      const { fixture, page, http } = await setup();
      const buttons = page.querySelectorAll<HTMLButtonElement>('tbody button');
      expect(buttons.length).toBe(2);
      expect(buttons[0].textContent.trim()).toBe('Review');
      expect(buttons[1].textContent.trim()).toBe('Details');
      buttons[0].click();
      await fixture.whenStable();
      const sheet = document.querySelector('hlm-sheet-content')!;
      expect(sheet.textContent).toContain('Wrong attendee');
      expect(sheet.textContent).toContain('Dec 30, 2026');
      const field = sheet.querySelector('textarea')!;
      const submit =
        sheet.querySelectorAll<HTMLButtonElement>('hlm-sheet-footer button')[
          action === 'approve' ? 1 : 0
        ];
      expect(submit.disabled).toBe(true);
      field.value = 'Confirmed';
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      const success = vi.spyOn(toast, 'success');
      submit.click();
      submit.click();
      expect(success).not.toHaveBeenCalled();
      const req = http.expectOne(url + '/request/' + action);
      expect(req.request.body).toEqual({ reason: 'Confirmed' });
      req.flush({ ...row, status: action === 'approve' ? 'APPROVED' : 'REJECTED' });
      await Promise.resolve();
      fixture.detectChanges();
      http.expectOne(url).flush([]);
      await fixture.whenStable();
      expect(success).toHaveBeenCalledExactlyOnceWith(
        action === 'approve' ? 'Correction approved.' : 'Request rejected.',
      );
      success.mockRestore();
      expect(page.textContent).toContain('No pending requests');
    },
  );
});
