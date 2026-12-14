import { Component, computed, input } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-segmented-progress',
  styleUrl: './segmented-progress.css',
  templateUrl: './segmented-progress.html',
})
export class SegmentedProgress {
  readonly value = input.required<number>();
  readonly max = input(100);
  readonly segments = input(20);

  protected readonly percentage = computed(() => {
    if (this.max() <= 0) return 0;

    return Math.min(
      100,
      Math.max(0, (this.value() / this.max()) * 100)
    );
  });

  protected readonly segmentFills = computed(() => {
    const count = Math.max(1, Math.floor(this.segments()));
    const progress = (this.percentage() / 100) * count;

    return Array.from({ length: count }, (_, index) =>
      Math.min(100, Math.max(0, (progress - index) * 100))
    );
  });
}
