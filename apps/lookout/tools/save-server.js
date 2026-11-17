// A dev helper for review screenshots: saves a PNG POSTed to /save/<name>.png into apps/lookout/review/ (CORS open, localhost only).
//   node apps/lookout/tools/save-server.js          then, in a page:  canvas.toBlob(b => fetch('http://localhost:8791/save/phase2-view.png', { method: 'POST', body: b }))
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'review'), PORT = Number(process.env.PORT || 8791);
fs.mkdirSync(DIR, { recursive: true });
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  const m = /^\/save\/([A-Za-z0-9_-]+\.png)$/.exec(req.url || '');
  if (req.method !== 'POST' || !m) { res.writeHead(404, cors); res.end('no'); return; }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { const b = Buffer.concat(chunks); fs.writeFileSync(path.join(DIR, m[1]), b); res.writeHead(200, cors); res.end(`saved ${m[1]} (${b.length} bytes)`); });
}).listen(PORT, '127.0.0.1', () => console.log(`saving PNGs to ${DIR} on http://localhost:${PORT}/save/<name>.png`));
