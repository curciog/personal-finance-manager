import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StoneComponent } from './stone.component';

@Component({
  imports: [StoneComponent],
  template: '<app-stone><h2>Nas suas contas hoje</h2></app-stone>',
})
class Host {}

describe('StoneComponent', () => {
  it('shows what is put in it over a picture that a screen reader passes over', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const stone: HTMLElement = fixture.nativeElement.querySelector('app-stone');

    const picture = stone.querySelector('img')!;
    expect(picture.getAttribute('src')).toBe('pedra.webp');
    expect(picture.getAttribute('alt')).toBe('');
    expect(stone.querySelector('h2')!.textContent).toBe('Nas suas contas hoje');
    expect(getComputedStyle(stone).borderRadius).toBe('28px');
  });
});
