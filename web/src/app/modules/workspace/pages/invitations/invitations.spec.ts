import { toast } from '@spartan-ng/brain/sonner';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { workspaceGuard } from '../../workspace-navigation';
import { workspaceRoutes } from '../../workspace.routes';

describe('Administrator invitations', () => {
  stubLayoutApis();
  beforeEach(() => {
    const identity = {
      firstName: 'Ada',
      lastName: 'Bello',
      roles: [{ code: 'admin', name: 'Administrator' }],
      permissions: [
        'identity.invitations.read',
        'identity.users.invite',
        'identity.invitations.resend',
      ],
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { state: () => ({ status: AuthStateEnum.READY, identity }) },
        },
        provideRouter([
          { path: 'workspace', canActivateChild: [workspaceGuard], children: workspaceRoutes },
        ]),
      ],
    });
  });

  it('keeps delivery independent of activation and only offers pending accounts a resend', async () => {
    const harness = await RouterTestingHarness.create('/workspace/invitations');
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/identity/invitations';
    const records = ['FAILED', 'SENT'].flatMap((deliveryStatus) =>
      ['active', 'pending'].map((accountStatus) => ({
        id: deliveryStatus + accountStatus,
        deliveryStatus,
        accountStatus,
        userId: deliveryStatus + accountStatus,
        firstName: 'Ada',
        lastName: 'Test',
        email: 'ada@example.org',
        roles: [],
      })),
    );
    http.expectOne(url).flush(records);
    await harness.fixture.whenStable();
    const rows = harness.routeNativeElement!.querySelectorAll('tbody tr');
    expect(rows.length).toBe(4);
    records.forEach(({ deliveryStatus, accountStatus }, index) => {
      const cells = rows[index].querySelectorAll('td');
      expect(cells[3].textContent?.trim().toUpperCase()).toBe(deliveryStatus);
      expect(cells[4].textContent?.trim()).toBe(accountStatus);
      expect(!!cells[5].querySelector('button')).toBe(accountStatus === 'pending');
    });
    const info = vi.spyOn(toast, 'info');
    rows[1].querySelector('button')!.click();
    http
      .expectOne({ method: 'POST', url: '/api/identity/users/FAILEDpending/invitations/resend' })
      .flush({ deliveryStatus: 'SENT' });
    await Promise.resolve();
    harness.detectChanges();
    http.expectOne(url).flush(records);
    await harness.fixture.whenStable();
    expect(info).toHaveBeenCalledWith('New invitation for ada@example.org • Sent');
    info.mockRestore();
    http.verify();
  });

  it('filters delivery status and restores all invitations', async () => {
    const harness = await RouterTestingHarness.create('/workspace/invitations');
    TestBed.inject(HttpTestingController)
      .expectOne('/api/identity/invitations')
      .flush(
        ['SENT', 'FAILED'].map((status) => ({
          id: status,
          deliveryStatus: status,
          accountStatus: 'pending',
          firstName: 'Ada',
          lastName: 'Test',
          roles: [],
          email: 'ada@example.org',
        })),
      );
    await harness.fixture.whenStable();
    const choose = async (label: string) => {
      document.getElementById('invitation-status-filter')!.click();
      await harness.fixture.whenStable();
      const options = Array.from(document.querySelectorAll<HTMLElement>('hlm-select-item'));
      options.find((option) => option.textContent?.trim() === label)!.click();
      await harness.fixture.whenStable();
    };
    await choose('Failed');
    expect(harness.routeNativeElement!.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(harness.routeNativeElement!.querySelector('tbody')?.textContent).toContain('Failed');
    await choose('All deliveries');
    expect(harness.routeNativeElement!.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('lands on Invitations and submits selected roles without claiming delivery', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create('/workspace');
    const url = '/api/identity/invitations';
    expect(TestBed.inject(Router).url).toBe('/workspace/invitations');
    http.expectOne(url).flush([]);
    await harness.fixture.whenStable();
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>('button[hlmSheetTrigger]')!
      .click();
    await harness.fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    const fields = { firstName: 'Ada', lastName: 'Test', email: 'ada@example.org' };
    for (const [key, value] of Object.entries(fields)) {
      const input = form.querySelector<HTMLInputElement>('[name="' + key + '"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    document.getElementById('assigned-roles')!.click();
    await harness.fixture.whenStable();
    const options = document.querySelectorAll<HTMLElement>('hlm-select-item');
    expect(options.length).toBe(5);
    options[2].click();
    options[3].click();
    form.requestSubmit();
    const request = http.expectOne({ url, method: 'POST' });
    expect(request.request.body).toEqual({
      ...fields,
      roles: ['attendance_manager', 'check_in_operator'],
    });
    request.flush(
      { status: 'ACCEPTED', operationId: 'example' },
      { status: 202, statusText: 'Accepted' },
    );
    await Promise.resolve();
    harness.detectChanges();
    http.expectOne(url + '/example').flush({ status: 'PROCESSING' });
    http.expectOne(url).flush([]);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.textContent).toContain('Provisioning is in progress');
    http.verify();
  });
});
