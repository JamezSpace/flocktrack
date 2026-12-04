import { Component, signal } from '@angular/core';
import { hlmH2 } from '@spartan-ng/helm/typography';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmButtonGroupImports } from '@spartan-ng/helm/button-group';


@Component({
  imports: [ HlmButtonImports, HlmButtonGroupImports],
  selector: 'app-attendance',
  styleUrl: './attendance.css',
  templateUrl: './attendance.html',
})
export class Attendance {
  readonly hlmH2 = hlmH2;

  private attendanceDayToFilter = signal<string | null>(null);
}
