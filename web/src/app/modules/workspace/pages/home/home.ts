import { AttendanceSummary } from '../../components/attendance-summary/attendance-summary';
import { ActivatedRoute } from '@angular/router';
import { WorkspaceNavigation } from '../../workspace-navigation';
import { Component, computed, inject } from '@angular/core';
import { hlmH2 } from '@spartan-ng/helm/typography';

@Component({
  imports: [AttendanceSummary],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home {
  readonly navigation = inject(WorkspaceNavigation);
  readonly canReadAttendance = computed(() =>
    this.navigation.items().some((item) => item.route === '/workspace/attendance'),
  );
  readonly title = inject(ActivatedRoute).snapshot.title ?? 'Overview';

  readonly hlmH2 = hlmH2 + ' mt-4';
}
