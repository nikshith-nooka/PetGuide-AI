// Serves the static site. Cloudflare refuses files over 25 MiB, so the build script stores those in parts
// (BIG lists them) and this joins the parts again when one is requested.
import BIG from './big.json';
import HEADERS from './headers.json';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const big = BIG[url.pathname];
    if (big) {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
      const headers = { ...HEADERS, 'Content-Type': big.type, ETag: big.etag, 'Cache-Control': big.cache };
      if (request.headers.get('If-None-Match')?.includes(big.etag)) return new Response(null, { status: 304, headers });
      if (request.method === 'HEAD') return new Response(null, { headers: { ...headers, 'Content-Length': String(big.size) } });
      const { readable, writable } = new FixedLengthStream(big.size);
      const part = i => env.ASSETS.fetch(new URL(`${url.pathname}.part${i}`, url));
      const first = await part(0);
      if (!first.ok) return new Response('Not available', { status: 502 });
      (async () => {
        for (let i = 0; i < big.parts; i++) {
          const res = i ? await part(i) : first;
          if (!res.ok) throw new Error(`part ${i}: ${res.status}`);
          await res.body.pipeTo(writable, { preventClose: true });
        }
        await writable.close();
      })().catch(e => writable.abort(e).catch(() => {}));
      return new Response(readable, { headers });
    }
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404, headers: HEADERS });
    const res = await env.ASSETS.fetch(request);
    // A missing file must be a 404, not the app's page.
    if (/\.[a-z0-9]+$/i.test(url.pathname) && !url.pathname.endsWith('.html') && res.headers.get('Content-Type')?.startsWith('text/html')) {
      return new Response('Not found', { status: 404, headers: HEADERS });
    }
    return res;
  },
};
