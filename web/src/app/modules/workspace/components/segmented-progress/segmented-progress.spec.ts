import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SegmentedProgress } from './segmented-progress';

describe('SegmentedProgress', () => {
  let fixture: ComponentFixture<SegmentedProgress>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SegmentedProgress],
    }).compileComponents();

    fixture = TestBed.createComponent(SegmentedProgress);
    fixture.componentRef.setInput('value', 3);
    fixture.componentRef.setInput('max', 4);
    await fixture.whenStable();
  });

  it('reports progress as a percentage', () => {
    const bar = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(bar.getAttribute('aria-valuenow')).toBe('75');
  });
});
