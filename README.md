# IP Camera Simulator

Containerised IP-camera simulator built on the same engine and infrastructure pattern as
`pos_mcp_simulation` (Node/Express backend + Angular 17 Material frontend behind nginx, orchestrated
with Docker Compose).

Upload a video file through the UI, create a virtual camera from it, and the app publishes that clip
as a continuous live stream on localhost — reachable over **RTSP, HLS, WebRTC, RTMP, MJPEG and JPEG
snapshots**, exactly like a real IP camera.

## Architecture

```
 Browser ──► frontend (nginx :8090) ──/api──► backend (Express :3000)
                                                  │  spawns ffmpeg per camera
                                                  ▼
                                        mediamtx (:8554 RTSP, :8888 HLS,
                                                  :8889 WebRTC, :1935 RTMP)
```

| Service    | Image                        | Role                                                        |
| ---------- | ---------------------------- | ----------------------------------------------------------- |
| `frontend` | Angular 17 + nginx           | Upload UI, camera manager, live MJPEG preview                |
| `backend`  | Node 20 + Express + ffmpeg   | Upload/probe videos, spawn & supervise ffmpeg publishers     |
| `mediamtx` | `bluenviron/mediamtx`        | Streaming core that re-publishes each camera on local ports  |

Uploaded videos and camera definitions live in the `media_data` volume, so they survive restarts.
Streams themselves always come back stopped after a restart.

## Quick start

```bash
cp .env.example .env      # optional - tweak ports / public host
docker compose up --build
```

Then open <http://localhost:8090>.

Behind a corporate proxy, uncomment the `http_proxy` / `https_proxy` lines in `.env` — Compose
forwards them as build args so `apk` and `npm` can reach the internet during the image build.

1. **Videos** tab → drop an `.mp4` (or mkv/mov/avi/webm/ts) file and upload.
2. **Cameras** tab → pick the video, set resolution / fps / bitrate, create the camera.
3. Press **Start**. The camera URLs become live immediately.

## Consuming a stream

```bash
ffplay rtsp://localhost:8554/lobby-cam-01
vlc rtsp://localhost:8554/lobby-cam-01
curl -o frame.jpg http://localhost:3000/api/cameras/<camera-id>/snapshot
```

* HLS in a browser/player: `http://localhost:8888/lobby-cam-01/index.m3u8`
* WebRTC in a browser: `http://localhost:8889/lobby-cam-01`
* MJPEG (same-origin, used by the UI preview): `http://localhost:8090/api/cameras/<id>/mjpeg`

## Ports

| Port   | Purpose                    |
| ------ | -------------------------- |
| `8090` | Web UI                     |
| `3000` | Backend REST API           |
| `8554` | RTSP                       |
| `8888` | HLS                        |
| `8889` | WebRTC (WHEP)              |
| `1935` | RTMP                       |

All are configurable through `.env`.

## API

| Method   | Path                          | Description                             |
| -------- | ----------------------------- | --------------------------------------- |
| `GET`    | `/api/health`                 | Health + counters                       |
| `GET`    | `/api/endpoints`              | Public host/ports used to build URLs    |
| `GET`    | `/api/videos`                 | List uploaded videos                    |
| `POST`   | `/api/videos`                 | Multipart upload (`file`, `name`)       |
| `DELETE` | `/api/videos/:id`             | Delete a video (rejected if in use)     |
| `GET`    | `/api/cameras`                | List cameras with their stream URLs     |
| `POST`   | `/api/cameras`                | Create a camera from a video            |
| `POST`   | `/api/cameras/:id/start`      | Start publishing                        |
| `POST`   | `/api/cameras/:id/stop`       | Stop publishing                         |
| `DELETE` | `/api/cameras/:id`            | Stop and delete                         |
| `GET`    | `/api/cameras/:id/mjpeg`      | multipart/x-mixed-replace MJPEG feed    |
| `GET`    | `/api/cameras/:id/snapshot`   | Single JPEG frame                       |

## Local development

```bash
# terminal 1 - streaming core
docker compose up mediamtx

# terminal 2 - backend (needs ffmpeg/ffprobe on PATH)
cd backend && cp .env.example .env && npm install && npm run dev

# terminal 3 - frontend
cd frontend && npm install && npm start   # http://localhost:4200, proxies /api
```

## Notes

* Streaming to hosts other than the Docker host: set `PUBLIC_HOST` in `.env` to the machine's IP so
  the generated RTSP/HLS URLs are reachable from other devices.
* Uploads are capped by `MAX_UPLOAD_MB` (default 2048 MB). Only whitelisted video extensions with a
  `video/*` MIME type are accepted, and files are stored under generated UUID names.
* If ffmpeg keeps failing for a camera, the backend retries three times, then marks the camera as
  `error` and surfaces the ffmpeg log tail in the UI.
