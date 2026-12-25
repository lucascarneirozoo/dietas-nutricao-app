// Service worker: guarda o app no celular para funcionar sem internet.
// Ao publicar uma versão nova, mude o número abaixo.
const VERSAO = 'dietas-v61';
const ARQUIVOS = ['./', 'index.html', 'preparo.html', 'base.js', 'app.js', 'ficha.js', 'ficha.css', 'liberacao.js', 'historico.js', 'impressao.js', 'preparo.js', 'motor.js', 'leitor.js', 'nuvem.js', 'marcas.js', 'manejo.js', 'perfis.js', 'plantel.js', 'recintos.js', 'propria.js', 'ajustes.js', 'medidas.js', 'padroes.js', 'internados.js', 'copia.js', 'proporcao.js', 'folheto.js', 'pedido.js', 'pedido-feira.js', 'painel.js', 'painel.css', 'msal-browser.min.js', 'manifest.webmanifest', 'preparo.webmanifest', 'icon-192.png', 'icon-512.png', 'logo.png'];

// Direto do servidor: o navegador guarda os arquivos por alguns minutos, e a versão nova podia ficar com os arquivos da anterior.
const guardaTudo = c => c.addAll(ARQUIVOS.map(f => new Request(f, { cache: 'reload' })));

self.addEventListener('install', e => {
  self.skipWaiting(); // a versão nova vale na próxima vez que o app abrir
  e.waitUntil(caches.open(VERSAO).then(guardaTudo));
});

// Só apaga versões antigas deste app: o Estoque guarda os arquivos dele no mesmo lugar.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dietas-') && k !== VERSAO).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data === 'atualizar') self.skipWaiting();
  // O app de Estoque fica no mesmo endereço e, ao se atualizar, pode limpar a cópia guardada deste. Se sumiu, guarda de novo.
  if (e.data === 'conferir') e.waitUntil(caches.open(VERSAO).then(async c => { if ((await c.keys()).length < ARQUIVOS.length) await guardaTudo(c); }));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return; // o cadastro do Estoque vem sempre da rede
  // Páginas: as fichas de preparo ou o index, sempre os guardados (funciona offline). Demais arquivos: primeiro o que está guardado.
  if (req.mode === 'navigate') {
    e.respondWith(caches.match(new URL(req.url).pathname.endsWith('/preparo.html') ? 'preparo.html' : 'index.html').then(r => r || fetch(req)));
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
