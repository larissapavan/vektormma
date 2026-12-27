// Only /api requests invoke a Function. Static HTML and media remain on the Pages CDN.
const ORIGIN = 'https://ufc-fight-predictor-api-production.up.railway.app';

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const upstream = new URL(ORIGIN);
  upstream.pathname = incoming.pathname.slice('/api'.length) || '/';
  upstream.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
  try {
    const response = await fetch(upstream, init);
    const result = new Response(response.body, response);
    const location = result.headers.get('location');
    if (location) {
      const target = new URL(location, upstream);
      if (target.origin === ORIGIN) {
        result.headers.set('location', '/api' + target.pathname + target.search + target.hash);
      }
    }
    return result;
  } catch {
    return Response.json({ detail: 'API temporarily unavailable' }, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
