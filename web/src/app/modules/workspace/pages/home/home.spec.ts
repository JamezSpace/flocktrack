import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { WorkspaceNavigation } from '../../workspace-navigation';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Home } from './home';

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WorkspaceNavigation, useValue: { items: () => [] } },
      ],
      imports: [Home],
    }).compileComponents();

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('Overview with attendance read access', () => {
  it('shows closed check-in and a link to the latest register without requesting operational data', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: { permissions: ['attendance.check_ins.read'] },
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Home);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne('/api/attendance/overview')
      .flush({
        occurrence: null,
        checkIns: [],
        history: [{ id: 'vigil', name: 'Vigil', date: '2030-05-05', checkedIn: 27 }],
      });
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('Check-in is closed');
    expect(page.textContent).toContain('27 present');
    expect(page.querySelector('a')?.getAttribute('href')).toContain('/vigil/check-ins');
    expect(page.querySelector('app-check-in-control')).toBeNull();
    http.verify();
  });
});
