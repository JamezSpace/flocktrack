import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideLayers,
  lucideCalendarClock,
  lucideCalendar,
  lucidePlus,
  lucideSearch,
  lucideEllipsisVertical,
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

import { HlmTableImports } from '@spartan-ng/helm/table';
import {
  tabs,
  weekdays,
  localDate,
  localTime,
  displayRow,
  type ServiceType,
  type Schedule,
  type Occurrence,
  type Action,
  type Entry,
} from './service-configuration.model';

const endpoint = '/api/attendance/';
type Tab = (typeof tabs)[number]['key'];

@Component({
  selector: 'app-service-configuration',
  templateUrl: './service-configuration.html',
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
    HlmTableImports,
  ],
  viewProviders: [
    provideIcons({
      lucideCalendarClock,
      lucideCalendar,
      lucideLayers,
      lucideSearch,
      lucidePlus,
      lucideEllipsisVertical,
    }),
  ],
})
export class ServiceConfiguration {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  private readonly permissions = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.permissions : [];
  });
  readonly tabs = tabs;
  readonly weekdays = weekdays;
  readonly active = signal<Tab>('schedules');
  readonly query = signal('');
  readonly filter = signal('');
  readonly action = signal<Action>('create');
  readonly editing = signal<Entry | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly labels = {
    create: 'Add',
    update: 'Edit',
    revise: 'Revise',
    discontinue: 'Discontinue',
    reschedule: 'Reschedule',
    cancel: 'Cancel',
  };
  readonly destructive = computed(
    () => this.action() === 'cancel' || this.action() === 'discontinue',
  );
  readonly title = computed(
    () => this.labels[this.action()] + ' ' + tabs.find((t) => t.key === this.active())!.singular,
  );
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    code: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    serviceTypeId: new FormControl('', { nonNullable: true }),
    weekday: new FormControl('', { nonNullable: true }),
    date: new FormControl('', { nonNullable: true }),
    startTime: new FormControl('', { nonNullable: true }),
    endTime: new FormControl('', { nonNullable: true }),
    endDate: new FormControl('', { nonNullable: true }),
    reason: new FormControl('', { nonNullable: true }),
  });
  can(action: Action | 'read', key: Tab = this.active()) {
    return this.permissions().includes('attendance.' + key.replace('-', '_') + '.' + action);
  }
  readonly types = this.api.getResource<ServiceType[]>(() =>
    this.can('read', 'service-types') ? { url: endpoint + 'service-types' } : undefined,
  );
  readonly schedules = this.api.getResource<Schedule[]>(() =>
    this.active() === 'schedules' && this.can('read') ? { url: endpoint + 'schedules' } : undefined,
  );
  readonly occurrences = this.api.getResource<Occurrence[]>(() =>
    this.active() === 'occurrences' && this.can('read')
      ? { url: endpoint + 'occurrences' }
      : undefined,
  );
  readonly current = computed(() =>
    this.active() === 'schedules'
      ? this.schedules
      : this.active() === 'occurrences'
        ? this.occurrences
        : this.types,
  );
  readonly services = computed(() => (this.types.hasValue() ? this.types.value() : []));
  readonly available = computed(() => this.services().filter((t) => t.isActive));
  readonly names = computed(() => new Map(this.services().map((t) => [t.id, t])));
  readonly typeLabel = (id: string) => this.names().get(id)?.name ?? 'All service types';
  readonly dayLabel = (day: string) => weekdays[Number(day) - 1] ?? '';
  readonly rows = computed(() => {
    const data = this.current();
    const entries: Entry[] = data.error() ? [] : (data.value() ?? []);
    const query = this.query().trim().toLowerCase();
    return entries
      .filter(
        (item) =>
          !this.filter() || !('serviceTypeId' in item) || item.serviceTypeId === this.filter(),
      )
      .map((item) =>
        displayRow(item, this.names().get('serviceTypeId' in item ? item.serviceTypeId : item.id)),
      )
      .filter((row) => [...row.cells, row.status].join(' ').toLowerCase().includes(query))
      .map((row) => ({ ...row, actions: row.actions.filter((action) => this.can(action)) }));
  });

  selectTab(key: string) {
    const tab = tabs.find((t) => t.key === key);
    if (!tab || tab.key === this.active()) return;
    this.active.set(tab.key);
    this.query.set('');
    this.filter.set('');
    this.notice.set('');
  }

  retry() {
    if (this.types.error()) this.types.reload();
    if (this.current() !== this.types && this.current().error()) this.current().reload();
  }

  open(sheet: HlmSheet, action: Action = 'create', entry: Entry | null = null) {
    this.error.set('');
    this.notice.set('');
    this.action.set(action);
    this.editing.set(entry);
    const start =
      entry && 'scheduledStartAt' in entry && entry.scheduledStartAt
        ? new Date(entry.scheduledStartAt)
        : null;
    const end =
      entry && 'scheduledEndAt' in entry && entry.scheduledEndAt
        ? new Date(entry.scheduledEndAt)
        : null;
    const schedule = entry && 'weekday' in entry ? entry : null;
    this.form.reset({
      name:
        entry && 'name' in entry ? entry.name : entry ? this.typeLabel(entry.serviceTypeId) : '',
      description: entry && 'description' in entry ? (entry.description ?? '') : '',
      serviceTypeId:
        entry && 'serviceTypeId' in entry
          ? entry.serviceTypeId
          : (this.available().find((t) => t.id === this.filter())?.id ?? ''),
      weekday: schedule ? String(schedule.weekday) : '',
      date: start ? localDate.format(start) : '',
      endDate:
        end && start && localDate.format(start) !== localDate.format(end)
          ? localDate.format(end)
          : '',
      startTime: start ? localTime.format(start) : (schedule?.startTime ?? ''),
      endTime: end ? localTime.format(end) : (schedule?.endTime ?? ''),
    });
    sheet.open();
  }

  async save(sheet: HlmSheet) {
    const action = this.action();
    if (this.saving() || !this.can(action)) return;
    const input = this.form.getRawValue();
    const name = input.name.trim();
    const entry = this.editing();
    let url = endpoint + this.active();
    if (entry) url += '/' + entry.id + (action === 'update' ? '' : '/' + action);
    let body: object = {};
    if (action === 'cancel') {
      if (!input.reason.trim()) return this.error.set('Enter a cancellation reason.');
      body = { reason: input.reason.trim() };
    } else if (action !== 'discontinue') {
      if (this.active() === 'service-types') {
        if (!name) return this.error.set('Enter a service type name.');
        if (!entry && !/^[a-z][a-z0-9-]{0,63}$/.test(input.code))
          return this.error.set(
            'Use a lowercase code beginning with a letter, with digits or hyphens if needed.',
          );
        body = {
          name,
          description: input.description.trim(),
          ...(!entry ? { code: input.code } : {}),
        };
      } else {
        const { serviceTypeId, date, startTime, endTime, weekday } = input;
        if (!serviceTypeId || !date || !startTime || !endTime)
          return this.error.set('Select a service type, date and both times.');
        if (this.active() === 'schedules') {
          if (!weekday || startTime >= endTime)
            return this.error.set('Select a weekday and an end time after the start time.');
          body = {
            ...(!entry ? { serviceTypeId } : {}),
            weekday: Number(weekday),
            effectiveFrom: date,
            startTime,
            endTime,
          };
        } else {
          const scheduledStartAt = date + 'T' + startTime + ':00+01:00';
          const scheduledEndAt = (input.endDate || date) + 'T' + endTime + ':00+01:00';
          if (scheduledEndAt <= scheduledStartAt) return this.error.set('End must follow start.');
          body = {
            ...(!entry ? { serviceTypeId, ...(name ? { name } : {}) } : {}),
            scheduledStartAt,
            scheduledEndAt,
          };
        }
      }
    }
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        action === 'update' ? this.api.patch(url, body) : this.api.post(url, body),
      );
      sheet.close();
      this.query.set('');
      this.filter.set('');
      this.current().reload();
      this.notice.set(
        {
          create: 'Added successfully.',
          update: 'Service type updated.',
          revise: 'Schedule revised.',
          discontinue: 'Discontinued successfully.',
          reschedule: 'Occurrence rescheduled.',
          cancel: 'Occurrence cancelled.',
        }[action],
      );
    } catch (error) {
      this.error.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? error.error?.message || 'This change conflicts with the current calendar.'
          : 'Could not save changes. Check the details and try again.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
