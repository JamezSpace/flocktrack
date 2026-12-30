import { MobileHeader } from '../../components/mobile-header/mobile-header';
import { MobileBottomNavComponent } from '../../components/mobile-nav-bar/mobile-nav-bar';
import { workspaceIcons, WorkspaceNavigation } from '../../workspace-navigation';
import { environment } from '../../../../../environments/environment';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { Component, computed, inject, signal } from '@angular/core';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { Router, RouterModule } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmMenubarImports } from '@spartan-ng/helm/menubar';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSidebarImports, HlmSidebarService } from '@spartan-ng/helm/sidebar';
import { BrandPanel } from '../../../shared/brand-panel/brand-panel';
import {
  lucideChevronLeft,
  lucideChevronsUpDown,
  lucideLogOut,
  lucideSettings2,
  lucideUserRound,
} from '@ng-icons/lucide';
import { hlmH3 } from '@spartan-ng/helm/typography';

@Component({
  imports: [
    HlmAlertDialogImports,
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
      lucideChevronLeft,
      lucideChevronsUpDown,
      lucideUserRound,
      lucideSettings2,
      lucideLogOut,
    }),
  ],
})
export class WorkspaceLayout {
  protected readonly sidebar = inject(HlmSidebarService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly signingOut = signal(false);
  readonly signOutError = signal('');
  readonly navigation = inject(WorkspaceNavigation);
  readonly hlmH3 = hlmH3;

  readonly account = computed(() => {
    const state = this.auth.state();

    if (state.status === AuthStateEnum.READY) {
      const { firstName, lastName, email, roles } = state.identity;
      return {
        name: [firstName.trim(), lastName.trim()].join(' ').trim(),
        initials: (firstName.trim().charAt(0) + lastName.trim().charAt(0)).toUpperCase(),
        subtitle: roles.map(role => role.name).join(', ') || email,
      };
    }

    if (environment.bypassAuth && state.status === AuthStateEnum.UNAUTHENTICATED) {
      return { name: 'James Samuel', initials: 'RG', subtitle: 'james.samuel@example.com' };
    }

    return null;
  });

  async signOut() {
    if (this.signingOut()) return;

    this.signingOut.set(true);
    this.signOutError.set('');
    try {
      await this.auth.signOut();
      await this.router.navigateByUrl('/auth/sign-in', { replaceUrl: true });
    } catch {
      this.signOutError.set('Could not finish signing out. Please try again.');
    } finally {
      this.signingOut.set(false);
    }
  }
}
