// Cloudflare Pages Function — GET /api/sources
// Same contract and filtering rules as server.mjs, so the frontend can keep
// calling the API first and fall back to /data/catalog.json on static hosts.
import catalog from '../../data/catalog.json';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'public, max-age=300'
    }
  });

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().toLocaleLowerCase('ar');
  const category = url.searchParams.get('category');
  const region = url.searchParams.get('region');
  const access = url.searchParams.get('access');

  const items = catalog.filter(item => {
    const haystack = [item.name, item.short, item.category, item.bestFor, item.note, ...(item.tags || [])]
      .join(' ')
      .toLocaleLowerCase('ar');
    return (!q || haystack.includes(q)) &&
      (!category || item.category === category) &&
      (!region || item.region.includes(region)) &&
      (!access || item.access === access);
  });

  return json({ total: items.length, items });
}
