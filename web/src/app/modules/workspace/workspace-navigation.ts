import type { IsActiveMatchOptions } from '@angular/router';
import { lucideCalendar, lucideHeartHandshake, lucideHouse, lucideUsers } from '@ng-icons/lucide';

const workspaceIcons = { lucideHouse, lucideCalendar, lucideUsers, lucideHeartHandshake };

const exact: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  matrixParams: 'ignored',
  fragment: 'ignored',
};

const workspaceNavigation = [
  { label: 'Home', icon: 'lucideHouse', route: '/workspace', match: exact },
  {
    label: 'Attendance',
    icon: 'lucideCalendar',
    route: '/workspace/attendance',
    match: { ...exact, paths: 'subset' },
  },
  { label: 'People', icon: 'lucideUsers', route: '/workspace/people', match: exact },
  { label: 'Follow-up', icon: 'lucideHeartHandshake', route: '/workspace/follow-up', match: exact },
] as const;

export { workspaceNavigation, workspaceIcons }