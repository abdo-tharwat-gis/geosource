import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const API_ORIGIN = (process.env.GEOSOURCE_API_ORIGIN || `http://127.0.0.1:${process.env.GEOSOURCE_API_PORT || 8000}`).replace(/\/$/, '');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8'
};

async function loadCatalog() {
  return JSON.parse(await readFile(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/api/v1' || url.pathname.startsWith('/api/v1/')) {
      const chunks = [];
      if (!['GET', 'HEAD'].includes(req.method)) {
        for await (const chunk of req) chunks.push(chunk);
      }
      const upstream = await fetch(`${API_ORIGIN}${url.pathname}${url.search}`, {
        method: req.method,
        headers: {
          ...(req.headers['content-type'] ? { 'Content-Type': req.headers['content-type'] } : {}),
          ...(req.headers.accept ? { Accept: req.headers.accept } : {}),
        },
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const headers = {};
      for (const name of ['content-type', 'content-disposition', 'cache-control', 'content-length']) {
        const value = upstream.headers.get(name);
        if (value) headers[name] = value;
      }
      headers['X-Content-Type-Options'] = 'nosniff';
      res.writeHead(upstream.status, headers);
      if (upstream.body) Readable.fromWeb(upstream.body).pipe(res);
      else res.end();
      return;
    }
    if (url.pathname === '/api/health') {
      return send(res, 200, JSON.stringify({ status: 'ok', service: 'GeoSource Catalogue API', version: '0.4.0' }));
    }
    if (url.pathname === '/api/egypt/stations') {
      const stations = JSON.parse(await readFile(path.join(ROOT, 'data', 'egypt_cpc_stations.json'), 'utf8'));
      return send(res, 200, JSON.stringify({ total: stations.count, stations: stations.stations, source: stations.source, retrieved: stations.retrieved }));
    }
    if (url.pathname === '/api/sources') {
      const all = await loadCatalog();
      const q = (url.searchParams.get('q') || '').trim().toLocaleLowerCase('ar');
      const category = url.searchParams.get('category');
      const region = url.searchParams.get('region');
      const access = url.searchParams.get('access');
      const filtered = all.filter(item => {
        const haystack = [item.name, item.short, item.category, item.bestFor, item.note, ...(item.tags || [])].join(' ').toLocaleLowerCase('ar');
        return (!q || haystack.includes(q)) && (!category || item.category === category) && (!region || item.region.includes(region)) && (!access || item.access === access);
      });
      return send(res, 200, JSON.stringify({ total: filtered.length, items: filtered }));
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    const target = path.resolve(ROOT, `.${pathname}`);
    if (!target.startsWith(ROOT + path.sep) && target !== ROOT) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    const info = await stat(target);
    if (!info.isFile()) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    res.end(body);
  } catch (err) {
    if (err?.code === 'ENOENT') return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    if (req.url?.startsWith('/api/v1')) {
      return send(res, 502, JSON.stringify({ detail: 'محرك المعالجة غير متصل. شغّل Python backend وتأكد من المنفذ 8000.' }));
    }
    console.error(err);
    return send(res, 500, JSON.stringify({ error: 'Internal server error' }));
  }
});

let backendProcess = null;
if (process.env.GEOSOURCE_START_BACKEND !== 'false') {
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  backendProcess = spawn(python, ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(process.env.GEOSOURCE_API_PORT || 8000)], {
    cwd: ROOT,
    env: { ...process.env },
    stdio: 'inherit',
    windowsHide: true,
  });
  backendProcess.on('error', error => console.error(`[GeoSource] Could not start Python backend: ${error.message}. Install requirements.txt or set GEOSOURCE_START_BACKEND=false.`));
  backendProcess.on('exit', code => {
    if (code !== 0 && code !== null) console.error(`[GeoSource] Python backend stopped with code ${code}.`);
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GeoSource running at http://localhost:${PORT}`);
  console.log(`Processing API proxy: ${API_ORIGIN}/api/v1`);
  if (process.env.GEOSOURCE_START_BACKEND !== 'false') console.log('Python processing API is starting; install dependencies with: python -m pip install -r requirements.txt');
});

function shutdown() {
  server.close();
  if (backendProcess && !backendProcess.killed) backendProcess.kill();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

