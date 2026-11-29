import { Routes } from '@angular/router';
import { authenticatedGuard } from './core/guard/authenticated.guard';
import { guestGuard } from './core/guard/guest.guard';

const appRoutes: Routes = [
    {
    path: 'auth',
    canActivate: [guestGuard],
    loadChildren: () =>
      import('./modules/auth/auth.routes').then(m => m.authRoutes)
  },
  {
    path: 'workspace',
    canActivate: [authenticatedGuard],
    loadChildren: () =>
      import('./modules/workspace/workspace.routes').then(m => m.workspaceRoutes)
  },
  {
    path: '',
    redirectTo: 'workspace',
    pathMatch: 'full'
  }
];

export { appRoutes };