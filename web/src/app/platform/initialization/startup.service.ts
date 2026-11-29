import { inject, Service } from '@angular/core';
import { AuthStateEnum } from '../identity/enums/authState.enum';
import { AuthService } from '../identity/services/auth/auth.service';

@Service()
export class StartupService {
    private readonly authService = inject(AuthService);

    async initialize(): Promise<void> {
        await this.authService.initialize();

        const state = this.authService.state();

        if (state.status === AuthStateEnum.ERROR) {
            throw state.error;
        }

        if (!this.authService.isSettled()) {
            throw new Error('Authentication initialization did not settle');
        }
    }
}
