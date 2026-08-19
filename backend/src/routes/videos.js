const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

const config = require('../config');
const store = require('../services/store');
const engine = require('../services/camera-engine');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.mediaDir),
  // Never trust the client filename on disk - only the sanitised extension is reused.
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${config.allowedVideoExtensions.includes(ext) ? ext : '.bin'}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = config.allowedMimePrefixes.some((p) => (file.mimetype || '').startsWith(p));
    if (!config.allowedVideoExtensions.includes(ext) || !mimeOk) {
      return cb(new Error(`Unsupported file type. Allowed: ${config.allowedVideoExtensions.join(', ')}`));
    }
    cb(null, true);
  }
});

function toDto(video) {
  const { storagePath, ...rest } = video;
  return rest;
}

router.get('/', (req, res) => {
  res.json(store.videos.map(toDto));
});

router.post('/', upload.single('file'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  try {
    const metadata = await engine.probe(req.file.path);
    const video = store.addVideo({
      id: uuidv4(),
      name: (req.body.name || req.file.originalname || 'video').toString().slice(0, 120),
      originalName: req.file.originalname,
      storagePath: req.file.path,
      sizeBytes: req.file.size,
      uploadedAt: new Date().toISOString(),
      ...metadata
    });
    res.status(201).json(toDto(video));
  } catch (err) {
    fs.promises.unlink(req.file.path).catch(() => {});
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  const video = store.findVideo(req.params.id);
  if (!video) return res.status(404).json({ error: 'Video not found' });

  const inUse = store.cameras.filter((c) => c.videoId === video.id);
  if (inUse.length) {
    return res.status(409).json({
      error: `Video is used by ${inUse.length} camera(s). Delete them first.`,
      cameras: inUse.map((c) => c.name)
    });
  }

  fs.promises.unlink(video.storagePath).catch(() => {});
  store.removeVideo(video.id);
  res.status(204).end();
});

module.exports = router;
