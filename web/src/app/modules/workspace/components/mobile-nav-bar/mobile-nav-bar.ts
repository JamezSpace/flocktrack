import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserRoundCheck } from '@ng-icons/lucide';
import { workspaceIcons, workspaceNavigation } from '../../workspace-navigation';

@Component({
  imports: [RouterLink, RouterLinkActive, NgIcon],
  selector: 'app-mobile-nav-bar',
  styleUrl: './mobile-nav-bar.css',
  templateUrl: './mobile-nav-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [provideIcons({ ...workspaceIcons, lucideUserRoundCheck })],
})
export class MobileBottomNavComponent {
  protected readonly items = workspaceNavigation;
}
