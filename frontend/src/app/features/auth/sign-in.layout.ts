import { Component } from '@angular/core';
import { BrandComponent } from '../../shared/brand.component';
import { SignInDrawingsComponent } from './sign-in-drawings.component';

// The screen around the forms to sign in and to create an account.
@Component({
  selector: 'app-sign-in-layout',
  imports: [BrandComponent, SignInDrawingsComponent],
  templateUrl: './sign-in.layout.html',
  styleUrl: './sign-in.layout.scss',
})
export class SignInLayout {}
