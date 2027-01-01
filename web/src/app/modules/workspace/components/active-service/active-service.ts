import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendarDays, lucideClock2 } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { hlmH4 } from '@spartan-ng/helm/typography';
import type { AttendanceServiceRegister } from '../../pages/attendance/data/attendance-register';

type ActiveServiceDetails = Pick<
  AttendanceServiceRegister,
  'name' | 'date' | 'dateLabel' | 'time' | 'timeLabel'
>;

@Component({
  imports: [HlmCardImports, NgIcon],
  selector: 'app-active-service',
  styleUrl: './active-service.css',
  templateUrl: './active-service.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0' },
  viewProviders: [provideIcons({ lucideCalendarDays, lucideClock2 })],
})
export class ActiveService {
  readonly service = input.required<ActiveServiceDetails>();
  readonly open = input.required<boolean>();
  protected readonly hlmH4 = hlmH4;
}
