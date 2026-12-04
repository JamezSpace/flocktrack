import { Component } from '@angular/core';
import { hlmH2 } from '@spartan-ng/helm/typography';

@Component({
  imports: [],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home {
  private dateNow: string = new Date().toISOString();

  readonly hlmH2 = hlmH2 + ' mt-4';
}
