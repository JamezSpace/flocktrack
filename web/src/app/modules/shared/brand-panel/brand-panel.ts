import { Component } from '@angular/core';
import { AuthBrandPanel } from '../../auth/components/auth-brand-panel/auth-brand-panel';

@Component({
  imports: [AuthBrandPanel],
  selector: 'app-brand-panel',
  styleUrl: './brand-panel.css',
  templateUrl: './brand-panel.html',
})
export class BrandPanel {}
