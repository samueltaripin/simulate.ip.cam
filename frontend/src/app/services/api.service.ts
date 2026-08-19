import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Camera, CreateCameraRequest, VideoAsset } from '../models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = '/api';

  listVideos(): Observable<VideoAsset[]> {
    return this.http.get<VideoAsset[]>(`${this.base}/videos`);
  }

  uploadVideo(file: File, name: string): Observable<HttpEvent<VideoAsset>> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('name', name);
    const req = new HttpRequest('POST', `${this.base}/videos`, form, { reportProgress: true });
    return this.http.request<VideoAsset>(req);
  }

  deleteVideo(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/videos/${id}`);
  }

  listCameras(): Observable<Camera[]> {
    return this.http.get<Camera[]>(`${this.base}/cameras`);
  }

  createCamera(payload: CreateCameraRequest): Observable<Camera> {
    return this.http.post<Camera>(`${this.base}/cameras`, payload);
  }

  startCamera(id: string): Observable<Camera> {
    return this.http.post<Camera>(`${this.base}/cameras/${id}/start`, {});
  }

  stopCamera(id: string): Observable<Camera> {
    return this.http.post<Camera>(`${this.base}/cameras/${id}/stop`, {});
  }

  deleteCamera(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/cameras/${id}`);
  }
}
