import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideLandmark,
  lucideGraduationCap,
  lucideBuilding2,
  lucidePlus,
  lucideSearch,
  lucideEllipsisVertical,
  lucidePencil,
} from '@ng-icons/lucide';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../core/api/api-client';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';

interface NamedRecord {
  id: string;
  name: string;
  isActive: boolean;
}
interface Department extends NamedRecord {
  facultyId: string;
  programmeDurationYears: number;
}
interface Hall extends NamedRecord {
  residenceType: 'PUBLIC_HALL' | 'PRIVATE_HALL';
}
interface Directory {
  faculties: NamedRecord[];
  departments: Department[];
  halls: Hall[];
}
type Entry = NamedRecord | Department | Hall;
const endpoint = '/api/people/reference-data';
const tabs = [
  {
    key: 'faculties',
    label: 'Faculties',
    singular: 'Faculty',
    icon: 'lucideLandmark',
    description: 'Manage faculties and their departments.',
  },
  {
    key: 'departments',
    label: 'Departments',
    singular: 'Department',
    icon: 'lucideGraduationCap',
    description: 'Manage departments and their standard programme durations.',
  },
  {
    key: 'halls',
    label: 'Residence halls',
    singular: 'Residence hall',
    icon: 'lucideBuilding2',
    description: 'Manage public and private halls of residence.',
  },
] as const;

@Component({
  selector: 'app-reference-data',
  templateUrl: './reference-data.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmTabsImports,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmInputImports,
    HlmSelectImports,
    HlmSheetImports,
    HlmSpinnerImports,
  ],
  viewProviders: [
    provideIcons({
      lucideLandmark,
      lucideGraduationCap,
      lucideBuilding2,
      lucidePlus,
      lucideSearch,
      lucideEllipsisVertical,
      lucidePencil,
    }),
  ],
})
export class ReferenceData {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  private readonly permissions = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.permissions : [];
  });
  readonly canRead = computed(() => this.permissions().includes('people.reference_data.read'));
  readonly canManage = computed(() => this.permissions().includes('people.reference_data.manage'));
  readonly data = this.api.getResource<Directory>(() =>
    this.canRead() ? { url: endpoint } : undefined,
  );
  readonly tabs = tabs;
  readonly active = signal<keyof Directory>('departments');
  readonly query = signal('');
  readonly faculty = signal('');
  readonly page = signal(0);
  readonly pageSize = 10;
  readonly editing = signal<Entry | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly hallTypes = { PUBLIC_HALL: 'Public hall', PRIVATE_HALL: 'Private hall' };
  readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    facultyId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    programmeDurationYears: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(32767),
      Validators.pattern(/^\d+$/),
    ]),
    residenceType: new FormControl<Hall['residenceType'] | null>(null, Validators.required),
  });

  readonly directory = computed(() => (this.data.hasValue() ? this.data.value() : undefined));
  readonly faculties = computed(() => this.directory()?.faculties ?? []);
  readonly available = computed(() => this.faculties().filter((item) => item.isActive));
  readonly facultyNames = computed(
    () => new Map(this.faculties().map((item) => [item.id, item.name])),
  );
  readonly facultyLabel = (id: string) => this.facultyNames().get(id) ?? 'All faculties';
  readonly residenceLabel = (type: Hall['residenceType']) => this.hallTypes[type];
  readonly counts = computed(() => {
    const counts = new Map<string, number>();
    for (const { facultyId } of this.directory()?.departments ?? [])
      counts.set(facultyId, (counts.get(facultyId) ?? 0) + 1);
    return counts;
  });
  readonly matches = computed(() => {
    const entries: Entry[] = this.directory()?.[this.active()] ?? [];
    const term = this.query().trim().toLowerCase();
    return entries.filter((item) => {
      if ('facultyId' in item && this.faculty() && item.facultyId !== this.faculty()) return false;
      return item.name.toLowerCase().includes(term);
    });
  });
  readonly start = computed(() => this.page() * this.pageSize);
  readonly rows = computed(() => this.matches().slice(this.start(), this.start() + this.pageSize));

  selectTab(key: string) {
    const tab = tabs.find((item) => item.key === key);
    if (!tab || this.active() === key) return;
    this.active.set(tab.key);
    this.query.set('');
    this.faculty.set('');
    this.notice.set('');
    this.page.set(0);
  }

  open(sheet: HlmSheet, entry: Entry | null = null) {
    this.editing.set(entry);
    this.error.set('');
    const controls = this.form.controls;
    if (this.active() === 'departments') {
      controls.facultyId.enable();
      controls.programmeDurationYears.enable();
    } else {
      controls.facultyId.disable();
      controls.programmeDurationYears.disable();
    }
    if (this.active() === 'halls') controls.residenceType.enable();
    else controls.residenceType.disable();

    this.form.reset({
      name: entry?.name ?? '',
      facultyId: entry && 'facultyId' in entry ? entry.facultyId : this.faculty(),
      programmeDurationYears:
        entry && 'programmeDurationYears' in entry ? entry.programmeDurationYears : null,
      residenceType: entry && 'residenceType' in entry ? entry.residenceType : null,
    });
    sheet.open();
  }

  async save(sheet: HlmSheet) {
    if (!this.canManage() || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const entry = this.editing();
    const input = {
      ...this.form.value,
      kind: this.active(),
      name: this.form.controls.name.value.trim(),
    };
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        entry ? this.api.patch(endpoint + '/' + entry.id, input) : this.api.post(endpoint, input),
      );
      this.notice.set(input.name + (entry ? ' updated.' : ' added.'));
      this.query.set('');
      this.faculty.set('');
      this.page.set(0);
      this.data.reload();
      sheet.close();
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.error.set(
        status === 409 && error instanceof HttpErrorResponse
          ? (error.error?.message ?? 'This change conflicts with an existing record.')
          : status === 404
            ? 'The record or faculty is no longer available. Refresh and try again.'
            : status === 403
              ? 'You do not have permission to manage these records.'
              : 'Could not save the record. Please try again.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
