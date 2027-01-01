import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AttendanceService } from '../../pages/attendance/services/attendance.service';

@Component({
  selector: 'app-attendance-summary',
  imports: [HlmButtonImports, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './attendance-summary.html',
})
export class AttendanceSummary {
  readonly followUp = input(false);
  protected readonly overview = inject(AttendanceService).createOverviewResource(false);
}
