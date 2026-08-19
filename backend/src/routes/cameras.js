const express = require('express');
const { v4: uuidv4 } = require('uuid');

const store = require('../services/store');
const engine = require('../services/camera-engine');

const router = express.Router();

const RESOLUTIONS = {
  '480p': { width: 854, height: 480 },
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  source: { width: 0, height: 0 }
};

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function toDto(camera) {
  return {
    ...camera,
    live: engine.isRunning(camera.id),
    urls: engine.publicUrls(camera)
  };
}

router.get('/', (req, res) => {
  res.json(store.cameras.map(toDto));
});

router.get('/:id', (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  res.json(toDto(camera));
});

router.post('/', (req, res) => {
  const { name, videoId, resolution = '720p', fps = 25, bitrateKbps = 2500 } = req.body || {};

  if (!name || !String(name).trim()) return res.status(400).json({ error: 'name is required' });
  const video = store.findVideo(videoId);
  if (!video) return res.status(400).json({ error: 'videoId does not match an uploaded video' });
  if (!RESOLUTIONS[resolution]) {
    return res.status(400).json({ error: `resolution must be one of ${Object.keys(RESOLUTIONS).join(', ')}` });
  }

  const numericFps = Number(fps);
  const numericBitrate = Number(bitrateKbps);
  if (!Number.isFinite(numericFps) || numericFps < 1 || numericFps > 60) {
    return res.status(400).json({ error: 'fps must be between 1 and 60' });
  }
  if (!Number.isFinite(numericBitrate) || numericBitrate < 200 || numericBitrate > 20000) {
    return res.status(400).json({ error: 'bitrateKbps must be between 200 and 20000' });
  }

  let basePath = slugify(name) || 'camera';
  let streamPath = basePath;
  let suffix = 1;
  while (store.findCameraByPath(streamPath)) streamPath = `${basePath}-${++suffix}`;

  const camera = store.addCamera({
    id: uuidv4(),
    name: String(name).trim().slice(0, 80),
    path: streamPath,
    videoId: video.id,
    videoName: video.name,
    resolution,
    width: RESOLUTIONS[resolution].width,
    height: RESOLUTIONS[resolution].height,
    fps: Math.round(numericFps),
    bitrateKbps: Math.round(numericBitrate),
    loop: req.body.loop !== false,
    audio: req.body.audio === true && video.hasAudio,
    overlayTimestamp: req.body.overlayTimestamp !== false,
    status: 'stopped',
    lastError: null,
    startedAt: null,
    createdAt: new Date().toISOString()
  });

  res.status(201).json(toDto(camera));
});

router.post('/:id/start', (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  try {
    res.json(toDto(engine.start(camera.id)));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/stop', (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  res.json(toDto(engine.stop(camera.id)));
});

router.delete('/:id', (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  engine.stop(camera.id);
  store.removeCamera(camera.id);
  res.status(204).end();
});

const SOI = Buffer.from([0xff, 0xd8, 0xff]);
const BOUNDARY = 'ipcamframe';

router.get('/:id/mjpeg', (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  if (!engine.isRunning(camera.id)) return res.status(409).json({ error: 'Camera is not streaming' });

  res.writeHead(200, {
    'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
    Connection: 'close'
  });

  const child = engine.mjpegSource(camera);
  let buffer = Buffer.alloc(0);

  child.stdout.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    let next = buffer.indexOf(SOI, SOI.length);
    while (next !== -1) {
      const frame = buffer.subarray(0, next);
      buffer = buffer.subarray(next);
      res.write(`--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
      res.write(frame);
      res.write('\r\n');
      next = buffer.indexOf(SOI, SOI.length);
    }
  });

  const cleanup = () => {
    child.kill('SIGKILL');
    if (!res.writableEnded) res.end();
  };
  child.on('error', cleanup);
  child.on('close', cleanup);
  req.on('close', cleanup);
});

router.get('/:id/snapshot', async (req, res) => {
  const camera = store.findCamera(req.params.id);
  if (!camera) return res.status(404).json({ error: 'Camera not found' });
  if (!engine.isRunning(camera.id)) return res.status(409).json({ error: 'Camera is not streaming' });
  try {
    const jpeg = await engine.snapshot(camera);
    res.set('Content-Type', 'image/jpeg').set('Cache-Control', 'no-store').send(jpeg);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

module.exports = router;
