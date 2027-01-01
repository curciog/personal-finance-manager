import { Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FieldMistakes } from './field-mistakes';

// The e-mail of the two sign-in forms.
@Component({
  selector: 'app-email-field',
  imports: [ReactiveFormsModule],
  templateUrl: './email-field.component.html',
  styleUrl: './login.page.scss',
  host: { style: 'display: block' },
})
export class EmailFieldComponent {
  readonly control = input.required<FormControl<string>>();
  readonly mistakes = input.required<Pick<FieldMistakes<'email'>, 'has' | 'leave'>>();
}
