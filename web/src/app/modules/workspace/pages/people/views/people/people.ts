import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowDownUp,
  lucideArrowUp,
  lucideCalendarDays,
  lucideChevronLeft,
  lucideChevronRight,
  lucideCrown,
  lucideEllipsis,
  lucideListFilter,
  lucidePlus,
  lucideSearch,
  lucideShieldCheck,
  lucideUserRoundCheck,
  lucideUsers,
} from '@ng-icons/lucide';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmFieldImports } from "@spartan-ng/helm/field";
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { createPageArray, HlmPaginationImports } from '@spartan-ng/helm/pagination';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmButtonGroupImports } from '@spartan-ng/helm/button-group';
import type { MemberClassification, MemberStatus, PeopleMember } from '../../models/people-member.model';
import { PeopleService } from '../../services/people.service';

type DirectoryCategory = 'all' | 'Worker' | 'Leader' | 'Inactive';
type NameSort = 'none' | 'ascending' | 'descending';

@Component({
  imports: [
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
    ReactiveFormsModule,
    NgIcon,
    HlmAvatarImports,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmFieldImports,
    HlmInputGroupImports,
    HlmPaginationImports,
    HlmSelectImports,
    HlmSheetImports,
    HlmButtonGroupImports,
  ],
  selector: 'app-people',
  styleUrl: './people.css',
  templateUrl: './people.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [
    provideIcons({
      lucideArrowDown,
      lucideArrowDownUp,
      lucideArrowUp,
      lucideCalendarDays,
      lucideChevronLeft,
      lucideChevronRight,
      lucideCrown,
      lucideEllipsis,
      lucideListFilter,
      lucidePlus,
      lucideSearch,
      lucideShieldCheck,
      lucideUserRoundCheck,
      lucideUsers,
    }),
  ],
})
export class People {
  private readonly peopleService = inject(PeopleService);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly nameCollator = new Intl.Collator(undefined, { sensitivity: 'base' });
  private readonly PAGE_SIZE = 10;

  protected readonly categories: readonly { value: DirectoryCategory; label: string }[] = [
    { value: 'all', label: 'All Members' },
    { value: 'Worker', label: 'Workers' },
    { value: 'Leader', label: 'Leaders' },
    { value: 'Inactive', label: 'Inactive' },
  ];
  protected readonly classifications: readonly MemberClassification[] = ['Member', 'Worker', 'Leader'];
  protected readonly statuses: readonly MemberStatus[] = ['Active', 'Inactive'];
  protected readonly classificationIcons: Record<MemberClassification, string> = {
    Member: 'lucideUsers',
    Worker: 'lucideCrown',
    Leader: 'lucideShieldCheck',
  };

  protected readonly category = signal<DirectoryCategory>('all');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<MemberStatus | null>(null);
  protected readonly unitFilter = signal<string | null>(null);
  protected readonly filtersOpen = signal(false);
  protected readonly nameSort = signal<NameSort>('none');
  protected readonly selectedMember = signal<PeopleMember | null>(null);
  protected readonly announcement = signal('');

  protected readonly memberForm = this.formBuilder.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    phone: ['', [Validators.required, Validators.pattern(/^\+?[\d ()-]*\d[\d ()-]*$/)]],
    classification: this.formBuilder.control<MemberClassification>('Member'),
    unit: ['General', [Validators.required, Validators.pattern(/\S/)]],
  });

  protected readonly units = computed(() =>
    Array.from(new Set(this.peopleService.members().map((member) => member.unit))).sort(),
  );
  protected readonly filterCount = computed(
    () => Number(this.unitFilter() !== null) + Number(this.statusFilter() !== null),
  );
  protected readonly summary = computed(() => {
    const members = this.peopleService.members();
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    now.setUTCDate(now.getUTCDate() - 30);
    const recentCutoff = now.toISOString().slice(0, 10);

    return [
      { label: 'Total Members', icon: 'lucideUsers', tone: 'total', count: members.length },
      {
        label: 'Active',
        icon: 'lucideUserRoundCheck',
        tone: 'active',
        count: members.filter((member) => member.status === 'Active').length,
      },
      {
        label: 'Workers',
        icon: 'lucideCrown',
        tone: 'workers',
        count: members.filter((member) => member.classification === 'Worker').length,
      },
      {
        label: 'New (30 days)',
        icon: 'lucideCalendarDays',
        tone: 'recent',
        count: members.filter((member) => member.joinedOn > recentCutoff && member.joinedOn <= today).length,
      },
    ];
  });

  protected readonly filteredMembers = computed(() => {
    const query = this.searchQuery().trim().toLowerCase().replace(/\s+/g, ' ');
    const phoneQuery = /^[+\d ()-]+$/.test(query) ? query.replace(/\D/g, '') : '';
    const category = this.category();
    const status = this.statusFilter();
    const unit = this.unitFilter();
    const sort = this.nameSort();

    const members = this.peopleService.members().filter((member) => {
      if (category === 'Inactive' && member.status !== 'Inactive') return false;
      if ((category === 'Worker' || category === 'Leader') && member.classification !== category) {
        return false;
      }
      if ((status !== null && member.status !== status) || (unit !== null && member.unit !== unit)) {
        return false;
      }

      return (
        member.name.toLowerCase().includes(query) ||
        member.id.toLowerCase().includes(query) ||
        (phoneQuery !== '' && member.phone.replace(/\D/g, '').includes(phoneQuery))
      );
    });

    if (sort === 'none') return members;
    const direction = sort === 'ascending' ? 1 : -1;
    return members.sort((left, right) => direction * this.nameCollator.compare(left.name, right.name));
  });

  protected readonly page = linkedSignal({ source: this.filteredMembers, computation: () => 1 });
  protected readonly pageCount = computed(() => Math.ceil(this.filteredMembers().length / this.PAGE_SIZE));
  protected readonly pageOffset = computed(() => (this.page() - 1) * this.PAGE_SIZE);
  protected readonly pageMembers = computed(() =>
    this.filteredMembers().slice(this.pageOffset(), this.pageOffset() + this.PAGE_SIZE),
  );
  protected readonly pageLinks = computed(() =>
    createPageArray(this.page(), this.PAGE_SIZE, this.filteredMembers().length, 5),
  );

  protected selectCategory(category: DirectoryCategory): void {
    this.category.set(category);
    if (category === 'Inactive') this.statusFilter.set(null);
  }

  protected selectStatus(status: string | null | undefined): void {
    this.statusFilter.set(this.statuses.find((option) => option === status) ?? null);
  }

  protected clearFilters(): void {
    this.category.set('all');
    this.searchQuery.set('');
    this.statusFilter.set(null);
    this.unitFilter.set(null);
  }

  protected toggleNameSort(): void {
    this.nameSort.update((sort) => (sort === 'ascending' ? 'descending' : 'ascending'));
  }

  protected goToPage(page: number): void {
    if (page >= 1 && page <= this.pageCount()) this.page.set(page);
  }

  protected initials(name: string): string {
    const parts = name.trim().split(/\s+/);
    const first = parts[0];
    const last = parts.at(-1);
    return (parts.length > 1 ? first.charAt(0) + (last?.charAt(0) ?? '') : first.slice(0, 2)).toUpperCase();
  }

  protected viewMember(member: PeopleMember, sheet: HlmSheet): void {
    this.selectedMember.set(member);
    sheet.open();
  }

  protected addMember(sheet: HlmSheet): void {
    if (this.memberForm.invalid) {
      this.memberForm.markAllAsTouched();
      return;
    }

    const member = this.peopleService.addMember(this.memberForm.getRawValue());
    this.memberForm.reset();
    this.clearFilters();
    this.nameSort.set('none');
    this.announcement.set(`${member.name} added to the directory.`);
    sheet.close();
  }
}
