"use strict";
// Login Microsoft e troca de arquivos com a pasta de dados no OneDrive.
// O Banco é só lido. Cada dieta é um arquivo na subpasta "Dietas" ou, se está fora de uso, em "Dietas descontinuadas". As marcas em uso ficam em "Marcas.json", as pessoas e os perfis, em "Usuarios.json" (acesso.js), os setores de entrega, em "Configuracoes.json", e o tamanho das presas e os pesos por unidade, em "Medidas.json". O peso dos feixes de cada entrega e os ajustes do pedido de hortifrúti ficam em "Painel.json". Os alimentos cadastrados fora do Banco, em "Alimentos novos.json" (alimentos.js). Os preços das entregas de hortifrúti e capins, em "Precos.json" (precos.js). Os animais e os recintos da instituição, em "Plantel.json" (populacao.js).
// Se muitas dietas somem da pasta de uma vez, nada é enviado nem retirado até a pessoa resolver (copia.js). A cópia de segurança fica fora da pasta de dados, para não se perder junto com ela.
// Os animais internados e a instituição (instituicao.js) ficam na pasta das dietas, porque a bancada só lê essa pasta.
const Nuvem = (() => {
  if (typeof Lado !== "undefined" && Lado) return Lado.nuvem; // metade de Comparar dietas: quem fala com o OneDrive é a página de fora
  const CLIENT_ID = "08079724-bb68-4a8b-8cf7-5fa77964af9a", ESCOPOS = ["Files.ReadWrite.All"], GRAPH = "https://graph.microsoft.com/v1.0";
  const PASTA = "Nutri SP/Sistema formulação SP", PASTA_ESTOQUE = "Nutri SP/Controle Estoque", SUBPASTA = "Dietas", SUBFORA = "Dietas descontinuadas", ARQ_MARCAS = "Marcas.json", PASTA_COPIAS = "Cópia de segurança das dietas", COPIAS = 12, PASTA_COMUM = "Comum";
  // O link de compartilhamento da pasta de dados. Sozinho não abre nada: só entra a conta liberada pelo dono no OneDrive.
  const LINK_PASTA = "https://1drv.ms/f/c/BA31E598BB7F2C19/Au8QrPGTYtFHnPrLbqg00Mc?e=v5mXMN", SEM_PASTA = [400, 403, 404];
  // O mesmo para a pasta "Controle Estoque". É o link que o app de Estoque usa.
  const LINK_ESTOQUE = "https://1drv.ms/f/c/BA31E598BB7F2C19/AqaoiU9VH4ZEjZNTFIBKeUg?e=j25o6e";
  // Endereço registrado no Entra; usado mesmo se o app for aberto por um link um pouco diferente.
  const OFICIAL = "https://lucascarneirozoo.github.io/dietas-nutricao-app/";
  const redirect = location.hostname.endsWith("github.io") ? OFICIAL : location.origin + location.pathname.replace(/index\.html$/, "");
  let pca = null, conta = null, rodando = false, denovo = false, estado = { t: "" }, avisa = () => {}, app = null, sumico = null, pedida = null, tentou = 0, recusou = false, recusas = 0, provada = null;
  const muda = (t, erro) => { estado = { t, erro: !!erro }; avisa(); };

  async function iniciar(a) {
    app = a; avisa = a.aoMudar;
    if (!window.msal || !window.isSecureContext) return;
    try {
      pca = new msal.PublicClientApplication({ auth: { clientId: CLIENT_ID, authority: "https://login.microsoftonline.com/common", redirectUri: redirect, postLogoutRedirectUri: redirect, navigateToLoginRequestUrl: false }, cache: { cacheLocation: "localStorage" } });
      await pca.initialize();
      const r = await pca.handleRedirectPromise();
      if (r?.account) pca.setActiveAccount(r.account);
      conta = pca.getActiveAccount() || pca.getAllAccounts()[0] || null;
      if (conta) pca.setActiveAccount(conta);
    } catch (e) { console.warn("login", e); muda("Não consegui iniciar o login", true); }
    // O login sempre volta para o endereço registrado no Entra. Se ele começou nas fichas de preparo, segue para lá.
    if (!app.fichas && sessionStorage.getItem("voltaPreparo")) { sessionStorage.removeItem("voltaPreparo"); return location.replace("preparo.html"); }
    avisa(); sincronizar();
    addEventListener("online", () => sincronizar());
    addEventListener("offline", () => avisa());
  }
  // de: a conta já usada neste aparelho; com ela, o login costuma se renovar sem pedir nada.
  const entrar = de => { if (!pca) return; if (app.fichas) sessionStorage.setItem("voltaPreparo", "1"); return pca.loginRedirect({ scopes: ESCOPOS, ...(typeof de === "string" ? { loginHint: de } : { prompt: "select_account" }) }).catch(() => muda("Não consegui abrir o login", true)); };
  async function graph(tok, url, opt = {}) {
    const r = await fetch(GRAPH + url, { ...opt, headers: { Authorization: "Bearer " + tok, ...(opt.headers || {}) } });
    if (!r.ok) { const e = new Error("Graph " + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  }
  const cam = p => p.split("/").map(encodeURIComponent).join("/");
  const json = (metodo, o) => ({ method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });
  async function filhos(tok, drive, id) {
    const l = []; let url = `/drives/${drive}/items/${id}/children?$top=200`;
    while (url) { const r = await graph(tok, url); l.push(...r.value); url = r["@odata.nextLink"]?.replace(GRAPH, "") || null; }
    return l;
  }
  async function baixa(tok, drive, i) {
    const u = i["@microsoft.graph.downloadUrl"];
    if (u) try { const r = await fetch(u); if (r.ok) return r; } catch { /* tenta pelo Graph */ }
    const r = await fetch(`${GRAPH}/drives/${drive}/items/${i.id}/content`, { headers: { Authorization: "Bearer " + tok } });
    if (!r.ok) { const e = new Error("download " + r.status); e.status = r.status; throw e; }
    return r;
  }

  /* ---------- gravação protegida ---------- */
  // Só grava se o arquivo ainda for a versão que o app leu (tag) ou, sem tag, se ele ainda não existe. Se não for, dá erro 412 ou 409, e quem chamou lê de novo antes de mandar.
  // A Microsoft documenta essa condição na sessão de envio (createUploadSession), mas não na gravação direta. Por isso cada navegador experimenta a direta uma vez, em um arquivo de teste que é apagado, e só a usa se ela recusar como deve.
  // Na sessão, a versão é conferida ao abrir o envio, logo antes de mandar: sobra um intervalo bem menor, e não nenhum.
  const mudouLa = e => [409, 412].includes(e.status), NOVO = "?@microsoft.graph.conflictBehavior=fail";
  async function direta(tok, drive, raiz) {
    const g = provada || guarda.ler("gravaDireta", null); if (g?.drive === drive) return g.ok;
    const nome = `Teste de gravação ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.txt`, novo = `/drives/${drive}/items/${raiz}:/${encodeURIComponent(nome)}:/content${NOVO}`;
    const poe = (url, corpo, tag) => graph(tok, url, { method: "PUT", headers: { "Content-Type": "text/plain", ...(tag && { "If-Match": tag }) }, body: corpo });
    const recusa = (p, s) => p.then(() => false, e => { if (e.status === s) return true; throw e; });
    let a = null, ok = false;
    try {
      a = await poe(novo, "1"); const url = `/drives/${drive}/items/${a.id}/content`;
      const b = await poe(url, "2", a.cTag).catch(e => { if ([400, 412].includes(e.status)) return null; throw e; }); // nem a versão certa ele aceita
      ok = !!b && b.cTag !== a.cTag && await recusa(poe(url, "3", a.cTag), 412) && await recusa(poe(novo, "4"), 409);
      provada = { drive, ok }; guarda.por("gravaDireta", provada);
    } catch (e) { console.warn("teste de gravação", e); ok = false; } // não deu para testar: desta vez vai pela sessão
    finally { if (a) await graph(tok, `/drives/${drive}/items/${a.id}`, { method: "DELETE" }).catch(() => {}); }
    return ok;
  }
  // i: o arquivo como o app leu, se existe. pai e nome: onde criar, se não existe. raiz: a pasta de dados, para o teste.
  async function grava(tok, drive, raiz, i, pai, nome, corpo) {
    const url = i ? `/drives/${drive}/items/${i.id}` : `/drives/${drive}/items/${pai}:/${encodeURIComponent(nome)}:`, cond = i && { "If-Match": i.cTag };
    if (await direta(tok, drive, raiz)) return graph(tok, `${url}/content${i ? "" : NOVO}`, { method: "PUT", headers: { "Content-Type": "application/json", ...cond }, body: corpo });
    const o = json("POST", { item: { "@microsoft.graph.conflictBehavior": i ? "replace" : "fail" } }), s = await graph(tok, `${url}/createUploadSession`, { ...o, headers: { ...o.headers, ...cond } });
    const b = new TextEncoder().encode(corpo), r = await fetch(s.uploadUrl, { method: "PUT", headers: { "Content-Range": `bytes 0-${b.length - 1}/${b.length}` }, body: b }); // sem o login: o endereço já vem autorizado
    if (!r.ok) { const e = new Error("envio " + r.status); e.status = r.status; throw e; }
    const n = await r.json(); return n.cTag ? n : graph(tok, `/drives/${drive}/items/${n.id}`);
  }

  const arquivo = d => `${d.nome.replace(/[\\/:*?"<>|#%]/g, "-").replace(/[. ]+$/, "").slice(0, 80)} [${d.id}].json`;
  const idDe = nome => /\[([a-z0-9]+)\]\.json$/i.exec(nome)?.[1];
  const conteudo = d => { const { od, pend, fora, ...x } = d; return JSON.stringify({ versao: 1, ...x }, null, 1); };

  // O arquivo da pasta mudou desde a última vez, mas pode ter sido este aparelho: o envio chegou lá e a resposta se perdeu
  // (internet caiu, app fechado). Só é conflito se o que está lá não for igual ao daqui nem ao último envio daqui.
  const marcaDe = d => {
    const { versao, data, od, pend, fora, ...x } = d; // a hora em que foi salva não conta
    const t = JSON.stringify(x, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
    let h = 5381; for (let k = 0; k < t.length; k++) h = h * 33 + t.charCodeAt(k) >>> 0; return t.length + "-" + h;
  };
  // Devolve o que está lá, se for outra versão, ou nada.
  async function outroMudou(tok, drive, i, d) {
    const r = await baixa(tok, drive, i); let x, m; try { x = await r.json(); m = marcaDe(x); if (!Array.isArray(x.itens)) return null; } catch { return null; } // ilegível: vale a daqui
    return m !== marcaDe(d) && m !== app.enviando(d.id) ? x : null;
  }

  // Um arquivo de cadastro que é lido e escrito: as marcas (Marcas.json) ou as configurações. m cuida do conteúdo; i é o arquivo na pasta, se existe.
  async function cadastro(tok, drive, pai, i, m, nome, oque, raiz = pai) {
    if (i && i.cTag !== m.tag()) {
      try { m.junta(await (await baixa(tok, drive, i)).json(), i.cTag); }
      catch (e) { if (e.status || e.cheia) throw e; return app.aviso(`Não consegui ler o arquivo ${nome} da pasta. ${oque} daqui não foram enviadas.`); } // não escreve por cima
    }
    if (!m.pend()) return;
    const corpo = m.conteudo(); let n;
    try { n = await grava(tok, drive, raiz, i, pai, nome, corpo); } catch (e) { if (!mudouLa(e)) throw e; recusou = denovo = true; return; } // alguém gravou neste meio-tempo: na volta, lê, junta e manda
    m.enviado(corpo, n.cTag);
    if (m.pend()) denovo = true;
  }

  /* ---------- dietas que sumiram da pasta ---------- */
  // Apagar algumas é normal. Muitas de uma vez, ou a pasta inteira, costuma ser pasta renomeada, movida ou apagada sem querer.
  const muitas = (n, total) => n >= 10 || n >= 3 && n >= total / 5;
  async function procuraSumico(tok, drive, dentro, la) {
    const daqui = app.lista().filter(x => x.od), ids = daqui.filter(x => !la[x.id]).map(x => x.id);
    const fora = [false, true].find(f => !dentro.some(i => i.folder && i.name === (f ? SUBFORA : SUBPASTA)) && daqui.some(x => !!x.fora === f && !la[x.id]));
    if (fora === undefined) return muitas(ids.length, daqui.length) ? { ids } : null;
    let achada = null; const id = guarda.ler("pastas", {})[fora];
    if (id) try { const i = await graph(tok, `/drives/${drive}/items/${id}`); if (!i.deleted) achada = { id, nome: i.name, onde: decodeURIComponent(i.parentReference?.path?.split("root:")[1] || "").slice(1) }; } catch (e) { if (e.status !== 404) throw e; }
    return { ids, pasta: fora ? SUBFORA : SUBPASTA, achada };
  }
  async function voltaPasta() {
    const s = sumico; if (!s?.achada) return;
    try { const tok = await token(), raiz = await graph(tok, `/me/drive/root:/${cam(PASTA)}`); await graph(tok, `/drives/${raiz.parentReference.driveId}/items/${s.achada.id}`, json("PATCH", { name: s.pasta, parentReference: { id: raiz.id } })); }
    catch (e) { console.warn(e); return app.aviso("Não consegui pôr a pasta de volta. Arrume no OneDrive e toque em “Já arrumei”."); }
    return sincronizar();
  }

  /* ---------- cópia de segurança ---------- */
  const token = async () => (await pca.acquireTokenSilent({ scopes: ESCOPOS, account: conta })).accessToken;
  const diaDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const novaPasta = (tok, drive, pai, nome) => graph(tok, `/drives/${drive}/items/${pai}/children`, json("POST", { name: nome, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }));
  // As cópias que existem, da mais nova para a mais velha. A que ficou pela metade tem outro nome e não conta.
  async function listaCopias(tok, drive, raiz) {
    const pai = (await filhos(tok, drive, raiz.parentReference.id)).find(i => i.folder && i.name === PASTA_COPIAS), tudo = pai ? (await filhos(tok, drive, pai.id)).filter(i => i.folder) : [];
    return { pai, prontas: tudo.filter(i => /^\d{4}-\d\d-\d\d$/.test(i.name)).sort((a, b) => b.name.localeCompare(a.name)), metade: tudo.filter(i => /^\d{4}-\d\d-\d\d \(incompleta\)$/.test(i.name)) };
  }
  // Uma por semana, ou quando a pessoa pede. Só depois de tudo sincronizado, com o que está neste aparelho igual ao que está na pasta.
  async function copia(tok, drive, raiz) {
    const limite = diaDe(new Date(Date.now() - 6 * 864e5)), nova = d => d && d >= limite && d <= diaDe(new Date());
    if (!app.lista().length || !pedida && (nova(app.copia.ultima()) || Date.now() - tentou < 36e5)) return;
    tentou = Date.now(); const { pai, prontas, metade } = await listaCopias(tok, drive, raiz);
    if (!pedida && nova(prontas[0]?.name)) return app.copia.anota(prontas[0].name);
    muda("Fazendo a cópia de segurança…");
    const apaga = i => graph(tok, `/drives/${drive}/items/${i.id}`, { method: "DELETE" }), dia = diaDe(new Date()), poe = (nome, corpo) => graph(tok, `/drives/${drive}/items/${dir.id}:/${encodeURIComponent(nome)}:/content`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: corpo });
    for (const i of metade) await apaga(i);
    const casa = pai || await novaPasta(tok, drive, raiz.parentReference.id, PASTA_COPIAS), dir = await novaPasta(tok, drive, casa.id, dia + " (incompleta)");
    await poe("Dietas.json", app.copia.conteudo());
    for (const i of (await filhos(tok, drive, raiz.id)).filter(i => i.file && /\.json$|^banco.*\.xls[mx]$/i.test(i.name))) await poe(i.name, await (await baixa(tok, drive, i)).blob());
    for (const i of prontas.filter(i => i.name === dia)) await apaga(i);
    await graph(tok, `/drives/${drive}/items/${dir.id}`, json("PATCH", { name: dia })); app.copia.anota(dia);
    for (const i of prontas.filter(i => i.name !== dia).slice(COPIAS - 1)) await apaga(i);
    return true;
  }
  // O dono tem a pasta na própria conta. As outras pessoas abrem pelo link de compartilhamento dela, que já vem no app; outro link, colado neste aparelho, vale antes dele.
  const linkPasta = () => guarda.ler("pastaLink", "");
  const raizDe = async tok => { const l = linkPasta(), p = await abre(tok, l, PASTA); return { ...p, dono: !l && !p.peloLink }; };
  // Na primeira vez, o OneDrive pode pedir que o convite seja aceito: o segundo pedido aceita.
  async function porLink(tok, l) {
    const u = `/shares/${idLink(l)}/driveItem`;
    try { return await graph(tok, u); }
    catch (e) { if (!SEM_PASTA.includes(e.status)) throw e; try { return await graph(tok, u, { headers: { Prefer: "redeemSharingLink" } }); } catch { throw e; } }
  }
  async function abre(tok, link, caminho) {
    try { return await (link ? porLink(tok, link) : graph(tok, `/me/drive/root:/${cam(caminho)}`)); }
    catch (e) {
      if (!SEM_PASTA.includes(e.status) || link === LINK_PASTA) throw e;
      const p = await porLink(tok, LINK_PASTA);
      // Na conta do dono, a pasta mudou de nome ou de lugar: quem resolve é ele, como antes.
      if (p.parentReference?.driveId === (await graph(tok, "/me/drive?$select=id").catch(() => null))?.id) throw e;
      return { ...p, peloLink: true };
    }
  }
  function usaLink(l) { guarda.por("pastaLink", l.trim()); return sincronizar(); }
  // Os nomes e os perfis, sem os e-mails, para o Estoque. A pasta dele está na conta do dono.
  async function perfisNoEstoque(tok) {
    const p = await graph(tok, `/me/drive/root:/${cam(PASTA_ESTOQUE)}`), corpo = app.acesso.paraEstoque();
    await graph(tok, `/drives/${p.parentReference.driveId}/items/${p.id}:/${encodeURIComponent(app.acesso.ARQ_ESTOQUE)}:/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: corpo }); app.acesso.estoqueEnviado(corpo);
  }
  /* ---------- pasta Comum: o que os outros módulos leem ---------- */
  // Uma cópia do plantel, sem o peso, e da instituição, ao lado da pasta de dados. Só a conta do dono grava. Os outros módulos só leem, e aqui nada é lido de lá.
  // Cada aparelho guarda a hora do que já mandou e, uma vez por abertura, confere se os arquivos continuam na pasta.
  let comumVisto = false;
  async function poeComum(tok, drive, raiz) {
    const feito = guarda.ler("comum", {}), l = [app.populacao, app.instituicao].map(m => [m.ARQUIVO, m.paraComum()]).filter(([, t]) => t).map(([nome, t]) => [nome, t, JSON.parse(t).data]);
    if (!l.length || comumVisto && l.every(([nome, , data]) => feito[nome] === data)) return;
    const pai = raiz.parentReference.id, p = (await filhos(tok, drive, pai)).find(i => i.folder && i.name === PASTA_COMUM) || await novaPasta(tok, drive, pai, PASTA_COMUM), la = await filhos(tok, drive, p.id);
    for (const [nome, t, data] of l) if (feito[nome] !== data || !la.some(i => i.file && i.name === nome)) {
      await graph(tok, `/drives/${drive}/items/${p.id}:/${encodeURIComponent(nome)}:/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: t }); feito[nome] = data; guarda.por("comum", feito);
    }
    comumVisto = true;
  }
  // O resumo das dietas liberadas (modulos.js), em "Trocas/Dietas", com as mesmas regras.
  let resumoVisto = false;
  async function poeResumo(tok, drive, raiz) {
    const M = app.modulos, c = M.conteudo(); if (!c || resumoVisto && M.ler().h === c.h) return;
    let pai = raiz.parentReference.id; for (const nome of [M.PASTA, M.SUB]) pai = ((await filhos(tok, drive, pai)).find(i => i.folder && i.name === nome) || await novaPasta(tok, drive, pai, nome)).id;
    if (M.ler().h !== c.h || !(await filhos(tok, drive, pai)).some(i => i.file && i.name === M.ARQUIVO)) {
      const em = new Date().toISOString(); await graph(tok, `/drives/${drive}/items/${pai}:/${encodeURIComponent(M.ARQUIVO)}:/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: M.arquivo(c.t, em) }); M.enviado(c.h, em);
    }
    resumoVisto = true;
  }
  async function copias() { const tok = await token(), raiz = await raizDe(tok); return (await listaCopias(tok, raiz.parentReference.driveId, raiz)).prontas.map(i => ({ id: i.id, data: i.name })); }
  async function leCopia(id) {
    const tok = await token(), drive = (await raizDe(tok)).parentReference.driveId, i = (await filhos(tok, drive, id)).find(x => x.file && x.name === "Dietas.json");
    if (!i) throw new Error("sem Dietas.json"); return (await baixa(tok, drive, i)).json();
  }
  // Responde se a cópia ficou pronta.
  function fazCopia() { if (!conta || !navigator.onLine || pedida) return Promise.resolve(false); return new Promise(r => { pedida = r; sincronizar(); }); }

  /* ---------- conferência da entrega (entregas.js) ---------- */
  // Manda as marcas deste aparelho e traz as dos outros, só do dia de hoje. Roda à parte da sincronização e nunca a interrompe: se falhar, as marcas ficam guardadas para a próxima vez.
  let indo = false, outraVez = false, levarVisto = "";
  async function entregas() {
    if (!conta || !navigator.onLine) return; if (indo) { outraVez = true; return; }
    const p = app.fichas ? Entregas.pasta() : guarda.ler("pastaEntregas", null); if (!p) return Entregas.situa("acesso");
    indo = true;
    try {
      const tok = await token();
      try { await trocaMarcas(tok, p.drive, p.id); }
      catch (e) { if (!SEM_PASTA.includes(e.status) || !p.url) throw e; const i = await porLink(tok, p.url); await trocaMarcas(tok, i.parentReference.driveId, i.id); } // na primeira vez, o convite da pasta pode precisar ser aceito
      Entregas.situa("");
    } catch (e) { console.warn("entregas", e); Entregas.situa([400, 401, 403, 404].includes(e.status) ? "acesso" : "rede"); }
    finally { indo = false; if (outraVez) { outraVez = false; setTimeout(entregas, 300); } }
  }
  async function trocaMarcas(tok, drive, id) {
    const meses = (await filhos(tok, drive, id)).filter(i => i.folder), hj = Entregas.hoje();
    const doMes = async dia => { const n = dia.slice(0, 7); let m = meses.find(i => i.name === n); if (!m) { try { m = await novaPasta(tok, drive, id, n); } catch (e) { if (e.status !== 409) throw e; m = (await filhos(tok, drive, id)).find(i => i.name === n); } meses.push(m); } return m; };
    for (const x of Entregas.porEnviar()) { // o arquivo é só deste aparelho: pode ir por cima
      await graph(tok, `/drives/${drive}/items/${(await doMes(x.dia)).id}:/${encodeURIComponent(x.nome)}:/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: x.corpo }); Entregas.enviado(x);
    }
    const mes = meses.find(i => i.name === hj.slice(0, 7)), tinha = Entregas.conhecidos(hj), arqs = {};
    for (const i of mes ? await filhos(tok, drive, mes.id) : []) {
      if (!i.file || !i.name.startsWith(hj + " ") || Entregas.meu(i.name)) continue;
      if (tinha[i.id]?.tag === i.cTag) { arqs[i.id] = tinha[i.id]; continue; }
      try { const x = await (await baixa(tok, drive, i)).json(); if (Entregas.vale(x)) arqs[i.id] = { tag: i.cTag, m: x.m }; } catch (e) { if (e.status) throw e; console.warn("arquivo ignorado", i.name); }
    }
    Entregas.recebe(hj, arqs);
  }
  // Na formulação, depois de tudo em dia: cria a pasta Entregas, se falta, e deixa na pasta das dietas o que o motorista precisa saber. Só grava se mudou.
  async function poeLevar(tok, drive, raiz, dentro, dietas, i) {
    const p = dentro.find(x => x.folder && x.name === Entregas.PASTA) || await novaPasta(tok, drive, raiz.id, Entregas.PASTA); guarda.por("pastaEntregas", { drive, id: p.id });
    const x = app.painel.levar(); if (!x) return; const corpo = JSON.stringify({ versao: 1, ...x, pasta: { drive, id: p.id, url: p.webUrl } }, null, 1);
    if (i && levarVisto === i.cTag + corpo) return; // já está assim
    if (i && (await (await baixa(tok, drive, i)).text()) === corpo) { levarVisto = i.cTag + corpo; return; }
    try { levarVisto = (await grava(tok, drive, raiz.id, i, dietas, Entregas.ARQ_LEVAR, corpo)).cTag + corpo; } catch (e) { if (!mudouLa(e)) throw e; } // outro computador acabou de gravar: fica para a próxima
  }

  /* ---------- saídas do Estoque (saidas.js) ---------- */
  // Só leitura. Devolve os textos dos .csv que podem ter saídas do mês e, se pedida, a planilha do Estoque. O que já foi baixado e não mudou não é baixado de novo.
  const baixados = new Map();
  // Quem não é dono abre a pasta direto pelo número dela, que vale para toda conta com permissão, mesmo que o link de compartilhamento mude. É assim que o app do Estoque grava. O link fica para quem ainda não aceitou o convite.
  // Se a conta só vê "Lancamentos app", o relatório sai sem a planilha, e a tela avisa quando ela faz falta.
  const DONO = "/drives/BA31E598BB7F2C19/items/BA31E598BB7F2C19!s", ESTOQUE = DONO + "4f89a8a61f5544868d935314804a7948", LANCAMENTOS = DONO + "105148be07c743aeb41a4a731ac03af6";
  async function pastaEstoque(tok) {
    let erro; const lanc = l => l.find(i => i.folder && i.name === "Lancamentos app");
    for (const abre of [() => graph(tok, `/me/drive/root:/${cam(PASTA_ESTOQUE)}`), () => graph(tok, ESTOQUE), () => porLink(tok, LINK_ESTOQUE)]) {
      try { const p = await abre(), drive = p.parentReference.driveId, dentro = await filhos(tok, drive, p.id), sub = lanc(dentro); if (sub) return { drive, dentro, sub }; }
      catch (e) { if (!SEM_PASTA.includes(e.status)) throw e; erro = e; }
    }
    try { const sub = await graph(tok, LANCAMENTOS); return { drive: sub.parentReference.driveId, dentro: [], sub }; }
    catch (e) { if (!SEM_PASTA.includes(e.status)) throw e; throw erro || e; }
  }
  async function saidas(mes, comPlanilha) {
    if (!conta) throw Object.assign(new Error("sem conta"), { semConta: true });
    let tok; try { tok = await token(); } catch (e) { throw navigator.onLine ? Object.assign(e, { semConta: true }) : e; }
    const { drive, dentro, sub } = await pastaEstoque(tok);
    // Pega o arquivo pelo mês em que foi lançado (AB12_2026-12.csv ou AB12_20261230-101441.csv). Uma saída pode ser lançada alguns dias antes: vale também o mês anterior.
    const [a, m] = mes.split("-"), antes = m === "01" ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`, serve = i => { const k = /_(\d{4})-?(\d\d)/.exec(i.name); return i.file && /\.csv$/i.test(i.name) && !i.name.startsWith("000_") && (!k || `${k[1]}-${k[2]}` >= antes); };
    const pega = async (i, le) => { const g = baixados.get(i.id); if (g?.tag === i.cTag) return g.x; const x = await le(await baixa(tok, drive, i)); baixados.set(i.id, { tag: i.cTag, x }); return x; };
    const l = (await filhos(tok, drive, sub.id)).filter(serve), textos = []; while (l.length) textos.push(...await Promise.all(l.splice(0, 6).map(i => pega(i, r => r.text()))));
    const livro = comPlanilha && dentro.filter(i => i.file && /^Controle de Estoque.*\.xlsx$/i.test(i.name) && !/\(antiga\)/i.test(i.name)).sort((x, y) => (y.lastModifiedDateTime || "").localeCompare(x.lastModifiedDateTime || ""))[0];
    return { textos, planilha: livro ? await pega(livro, r => r.arrayBuffer()) : null };
  }

  /* Fichas de preparo: só leitura. Traz a ficha liberada de cada dieta em uso e baixa só o que mudou. */
  const idLink = u => "u!" + btoa(unescape(encodeURIComponent(u))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
  async function pastaDietas(tok, link) {
    const p = await abre(tok, link, PASTA + "/" + SUBPASTA); if (p.name === SUBPASTA) return p; // vale o link da pasta Dietas ou o da pasta de dados
    const d = (await filhos(tok, p.parentReference.driveId, p.id)).find(i => i.folder && i.name === SUBPASTA);
    if (!d) { const e = new Error("sem a pasta Dietas"); e.status = 404; throw e; }
    return d;
  }
  async function leFichas() {
    if (!conta || !navigator.onLine) return avisa();
    if (rodando) return;
    rodando = true; muda("Atualizando…");
    try {
      let tok; try { tok = (await pca.acquireTokenSilent({ scopes: ESCOPOS, account: conta })).accessToken; }
      catch (e) { console.warn(e); if (navigator.onLine) { muda("Entre de novo", true); app.fichas.expirou(conta.username); } else muda(""); return; }
      let dir; try { dir = await pastaDietas(tok, app.fichas.link()); }
      catch (e) { if ([400, 403, 404].includes(e.status)) return muda("Pasta não encontrada", true); throw e; }
      const drive = dir.parentReference.driveId, tinha = app.fichas.guardadas(), novas = {}, baixar = [];
      for (const i of await filhos(tok, drive, dir.id)) {
        if (i.name === app.instituicao.ARQUIVO && i.cTag !== app.instituicao.tag()) try { app.instituicao.junta(await (await baixa(tok, drive, i)).json(), i.cTag); } catch (e) { console.warn("instituição", e); } // sem ela, as fichas seguem
        if (i.name === Entregas.ARQ_LEVAR && i.cTag !== Entregas.tagLevar()) try { Entregas.recebeLevar(await (await baixa(tok, drive, i)).json(), i.cTag); } catch (e) { console.warn("o que levar", e); }
        const id = i.file && idDe(i.name); if (!id) continue; if (tinha[id]?.tag === i.cTag && (id !== "internados" || tinha[id].vet)) novas[id] = tinha[id]; else baixar.push([id, i]); }
      while (baixar.length) await Promise.all(baixar.splice(0, 6).map(async ([id, i]) => {
        const r = await baixa(tok, drive, i); let ficha = null, vet;
        try { const j = await r.json(); if (id === "internados") vet = { fichas: j.fichas || [], subs: j.subs || {} }; else ficha = j.ficha || null; } catch { console.warn("arquivo ignorado", i.name); if (tinha[id]) { novas[id] = tinha[id]; return; } }
        novas[id] = { tag: i.cTag, ficha, ...(vet && { vet }) };
      }));
      // Sumiu mais da metade das fichas: é a pasta que mudou, e não as dietas. As daqui continuam valendo até alguém confirmar no Menu.
      const some = Object.keys(tinha).filter(id => !novas[id]), eram = Object.keys(tinha).filter(id => tinha[id].ficha), n = eram.filter(id => !novas[id]).length, segura = n >= 3 && n > eram.length / 2 && !app.fichas.podeTirar();
      if (segura) some.forEach(id => novas[id] = tinha[id]);
      sumico = segura ? { n } : null; app.fichas.recebe(novas); muda(segura ? "Fichas sumiram da pasta" : "Atualizado", segura); entregas();
    } catch (e) { console.warn(e); muda("Não consegui atualizar", true); }
    finally { rodando = false; avisa(); }
  }

  async function sincronizar() {
    if (app.fichas) return leFichas();
    if (!conta || !navigator.onLine) return avisa();
    if (rodando) { denovo = true; return; }
    rodando = true; recusou = false; muda("Sincronizando…");
    try {
      let tok;
      try { tok = (await pca.acquireTokenSilent({ scopes: ESCOPOS, account: conta })).accessToken; }
      catch { conta = null; return muda("Entre de novo", true); }
      let raiz;
      try { raiz = await raizDe(tok); if (!raiz.folder) { const e = new Error("não é pasta"); e.status = 400; throw e; } }
      catch (e) { if (SEM_PASTA.includes(e.status)) return muda("Pasta não encontrada nesta conta", true); throw e; }
      const drive = raiz.parentReference.driveId, dentro = await filhos(tok, drive, raiz.id);

      app.acesso.entrou(conta, raiz.dono);
      await cadastro(tok, drive, raiz.id, dentro.find(i => i.file && i.name === app.acesso.ARQUIVO), app.acesso, app.acesso.ARQUIVO, "Os perfis");
      if (!app.acesso.real()) return muda("Conta sem perfil", true); // não está na lista: não baixa nem envia nada
      if (app.acesso.estoquePend()) try { await perfisNoEstoque(tok); } catch (e) { if (e.cheia) throw e; console.warn("perfis no Estoque", e); app.aviso("Os perfis ainda não chegaram ao Estoque. O app tenta de novo na próxima vez."); }

      const banco = dentro.filter(i => i.file && /^banco.*\.xls[mx]$/i.test(i.name)).sort((a, b) => b.lastModifiedDateTime.localeCompare(a.lastModifiedDateTime))[0];
      if (banco && banco.cTag !== app.bancoTag()) {
        try { await app.trocaBanco(await (await baixa(tok, drive, banco)).arrayBuffer(), banco.name, banco.cTag); }
        catch (e) { console.warn(e); app.aviso("Não consegui ler o Banco da pasta. O app segue com o que já tinha."); }
      }

      const pastas = {}, achaPasta = fora => dentro.find(i => i.folder && i.name === (fora ? SUBFORA : SUBPASTA)); // a pasta diz se a dieta está em uso
      const pasta = async fora => pastas[fora] ||= achaPasta(fora) || await novaPasta(tok, drive, raiz.id, fora ? SUBFORA : SUBPASTA);
      const la = {}; let inst, lev;
      for (const fora of [true, false]) if (achaPasta(fora)) (await filhos(tok, drive, achaPasta(fora).id)).forEach(i => { const id = i.file && idDe(i.name); if (id) la[id] = { ...i, fora }; else if (!fora && i.name === app.instituicao.ARQUIVO) inst = i; else if (!fora && i.name === Entregas.ARQ_LEVAR) lev = i; }); // nas duas pastas, vale a em uso
      const inter = la[app.internados.ID]; delete la[app.internados.ID]; // não é uma dieta

      sumico = await procuraSumico(tok, drive, dentro, la);
      if (sumico) return muda("Dietas sumiram da pasta", true);
      guarda.por("pastas", { false: (await pasta(false)).id, true: (await pasta(true)).id });

      // 1. o que foi apagado aqui (vai para a lixeira do OneDrive), se ninguém mudou lá depois
      for (const [id, tag] of Object.entries(app.apagadas())) {
        const i = la[id];
        if (i && i.cTag === tag) { try { await graph(tok, `/drives/${drive}/items/${i.id}`, { method: "DELETE", headers: { "If-Match": i.cTag } }); } catch (e) { if (e.status === 412) recusou = denovo = true; else if (e.status !== 404) throw e; } delete la[id]; }
        app.esqueceApagada(id);
      }
      // 2. o que mudou aqui
      let cheia = null; const semEspaco = e => { if (!e.cheia) throw e; return e; }; // faltou espaço aqui: manda o que der e para antes de receber
      for (let d of app.lista().filter(x => x.pend)) {
        let i = la[d.id];
        const outra = i && i.cTag !== d.od?.tag && await outroMudou(tok, drive, i, d); // mudou nos dois lados: vale a salva por último
        if (outra) {
          const { versao, ...x } = outra;
          try { d = app.conflito(d.id, { ...x, fora: i.fora, od: { id: i.id, tag: i.cTag } }); } catch (e) { cheia = semEspaco(e); continue; } // as duas não couberam: nada muda, nem aqui nem lá
          if (!d) continue;
        }
        const corpo = conteudo(d), nome = arquivo(d), fora = !!d.fora, sub = await pasta(fora);
        app.enviando(d.id, marcaDe(d));
        // Primeiro o conteúdo, com a condição, e só depois o nome e a pasta. Se a versão mudar ao renomear, a etapa 3 baixa a dieta outra vez, porque tag é a do conteúdo que saiu daqui.
        let tag;
        try { const n = await grava(tok, drive, raiz.id, i, sub.id, nome, corpo); tag = n.cTag; i = { ...i, ...n, name: i?.name ?? nome, fora: i ? i.fora : fora }; }
        catch (e) { if (!mudouLa(e)) throw e; recusou = denovo = true; continue; } // alguém gravou neste meio-tempo: na volta, vale a regra das duas versões
        if (i.name !== nome || i.fora !== fora) i = await graph(tok, `/drives/${drive}/items/${i.id}`, json("PATCH", { name: nome, ...(i.fora !== fora ? { parentReference: { id: sub.id } } : {}) }));
        la[d.id] = { ...i, fora };
        try { app.enviada(d, fora, { id: i.id, tag }); } catch (e) { cheia = semEspaco(e); } // já está na pasta: as outras seguem
      }
      if (cheia) throw cheia;
      // 3. o que mudou lá
      let daqui = null; // as dietas deste aparelho, pelo id. Refeita só quando alguma pode ter mudado: ler a lista inteira para cada arquivo travava a tela
      for (const [id, i] of Object.entries(la)) {
        const d = (daqui ||= new Map(app.lista().map(x => [x.id, x]))).get(id);
        if (d?.pend) continue;
        if (d && d.od?.tag === i.cTag) { if (!!d.fora !== i.fora) { app.situacao(id, i.fora); daqui = null; } continue; }
        daqui = null;
        try { const { versao, ...x } = await (await baixa(tok, drive, i)).json(); if (x.id !== id || !Array.isArray(x.itens)) throw new Error("formato"); app.recebida({ ...x, fora: i.fora, od: { id: i.id, tag: i.cTag } }); }
        catch (e) { if (e.status || e.cheia) throw e; console.warn("arquivo ignorado", i.name); }
      }
      // 4. o que foi apagado lá
      app.lista().filter(x => !x.pend && x.od && !la[x.id]).forEach(x => app.retira(x.id));
      app.ajusta();
      if (app.lista().some(x => x.pend)) denovo = true;
      for (const [nome, m, oque] of [[ARQ_MARCAS, app.marcas, "As marcas"], [app.ajustes.ARQUIVO, app.ajustes, "As configurações"], [app.medidas.ARQUIVO, app.medidas, "As medidas"], [app.painel.ARQUIVO, app.painel, "As entregas"], [app.padroes.ARQUIVO, app.padroes, "As dietas padrão"], [app.alimentos.ARQUIVO, app.alimentos, "Os alimentos novos"], [app.precos.ARQUIVO, app.precos, "Os preços"], [app.atribuir.ARQUIVO, app.atribuir, "As marcas do plantel"]]) await cadastro(tok, drive, raiz.id, dentro.find(i => i.file && i.name === nome), m, nome, oque);
      await cadastro(tok, drive, (await pasta(false)).id, inst, app.instituicao, app.instituicao.ARQUIVO, "O nome e a logo da instituição", raiz.id);
      if (!app.internados.refaz()) { const e = new Error("internados"); e.cheia = true; throw e; }
      await cadastro(tok, drive, (await pasta(false)).id, inter, app.internados, `Internados [${app.internados.ID}].json`, "Os internados", raiz.id);
      await cadastro(tok, drive, raiz.id, dentro.find(i => i.file && i.name === app.populacao.ARQUIVO), app.populacao, app.populacao.ARQUIVO, "Os animais do plantel"); // por último: é o maior, e se faltar memória as dietas já foram
      for (const [nome, alvo] of [["Perfis.json", app.perfis], ["Especies.json", app.especies], ["Fichas antigas.json", app.antigos]]) { // só leitura
        const i = dentro.find(x => x.file && x.name === nome);
        if (i && i.cTag !== alvo.tag()) try { alvo.recebe(await (await baixa(tok, drive, i)).json(), i.cTag); } catch (e) { console.warn(nome + " ignorado", e); }
      }
      if (!denovo) try { await poeLevar(tok, drive, raiz, dentro, (await pasta(false)).id, lev); entregas(); } catch (e) { console.warn("o que levar", e); } // as dietas já estão salvas: tenta de novo na próxima vez
      if (app.acesso.dono() && !denovo) try { await poeComum(tok, drive, raiz); } catch (e) { console.warn("pasta Comum", e); } // não impede nada aqui: tenta de novo na próxima vez
      if (app.acesso.dono() && !denovo) try { await poeResumo(tok, drive, raiz); } catch (e) { console.warn("resumo das dietas", e); } // idem
      if (app.acesso.dono() && !denovo && !app.lista().some(x => x.pend)) try { const fez = await copia(tok, drive, raiz); if (pedida) { pedida(!!fez); pedida = null; } }
        catch (e) { console.warn("cópia", e); if (pedida) { pedida(false); pedida = null; } else app.aviso("Não consegui fazer a cópia de segurança. O app tenta de novo mais tarde."); }
      recusas = recusou ? recusas + 1 : 0;
      if (recusas > 4) { recusas = 0; denovo = false; throw new Error("gravação recusada várias vezes seguidas"); } // para não ficar tentando sem fim
      if (!recusou) muda(banco ? "Salvo no OneDrive" : "Sem Banco na pasta", !banco);
    } catch (e) { console.warn(e); if (e.cheia) denovo = false; muda(e.cheia ? "Memória cheia" : "Não consegui sincronizar", true); } // repetir logo em seguida daria no mesmo
    finally { rodando = false; avisa(); if (denovo) { denovo = false; setTimeout(sincronizar, 300); } else if (pedida) { pedida(false); pedida = null; } }
  }
  // Troca tudo com a pasta e espera terminar. Responde se este aparelho está em dia: antes de mudar muitas dietas de uma vez, evita duas versões de cada uma.
  async function emDia() {
    if (!conta || !navigator.onLine) return !app.lista().some(x => x.od);
    sincronizar(); const ate = Date.now() + 12e4, espera = () => new Promise(r => setTimeout(r, 150));
    do await espera(); while ((rodando || denovo || conta && !estado.erro && app.lista().some(x => x.pend)) && Date.now() < ate);
    return !!conta && !rodando && !estado.erro && !app.lista().some(x => x.pend);
  }
  return { iniciar, entregas, saidas, entrar, usaLink, linkPasta, sincronizar, emDia, sumico: () => sumico, voltaPasta, copias, leCopia, fazCopia, disponivel: () => !!pca, conectado: () => !!conta, estado: () => estado, email: () => conta?.username || "", quem: () => conta?.name || conta?.username || "" };
})();
