import { afterNextRender, inject, Injector, Service } from '@angular/core';
import { NavigationError, NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';

@Service()
export class AppReadinessService {
    private readonly router = inject(Router);
    private readonly injector = inject(Injector);

    async waitUntilReady(): Promise<void> {
        if (!this.router.lastSuccessfulNavigation()) {
            const event = await firstValueFrom(
                this.router.events.pipe(
                    filter(event =>
                        event instanceof NavigationEnd ||
                        event instanceof NavigationError
                    )
                )
            );

            if (event instanceof NavigationError) {
                throw event.error;
            }
        }

        await new Promise<void>(resolve => {
            afterNextRender(() => resolve(), {
                injector: this.injector,
            });
        });
    }
}
