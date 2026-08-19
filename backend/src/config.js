const path = require('path');

const MEDIA_DIR = path.resolve(process.env.MEDIA_DIR || './data/media');
const STATE_FILE = path.resolve(process.env.STATE_FILE || './data/state.json');

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  mediaDir: MEDIA_DIR,
  stateFile: STATE_FILE,
  maxUploadBytes: parseInt(process.env.MAX_UPLOAD_MB || '2048', 10) * 1024 * 1024,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4200,http://localhost:8090')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  mediamtx: {
    host: process.env.MEDIAMTX_HOST || 'localhost',
    rtspPort: parseInt(process.env.MEDIAMTX_RTSP_PORT || '8554', 10)
  },
  publicEndpoints: {
    host: process.env.PUBLIC_HOST || 'localhost',
    rtspPort: parseInt(process.env.PUBLIC_RTSP_PORT || '8554', 10),
    rtmpPort: parseInt(process.env.PUBLIC_RTMP_PORT || '1935', 10),
    hlsPort: parseInt(process.env.PUBLIC_HLS_PORT || '8888', 10),
    webrtcPort: parseInt(process.env.PUBLIC_WEBRTC_PORT || '8889', 10)
  },
  allowedVideoExtensions: ['.mp4', '.mkv', '.mov', '.avi', '.webm', '.m4v', '.mpg', '.mpeg', '.ts'],
  allowedMimePrefixes: ['video/', 'application/octet-stream']
};
