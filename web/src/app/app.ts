import { HlmToaster } from '@spartan-ng/helm/sonner';
import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { ApiActivity } from './core/interceptor/loading.interceptor';
import { Router, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HlmToaster],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.css',
})
export class App {
  private readonly router = inject(Router);
  private readonly activity = inject(ApiActivity);

  protected readonly loading = computed(() =>
    this.router.currentNavigation() !== null || this.activity.count() > 0
  );
}
