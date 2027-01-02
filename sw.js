// La app se busca primero en la red (para recibir mejoras) y, sin conexión, sale de la copia guardada.
// El modelo y su motor pesan 59 MB: van en otra caché y se bajan una sola vez.
importScripts('version.js');
const APP = `closet-app-v${self.VERSION}`, PESADO = 'closet-pesado-v1', COMPARTIDO = 'closet-compartido';
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'reglas.js', 'db.js', 'nativo.js', 'version.js', 'sonidos/pestana.ogg', 'mimimi/normal.webp', 'mimimi/guino.webp', 'mimimi/feliz.webp', 'mimimi/piensa.webp', 'tema.js', 'sonidos/toque.mp3', 'sonidos/foto.mp3', 'sonidos/listo.mp3', 'sonidos/brillo.mp3', 'sonidos/error.mp3', 'recorte.worker.js', 'manifest.webmanifest',
  'icono-192.png', 'icono-512.png', 'vendor/familjen-grotesk-latin-wght-normal.woff2'];
const url = r => new URL(r, self.registration.scope).href;

self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(ARCHIVOS.map(a => new Request(url(a), { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // En GitHub Pages el almacenamiento se comparte con tus otras páginas: solo se borra lo de esta app.
  for (const k of await caches.keys()) if (k.startsWith('closet-') && ![APP, PESADO, COMPARTIDO].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

async function compartir(req) {
  const f = await req.formData();
  const img = f.getAll('imagen').find(x => x instanceof File && x.type.startsWith('image/'));
  if (!img) return Response.redirect(url('./?compartido=enlace'), 303);
  await (await caches.open(COMPARTIDO)).put(url('compartido'), new Response(img, { headers: { 'content-type': img.type } }));
  return Response.redirect(url('./?compartido=imagen'), 303);
}

async function pesado(e) {
  const req = e.request;
  const c = await caches.open(PESADO), hay = await c.match(req.url);
  if (hay) return hay;
  const r = await fetch(req);
  // Se guarda aparte, sin esperar, para que se vea avanzar la descarga. Si no hay espacio, funciona igual.
  if (r.ok) e.waitUntil(c.put(req.url, r.clone()).catch(() => {}));
  return r;
}

async function red(req) {
  const c = await caches.open(APP);
  try {
    // Pregunta siempre si cambió: GitHub Pages deja guardar 10 minutos y una actualización tardaría eso en verse.
    const r = await fetch(req, { cache: 'no-cache' });
    if (r.ok) await c.put(req.url.split('?')[0], r.clone());
    return r;
  } catch (err) {
    const hay = await c.match(req.url.split('?')[0]);
    if (hay) return hay;
    throw err;
  }
}

// Con la app cerrada, Chrome despierta esto más o menos una vez al día, si la app está instalada.
async function avisarVersion() {
  const nueva = +(await (await fetch(url('version.js'), { cache: 'no-store' })).text()).match(/VERSION = (\d+)/)[1];
  if (nueva > self.VERSION) await self.registration.showNotification('Clóset tiene una versión nueva', { body: 'Toca para abrirla y actualizar.', icon: url('icono-192.png'), tag: 'version', lang: 'es' });
}
// Referencias que esperaban ropa: app.js deja en cada una (lista) el día en que se completa. Se avisa una sola vez.
async function avisarRefs() {
  const db = await new Promise((si, no) => {
    const r = indexedDB.open('closet', 1);
    r.onupgradeneeded = () => r.transaction.abort(); // no existe todavía: crearla aquí, vacía, dejaría la app sin almacenes
    r.onsuccess = () => si(r.result); r.onerror = () => no(r.error);
  });
  const d = new Date(), hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const listas = await new Promise((si, no) => {
    const t = db.transaction('refs', 'readwrite'), refs = t.objectStore('refs'), r = refs.getAll();
    let xs = [];
    r.onsuccess = () => { xs = r.result.filter(x => x.avisar && !x.notificada && x.lista <= hoy); for (const x of xs) refs.put({ ...x, notificada: true }); };
    t.oncomplete = () => si(xs); t.onabort = () => no(t.error);
  });
  db.close();
  if (listas.length) await self.registration.showNotification(listas.length === 1 ? 'Ya puedes completar tu referencia' : `Ya puedes completar ${listas.length} referencias`, { body: 'Toda la ropa que lleva está disponible. Toca para verla.', icon: url('icono-192.png'), tag: 'refs', lang: 'es' });
}
self.addEventListener('periodicsync', e => e.tag === 'version' && e.waitUntil(Promise.allSettled([avisarVersion(), avisarRefs()])));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(v => v.find(c => c.url.startsWith(self.registration.scope))?.focus() ?? self.clients.openWindow(url('./'))));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method === 'POST' && r.url === url('compartir')) return e.respondWith(compartir(r));
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  if (r.cache === 'no-store') return; // buscar actualización: directo a la red, sin copia guardada
  e.respondWith(/\/(modelos\/|vendor\/ort)/.test(r.url) ? pesado(e) : red(r));
});
