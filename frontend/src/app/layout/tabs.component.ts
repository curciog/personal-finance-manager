import { Component, inject, Injector } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { openEntrySheet } from '../features/transactions/entry-sheet.component';
import { IconComponent } from '../shared/icon.component';

// The menu of a phone, at the bottom, within reach of the thumb.
@Component({
  selector: 'app-tabs',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  private readonly injector = inject(Injector);

  write(): void {
    openEntrySheet(this.injector);
  }
}
