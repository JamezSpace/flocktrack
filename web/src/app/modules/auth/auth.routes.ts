import { Routes } from "@angular/router";

const authRoutes: Routes = [
    {
        path: 'sign-in',
        loadComponent: () => import('./layout/auth-layout/auth-layout').then(m => m.AuthLayout)
    }
]

export { authRoutes }