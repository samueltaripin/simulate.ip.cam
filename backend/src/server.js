require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');

const config = require('./config');
const store = require('./services/store');
const engine = require('./services/camera-engine');
const videoRoutes = require('./routes/videos');
const cameraRoutes = require('./routes/cameras');

store.load();

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: config.corsOrigins,
  methods: ['GET', 'POST', 'DELETE'],
  allowedHeaders: ['Content-Type']
}));

app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 1000 }));
app.use(express.json({ limit: '1mb' }));

app.use('/api/videos', videoRoutes);
app.use('/api/cameras', cameraRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    videos: store.videos.length,
    cameras: store.cameras.length,
    streaming: store.cameras.filter((c) => engine.isRunning(c.id)).length,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/endpoints', (req, res) => {
  res.json(config.publicEndpoints);
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? `File exceeds the ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB limit`
      : err.message;
    return res.status(413).json({ error: message });
  }
  if (err && err.message) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(config.port, () => {
  console.log(`IP Camera Simulator backend running on port ${config.port}`);
});

function shutdown() {
  engine.stopAll();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = app;
