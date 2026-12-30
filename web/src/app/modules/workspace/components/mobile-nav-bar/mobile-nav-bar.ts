import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { workspaceIcons, navigationFor } from '../../workspace-navigation';

@Component({
  imports: [RouterLink, RouterLinkActive, NgIcon],
  selector: 'app-mobile-nav-bar',
  styleUrl: './mobile-nav-bar.css',
  templateUrl: './mobile-nav-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [provideIcons(workspaceIcons)],
})
export class MobileBottomNavComponent {
  readonly items = input.required<ReturnType<typeof navigationFor>>();
}
