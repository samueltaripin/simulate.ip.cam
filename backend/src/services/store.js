const fs = require('fs');
const path = require('path');
const config = require('../config');

const EMPTY = { videos: [], cameras: [] };

let state = { ...EMPTY };

function load() {
  fs.mkdirSync(config.mediaDir, { recursive: true });
  fs.mkdirSync(path.dirname(config.stateFile), { recursive: true });
  try {
    const raw = fs.readFileSync(config.stateFile, 'utf8');
    const parsed = JSON.parse(raw);
    state = {
      videos: Array.isArray(parsed.videos) ? parsed.videos : [],
      // Streams never survive a restart, so every camera comes back stopped.
      cameras: (Array.isArray(parsed.cameras) ? parsed.cameras : []).map((c) => ({
        ...c,
        status: 'stopped',
        lastError: null
      }))
    };
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Failed to read state file:', err.message);
    state = { videos: [], cameras: [] };
    save();
  }
}

function save() {
  fs.writeFileSync(config.stateFile, JSON.stringify(state, null, 2));
}

module.exports = {
  load,
  save,
  get videos() {
    return state.videos;
  },
  get cameras() {
    return state.cameras;
  },
  findVideo(id) {
    return state.videos.find((v) => v.id === id);
  },
  findCamera(id) {
    return state.cameras.find((c) => c.id === id);
  },
  findCameraByPath(streamPath) {
    return state.cameras.find((c) => c.path === streamPath);
  },
  addVideo(video) {
    state.videos.push(video);
    save();
    return video;
  },
  removeVideo(id) {
    state.videos = state.videos.filter((v) => v.id !== id);
    save();
  },
  addCamera(camera) {
    state.cameras.push(camera);
    save();
    return camera;
  },
  updateCamera(id, patch) {
    const camera = state.cameras.find((c) => c.id === id);
    if (!camera) return null;
    Object.assign(camera, patch);
    save();
    return camera;
  },
  removeCamera(id) {
    state.cameras = state.cameras.filter((c) => c.id !== id);
    save();
  }
};
