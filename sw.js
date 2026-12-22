// Service worker: guarda o app no celular para funcionar sem internet.
// Ao publicar uma versão nova, mude o número abaixo.
const VERSAO = 'dietas-v1';
const ARQUIVOS = ['./', 'index.html', 'app.js', 'motor.js', 'leitor.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'logo.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data === 'atualizar') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Páginas: sempre o index guardado (funciona offline). Demais arquivos: primeiro o que está guardado.
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(resp => {
      if (resp.ok && new URL(req.url).origin === location.origin) {
        const copia = resp.clone();
        caches.open(VERSAO).then(c => c.put(req, copia));
      }
      return resp;
    }))
  );
});
