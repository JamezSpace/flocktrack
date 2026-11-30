import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { STARTUP_CONFIG } from './app/platform/initialization/startup.config';
import { AppReadinessService } from './app/platform/initialization/appReadiness.service';

const STARTUP_SESSION_KEY = 'flocktrack-started';

const startedAt =
    (window as Window & { splashStartedAt?: number })
        .splashStartedAt ?? performance.now();

const hasCompletedStartup =
    sessionStorage.getItem(STARTUP_SESSION_KEY) === 'true';

const splashDuration = hasCompletedStartup
    ? STARTUP_CONFIG.RETURNING_SPLASH_DURATION
    : STARTUP_CONFIG.INITIAL_SPLASH_DURATION;

const remainingDuration = (duration: number) =>
    Math.max(0, duration - (performance.now() - startedAt));

const minimumDuration = new Promise<void>((resolve) => {
    setTimeout(
        resolve,
        remainingDuration(splashDuration)
    );
});

let timeoutId: ReturnType<typeof setTimeout>;

const startupTimeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
        reject(new Error('Application startup timed out'));
    }, remainingDuration(STARTUP_CONFIG.TIMEOUT));
});

const applicationReady = bootstrapApplication(App, appConfig)
    .then(async appRef => {
        const readiness = appRef.injector.get(AppReadinessService);

        await readiness.waitUntilReady();
    });

Promise.race([
    Promise.all([
        applicationReady,
        minimumDuration,
    ]),
    startupTimeout,
])
    .then(() => {
        // this marks the tab as successfully initialized
        sessionStorage.setItem(STARTUP_SESSION_KEY, 'true');

        const splash = document.getElementById('splash-screen');

        splash?.classList.add('hidden');

        setTimeout(() => {
            splash?.remove();

            document.body.classList.remove('splash-active');
        }, 200);
    })
    .catch((error) => {
        console.error('Application initialization failed', error);

        showStartupError();
    })
    .finally(() => {
        clearTimeout(timeoutId);
    });

function showStartupError(): void {
    const splash = document.getElementById('splash-screen');

    if (!splash) return;

    const message = document.createElement('p');
    message.textContent = 'Unable to connect to FlockTrack.';

    const button = document.createElement('button');
    button.textContent = 'Try again';
    button.onclick = () => window.location.reload();

    splash.replaceChildren(message, button);
}
