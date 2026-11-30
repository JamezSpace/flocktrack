
import { Routes } from '@angular/router';

const systemRoutes: Routes = [
  {
    path: '404',
    loadComponent: () =>
      import('./pages/not-found/not-found')
        .then(m => m.NotFound),
  },
  {
    path: '403',
    loadComponent: () =>
      import('./pages/forbidden/forbidden')
        .then(m => m.Forbidden),
  }
];

export { systemRoutes };