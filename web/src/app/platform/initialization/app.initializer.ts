import { inject } from '@angular/core';
import { AuthService } from '../identity/services/auth/auth.service';

const initializeApp: () => Promise<void> = () => {
  return inject(AuthService).initialize();
};

export { initializeApp };