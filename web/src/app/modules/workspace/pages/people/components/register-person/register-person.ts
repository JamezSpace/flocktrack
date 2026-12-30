import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { ApiClient } from '../../../../../../core/api/api-client';
import type { Directory } from '../../../reference-data/reference-data.model';
import type { PeopleMember, Registration } from '../../models/people-member.model';
import { PeopleService } from '../../services/people.service';

@Component({
  selector: 'app-register-person',
  templateUrl: './register-person.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmInputImports,
    HlmSelectImports,
    HlmSheetImports,
    HlmSpinnerImports,
  ],
  viewProviders: [provideIcons({ lucidePlus })],
})
export class RegisterPerson {
  private readonly api = inject(ApiClient);
  private readonly people = inject(PeopleService);
  readonly contact = input<{firstName:string|null; lastName:string|null; phoneNumber:string}>();
  readonly registered = output<PeopleMember>();
  readonly saving = signal(false);
  readonly error = signal('');
  readonly opened = signal(false);
  readonly references = this.api.getResource<Directory>(() =>
    this.opened() && this.people.canRegister() ? { url: '/api/people/reference-data' } : undefined,
  );
  readonly directory = computed(() =>
    this.references.hasValue() ? this.references.value() : undefined,
  );
  readonly departments = computed(() => {
    const data = this.directory();
    if (!data) return [];
    const faculties = new Map(data.faculties.filter((f) => f.isActive).map((f) => [f.id, f.name]));

    return data.departments
      .filter((d) => d.isActive && faculties.has(d.facultyId))
      .map((d) => ({ ...d, label: d.name + ' · ' + faculties.get(d.facultyId) }));
  });
  readonly residenceTypes = {
    PUBLIC_HALL: 'Public hall',
    PRIVATE_HALL: 'Private hall',
    OFF_CAMPUS: 'Off campus',
  };
  readonly form = new FormGroup({
    firstName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/\S/), Validators.required, Validators.maxLength(100)],
    }),
    lastName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/\S/), Validators.required, Validators.maxLength(100)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^\+?[\d ()-]*\d[\d ()-]*$/),
        Validators.maxLength(32),
      ],
    }),
    gender: new FormControl<Registration['gender'] | null>(null, Validators.required),
    student: new FormControl(false, { nonNullable: true }),
    department: new FormControl(''),
    level: new FormControl<number | null>(null),
    residence: new FormControl<keyof typeof this.residenceTypes | null>(null, Validators.required),
    hall: new FormControl(''),
    address: new FormControl('', { nonNullable: true }),
  });
  readonly residence = toSignal(this.form.controls.residence.valueChanges);
  readonly halls = computed(
    () =>
      this.directory()?.halls.filter((h) => h.isActive && h.residenceType === this.residence()) ??
      [],
  );
  readonly hallLabel = (id: string) => this.halls().find((h) => h.id === id)?.name ?? '';
  readonly departmentLabel = (id: string) =>
    this.departments().find((d) => d.id === id)?.label ?? '';
  readonly residenceLabel = (type: keyof typeof this.residenceTypes) => this.residenceTypes[type];

  open(sheet: HlmSheet) {
    const contact = this.contact();
    this.form.reset({firstName:contact?.firstName ?? '',lastName:contact?.lastName ?? '',phone:contact?.phoneNumber ?? ''});
    this.error.set('');
    this.opened.set(true);
    sheet.open();
  }

  async save(sheet: HlmSheet) {
    if (this.saving() || !this.people.canRegister()) return;

    const {
      firstName,
      lastName,
      phone,
      gender,
      student,
      department,
      level,
      residence,
      hall,
      address,
    } = this.form.getRawValue();

    if (this.form.invalid || !gender || !residence) {
      this.form.markAllAsTouched();
      this.error.set('Enter both names, a phone number, gender and residence type.');

      return;
    }

    let academic: Registration['academic'] = { isUiStudent: false };
    if (student) {
      const selected = this.departments().find((d) => d.id === department);
      if (
        !selected ||
        !level ||
        level < 100 ||
        level % 100 ||
        level > selected.programmeDurationYears * 100
      ) {
        this.error.set(
          'Select a department and a valid level for the programme, such as 100 or 200.',
        );
        return;
      }

      academic = { isUiStudent: true, departmentId: selected.id, currentLevel: level };
    }

    let home: Registration['residence'];
    if (residence === 'OFF_CAMPUS') {
      if (!address.trim()) {
        this.error.set('Enter the off-campus address.');
        return;
      }

      home = { residenceType: residence, address: address.trim() };
    } else {
      if (!hall || !this.halls().some((h) => h.id === hall)) {
        this.error.set('Choose an active hall.');
        return;
      }

      home = { residenceType: residence, hallId: hall };
    }

    this.saving.set(true);
    this.error.set('');

    try {
      const visitor = await this.people.registerPerson({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        gender,
        academic,
        residence: home,
        phoneNumbers: [{ phoneNumber: phone.trim(), isPrimary: true }],
      });

      if (visitor) this.registered.emit(visitor);
      sheet.close();
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      
      this.error.set(
        status === 409
          ? 'This phone number is already registered.'
          : status === 403
            ? 'You do not have permission to register people.'
            : status === 400
              ? 'Check the phone number and registration details.'
              : 'Could not confirm registration. Check the directory before retrying.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
