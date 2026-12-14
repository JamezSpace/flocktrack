import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SegmentedProgress } from './segmented-progress';

describe('SegmentedProgress', () => {
  let component: SegmentedProgress;
  let fixture: ComponentFixture<SegmentedProgress>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SegmentedProgress],
    }).compileComponents();

    fixture = TestBed.createComponent(SegmentedProgress);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
