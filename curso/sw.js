// Serves the sealed course: /curso/c/<path> is decrypted here from /curso/s/<piece>.bin
// with the key the door (index.html) left in IndexedDB. Byte ranges are honoured so videos stream and seek.
const SCOPE = new URL('./', self.location).pathname;
let key = null, table = null, loading = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'reset') { key = null; table = null; loading = null; } });

function storedKey() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('curso-vimarsha', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const g = r.result.transaction('k').objectStore('k').get('key');
      g.onsuccess = () => res(g.result || null);
      g.onerror = () => rej(g.error);
    };
  });
}

async function piece(name, opts) {
  const r = await fetch(SCOPE + 's/' + name + '.bin', opts);
  if (!r.ok) throw new Error('piece ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)));
}

function ready() {
  if (table) return Promise.resolve(true);
  if (!loading) loading = (async () => {
    try {
      key = await storedKey();
      if (!key) return false;
      const m = JSON.parse(new TextDecoder().decode(await piece('m', { cache: 'no-cache' })));
      if (m.ok !== 'vimarsha') return false;
      table = m.files;
      return true;
    } catch (e) { key = null; return false; }
    finally { loading = null; }
  })();
  return loading;
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(SCOPE + 'c/')) return;
  e.respondWith(serve(e.request, u));
});

async function serve(req, u) {
  let rel = decodeURIComponent(u.pathname.slice(SCOPE.length + 2));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (!(await ready())) {
    if (req.mode === 'navigate') return Response.redirect(SCOPE + '?volver=' + encodeURIComponent(rel), 302);
    return new Response('', { status: 401 });
  }
  const f = table[rel];
  if (!f) return new Response('No encontrado', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

  let start = 0, end = f.size - 1, partial = false;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (m && (m[1] !== '' || m[2] !== '')) {
    partial = true;
    if (m[1] === '') start = Math.max(0, f.size - Number(m[2]));
    else {
      start = Number(m[1]);
      // open-ended ranges get a few pieces at a time: the player asks again for the rest
      end = m[2] !== '' ? Math.min(Number(m[2]), f.size - 1) : Math.min(f.size - 1, start + 4 * f.piece - 1);
    }
    if (start >= f.size || start > end)
      return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + f.size } });
  }

  const first = Math.floor(start / f.piece), last = Math.max(first, Math.floor(end / f.piece));
  let i = first, next = f.size ? piece(f.p[first]) : null;
  const body = new ReadableStream({
    async pull(c) {
      if (i > last || !next) { c.close(); return; }
      const b = await next;
      next = i + 1 <= last ? piece(f.p[i + 1]) : null;   // fetch the next piece while this one is read
      const a = i === first ? start - i * f.piece : 0;
      const z = i === last ? end - i * f.piece + 1 : b.length;
      c.enqueue(b.subarray(a, z));
      i++;
    }
  });
  const headers = { 'Content-Type': f.type, 'Content-Length': String(f.size ? end - start + 1 : 0),
                    'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${f.size}`;
  return new Response(body, { status: partial ? 206 : 200, headers });
}
