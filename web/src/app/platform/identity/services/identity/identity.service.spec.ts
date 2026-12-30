import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IdentityStateEnum } from '../../enums/identityState.enum';
import { IdentityService } from './identity.service';

describe('IdentityService', () => {
  let service: IdentityService;
  let http: HttpTestingController;
  const me = '/api/identity/me';
  const activate = '/api/identity/activate';
  const profile = { firebaseUid: 'uid', roles: [], permissions: [] };
  const forbidden = { status: 403, statusText: 'Forbidden' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(IdentityService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads an active account without activation', async () => {
    const result = service.loadIdentity('uid');
    http.expectOne(me).flush(profile);
    expect((await result).status).toBe(IdentityStateEnum.LOADED);
    http.expectNone(activate);
  });

  it('activates a verified pending account and reloads its profile once', async () => {
    const result = service.loadIdentity('uid');
    http.expectOne(me).flush({ code: 'ACTIVATION_REQUIRED' }, forbidden);
    await Promise.resolve();
    http.expectOne({ url: activate, method: 'POST' }).flush({ id: '1', status: 'active' });
    await Promise.resolve();
    http.expectOne(me).flush(profile);
    expect((await result).status).toBe(IdentityStateEnum.LOADED);
    expect(service.identity()).toEqual(profile);
  });

  it.each(['EMAIL_VERIFICATION_REQUIRED', 'ACCESS_DENIED'])('does not activate on %s', async code => {
    const result = service.loadIdentity('uid');
    http.expectOne(me).flush({ code }, forbidden);
    expect((await result).status).toBe(IdentityStateEnum.ERROR);
    http.expectNone(activate);
  });

  it('does not activate after the session has been cleared', async () => {
    const result = service.loadIdentity('uid');
    service.clearIdentity();
    http.expectOne(me).flush({ code: 'ACTIVATION_REQUIRED' }, forbidden);
    expect((await result).status).toBe(IdentityStateEnum.IDLE);
    http.expectNone(activate);
  });

  it('does not retry failed activation or grant workspace access', async () => {
    const result = service.loadIdentity('uid');
    http.expectOne(me).flush({ code: 'ACTIVATION_REQUIRED' }, forbidden);
    await Promise.resolve();
    http.expectOne(activate).flush({ code: 'ACCESS_DENIED' }, forbidden);
    expect((await result).status).toBe(IdentityStateEnum.ERROR);
    expect(service.identity()).toBeNull();
  });
});
