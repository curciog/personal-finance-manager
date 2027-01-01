import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { injectInSettings } from '../shared/settings-pages';
import { IconComponent } from '../shared/icon.component';

// The menu of a phone, at the bottom, within reach of the thumb.
@Component({
  selector: 'app-tabs',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  readonly inSettings = injectInSettings();
}
