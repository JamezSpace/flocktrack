import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthBrandPanel } from './auth-brand-panel';

describe('AuthBrandPanel', () => {
  let component: AuthBrandPanel;
  let fixture: ComponentFixture<AuthBrandPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthBrandPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthBrandPanel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
