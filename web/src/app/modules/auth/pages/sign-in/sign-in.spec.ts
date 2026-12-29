import { SignInError } from '../../../../platform/identity/services/auth/sign-in.error';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  let component: SignIn;
  let fixture: ComponentFixture<SignIn>;

  const signIn = vi.fn();

  beforeEach(async () => {
    signIn.mockReset();
    await TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { signIn } }],
      imports: [SignIn],
    }).compileComponents();

    fixture = TestBed.createComponent(SignIn);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('reveals and masks the password without changing it or submitting', async () => {
    const input = fixture.nativeElement.querySelector('#password-input-field');
    const toggle = fixture.nativeElement.querySelector('button[aria-label="Show password"]');
    component.userFormGroup.setValue({ email: 'test@example.org', password: ' secret ', remember: false });
    expect(input.type).toBe('password');

    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');

    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('password');
    expect(input.value).toBe(' secret ');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows field errors without sending invalid credentials', async () => {
    const form = fixture.nativeElement.querySelector('form');
    form.requestSubmit();
    await fixture.whenStable();
    expect(form.textContent).toContain('Email is required.');
    expect(form.textContent).toContain('Password is required.');

    component.userFormGroup.controls.email.setValue('invalid');
    form.requestSubmit();
    await fixture.whenStable();
    expect(form.textContent).toContain('Enter a valid email address.');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('displays only mapped sign-in messages', async () => {
    component.userFormGroup.setValue({ email: 'test@example.org', password: 'secret', remember: false });
    signIn.mockRejectedValueOnce(new SignInError('credentials', 'Incorrect email or password.'));
    await component.submit();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('p[role="alert"]').textContent).toContain('Incorrect email or password.');

    expect(component.error()?.icon).toBe('lucideLockKeyhole');
    expect(fixture.nativeElement.querySelector('p[role="alert"] ng-icon')).toBeTruthy();

    signIn.mockRejectedValueOnce(new Error('Internal provider details'));
    await component.submit();
    expect(component.error()?.message).toBe('Sign-in failed. Please try again.');
  });

  it('submits the remember preference and preserves password whitespace', async () => {
    signIn.mockRejectedValueOnce(new Error('Denied'));
    component.userFormGroup.setValue({ email: 'test@example.org', password: ' secret ', remember: true });
    await component.submit();
    expect(signIn).toHaveBeenCalledWith('test@example.org', ' secret ', true);
    expect(component.busy()).toBe(false);
  });
});
