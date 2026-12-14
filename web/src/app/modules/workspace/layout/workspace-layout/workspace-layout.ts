import { Component, inject } from '@angular/core';
import { type IsActiveMatchOptions, RouterModule } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmMenubarImports } from '@spartan-ng/helm/menubar';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSidebarImports, HlmSidebarService } from '@spartan-ng/helm/sidebar';
import { BrandPanel } from '../../../shared/brand-panel/brand-panel';
import { lucideCalendar, lucideChevronsUpDown, lucideHeartHandshake, lucideHouse, lucideLogOut, lucideSettings2, lucideUserRound, lucideUsers } from '@ng-icons/lucide';

@Component({
  imports: [HlmSidebarImports, HlmMenubarImports, HlmDropdownMenuImports, HlmAvatarImports, BrandPanel, HlmSeparator, RouterModule, NgIcon],
  selector: 'app-workspace-layout',
  styleUrl: './workspace-layout.css',
  templateUrl: './workspace-layout.html',
  viewProviders: [
    provideIcons({ lucideHouse, lucideCalendar, lucideUsers, lucideHeartHandshake, lucideChevronsUpDown, lucideUserRound, lucideSettings2, lucideLogOut })
  ]
})
export class WorkspaceLayout {
  protected readonly sidebar = inject(HlmSidebarService);
  protected readonly exactLinkMatch: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  protected readonly attendanceLinkMatch: IsActiveMatchOptions = {
    ...this.exactLinkMatch,
    paths: 'subset',
  };

  readonly navItems = [
    {
      label: 'home',
      icon: 'lucideHouse',
      route: '/workspace',
    },
    {
      label: 'attendance',
      icon: 'lucideCalendar',
      route: '/workspace/attendance',
    },
    {
      label: 'people',
      icon: 'lucideUsers',
      route: '/workspace/people',
    },
    {
      label: 'follow-up',
      icon: 'lucideHeartHandshake',
      route: '/workspace/follow-up',
    },
  ];
}
