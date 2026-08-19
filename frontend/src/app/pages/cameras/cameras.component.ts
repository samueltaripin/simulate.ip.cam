import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subscription, interval } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { Camera, VideoAsset } from '../../models';

@Component({
  selector: 'app-cameras',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule,
    MatTooltipModule, MatSnackBarModule
  ],
  template: `
    <div class="page">
      <mat-card class="create-card">
        <mat-card-header>
          <mat-card-title>New simulated camera</mat-card-title>
          <mat-card-subtitle>Streams the selected clip on a local RTSP / HLS / WebRTC endpoint.</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <p class="muted" *ngIf="!videos.length">Upload a video first on the Videos page.</p>
          <div class="form-grid" *ngIf="videos.length">
            <mat-form-field appearance="outline">
              <mat-label>Camera name</mat-label>
              <input matInput [(ngModel)]="form.name" placeholder="Lobby Cam 01">
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Source video</mat-label>
              <mat-select [(ngModel)]="form.videoId">
                <mat-option *ngFor="let v of videos" [value]="v.id">{{ v.name }}</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Resolution</mat-label>
              <mat-select [(ngModel)]="form.resolution">
                <mat-option value="source">Source</mat-option>
                <mat-option value="480p">480p</mat-option>
                <mat-option value="720p">720p</mat-option>
                <mat-option value="1080p">1080p</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Frame rate (fps)</mat-label>
              <input matInput type="number" min="1" max="60" [(ngModel)]="form.fps">
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Bitrate (kbps)</mat-label>
              <input matInput type="number" min="200" max="20000" [(ngModel)]="form.bitrateKbps">
            </mat-form-field>
            <div class="toggles">
              <mat-slide-toggle [(ngModel)]="form.loop">Loop forever</mat-slide-toggle>
              <mat-slide-toggle [(ngModel)]="form.overlayTimestamp">Timestamp overlay</mat-slide-toggle>
              <mat-slide-toggle [(ngModel)]="form.audio">Include audio</mat-slide-toggle>
            </div>
          </div>
        </mat-card-content>
        <mat-card-actions *ngIf="videos.length">
          <button mat-raised-button color="primary" [disabled]="!form.name || !form.videoId" (click)="create()">
            <mat-icon>add_a_photo</mat-icon> Create camera
          </button>
        </mat-card-actions>
      </mat-card>

      <p class="muted" *ngIf="!cameras.length">No cameras configured yet.</p>

      <mat-card class="camera-card" *ngFor="let cam of cameras">
        <mat-card-header>
          <mat-card-title>
            {{ cam.name }}
            <span class="status" [class]="cam.status">{{ cam.status }}</span>
          </mat-card-title>
          <mat-card-subtitle>
            {{ cam.videoName }} · {{ cam.resolution }} · {{ cam.fps }} fps · {{ cam.bitrateKbps }} kbps
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <div class="body">
            <div class="preview">
              <img *ngIf="previewing[cam.id]" [src]="cam.urls.mjpeg" alt="Live preview">
              <div class="placeholder" *ngIf="!previewing[cam.id]">
                <mat-icon>videocam_off</mat-icon>
                <span>{{ cam.live ? 'Preview paused' : 'Camera stopped' }}</span>
              </div>
            </div>
            <div class="urls">
              <div class="url-row" *ngFor="let entry of urlEntries(cam)">
                <span class="label">{{ entry.label }}</span>
                <code>{{ entry.value }}</code>
                <button mat-icon-button matTooltip="Copy" (click)="copy(entry.value)">
                  <mat-icon>content_copy</mat-icon>
                </button>
              </div>
              <p class="error" *ngIf="cam.lastError">{{ cam.lastError }}</p>
            </div>
          </div>
        </mat-card-content>
        <mat-card-actions>
          <button mat-raised-button color="primary" *ngIf="!cam.live" (click)="start(cam)">
            <mat-icon>play_arrow</mat-icon> Start
          </button>
          <button mat-raised-button color="accent" *ngIf="cam.live" (click)="stop(cam)">
            <mat-icon>stop</mat-icon> Stop
          </button>
          <button mat-button [disabled]="!cam.live" (click)="togglePreview(cam)">
            <mat-icon>{{ previewing[cam.id] ? 'visibility_off' : 'visibility' }}</mat-icon>
            {{ previewing[cam.id] ? 'Hide preview' : 'Show preview' }}
          </button>
          <span class="spacer"></span>
          <button mat-button color="warn" (click)="remove(cam)">
            <mat-icon>delete</mat-icon> Delete
          </button>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: [`
    .create-card, .camera-card { margin-bottom: 24px; }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 8px 16px;
      margin-top: 12px;
    }
    .toggles { display: flex; flex-direction: column; gap: 8px; justify-content: center; }
    .body { display: flex; flex-wrap: wrap; gap: 24px; margin-top: 8px; }
    .preview { flex: 0 0 360px; }
    .preview img { width: 360px; border-radius: 6px; background: #000; }
    .placeholder {
      width: 360px; height: 202px; border-radius: 6px; background: #1e1e1e; color: #888;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
    }
    .urls { flex: 1 1 320px; min-width: 300px; }
    .url-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    .url-row .label { width: 70px; font-size: 12px; color: rgba(0,0,0,0.6); text-transform: uppercase; }
    .url-row code { flex: 1; background: #eceff1; padding: 4px 8px; border-radius: 4px; font-size: 12px; overflow-wrap: anywhere; }
    .status {
      font-size: 11px; text-transform: uppercase; padding: 2px 8px; border-radius: 10px;
      margin-left: 10px; vertical-align: middle; color: #fff; background: #9e9e9e;
    }
    .status.running { background: #2e7d32; }
    .status.error { background: #c62828; }
    .error { color: #c62828; font-size: 12px; margin-top: 12px; }
    .spacer { flex: 1 1 auto; }
  `]
})
export class CamerasComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private snackBar = inject(MatSnackBar);
  private poll?: Subscription;

  videos: VideoAsset[] = [];
  cameras: Camera[] = [];
  previewing: Record<string, boolean> = {};

  form = {
    name: '',
    videoId: '',
    resolution: '720p',
    fps: 25,
    bitrateKbps: 2500,
    loop: true,
    audio: false,
    overlayTimestamp: true
  };

  ngOnInit(): void {
    this.reload();
    this.poll = interval(5000).subscribe(() => this.reloadCameras());
  }

  ngOnDestroy(): void {
    this.poll?.unsubscribe();
  }

  reload(): void {
    this.api.listVideos().subscribe({
      next: (videos) => (this.videos = videos),
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
    this.reloadCameras();
  }

  reloadCameras(): void {
    this.api.listCameras().subscribe({
      next: (cameras) => {
        this.cameras = cameras;
        for (const cam of cameras) {
          if (!cam.live) this.previewing[cam.id] = false;
        }
      },
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  create(): void {
    this.api.createCamera({ ...this.form }).subscribe({
      next: () => {
        this.form.name = '';
        this.reloadCameras();
        this.snackBar.open('Camera created', 'OK', { duration: 3000 });
      },
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  start(camera: Camera): void {
    this.api.startCamera(camera.id).subscribe({
      next: () => {
        // Give ffmpeg a moment to publish before the preview connects.
        setTimeout(() => {
          this.reloadCameras();
          this.previewing[camera.id] = true;
        }, 1500);
      },
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  stop(camera: Camera): void {
    this.previewing[camera.id] = false;
    this.api.stopCamera(camera.id).subscribe({
      next: () => this.reloadCameras(),
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  remove(camera: Camera): void {
    this.previewing[camera.id] = false;
    this.api.deleteCamera(camera.id).subscribe({
      next: () => this.reloadCameras(),
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  togglePreview(camera: Camera): void {
    this.previewing[camera.id] = !this.previewing[camera.id];
  }

  urlEntries(camera: Camera): { label: string; value: string }[] {
    return [
      { label: 'RTSP', value: camera.urls.rtsp },
      { label: 'HLS', value: camera.urls.hls },
      { label: 'WebRTC', value: camera.urls.webrtc },
      { label: 'RTMP', value: camera.urls.rtmp },
      { label: 'Snapshot', value: `${location.origin}${camera.urls.snapshot}` }
    ];
  }

  copy(value: string): void {
    navigator.clipboard?.writeText(value).then(
      () => this.snackBar.open('Copied', 'OK', { duration: 1500 }),
      () => this.snackBar.open('Copy failed', 'Dismiss', { duration: 3000 })
    );
  }

  private notifyError(err: HttpErrorResponse): void {
    this.snackBar.open(err.error?.error || err.message || 'Request failed', 'Dismiss', { duration: 6000 });
  }
}
