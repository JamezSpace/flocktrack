import { ApplicationConfig, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';

import { appRoutes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { loadingInterceptor } from './core/interceptor/loading.interceptor';
import { authInterceptor } from './core/interceptor/auth.interceptor';
import { apiInterceptor } from './core/interceptor/api.interceptor';
import { initializeApp } from './platform/initialization/app.initializer';
import { provideFirebase } from './platform/firebase/firebase.providers';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideFirebase(),
    provideHttpClient(
      withInterceptors([loadingInterceptor, authInterceptor, apiInterceptor])
    ),
    provideAppInitializer(initializeApp),
    provideRouter(appRoutes, withInMemoryScrolling({ anchorScrolling: 'enabled' })),
  ]
};
