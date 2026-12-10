// Cloudflare Pages Function — GET /api/egypt/stations
// Mirrors the route in server.mjs and the static file data/egypt_cpc_stations.json.
import stations from '../../../data/egypt_cpc_stations.json';

export async function onRequestGet() {
  return new Response(JSON.stringify({
    total: stations.count,
    stations: stations.stations,
    source: stations.source,
    retrieved: stations.retrieved
  }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
