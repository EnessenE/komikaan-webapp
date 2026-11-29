import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
    selector: 'app-delays-nav',
    standalone: true,
    imports: [RouterLink, RouterLinkActive],
    template: `
        <ul class="nav nav-tabs delays-nav">
            <li class="nav-item">
                <a class="nav-link" routerLink="/delays" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Overview</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" routerLink="/delays/alerts" routerLinkActive="active">Alerts</a>
            </li>
            <li class="nav-item">
                <a class="nav-link" routerLink="/delays/stations" routerLinkActive="active">Stations</a>
            </li>
        </ul>
    `,
    styles: [`
        .delays-nav .nav-link { color: #495057; }
        .delays-nav .nav-link.active { font-weight: 600; }
    `],
})
export class DelaysNavComponent {}
