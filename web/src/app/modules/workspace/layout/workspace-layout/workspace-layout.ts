import { MobileHeader } from '../../components/mobile-header/mobile-header';
import { MobileBottomNavComponent } from '../../components/mobile-nav-bar/mobile-nav-bar';
import { workspaceIcons, workspaceNavigation } from '../../workspace-navigation';
import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmMenubarImports } from '@spartan-ng/helm/menubar';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSidebarImports, HlmSidebarService } from '@spartan-ng/helm/sidebar';
import { BrandPanel } from '../../../shared/brand-panel/brand-panel';
import {
  lucideChevronsUpDown,
  lucideLogOut,
  lucideSettings2,
  lucideUserRound,
} from '@ng-icons/lucide';

@Component({
  imports: [
    MobileHeader,
    MobileBottomNavComponent,
    HlmSidebarImports,
    HlmMenubarImports,
    HlmDropdownMenuImports,
    HlmAvatarImports,
    BrandPanel,
    HlmSeparator,
    RouterModule,
    NgIcon,
  ],
  selector: 'app-workspace-layout',
  styleUrl: './workspace-layout.css',
  templateUrl: './workspace-layout.html',
  viewProviders: [
    provideIcons({
      ...workspaceIcons,
      lucideChevronsUpDown,
      lucideUserRound,
      lucideSettings2,
      lucideLogOut,
    }),
  ],
})
export class WorkspaceLayout {
  protected readonly sidebar = inject(HlmSidebarService);
  readonly navItems = workspaceNavigation;
}
