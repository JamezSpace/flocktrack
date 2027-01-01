import { computed, inject, Injectable } from '@angular/core';
import { CanActivateChildFn, Router, type IsActiveMatchOptions } from '@angular/router';
import {
  lucideCalendar,
  lucideCalendarClock,
  lucideDatabase,
  lucideHeartHandshake,
  lucideHouse,
  lucideClipboardList,
  lucideMail,
  lucideUserRoundCheck,
  lucideUsers,
} from '@ng-icons/lucide';
import { environment } from '../../../environments/environment';
import { AuthStateEnum } from '../../platform/identity/enums/authState.enum';
import { AuthService } from '../../platform/identity/services/auth/auth.service';

const workspaceIcons = {
  lucideHouse,
  lucideClipboardList,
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

const oversight = ['attendance.check_ins.read'];
const workspaceNavigation = [
  { label: 'Overview', icon: 'lucideHouse', route: '/workspace', permissions: oversight },
  {
    label: 'Attendance',
    icon: 'lucideCalendar',
    route: '/workspace/attendance',
    permissions: oversight,
  },
  {
    label: 'Check-in',
    icon: 'lucideUserRoundCheck',
    route: '/workspace/check-in',
    permissions: ['attendance.check_ins.record'],
  },
  {
    label: 'My check-ins',
    icon: 'lucideClipboardList',
    route: '/workspace/my-check-ins',
    permissions: ['attendance.check_ins.record'],
  },
  { label: 'People', icon: 'lucideUsers', route: '/workspace/people', permissions: oversight },
  {
    label: 'Follow-up',
    icon: 'lucideHeartHandshake',
    route: '/workspace/follow-up',
    permissions: [...oversight, 'attendance.check_ins.reconcile'],
  },
  {
    label: 'Invitations',
    icon: 'lucideMail',
    route: '/workspace/invitations',
    permissions: ['identity.invitations.read'],
    group: 'Identity management',
  },
  {
    label: 'Reference data',
    icon: 'lucideDatabase',
    route: '/workspace/reference-data',
    permissions: ['people.reference_data.manage'],
    group: 'System configuration',
  },
  {
    label: 'Service configuration',
    icon: 'lucideCalendarClock',
    route: '/workspace/service-configuration',
    permissions: ['attendance.service_types.read'],
    group: 'System configuration',
  },
].map((item) => ({
  ...item,
  group: item.group ?? 'Workspace',
  match: item.route === '/workspace/attendance' ? { ...exact, paths: 'subset' as const } : exact,
}));

function navigationFor(permissions: string[]) {
  return workspaceNavigation.filter((item) =>
    item.permissions.some((code) => permissions.includes(code)),
  );
}

@Injectable({ providedIn: 'root' })
class WorkspaceNavigation {
  private readonly auth = inject(AuthService);
  readonly items = computed(() => {
    const state = this.auth.state();
    if (state.status === AuthStateEnum.READY) return navigationFor(state.identity.permissions);

    return environment.bypassAuth && state.status === AuthStateEnum.UNAUTHENTICATED
      ? navigationFor([...oversight, 'attendance.check_ins.record'])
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
