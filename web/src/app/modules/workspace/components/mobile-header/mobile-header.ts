import { ChangeDetectionStrategy, Component, input, TemplateRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { BrandPanel } from '../../../shared/brand-panel/brand-panel';

@Component({
  imports: [BrandPanel, RouterLink, HlmAvatarImports, HlmDropdownMenuImports],
  selector: 'app-mobile-header',
  styleUrl: './mobile-header.css',
  templateUrl: './mobile-header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MobileHeader {
  readonly initials = input<string>();
  readonly accountMenu = input.required<TemplateRef<unknown>>();
}
