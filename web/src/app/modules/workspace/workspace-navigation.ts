import { computed, inject, Injectable } from '@angular/core';
import { CanActivateChildFn, Router, type IsActiveMatchOptions } from '@angular/router';
import {
  lucideCalendar,
  lucideCalendarClock,
  lucideDatabase,
  lucideHeartHandshake,
  lucideHouse,
  lucideMail,
  lucideUserRoundCheck,
  lucideUsers,
} from '@ng-icons/lucide';
import { environment } from '../../../environments/environment';
import { AuthStateEnum } from '../../platform/identity/enums/authState.enum';
import { AuthService } from '../../platform/identity/services/auth/auth.service';

const workspaceIcons = {
  lucideHouse,
  lucideCalendar,
  lucideCalendarClock,
  lucideHeartHandshake,
  lucideUsers,
  lucideMail,
  lucideDatabase,
  lucideUserRoundCheck,
};

const roleNames = {
  admin: 'Administrator',
  leadership: 'Leadership',
  attendance_manager: 'Attendance Manager',
  check_in_operator: 'Check-in Operator',
  follow_up_officer: 'Follow-up Officer',
};

const exact: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  matrixParams: 'ignored',
  fragment: 'ignored',
};

const oversight = ['leadership', 'attendance_manager'];
const workspaceNavigation = [
  { label: 'Overview', icon: 'lucideHouse', route: '/workspace', roles: oversight },
  { label: 'Attendance', icon: 'lucideCalendar', route: '/workspace/attendance', roles: oversight },
  {
    label: 'Check-in',
    icon: 'lucideUserRoundCheck',
    route: '/workspace/check-in',
    roles: ['check_in_operator'],
  },
  { label: 'People', icon: 'lucideUsers', route: '/workspace/people', roles: oversight },
  {
    label: 'Follow-up',
    icon: 'lucideHeartHandshake',
    route: '/workspace/follow-up',
    roles: [...oversight, 'follow_up_officer'],
  },
  {
    label: 'Invitations',
    icon: 'lucideMail',
    route: '/workspace/invitations',
    roles: ['admin'],
    group: 'Identity management',
  },
  {
    label: 'Reference data',
    icon: 'lucideDatabase',
    route: '/workspace/reference-data',
    roles: ['admin'],
    group: 'System configuration',
  },
  {
    label: 'Service configuration',
    icon: 'lucideCalendarClock',
    route: '/workspace/service-configuration',
    roles: ['admin'],
    group: 'System configuration',
  },
].map((item) => ({
  ...item,
  group: item.group ?? 'Workspace',
  match: item.route === '/workspace/attendance' ? { ...exact, paths: 'subset' as const } : exact,
}));

function navigationFor(roles: string[]) {
  return workspaceNavigation.filter((item) => item.roles.some((code) => roles.includes(code)));
}

@Injectable({ providedIn: 'root' })
class WorkspaceNavigation {
  private readonly auth = inject(AuthService);
  readonly items = computed(() => {
    const state = this.auth.state();
    if (state.status === AuthStateEnum.READY)
      return navigationFor(state.identity.roles.map((role) => role.code));

    return environment.bypassAuth && state.status === AuthStateEnum.UNAUTHENTICATED
      ? navigationFor(['attendance_manager', 'check_in_operator'])
      : [];
  });

  readonly groups = computed(() => {
    const items = this.items();
    return [...new Set(items.map((item) => item.group))].map((label) => ({
      label,
      items: items.filter((item) => item.group === label),
    }));
  });
}

const workspaceGuard: CanActivateChildFn = (_, state) => {
  const items = inject(WorkspaceNavigation).items();
  const router = inject(Router);
  const segments = router.parseUrl(state.url).root.children['primary'].segments;
  const path = '/' + segments.map((segment) => segment.path).join('/');
  if (
    items.some(
      (item) =>
        path === item.route || (item.match.paths === 'subset' && path.startsWith(item.route + '/')),
    )
  )
    return true;

  const landing = items[0]?.route ?? '/workspace';
  return path === landing || router.parseUrl(landing);
};

export { WorkspaceNavigation, workspaceGuard, workspaceIcons, navigationFor, roleNames };
