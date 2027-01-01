import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HlmInputImports } from '@spartan-ng/helm/input';

export function provisionalForm() {
  return new FormGroup(
    {
      firstName: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
      lastName: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
      phoneNumber: new FormControl('', {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.pattern(/^\+?[\d ()-]*\d[\d ()-]*$/),
          Validators.maxLength(32),
        ],
      }),
    },
    {
      validators: (group) =>
        group.value.firstName?.trim() || group.value.lastName?.trim()
          ? null
          : { nameRequired: true },
    },
  );
}

export function prefillContact(form: ReturnType<typeof provisionalForm>, term: string) {
  const phone = /^[+\d ()-]+$/.test(term);
  const names = phone || /\d/.test(term) ? [] : term.split(/\s+/);
  form.reset({
    firstName: names.shift() ?? '',
    lastName: names.join(' '),
    phoneNumber: phone ? term : '',
  });
}

@Component({
  selector: 'app-provisional-fields',
  imports: [ReactiveFormsModule, HlmInputImports],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div [formGroup]="form()" class="grid gap-4">
      <label class="grid gap-2"
        >First name<input hlmInput formControlName="firstName" maxlength="100" autocomplete="off"
      /></label>
      <label class="grid gap-2"
        >Last name<input hlmInput formControlName="lastName" maxlength="100" autocomplete="off"
      /></label>
      <p
        [class.text-destructive]="form().touched && form().hasError('nameRequired')"
        class="text-muted-foreground"
      >
        Enter at least one name.
      </p>
      <label class="grid gap-2"
        >Phone number *
        <input
          hlmInput
          type="tel"
          formControlName="phoneNumber"
          maxlength="32"
          required
          autocomplete="off"
          placeholder="0801 234 5678"
        />
      </label>
      @if (form().controls.phoneNumber.touched && form().controls.phoneNumber.invalid) {
        <p class="text-destructive">Enter a phone number.</p>
      }
    </div>
  `,
})
export class ProvisionalFields {
  readonly form = input.required<ReturnType<typeof provisionalForm>>();
}
