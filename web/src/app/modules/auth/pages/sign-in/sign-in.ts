import { SignInError } from '../../../../platform/identity/services/auth/sign-in.error';
import { AuthService } from "../../../../platform/identity/services/auth/auth.service";
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideEye, lucideEyeOff, lucideLockKeyhole, lucideMail, lucideWifiOff,
  lucideClock, lucideUserX, lucideCircleAlert,
} from '@ng-icons/lucide';
import { hlmH3 } from '@spartan-ng/helm/typography';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { Router, RouterLink } from '@angular/router';


const errorIcons = {
  credentials: 'lucideLockKeyhole',
  email: 'lucideMail',
  network: 'lucideWifiOff',
  rateLimit: 'lucideClock',
  disabled: 'lucideUserX',
} as const;

@Component({
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmInputImports,
    HlmFieldImports,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmSpinnerImports,
    RouterLink,
  ],
  viewProviders: [provideIcons({
    lucideEye, lucideEyeOff, lucideLockKeyhole, lucideMail, lucideWifiOff,
    lucideClock, lucideUserX, lucideCircleAlert,
  })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sign-in',
  styleUrl: './sign-in.css',
  templateUrl: './sign-in.html',
})
export class SignIn {
  readonly hlmH3 = hlmH3;
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  readonly passwordVisible = signal(false);
  readonly busy = signal(false);
  readonly error = signal<{ icon: string; message: string } | null>(null);

  readonly userFormGroup = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    remember: new FormControl(false, { nonNullable: true }),
  });

  async submit() {
    if (this.busy()) return;

    this.error.set(null);
    if (this.userFormGroup.invalid) {
      this.userFormGroup.markAllAsTouched();
      return;
    }

    const { email, password, remember } = this.userFormGroup.getRawValue();
    this.busy.set(true);

    try {
      await this.auth.signIn(email.trim(), password, remember);

      if (!this.auth.isReady()) {
        this.error.set(this.auth.verificationRequired()
          ? { icon: 'lucideMail', message: 'Verify your email address, then sign in again to activate your account.' }
          : { icon: 'lucideUserX', message: 'Signed in, but your FlockTrack profile could not be loaded. Check your account status and API connection.' }
        );
        await this.auth.signOut();
        return;
      }

      await this.router.navigateByUrl('/workspace');
    } catch (error) {
      if (!this.error())
        this.error.set(error instanceof SignInError
          ? { icon: errorIcons[error.reason], message: error.message }
          : { icon: 'lucideCircleAlert', message: 'Sign-in failed. Please try again.' }
        );
    } finally {
      this.busy.set(false);
    }
  }
}
