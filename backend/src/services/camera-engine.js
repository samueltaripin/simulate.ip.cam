const { spawn, execFile } = require('child_process');
const config = require('../config');
const store = require('./store');

// cameraId -> { process, restarts, timer }
const running = new Map();

const RESTART_DELAY_MS = 2000;
const MAX_LOG_CHARS = 4000;
const FONT_FILE = process.env.OVERLAY_FONT_FILE || '/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf';

function probe(filePath) {
  return new Promise((resolve, reject) => {
    execFile(
      'ffprobe',
      [
        '-v', 'error',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        filePath
      ],
      { maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return reject(new Error('Unable to read video file'));
        let parsed;
        try {
          parsed = JSON.parse(stdout);
        } catch {
          return reject(new Error('Unable to parse video metadata'));
        }
        const video = (parsed.streams || []).find((s) => s.codec_type === 'video');
        if (!video) return reject(new Error('File contains no video stream'));
        const [num, den] = String(video.avg_frame_rate || '0/1').split('/').map(Number);
        resolve({
          durationSeconds: parsed.format ? Math.round(parseFloat(parsed.format.duration) || 0) : 0,
          width: video.width || 0,
          height: video.height || 0,
          codec: video.codec_name || 'unknown',
          fps: den ? Math.round((num / den) * 100) / 100 : 0,
          hasAudio: (parsed.streams || []).some((s) => s.codec_type === 'audio')
        });
      }
    );
  });
}

function rtspTarget(camera) {
  return `rtsp://${config.mediamtx.host}:${config.mediamtx.rtspPort}/${camera.path}`;
}

function publicUrls(camera) {
  const { host, rtspPort, rtmpPort, hlsPort, webrtcPort } = config.publicEndpoints;
  return {
    rtsp: `rtsp://${host}:${rtspPort}/${camera.path}`,
    rtmp: `rtmp://${host}:${rtmpPort}/${camera.path}`,
    hls: `http://${host}:${hlsPort}/${camera.path}/index.m3u8`,
    webrtc: `http://${host}:${webrtcPort}/${camera.path}`,
    mjpeg: `/api/cameras/${camera.id}/mjpeg`,
    snapshot: `/api/cameras/${camera.id}/snapshot`
  };
}

function buildArgs(camera, sourcePath) {
  const args = ['-hide_banner', '-loglevel', 'warning', '-re'];
  if (camera.loop) args.push('-stream_loop', '-1');
  args.push('-i', sourcePath);

  const filters = [];
  if (camera.width && camera.height) {
    filters.push(`scale=${camera.width}:${camera.height}:force_original_aspect_ratio=decrease`);
    filters.push(`pad=${camera.width}:${camera.height}:(ow-iw)/2:(oh-ih)/2`);
  }
  if (camera.overlayTimestamp) {
    const label = camera.name.replace(/[^A-Za-z0-9 _-]/g, '');
    filters.push(
      `drawtext=fontfile=${FONT_FILE}:text='${label} %{localtime}':` +
        `x=12:y=12:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.45:boxborderw=6`
    );
  }
  if (filters.length) args.push('-vf', filters.join(','));

  args.push(
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-tune', 'zerolatency',
    '-profile:v', 'main',
    '-pix_fmt', 'yuv420p',
    '-b:v', `${camera.bitrateKbps}k`,
    '-maxrate', `${camera.bitrateKbps}k`,
    '-bufsize', `${camera.bitrateKbps * 2}k`,
    '-r', String(camera.fps),
    '-g', String(camera.fps * 2)
  );

  if (camera.audio) {
    args.push('-c:a', 'aac', '-b:a', '96k', '-ar', '44100');
  } else {
    args.push('-an');
  }

  args.push('-f', 'rtsp', '-rtsp_transport', 'tcp', rtspTarget(camera));
  return args;
}

function start(cameraId) {
  const camera = store.findCamera(cameraId);
  if (!camera) throw new Error('Camera not found');
  if (running.has(cameraId)) return store.updateCamera(cameraId, { status: 'running' });

  const video = store.findVideo(camera.videoId);
  if (!video) throw new Error('Source video no longer exists');

  spawnProcess(camera, video.storagePath, 0);
  return store.updateCamera(cameraId, { status: 'running', lastError: null, startedAt: new Date().toISOString() });
}

function spawnProcess(camera, sourcePath, restarts) {
  const child = spawn('ffmpeg', buildArgs(camera, sourcePath), { stdio: ['ignore', 'ignore', 'pipe'] });
  const entry = { process: child, restarts, timer: null, log: '' };
  running.set(camera.id, entry);

  child.stderr.on('data', (chunk) => {
    entry.log = (entry.log + chunk.toString()).slice(-MAX_LOG_CHARS);
  });

  child.on('error', (err) => {
    store.updateCamera(camera.id, { status: 'error', lastError: err.message });
    running.delete(camera.id);
  });

  child.on('exit', (code, signal) => {
    const current = running.get(camera.id);
    if (!current || current.process !== child) return; // already replaced or stopped
    running.delete(camera.id);

    if (signal === 'SIGTERM' || signal === 'SIGKILL') return; // deliberate stop

    const stored = store.findCamera(camera.id);
    if (!stored || stored.status === 'stopped') return;

    if (restarts >= 3) {
      store.updateCamera(camera.id, {
        status: 'error',
        lastError: `ffmpeg exited with code ${code}. ${entry.log.trim().split('\n').slice(-3).join(' ')}`.trim()
      });
      return;
    }
    const timer = setTimeout(() => spawnProcess(camera, sourcePath, restarts + 1), RESTART_DELAY_MS);
    running.set(camera.id, { process: null, restarts, timer, log: entry.log });
  });
}

function stop(cameraId) {
  const entry = running.get(cameraId);
  if (entry) {
    if (entry.timer) clearTimeout(entry.timer);
    if (entry.process) entry.process.kill('SIGTERM');
    running.delete(cameraId);
  }
  return store.updateCamera(cameraId, { status: 'stopped', lastError: null, startedAt: null });
}

function isRunning(cameraId) {
  const entry = running.get(cameraId);
  return Boolean(entry && entry.process);
}

function stopAll() {
  for (const id of Array.from(running.keys())) stop(id);
}

// Re-encodes the live RTSP stream into a multipart MJPEG feed for browser preview.
function mjpegSource(camera) {
  return spawn(
    'ffmpeg',
    [
      '-hide_banner', '-loglevel', 'error',
      '-rtsp_transport', 'tcp',
      '-i', rtspTarget(camera),
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-q:v', '6',
      '-r', '10',
      '-an',
      'pipe:1'
    ],
    { stdio: ['ignore', 'pipe', 'ignore'] }
  );
}

function snapshot(camera) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ffmpeg',
      [
        '-hide_banner', '-loglevel', 'error',
        '-rtsp_transport', 'tcp',
        '-i', rtspTarget(camera),
        '-frames:v', '1',
        '-f', 'image2',
        '-vcodec', 'mjpeg',
        'pipe:1'
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const chunks = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), 10000);
    child.stdout.on('data', (c) => chunks.push(c));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', () => {
      clearTimeout(timer);
      if (!chunks.length) return reject(new Error('No frame captured'));
      resolve(Buffer.concat(chunks));
    });
  });
}

module.exports = { probe, publicUrls, start, stop, stopAll, isRunning, mjpegSource, snapshot };
