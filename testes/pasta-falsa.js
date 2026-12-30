"use strict";
// Um OneDrive de mentira, na memória, e aparelhos (abas isoladas) com o app de verdade ligados a ele. Só dados inventados.
// opcoes: ifMatch e nomeRepetido dizem se a gravação direta respeita If-Match e conflictBehavior=fail. Os dois casos são testados, porque a Microsoft não documenta o primeiro.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), http = require("http");
const APP = path.join(__dirname, ".."), TIPO = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/json" };
const G = "https://graph.microsoft.com/v1.0", ENVIO = "https://envio.exemplo/";

module.exports = async function monta(opcoes = {}) {
  const o = { ifMatch: true, nomeRepetido: true, ...opcoes }, itens = {}, sessoes = {}, pedidos = []; let seq = 1;
  const poe = (id, x) => itens[id] = { id, cTag: `"c:{${id}},${seq++}"`, lastModifiedDateTime: "2026-01-01T00:00:00Z", ...x };
  const grava = (i, corpo) => { i.c = corpo; i.cTag = `"c:{${i.id}},${seq++}"`; return i; };
  poe("ROOT", { name: "Sistema formulação SP", folder: {}, pai: "UP" }); poe("DI", { name: "Dietas", folder: {}, pai: "ROOT" }); poe("DF", { name: "Dietas descontinuadas", folder: {}, pai: "ROOT" });
  poe("US", { name: "Usuarios.json", file: {}, pai: "ROOT", c: JSON.stringify({ versao: 1, pessoas: [], data: "2026-01-01" }) });
  const fora = ({ c, pai, ...x }) => ({ ...x, parentReference: { driveId: "D", id: pai } });
  const acha = (pai, nome) => Object.values(itens).find(i => i.pai === pai && i.name === nome);
  const dietas = () => Object.values(itens).filter(i => ["DI", "DF"].includes(i.pai) && i.c).map(i => ({ ...JSON.parse(i.c), fora: i.pai === "DF" }));
  // antesDeGravar(nome): roda uma vez, entre o app decidir gravar e a gravação chegar. É a outra pessoa salvando nesse intervalo.
  const est = { antesDeGravar: null };
  async function rota(r) {
    const q = r.request(), m = q.method(), h = q.headers(), url = decodeURIComponent(q.url()), corpo = q.postData();
    const j = (x, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: status === 204 ? "" : JSON.stringify(x) });
    if (m === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const intervalo = async nome => { const f = est.antesDeGravar; if (f && !/^Teste/.test(nome)) { est.antesDeGravar = null; await f(nome); } };
    if (url.startsWith(ENVIO)) {
      const s = sessoes[url.slice(ENVIO.length)]; if (h.authorization || !/^bytes 0-\d+\/\d+$/.test(h["content-range"] || "")) return j({}, 401);
      if (!s.id && acha(s.pai, s.nome)) return j({}, 409);
      return j(fora(grava(s.id ? itens[s.id] : poe("N" + seq++, { name: s.nome, file: {}, pai: s.pai }), corpo)));
    }
    const u = url.replace(G, "").replace(/\?.*$/, ""), falha = /conflictBehavior=fail/.test(url); let k;
    if (m !== "GET") pedidos.push(`${m} ${u}`);
    if (u.startsWith("/me/drive/root:/")) return u.endsWith("Controle Estoque") ? itens.CE ? j(fora(itens.CE)) : j({}, 404) : j(fora(itens.ROOT));
    if (k = /^\/drives\/D\/items\/(\w+)\/children$/.exec(u)) return !itens[k[1]] ? j({}, 404) : m === "POST" ? j(fora(poe("P" + seq++, { name: JSON.parse(corpo).name, folder: {}, pai: k[1] })), 201) : j({ value: Object.values(itens).filter(i => i.pai === k[1]).map(fora) });
    if (k = /^\/drives\/D\/items\/(\w+)(?::\/(.+):)?\/(content|createUploadSession)$/.exec(u)) {
      const [, id, nome, que] = k; if (m === "GET") return itens[id] ? r.fulfill({ status: 200, body: itens[id].c }) : j({}, 404);
      await intervalo(nome || itens[id]?.name);
      const i = nome ? acha(id, nome) : itens[id]; if (!nome && !i) return j({}, 404);
      const cond = h["if-match"], velho = cond && i && cond !== i.cTag;
      if (que === "createUploadSession") { if (velho) return j({}, 412); if (nome && i) return j({}, 409); const s = "s" + seq++; sessoes[s] = nome ? { pai: id, nome } : { id }; return j({ uploadUrl: ENVIO + s }); }
      if (velho && o.ifMatch) return j({}, 412);
      if (nome && i && falha && o.nomeRepetido) return j({}, 409);
      return j(fora(grava(i || poe("N" + seq++, { name: nome, file: {}, pai: id }), corpo)));
    }
    if (k = /^\/drives\/D\/items\/(\w+)$/.exec(u)) {
      const i = itens[k[1]]; if (!i) return j({}, 404); if (m === "GET") return j(fora(i));
      if (m === "DELETE") { await intervalo(i.name); if (h["if-match"] && h["if-match"] !== i.cTag) return j({}, 412); delete itens[i.id]; return j(null, 204); }
      const { parentReference: p, ...x } = JSON.parse(corpo); Object.assign(i, x); if (p) i.pai = p.id; return j(fora(i));
    }
    return j({ url: u }, 400);
  }
  const MSAL = `window.msal={PublicClientApplication:class{async initialize(){}async handleRedirectPromise(){return null}getActiveAccount(){return{name:"Ana Exemplo",username:"ana@exemplo.com"}}getAllAccounts(){return[]}setActiveAccount(){}async acquireTokenSilent(){return{accessToken:"t"}}}}`;
  const srv = http.createServer((q, r) => { let u = q.url.split("?")[0]; if (u.endsWith("/")) u += "index.html"; fs.readFile(path.join(APP, u), (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TIPO[path.extname(u)] || "text/plain" }); r.end(b); }); });
  await new Promise(ok => srv.listen(0, ok)); const nav = await chromium.launch(), erros = [];

  // Um aparelho. guardadas: as dietas que ele já tem.
  async function aparelho(pagina = "") {
    const c = await nav.newContext({ serviceWorkers: "block" });
    await c.route("**/msal-browser.min.js", r => r.fulfill({ contentType: "text/javascript", body: MSAL })); await c.route(G + "/**", rota); await c.route(ENVIO + "**", rota);
    const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", e => erros.push(e.message)); p.on("dialog", d => d.accept());
    await p.goto(`http://localhost:${srv.address().port}/${pagina}`);
    const a = {
      p,
      quieto: () => p.waitForFunction(() => { const e = Nuvem.estado(); const n = JSON.stringify(e); if (!e.t || /…$/.test(e.t) || window._n !== n) { window._n = n; window._d = Date.now(); return false; } return Date.now() - window._d > 700; }, null, { polling: 50 }),
      sincroniza: async () => { await p.evaluate(() => { window._n = ""; Nuvem.sincronizar(); }); await a.quieto(); return p.evaluate(() => Nuvem.estado()); },
      dietas: () => p.evaluate(() => salvas()),
      // Salva como a tela faz: muda a dieta guardada e marca para enviar.
      salva: (id, muda) => p.evaluate(([id, m]) => { const l = salvas(), x = l.find(y => y.id === id) || {}; return guarda.por("lista", [{ ...x, ...m, data: m.data || new Date().toISOString(), pend: true }, ...l.filter(y => y.id !== id)]); }, [id, { id, ...muda }]),
      // Enche a memória do navegador até não caber mais nada.
      enche: (sobra = 0) => p.evaluate(sobra => { let t = "x".repeat(1 << 22), n = 0; while (t) { try { localStorage.setItem("enche" + n, t); n++; } catch { t = t.slice(t.length >> 1, t.length - 0); if (t.length === 1) break; } } if (sobra) { localStorage.removeItem("enche0"); const l = 1 << 22; localStorage.setItem("enche0", "x".repeat(l - sobra)); } }, sobra),
      esvazia: () => p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("enche")).forEach(k => localStorage.removeItem(k)))
    };
    await a.quieto(); return a;
  }
  return { itens, dietas, poe, grava, acha, est, pedidos, erros, aparelho, fim: async () => { await nav.close(); srv.close(); } };
};
module.exports.dieta = (id, x = {}) => ({ id, nome: "Dieta " + id, itens: [], data: "2026-01-02T10:00:00.000Z", ...x });
