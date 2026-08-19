export interface VideoAsset {
  id: string;
  name: string;
  originalName: string;
  sizeBytes: number;
  uploadedAt: string;
  durationSeconds: number;
  width: number;
  height: number;
  codec: string;
  fps: number;
  hasAudio: boolean;
}

export interface CameraUrls {
  rtsp: string;
  rtmp: string;
  hls: string;
  webrtc: string;
  mjpeg: string;
  snapshot: string;
}

export type CameraStatus = 'stopped' | 'running' | 'error';

export interface Camera {
  id: string;
  name: string;
  path: string;
  videoId: string;
  videoName: string;
  resolution: string;
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  loop: boolean;
  audio: boolean;
  overlayTimestamp: boolean;
  status: CameraStatus;
  lastError: string | null;
  startedAt: string | null;
  createdAt: string;
  live: boolean;
  urls: CameraUrls;
}

export interface CreateCameraRequest {
  name: string;
  videoId: string;
  resolution: string;
  fps: number;
  bitrateKbps: number;
  loop: boolean;
  audio: boolean;
  overlayTimestamp: boolean;
}
