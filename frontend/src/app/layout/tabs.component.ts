import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { injectInSettings } from '../shared/settings-pages';

// The menu of a phone, at the bottom, within reach of the thumb.
@Component({
  selector: 'app-tabs',
  imports: [RouterLink, RouterLinkActive, MatIconModule],
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  readonly inSettings = injectInSettings();
}
