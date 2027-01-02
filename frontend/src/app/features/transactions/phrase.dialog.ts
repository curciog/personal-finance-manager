import { Component, Injector } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { IconComponent } from '../../shared/icon.component';
import { PhraseFieldComponent } from './phrase-field.component';

// "Anote numa frase": where a computer writes a transaction, over whatever is on the screen.
@Component({
  selector: 'app-phrase-dialog',
  imports: [IconComponent, MatButtonModule, MatDialogModule, PhraseFieldComponent],
  templateUrl: './phrase.dialog.html',
  styleUrl: './phrase.dialog.scss',
})
export class PhraseDialog {}

export function openPhraseDialog(injector: Injector): void {
  const dialog = injector.get(MatDialog);
  // The address may be asked for again with the window open.
  if (dialog.getDialogById('phrase')) {
    return;
  }
  dialog.open(PhraseDialog, {
    id: 'phrase',
    ariaLabelledBy: 'phrase-title',
    autoFocus: 'input',
    // The button of the menu, also after coming by the address, or in a browser that does not focus
    // what is clicked.
    restoreFocus: 'app-sidebar .add',
    width: '640px',
    maxWidth: 'calc(100vw - 40px)',
    position: { top: '140px' },
    panelClass: 'phrase-window',
    backdropClass: 'phrase-backdrop',
  });
}
