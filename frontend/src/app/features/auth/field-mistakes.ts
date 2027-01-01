import { afterNextRender, ElementRef, inject, Injector, signal } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';

// Which fields of a sign-in form show their mistake: one left filled in wrong, and every wrong one
// once the form is sent. Each field is found in the page by the name of its control, as its id.
export class FieldMistakes<Name extends string> {
  private readonly shown = signal<ReadonlySet<Name>>(new Set());

  constructor(
    private readonly form: FormGroup<Record<Name, FormControl<string>>>,
    private readonly focus: (name: Name) => void,
  ) {}

  has(name: Name): boolean {
    return this.form.controls[name].invalid && this.shown().has(name);
  }

  // The focus left the field, or what goes with it, such as "Mostrar". An empty one is no mistake
  // yet: the person may be coming back to it.
  leave(name: Name, event: FocusEvent): void {
    if ((event.currentTarget as Element).contains(event.relatedTarget as Node | null)) {
      return;
    }
    const control = this.form.controls[name];
    if (control.valid) {
      this.set(name, false);
    } else if (control.value) {
      this.set(name, true);
    }
  }

  // Shows the mistake of a field and takes the person to it.
  point(name: Name): void {
    this.set(name, true);
    this.focus(name);
  }

  // Shows every mistake, and takes the person to the first one. The controls are in the order of
  // the fields on the screen.
  showAll(): void {
    const names = Object.keys(this.form.controls) as Name[];
    const wrong = names.filter((name) => this.form.controls[name].invalid);
    wrong.forEach((name) => this.set(name, true));
    if (wrong.length) {
      this.focus(wrong[0]);
    }
  }

  private set(name: Name, show: boolean): void {
    this.shown.update((names) => {
      const next = new Set(names);
      if (show) {
        next.add(name);
      } else {
        next.delete(name);
      }
      return next;
    });
  }
}

export function injectFieldMistakes<Name extends string>(
  form: FormGroup<Record<Name, FormControl<string>>>,
): FieldMistakes<Name> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef);
  const injector = inject(Injector);
  // Once drawn, so that a screen reader reads the mistake along with the field.
  return new FieldMistakes(form, (name) =>
    afterNextRender(() => host.nativeElement.querySelector<HTMLElement>('#' + name)?.focus(), {
      injector,
    }),
  );
}
