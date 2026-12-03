import { Component } from '@angular/core';
import { HlmSidebarImports } from '@spartan-ng/helm/sidebar';
import { BrandPanel } from '../../../shared/brand-panel/brand-panel';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { RouterModule } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideChevronsUpDown, lucideHeartHandshake, lucideHouse, lucideUserRound, lucideUsers, lucideSettings2, lucideLogOut } from '@ng-icons/lucide';
import { HlmMenubarImports } from '@spartan-ng/helm/menubar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';


@Component({
  imports: [HlmSidebarImports, HlmMenubarImports, HlmDropdownMenuImports, HlmAvatarImports, BrandPanel, HlmSeparator, RouterModule, NgIcon],
  selector: 'app-workspace-sidebar',
  styleUrl: './workspace-sidebar.css',
  templateUrl: './workspace-sidebar.html',
  viewProviders: [provideIcons({ lucideHouse, lucideCalendar, lucideUsers, lucideHeartHandshake, lucideChevronsUpDown, lucideUserRound, lucideSettings2, lucideLogOut })],
})
export class WorkspaceSidebar {
  readonly navItems = [
    {
      label: 'home',
      icon: 'lucideHouse',
      route: '/workspace',
    },
    {
      label: 'attendance',
      icon: 'lucideCalendar',
      route: '/workspace/projects',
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

  isCurrentPage(route: string): boolean {
    return window.location.pathname === route;
  }
}
