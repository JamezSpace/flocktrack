import { Routes } from "@angular/router";
import { Home } from "./pages/home/home";

const workspaceRoutes: Routes = [
    {
        path: '',
        loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(m => m.WorkspaceLayout),
        children: [
            {
                path: '',
                component: Home
            },
            {
                path: 'invitations',
                title: 'Invitations',
                loadComponent: () => import('./pages/invitations/invitations').then(page => page.Invitations)
            },
            {
                path: 'reference-data',
                title: 'Reference data',
                loadComponent: () => import('./pages/reference-data/reference-data').then(page => page.ReferenceData)
            },
            {
                path: 'service-configuration',
                title: 'Service configuration',
                loadComponent: () => import('./pages/service-configuration/service-configuration').then(page => page.ServiceConfiguration)
            },
            {
                path: 'follow-up',
                title: 'Follow-up',
                loadComponent: () => import('./pages/follow-up/follow-up').then(page => page.FollowUp)
            },
            {
                path: 'my-check-ins',
                title: 'My check-ins',
                loadComponent: () => import('./pages/my-check-ins/my-check-ins').then(page => page.MyCheckIns)
            },
            {
                path: 'check-in',
                title: 'Check-in Members',
                loadComponent: () => import('./pages/check-in/check-in').then(page => page.CheckIn)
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
