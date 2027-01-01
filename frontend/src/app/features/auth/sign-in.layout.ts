import { Component } from '@angular/core';
import { BrandComponent } from '../../shared/brand.component';
import { StoneComponent } from '../../shared/stone.component';
import { ComputerDrawing, PhoneDrawing } from './sign-in-drawings';

// The screen around the forms to sign in and to create an account.
@Component({
  selector: 'app-sign-in-layout',
  imports: [BrandComponent, StoneComponent, ComputerDrawing, PhoneDrawing],
  templateUrl: './sign-in.layout.html',
  styleUrl: './sign-in.layout.scss',
})
export class SignInLayout {}
