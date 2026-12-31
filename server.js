const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'recap-data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname));

app.get('/api/recap', (req, res) => {
  if (fs.existsSync(DATA_FILE)) {
    return res.json(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  }
  res.status(404).json({ message: 'No saved data yet' });
});

app.post('/api/recap', (req, res) => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(req.body, null, 2));
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Our 2026 Recap running at http://localhost:${PORT}`);
});
