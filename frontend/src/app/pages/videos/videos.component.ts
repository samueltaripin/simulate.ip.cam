import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ApiService } from '../../services/api.service';
import { VideoAsset } from '../../models';

@Component({
  selector: 'app-videos',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatProgressBarModule, MatTableModule,
    MatSnackBarModule
  ],
  template: `
    <div class="page">
      <mat-card class="upload-card">
        <mat-card-header>
          <mat-card-title>Upload source video</mat-card-title>
          <mat-card-subtitle>The uploaded clip becomes the feed of a simulated IP camera.</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <div class="dropzone"
               [class.dragging]="dragging"
               (dragover)="onDragOver($event)"
               (dragleave)="dragging = false"
               (drop)="onDrop($event)"
               (click)="fileInput.click()">
            <mat-icon>cloud_upload</mat-icon>
            <p *ngIf="!selectedFile">Drop a video here or click to browse (mp4, mkv, mov, avi, webm, ts)</p>
            <p *ngIf="selectedFile"><strong>{{ selectedFile.name }}</strong> — {{ formatSize(selectedFile.size) }}</p>
          </div>
          <input #fileInput type="file" accept="video/*" hidden (change)="onFileSelected($event)">

          <mat-form-field appearance="outline" class="full">
            <mat-label>Display name</mat-label>
            <input matInput [(ngModel)]="displayName" placeholder="Lobby entrance clip">
          </mat-form-field>

          <mat-progress-bar *ngIf="uploading" mode="determinate" [value]="progress"></mat-progress-bar>
        </mat-card-content>
        <mat-card-actions>
          <button mat-raised-button color="primary" [disabled]="!selectedFile || uploading" (click)="upload()">
            <mat-icon>upload</mat-icon> Upload
          </button>
          <button mat-button [disabled]="uploading" (click)="clear()">Clear</button>
        </mat-card-actions>
      </mat-card>

      <mat-card class="list-card">
        <mat-card-header>
          <mat-card-title>Video library ({{ videos.length }})</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p class="muted" *ngIf="!videos.length">No videos uploaded yet.</p>
          <table mat-table [dataSource]="videos" *ngIf="videos.length" class="full">
            <ng-container matColumnDef="name">
              <th mat-header-cell *matHeaderCellDef>Name</th>
              <td mat-cell *matCellDef="let v">{{ v.name }}</td>
            </ng-container>
            <ng-container matColumnDef="format">
              <th mat-header-cell *matHeaderCellDef>Format</th>
              <td mat-cell *matCellDef="let v">{{ v.width }}x{{ v.height }} · {{ v.codec }} · {{ v.fps }} fps</td>
            </ng-container>
            <ng-container matColumnDef="duration">
              <th mat-header-cell *matHeaderCellDef>Duration</th>
              <td mat-cell *matCellDef="let v">{{ formatDuration(v.durationSeconds) }}</td>
            </ng-container>
            <ng-container matColumnDef="size">
              <th mat-header-cell *matHeaderCellDef>Size</th>
              <td mat-cell *matCellDef="let v">{{ formatSize(v.sizeBytes) }}</td>
            </ng-container>
            <ng-container matColumnDef="actions">
              <th mat-header-cell *matHeaderCellDef></th>
              <td mat-cell *matCellDef="let v">
                <button mat-icon-button color="warn" (click)="remove(v)" aria-label="Delete video">
                  <mat-icon>delete</mat-icon>
                </button>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns"></tr>
          </table>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .upload-card, .list-card { margin-bottom: 24px; }
    .full { width: 100%; }
    .dropzone {
      border: 2px dashed rgba(0, 0, 0, 0.25);
      border-radius: 8px;
      padding: 32px;
      text-align: center;
      cursor: pointer;
      margin: 16px 0;
      transition: background 0.2s, border-color 0.2s;
    }
    .dropzone.dragging { border-color: #3f51b5; background: rgba(63, 81, 181, 0.06); }
    .dropzone mat-icon { font-size: 40px; height: 40px; width: 40px; color: #3f51b5; }
  `]
})
export class VideosComponent implements OnInit {
  private api = inject(ApiService);
  private snackBar = inject(MatSnackBar);

  videos: VideoAsset[] = [];
  columns = ['name', 'format', 'duration', 'size', 'actions'];
  selectedFile: File | null = null;
  displayName = '';
  uploading = false;
  progress = 0;
  dragging = false;

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.listVideos().subscribe({
      next: (videos) => (this.videos = videos),
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging = true;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.setFile(file);
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) this.setFile(file);
  }

  upload(): void {
    if (!this.selectedFile) return;
    this.uploading = true;
    this.progress = 0;
    this.api.uploadVideo(this.selectedFile, this.displayName || this.selectedFile.name).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.progress = Math.round((100 * event.loaded) / event.total);
        } else if (event.type === HttpEventType.Response) {
          this.uploading = false;
          this.clear();
          this.reload();
          this.snackBar.open('Video uploaded', 'OK', { duration: 3000 });
        }
      },
      error: (err: HttpErrorResponse) => {
        this.uploading = false;
        this.notifyError(err);
      }
    });
  }

  remove(video: VideoAsset): void {
    this.api.deleteVideo(video.id).subscribe({
      next: () => this.reload(),
      error: (err: HttpErrorResponse) => this.notifyError(err)
    });
  }

  clear(): void {
    this.selectedFile = null;
    this.displayName = '';
    this.progress = 0;
  }

  formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs.toString().padStart(2, '0')}s`;
  }

  private setFile(file: File): void {
    this.selectedFile = file;
    if (!this.displayName) this.displayName = file.name.replace(/\.[^.]+$/, '');
  }

  private notifyError(err: HttpErrorResponse): void {
    this.snackBar.open(err.error?.error || err.message || 'Request failed', 'Dismiss', { duration: 6000 });
  }
}
