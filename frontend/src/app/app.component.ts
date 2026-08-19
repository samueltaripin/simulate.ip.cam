import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, MatToolbarModule, MatButtonModule, MatIconModule],
  template: `
    <mat-toolbar color="primary">
      <mat-icon>videocam</mat-icon>
      <span class="logo">IP Camera Simulator</span>
      <span class="spacer"></span>
      <button mat-button routerLink="/videos" routerLinkActive="active-link">
        <mat-icon>video_library</mat-icon> Videos
      </button>
      <button mat-button routerLink="/cameras" routerLinkActive="active-link">
        <mat-icon>sensors</mat-icon> Cameras
      </button>
    </mat-toolbar>
    <router-outlet></router-outlet>
  `,
  styles: [`
    .logo { margin-left: 12px; font-weight: 500; }
    .spacer { flex: 1 1 auto; }
    .active-link { background: rgba(255, 255, 255, 0.18); }
    mat-toolbar button { margin-left: 8px; }
  `]
})
export class AppComponent {}
