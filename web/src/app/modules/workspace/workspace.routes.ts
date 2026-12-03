import { Routes } from "@angular/router";

const workspaceRoutes: Routes = [
    {
        path: '',
        loadComponent: () => import('./layout/workspace-layout/workspace-layout').then(m => m.WorkspaceLayout)
    }
]

export { workspaceRoutes }