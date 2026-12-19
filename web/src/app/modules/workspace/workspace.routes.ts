import { Routes } from "@angular/router";
import { Home } from "./pages/home/home";

const workspaceRoutes: Routes = [
    {
        path: 'check-in',
        title: 'Check-in Members',
        loadComponent: () => import('./pages/check-in/check-in').then(page => page.CheckIn)
    },
    {
        path: '',
        loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(m => m.WorkspaceLayout),
        children: [
            {
                path: '',
                loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(page => Home)
            },
            {
                path: 'attendance/services/:serviceId/check-ins',
                title: 'Service check-ins',
                loadComponent: () => import('./pages/attendance/views/service-check-ins/service-check-ins').then(page => page.ServiceCheckIns)
            },
            {
                path: 'attendance',
                loadComponent: () => import('./pages/attendance/views/attendance-overview/attendance-overview').then(page => page.AttendanceOverview)
            },
            {
                path: 'people',
                title: 'People',
                loadComponent: () => import('./pages/people/views/people/people').then(page => page.People)
            }
        ]
    },
]

export { workspaceRoutes }
