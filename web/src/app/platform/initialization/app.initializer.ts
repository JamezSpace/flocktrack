import { inject } from '@angular/core';
import { StartupService } from './startup.service';

const initializeApp: () => Promise<void> = () => {
  return inject(StartupService).initialize();
};

export { initializeApp };