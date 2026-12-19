import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideCheck, lucideSearch, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AttendanceService, memberInitials } from '../attendance/services/attendance.service';
import type { PeopleMember } from '../people/models/people-member.model';
import { PeopleService } from '../people/services/people.service';

@Component({
  selector: 'app-check-in',
  imports: [HlmButtonImports, NgIcon, RouterLink],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [provideIcons({ lucideArrowLeft, lucideCheck, lucideSearch, lucideX })],
})
export class CheckIn {
  private readonly attendance = inject(AttendanceService);
  private readonly people = inject(PeopleService);
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
  protected readonly service = this.attendance.activeService;
  protected readonly initials = memberInitials;
  protected readonly query = signal('');
  protected readonly confirmation = signal('');
  protected readonly checkedIds = computed(
    () => new Set(this.service().checkIns.map((row) => row.memberId)),
  );
  protected readonly matches = computed(() => {
    const term = this.query().trim().toLowerCase().replace(/\s+/g, ' ');
    if (!term) return [];
    return this.people
      .members()
      .filter(
        (member) =>
          member.status === 'Active' &&
          (member.name.toLowerCase().includes(term) || member.id.toLowerCase().includes(term)),
      );
  });

  constructor() {
    afterNextRender(() => this.search().nativeElement.focus());
  }

  protected updateSearch(value: string): void {
    this.confirmation.set('');
    this.query.set(value);
  }

  protected clearSearch(): void {
    this.updateSearch('');
    const input = this.search().nativeElement;
    input.value = '';
    input.focus();
  }

  protected checkIn(member: PeopleMember): void {
    if (!this.attendance.checkIn(member)) return;
    this.clearSearch();
    this.confirmation.set(member.name + ' checked in');
  }
}
