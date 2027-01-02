// Service worker: guarda o app no celular para funcionar sem internet.
// Ao publicar uma versão nova, mude o número abaixo.
const VERSAO = 'dietas-v125';
const ARQUIVOS = ['./', 'index.html', 'preparo.html', 'inicio.html', 'inicio.js', 'base.js', 'acesso.js', 'app.js', 'ficha.js', 'ficha.css', 'real.js', 'solver.js', 'medidores.js', 'blocos.js', 'liberacao.js', 'historico.js', 'impressao.js', 'resumo.js', 'modulos.js', 'ficha-tratador.js', 'ficha-tratador.css', 'etiquetas.js', 'preparo.js', 'entregas.js', 'motor.js', 'nomes.js', 'leitor.js', 'nuvem.js', 'marcas.js', 'alimentos.js', 'planilha-alimentos.xlsx', 'manejo.js', 'perfis.js', 'plantel.js', 'recintos.js', 'propria.js', 'ajustes.js', 'instituicao.js', 'populacao.js', 'atribuir.js', 'medidas.js', 'padroes.js', 'internados.js', 'copia.js', 'proporcao.js', 'folheto.js', 'pedido.js', 'pedido-feira.js', 'carnes.js', 'nota.js', 'precos.js', 'planilha.js', 'saidas.js', 'painel.js', 'comparar.js', 'lado.js', 'painel.css', 'tema.css', 'msal-browser.min.js', 'manifest.webmanifest', 'preparo.webmanifest', 'inicio.webmanifest', 'icon-192.png', 'icon-512.png', 'bradypus.png', 'bradypus-simbolo.png'];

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
  if (new URL(req.url).pathname.startsWith(new URL('treinamento', self.registration.scope).pathname)) return; // o treinamento é à parte: vem sempre da rede, para a pessoa ter a versão mais nova
  // Páginas: a inicial, as fichas de preparo ou o index, sempre as guardadas (funciona offline). Demais arquivos: primeiro o que está guardado.
  if (req.mode === 'navigate') {
    e.respondWith(caches.match(['preparo.html', 'inicio.html'].find(p => new URL(req.url).pathname.endsWith('/' + p)) || 'index.html').then(r => r || fetch(req)));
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
