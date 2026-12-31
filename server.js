const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'recap-data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname));

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY;
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const GITHUB_API_BASE = 'https://api.github.com';
let githubSyncQueue = Promise.resolve();

function githubConfigured() {
  return Boolean(GITHUB_TOKEN && GITHUB_REPOSITORY);
}

function githubFileUrl(filePath) {
  return `/api/photos/${path.posix.basename(filePath)}`;
}

function normalizeGithubPhotoUrls(recap) {
  const normalize = (value) => {
    if (typeof value !== 'string') return value;
    const match = value.match(/(?:^|\/)recap-data\/photos\/([a-f0-9]{64}\.(?:png|jpe?g|gif|webp|avif))(?:\?.*)?$/i);
    return match ? `/api/photos/${match[1]}` : value;
  };

  if (Array.isArray(recap.polaroids)) {
    recap.polaroids.forEach((photo) => {
      if (photo && typeof photo === 'object') photo.img = normalize(photo.img);
    });
  }
  if (recap.song && typeof recap.song === 'object') recap.song.cover = normalize(recap.song.cover);
  if (Array.isArray(recap.camPhotos)) recap.camPhotos = recap.camPhotos.map(normalize);
  return recap;
}

async function githubRequest(method, filePath, body) {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const url = `${GITHUB_API_BASE}/repos/${GITHUB_REPOSITORY}/contents/${encodedPath}`;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const response = await fetch(method === 'GET' ? `${url}?ref=${encodeURIComponent(GITHUB_BRANCH)}` : url, {
    method,
    headers: method === 'GET' ? headers : { ...headers, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok && !(method === 'GET' && response.status === 404)) {
    throw new Error(`GitHub API ${response.status}: ${result.message || response.statusText}`);
  }
  return { response, result };
}

async function loadGithubBlob(sha) {
  const response = await fetch(`${GITHUB_API_BASE}/repos/${GITHUB_REPOSITORY}/git/blobs/${sha}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.encoding !== 'base64' || typeof result.content !== 'string') {
    throw new Error(`Could not download saved recap from GitHub (${response.status}).`);
  }
  return Buffer.from(result.content.replace(/\s/g, ''), 'base64').toString('utf8');
}

async function saveGithubFile(filePath, content, message) {
  const { response, result } = await githubRequest('GET', filePath);
  if (response.ok && filePath.startsWith('recap-data/photos/')) {
    // Photo paths are content-addressed, so an existing file is already identical.
    return;
  }
  const payload = {
    message,
    content: Buffer.from(content).toString('base64'),
    branch: GITHUB_BRANCH,
  };
  if (response.ok && result.sha) payload.sha = result.sha;
  await githubRequest('PUT', filePath, payload);
}

function uploadPhotoDataUrl(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^data:image\/(png|jpe?g|gif|webp|avif);base64,([\s\S]+)$/i);
  if (!match) return null;
  const extension = match[1].toLowerCase().replace('jpeg', 'jpg');
  const bytes = Buffer.from(match[2], 'base64');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  return {
    bytes,
    path: `recap-data/photos/${digest}.${extension}`,
  };
}

async function publishRecapToGithub(recap) {
  const photos = [];
  const addPhoto = (container, key) => {
    const upload = uploadPhotoDataUrl(container?.[key]);
    if (upload) photos.push({ container, key, ...upload });
  };

  if (Array.isArray(recap.polaroids)) recap.polaroids.forEach((photo) => addPhoto(photo, 'img'));
  if (recap.song) addPhoto(recap.song, 'cover');
  if (Array.isArray(recap.camPhotos)) {
    recap.camPhotos.forEach((photo, index) => {
      const upload = uploadPhotoDataUrl(photo);
      if (upload) photos.push({ key: index, array: recap.camPhotos, ...upload });
    });
  }

  for (const photo of photos) {
    await saveGithubFile(photo.path, photo.bytes, 'Add recap photo');
    const url = githubFileUrl(photo.path);
    if (photo.array) photo.array[photo.key] = url;
    else photo.container[photo.key] = url;
  }

  await saveGithubFile(DATA_FILE_GITHUB_PATH, JSON.stringify(recap, null, 2), 'Update recap data and photos');
}

const DATA_FILE_GITHUB_PATH = 'recap-data/data.json';

app.get('/healthz', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/photos/:filename', async (req, res) => {
  const filename = req.params.filename;
  const match = filename.match(/^([a-f0-9]{64})\.(png|jpe?g|gif|webp|avif)$/i);
  if (!match) return res.status(400).json({ message: 'Invalid photo path.' });
  if (!githubConfigured()) return res.status(503).json({ message: 'GitHub photo storage is not configured.' });

  const filePath = `recap-data/photos/${filename}`;
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  try {
    const response = await fetch(
      `${GITHUB_API_BASE}/repos/${GITHUB_REPOSITORY}/contents/${encodedPath}?ref=${encodeURIComponent(GITHUB_BRANCH)}`,
      {
        headers: {
          Accept: 'application/vnd.github.raw',
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
      }
    );
    if (!response.ok) return res.status(response.status === 404 ? 404 : 502).json({ message: 'Photo could not be loaded from GitHub.' });

    const contentTypes = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
    };
    res.set('Content-Type', contentTypes[match[2].toLowerCase()]);
      res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('Failed to retrieve photo from GitHub:', error.message);
    res.status(502).json({ message: 'Photo could not be loaded from GitHub.' });
  }
});

app.get('/api/recap', async (req, res) => {
  if (fs.existsSync(DATA_FILE)) {
    const recap = normalizeGithubPhotoUrls(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
    return res.json(recap);
  }

  if (githubConfigured()) {
    try {
      const { response, result } = await githubRequest('GET', DATA_FILE_GITHUB_PATH);
      if (response.ok && result.sha) {
        const recap = normalizeGithubPhotoUrls(JSON.parse(await loadGithubBlob(result.sha)));
        fs.writeFileSync(DATA_FILE, JSON.stringify(recap, null, 2));
        return res.json(recap);
      }
    } catch (error) {
      console.error('Failed to load recap from GitHub:', error.message);
      return res.status(502).json({ message: 'Could not load saved recap from GitHub.' });
    }
  }

  res.status(404).json({ message: 'No saved data yet' });
});

app.post('/api/recap', async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ ok: false, message: 'Expected recap data as a JSON object.' });
  }

  // Keep a local copy even if GitHub is unavailable or rejects a commit.
  fs.writeFileSync(DATA_FILE, JSON.stringify(req.body, null, 2));
  if (!githubConfigured()) {
    return res.json({ ok: true, githubConfigured: false, githubSynced: false });
  }

  try {
    const recap = normalizeGithubPhotoUrls(JSON.parse(JSON.stringify(req.body)));
    const sync = githubSyncQueue.then(async () => {
      await publishRecapToGithub(recap);
      fs.writeFileSync(DATA_FILE, JSON.stringify(recap, null, 2));
    });
    githubSyncQueue = sync.catch(() => {});
    await sync;
    res.json({ ok: true, githubConfigured: true, githubSynced: true });
  } catch (error) {
    console.error('GitHub recap sync failed:', error.message);
    res.status(502).json({ ok: false, githubConfigured: true, githubSynced: false, message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Our 2026 Recap running at http://localhost:${PORT}`);
});
