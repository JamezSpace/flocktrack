import { workspaceGuard } from './modules/workspace/workspace-navigation';
import { Routes } from '@angular/router';
import { authenticatedGuard } from './core/guard/authenticated.guard';
import { guestGuard } from './core/guard/guest.guard';
import { environment } from '../environments/environment';

const appRoutes: Routes = [
  {
    path: '',
    redirectTo: 'workspace',
    pathMatch: 'full',
  },
  {
    path: 'auth',
    redirectTo: 'auth/sign-in',
    pathMatch: 'full',
  },
    {
    path: 'auth',
    canActivate: [guestGuard],
    loadChildren: () =>
      import('./modules/auth/auth.routes').then(m => m.authRoutes)
  },
  {
    path: 'workspace',
    canActivateChild: [workspaceGuard],
    canActivate: [environment.bypassAuth ? () => true : authenticatedGuard],
    loadChildren: () =>
      import('./modules/workspace/workspace.routes').then(m => m.workspaceRoutes)
  },
  {
    path: 'system',
    loadChildren: () =>
      import('./modules/system/system.routes').then(m => m.systemRoutes),
  },
  {
    path: '**',
    redirectTo: 'system/404',
  },
];

export { appRoutes };