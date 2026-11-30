import { Component } from '@angular/core';
import { SignIn } from '../../pages/sign-in/sign-in';
import { AuthBrandPanel } from '../../components/auth-brand-panel/auth-brand-panel';

@Component({
  imports: [SignIn, AuthBrandPanel],
  selector: 'app-auth-layout',
  styleUrl: './auth-layout.css',
  templateUrl: './auth-layout.html',
})
export class AuthLayout {}
