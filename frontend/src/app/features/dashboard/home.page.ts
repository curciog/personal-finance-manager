import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home-page',
  template: `<h1>Hello, {{ auth.user()?.name }}</h1>`,
})
export class HomePage {
  readonly auth = inject(AuthService);
}