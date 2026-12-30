import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  template: `
    <header class="top">
      <a routerLink="/">Device inventory</a>
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {}
