import { Routes } from "@angular/router";
import { Home } from "./pages/home/home";

const workspaceRoutes: Routes = [
    {
        path: '',
        loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(m => m.WorkspaceLayout),
        children: [
            {
                path: '',
                loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(page => Home)
            },
            {
                path: 'attendance',
                loadComponent: () => import('./pages/attendance/attendance').then(page => page.Attendance)
            }
        ]
    },
]

export { workspaceRoutes }