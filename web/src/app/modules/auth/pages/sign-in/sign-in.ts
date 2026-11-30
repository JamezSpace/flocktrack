import { Component } from '@angular/core';
import { hlmH3 } from '@spartan-ng/helm/typography';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmFieldImports } from '@spartan-ng/helm/field'; 
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { RouterLink } from '@angular/router';


@Component({
  imports: [HlmInputImports, HlmFieldImports, HlmButtonImports, HlmCheckboxImports, RouterLink],
  selector: 'app-sign-in',
  styleUrl: './sign-in.css',
  templateUrl: './sign-in.html',
})
export class SignIn {
  readonly hlmH3 = hlmH3;
}
