import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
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
    if (url.pathname === '/api/health') {
      return send(res, 200, JSON.stringify({ status: 'ok', service: 'GeoSource API', version: '0.2.0' }));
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
    console.error(err);
    return send(res, 500, JSON.stringify({ error: 'Internal server error' }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GeoSource running at http://localhost:${PORT}`);
});
