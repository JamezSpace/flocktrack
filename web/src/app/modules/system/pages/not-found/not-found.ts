import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { lucideArrowLeft } from '@ng-icons/lucide';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { hlmLarge, hlmP } from '@spartan-ng/helm/typography';

@Component({
  imports: [HlmButtonImports, NgIcon],
  selector: 'app-not-found',
  styleUrl: './not-found.css',
  templateUrl: './not-found.html',
  viewProviders: [
    provideIcons({
      lucideArrowLeft,
    })
  ],
})
export class NotFound {
  readonly hlmLarge = hlmLarge;
  readonly hlmP = hlmP;
  location = inject(Location);

  goBack() {
    this.location.back();
  }
}
