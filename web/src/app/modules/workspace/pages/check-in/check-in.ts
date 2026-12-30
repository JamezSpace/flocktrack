import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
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
import { lucideCheck, lucideUserRoundPlus, lucideUserRoundSearch, lucideSearch, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { catchError, EMPTY, firstValueFrom, of, Subject, switchMap, timer } from 'rxjs';
import { ApiClient } from '../../../../core/api/api-client';
import { memberInitials } from '../attendance/services/attendance.service';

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
    HlmSheetImports,
    HlmInputImports,
    HlmSpinnerImports,
    HlmButtonImports,
    NgIcon,
  ],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [provideIcons({ lucideUserRoundPlus, lucideUserRoundSearch, lucideCheck, lucideSearch, lucideX })],
})
export class CheckIn {
  private readonly api = inject(ApiClient);
  private readonly searches = new Subject<string>();
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
  protected readonly initials = memberInitials;
  protected readonly query = signal('');
  protected readonly confirmation = signal('');
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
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
    afterNextRender(() => this.search().nativeElement.focus());
    this.searches
      .pipe(
        switchMap((query) =>
          query
            ? timer(200).pipe(
                switchMap(() => this.api.post<Candidate[]>('/api/attendance/search', { query })),
                catchError(() => of(null)),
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
    this.confirmation.set('');
    this.confirming.set('');
    this.error.set('');
    this.matches.set([]);
    this.query.set(value.trim());
    this.searching.set(!!this.query());
    this.searches.next(this.query());
  }

  protected clearSearch(value = '') {
    this.updateSearch(value);
    const input = this.search().nativeElement;
    input.value = value;
    input.focus();
  }

  protected open(sheet: HlmSheet) {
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
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { firstName, lastName, phoneNumber } = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set('');
    try {
      await firstValueFrom(
        this.api.post('/api/attendance/quick-check-ins', {
          firstName: firstName.trim() || null,
          lastName: lastName.trim() || null,
          phoneNumber: phoneNumber.trim(),
        }),
      );
      sheet.close();
      this.clearSearch();
      this.confirmation.set(
        [firstName.trim(), lastName.trim()].filter(Boolean).join(' ') + ' checked in',
      );
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        sheet.close();
        this.clearSearch(phoneNumber);
        this.confirmation.set('Phone number found. Confirm the attendee below.');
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
    if (member.checkedIn || this.saving()) return;
    if (member.kind === 'provisional' && this.confirming() !== member.id) {
      this.confirming.set(member.id);
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.post('/api/attendance/check-ins', { id: member.id, kind: member.kind }),
      );
      this.clearSearch();
      this.confirmation.set(member.name + ' checked in');
    } catch (error) {
      this.updateSearch(this.query());
      this.error.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'This entry has changed or was already checked in. Review the results.'
          : 'Could not confirm attendance. Check the results before retrying.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
