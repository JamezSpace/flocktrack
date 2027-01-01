import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterRenderEffect,
  computed,
  untracked,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideCalendarClock,
  lucideRefreshCw,
  lucideUserRoundPlus,
  lucideUserRoundSearch,
  lucideSearch,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import {
  catchError,
  EMPTY,
  firstValueFrom,
  of,
  Subject,
  switchMap,
  timer,
  merge,
  fromEvent,
  interval,
} from 'rxjs';
import { ApiClient } from '../../../../core/api/api-client';
import { CheckInControl } from '../../components/check-in-control/check-in-control';
import {
  AttendanceService,
  memberInitials,
  serviceDetails,
} from '../attendance/services/attendance.service';

interface Candidate {
  id: string;
  name: string;
  kind: 'registered' | 'provisional';
  phoneSuffix: string;
  checkedIn: boolean;
}

@Component({
  selector: 'app-check-in',
  imports: [
    ReactiveFormsModule,
    CheckInControl,
    HlmSheetImports,
    HlmInputImports,
    HlmSpinnerImports,
    HlmButtonImports,
    NgIcon,
  ],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [
    provideIcons({
      lucideUserRoundPlus,
      lucideUserRoundSearch,
      lucideCheck,
      lucideCalendarClock,
      lucideRefreshCw,
      lucideSearch,
      lucideX,
    }),
  ],
})
export class CheckIn {
  private readonly attendance = inject(AttendanceService);
  private readonly revision = signal(0);
  protected readonly context = this.attendance.createOperatorResource(this.revision);
  protected readonly data = computed(() => (this.context.hasValue() ? this.context.value() : null));
  protected readonly current = computed(() => this.data()?.current);
  private readonly currentId = computed(() => this.current()?.id);
  private readonly quick = viewChild.required<HlmSheet>('quick');
  private readonly session = computed(() => {
    const current = this.current();
    return this.data()?.sessions.find((item) =>
      current ? item.id === current.id && !!item.openedAt : !item.openedAt,
    );
  });
  protected readonly action = computed(() => this.attendance.control(this.session()));
  protected readonly details = computed(() => {
    const item = this.current() ?? this.session();
    return item ? serviceDetails(item) : null;
  });
  protected readonly refreshPending = computed(() => this.context.isLoading() && !this.data());
  protected readonly busy = computed(() => this.saving() || this.refreshPending());
  protected readonly notice = signal('');
  protected refresh(message = '') {
    this.clearSearch();
    this.notice.set(message);
    this.revision.update((value) => value + 1);
  }

  private endpoint(path: string, id: string) {
    return '/api/attendance/' + path + '?occurrenceId=' + encodeURIComponent(id);
  }

  private readonly api = inject(ApiClient);
  private readonly searches = new Subject<{ query: string; id: string } | null>();
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
  protected readonly initials = memberInitials;
  protected readonly query = signal('');
  protected readonly checkedInName = signal('');
  protected readonly phoneMatch = signal(false);
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly pendingId = signal('');
  private quickOccurrence = '';
  protected readonly matches = signal<Candidate[]>([]);
  protected readonly confirming = signal('');
  protected readonly form = new FormGroup(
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

  constructor() {
    const document = inject(DOCUMENT);
    merge(interval(20_000), fromEvent(document, 'visibilitychange'), fromEvent(window, 'online'))
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (!document.hidden && !this.context.isLoading() && !this.saving()) this.context.reload();
      });

    // A background refresh must not interrupt typing or switch a form to a new service.
    let previous: string | undefined;
    afterRenderEffect(() => {
      const id = this.currentId();
      untracked(() => {
        if (previous && previous !== id) {
          this.quick().close();
          this.quickOccurrence = '';
          const notice = this.notice();
          this.clearSearch();
          this.notice.set(notice || (id ? 'Service changed. Search again to check in.' : ''));
        }
        previous = id;
        if (id) this.search().nativeElement.focus();
      });
    });
    this.searches
      .pipe(
        switchMap((request) =>
          request
            ? timer(200).pipe(
                switchMap(() =>
                  this.api.post<Candidate[]>(this.endpoint('search', request.id), {
                    query: request.query,
                  }),
                ),
                catchError((error: HttpErrorResponse) => {
                  if (error.status === 409) {
                    this.refresh(
                      'The open service changed. Please check the service before continuing.',
                    );
                    return EMPTY;
                  }
                  return of(null);
                }),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((results) => {
        this.searching.set(false);
        if (!results) this.error.set('Search failed. Please try again.');
        this.matches.set(results ?? []);
      });
  }

  protected updateSearch(value: string) {
    this.notice.set('');
    this.checkedInName.set('');
    this.phoneMatch.set(false);
    this.confirming.set('');
    this.error.set('');
    this.matches.set([]);
    this.query.set(value.trim());
    this.searching.set(!!this.query());
    const id = this.currentId();
    this.searches.next(id && this.query() ? { query: this.query(), id } : null);
  }

  protected clearSearch(value = '') {
    this.updateSearch(value);
    const input = this.search().nativeElement;
    input.value = value;
    input.focus();
  }

  protected open(sheet: HlmSheet) {
    const id = this.currentId();
    if (!id || this.busy()) return;
    this.quickOccurrence = id;
    const term = this.query();
    const phone = /^[+\d ()-]+$/.test(term);
    const names = phone || /\d/.test(term) ? [] : term.split(/\s+/);
    this.form.reset({
      firstName: names.shift() ?? '',
      lastName: names.join(' '),
      phoneNumber: phone ? term : '',
    });
    this.formError.set('');
    sheet.open();
  }

  protected async quickCheckIn(sheet: HlmSheet) {
    const id = this.currentId();
    if (this.busy() || !id || this.quickOccurrence !== id) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { firstName, lastName, phoneNumber } = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set('');
    try {
      await firstValueFrom(
        this.api.post<{ id: string }>(this.endpoint('quick-check-ins', id), {
          firstName: firstName.trim() || null,
          lastName: lastName.trim() || null,
          phoneNumber: phoneNumber.trim(),
        }),
      );
      if (id !== this.currentId()) return;
      sheet.close();
      this.clearSearch();
      this.checkedInName.set([firstName.trim(), lastName.trim()].filter(Boolean).join(' '));
    } catch (error) {
      if (id !== this.currentId()) return;
      if (error instanceof HttpErrorResponse && error.status === 409) {
        sheet.close();
        if (error.error?.message === 'Check-in is not open for this occurrence.') {
          this.refresh('Check-in changed. Review the current service before continuing.');
          return;
        }
        this.clearSearch(phoneNumber);
        this.phoneMatch.set(true);
      } else {
        this.formError.set(
          error instanceof HttpErrorResponse && error.status === 400
            ? 'Enter a valid phone number and at least one name.'
            : 'Could not confirm attendance. Search by phone before retrying.',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async checkIn(member: Candidate) {
    const id = this.currentId();
    if (!id || member.checkedIn || this.busy() || !this.matches().includes(member)) return;
    if (member.kind === 'provisional' && this.confirming() !== member.id) {
      this.confirming.set(member.id);
      return;
    }
    this.saving.set(true);
    this.pendingId.set(member.id);
    try {
      await firstValueFrom(
        this.api.post<{ id: string }>(this.endpoint('check-ins', id), {
          id: member.id,
          kind: member.kind,
        }),
      );
      if (id !== this.currentId()) return;
      this.clearSearch();
      this.checkedInName.set(member.name);
    } catch (error) {
      if (id !== this.currentId()) return;
      if (error instanceof HttpErrorResponse && error.status === 409) {
        const reason = error.error?.message;
        if (reason === 'Check-in is not open for this occurrence.') {
          this.refresh('Check-in changed. Review the current service before continuing.');
        } else if (reason === 'Already checked in for this service.') {
          this.matches.update((rows) =>
            rows.map((row) => (row === member ? { ...row, checkedIn: true } : row)),
          );
          this.error.set('');
          this.notice.set(member.name + ' is already checked in.');
        } else {
          this.updateSearch(this.query());
          this.error.set('This entry changed. Review the updated results.');
        }
      } else {
        this.updateSearch(this.query());
        this.error.set('Could not confirm attendance. Check the results before retrying.');
      }
    } finally {
      this.pendingId.set('');
      this.saving.set(false);
    }
  }
}
