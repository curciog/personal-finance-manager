import { Component } from '@angular/core';

// The stone, the one surface of strong color of Lazuri: .pedra of lazuri.css. What is put inside it
// is written over the picture, in light colors in both themes. Who uses it sets its padding.
@Component({
  selector: 'app-stone',
  template: `
    <!-- Only decoration: with an empty alt, a screen reader passes over it. -->
    <img src="pedra.webp" alt="" />
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      // Keeps the picture and the veil, below the content, from going behind the stone itself.
      isolation: isolate;
      border-radius: 28px;
      // The solid blue seen while the picture is on the way, and if it never comes.
      background: var(--pedra);
      box-shadow:
        inset 0 1px 0 color-mix(in srgb, var(--sobre-pedra) 25%, transparent),
        var(--luz-pedra);
      color: var(--sobre-pedra);
      --tinta-2: var(--sobre-pedra-2);
      // The focus and the links, which in blue would not be seen here.
      --azul: var(--sobre-pedra);
      // The brand.
      --marca: var(--sobre-pedra);
      --lapis-logo: var(--lapis-sobre-pedra);
    }

    img {
      position: absolute;
      inset: 0;
      z-index: -2;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    // The veil over the picture, so that what is written on it can be read.
    :host::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      background: linear-gradient(
        100deg,
        color-mix(in srgb, var(--pedra-veu) 62%, transparent) 0%,
        color-mix(in srgb, var(--pedra-veu) 34%, transparent) 45%,
        color-mix(in srgb, var(--pedra-veu) 50%, transparent) 100%
      );
    }

    // A thin edge of light, over everything and out of the way of the clicks.
    :host::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sobre-pedra) 14%, transparent);
      pointer-events: none;
    }
  `,
})
export class StoneComponent {}
