"use strict";
// Fichas de preparo do dia, por bancada. Depois de escolhida a bancada, a única interação é passar para a próxima ficha:
// na barra grande de baixo, ou por teclado e pedal (espaço, Enter, setas, Page Up e Page Down).
// Guardado no aparelho: "fichas" { lida, f: { id: { tag, ficha } } } e "preparo" { bancada, hoje, amanha, id, link, renovou }.
const BANCADAS = ["Aves", "Carnes", "Primatas", "Herbívoros"];
let P = guarda.ler("preparo", {}), pag = 0, paginas = [], fim = false, memoria = null;
const poe = o => { P = { ...P, ...o }; guarda.por("preparo", P); };
const cofre = () => memoria || window.EXEMPLO_FICHAS || guarda.ler("fichas", { f: {} });
const todas = () => Object.entries(cofre().f).flatMap(([id, x]) => x.ficha ? [{ ...x.ficha, id }] : []);
const diaTxt = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const dia = () => { const d = new Date(); if (P.amanha) d.setDate(d.getDate() + 1); return d; };
const nDia = d => (d.getDay() + 6) % 7;
const bancadas = () => [...new Set([...BANCADAS, ...todas().map(f => f.bancada)])].filter(Boolean);
const doDia = b => { const d = nDia(dia()); return Ficha.ordena(todas().filter(f => f.bancada === b && Ficha.temTrabalho(f, d)), d); };
const chama = f => { const { t, s } = Ficha.titulo(f); return [s && s.length < 40 ? `${t}, ${s}` : t, f.recinto && "Recinto " + f.recinto].filter(Boolean).join(" · "); };
let lista = [], pos = 0;

/* ---------- ficha ---------- */
const LETRAS = ["g1", "g2", "g3", "g4", "g5", "g6"]; // tamanhos fixos da ficha, do maior para o menor
const emPe = () => innerHeight >= innerWidth || innerWidth < 1000;
const quanto = (i, o) => { const [n, u] = Ficha.quanto(i).split(" "); return el("span", { cls: "qt" }, o.vasilhas > 1 ? el("i", {}, o.vasilhas + " ×") : null, el("b", {}, n), el("small", {}, u)); };
const forma = x => x.forma + (x.un ? ", un de " + Ficha.pesa(x.un) : "");
const vasos = (o, f) => o.vasilhas > 1 ? o.vasilhas : f.animais > 1 ? "1 (grupo)" : "1";
function cabeca(f) {
  const { t, s } = Ficha.titulo(f), dado = (r, v) => el("span", {}, r + " ", el("b", {}, v || "–"));
  return el("div", { cls: "quem" + (f.vet ? " vet" : "") }, el("h1", {}, t, s ? el("small", {}, s) : null), f.vet ? el("div", { cls: "tv" }, "VETERINÁRIA: preparar primeiro") : null,
    el("div", { cls: "dados" }, dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais)));
}
function rodape(f, q) { // [o que veio pronto de ontem, observações, datas]
  // Dieta liberada hoje: o que consta como feito ontem pode não ter sido, ou ter saído com outra quantidade.
  const nova = q.feito.length && diaTxt(new Date(f.liberada)) === diaTxt(dia());
  return [q.feito.length ? el("div", { cls: "feito" }, el("b", {}, "✓ Pronto de ontem, mandar hoje: "), q.feito.map(x => Ficha.curto(x.o) + (x.tudo ? " inteira" : ": " + x.itens.map(i => i.nome).join(", "))).join(" · "), nova ? el("b", {}, " Dieta liberada hoje: confira.") : null) : null,
    f.obs ? el("div", { cls: "obs" + (f.obs.split("\n").length > 4 ? " longa" : "") }, el("b", {}, "Observações"), el("p", {}, f.obs)) : null, el("div", { cls: "datas" }, `Dieta elaborada em ${Ficha.data(f.elaborada)} · Liberada em ${Ficha.data(f.liberada)}`)];
}
const AMANHA = () => P.amanha ? "p/ dia seguinte" : "para amanhã";
// Tablet em pé: um alimento por linha, uma refeição por coluna. No alto só a hora do preparo e a refeição; oferta e vasilhas ficam no pé, na mesma coluna.
function tabela(f, q, ks, nc) {
  const larga = nc > 3, tudoAm = k => q.linhas.every(x => !x.cels[k] || x.cels[k].am), linhas = q.linhas.filter(x => ks.some(k => x.cels[k])), pe = (r, v) => el("tr", { cls: "pe" }, el("th", {}, r), ks.map(k => el("td", {}, v(q.cols[k]))), el("td", { cls: "sobra" }));
  return el("div", { cls: "fx tabela" + (larga ? " muitas" : "") }, cabeca(f), el("table", { cls: "cima", style: `--nc:${nc}` },
    el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Preparo"), ks.map(k => { const o = q.cols[k]; return el("th", { cls: "q " + (o.tipo || "") + (tudoAm(k) ? " am" : "") }, el("b", {}, o.prep || "–"), el("span", {}, o.nome), tudoAm(k) ? el("em", {}, AMANHA()) : null); }), el("th", { cls: "sobra" }))),
    el("tbody", {}, linhas.map(x => el("tr", {}, el("td", { cls: "al" }, el("b", {}, x.nome), el("small", {}, forma(x))), ks.map(k => { const c = x.cels[k], o = q.cols[k]; return el("td", { cls: "q " + (o.tipo || "") + (c?.am ? " am" : "") }, c ? [quanto(c.i, o), c.am && !tudoAm(k) ? el("em", {}, AMANHA()) : null] : null); }), el("td", { cls: "sobra" }))))),
    el("div", { cls: "vao" }), el("table", { cls: "baixo", style: `--nc:${nc}` }, el("tbody", {}, pe("Oferta", o => o.oferta || "–"), pe("Vasilhas", o => vasos(o, f)))), rodape(f, q));
}
// Tablet deitado: a lista de pesagem. Cada alimento com a quantidade e as horas em que entra; quantidades diferentes ficam em linhas separadas. Horários e observações ao lado.
function lista2(f, q) {
  const l = [], [feito, obs, datas] = rodape(f, q);
  q.linhas.forEach(x => { const meus = []; x.cels.forEach((c, k) => { if (!c) return; const o = q.cols[k]; let y = meus.find(y => y.i.g === c.i.g && y.o.vasilhas === o.vasilhas); if (!y) meus.push(y = { x, i: c.i, o, em: [] }); y.em.push({ o, am: c.am }); }); l.push(...meus); });
  const am = o => q.linhas.every(x => { const c = x.cels[q.cols.indexOf(o)]; return !c || c.am; });
  return el("div", { cls: "fx lado" }, el("div", { cls: "esq" }, cabeca(f), el("table", { cls: "horas" }, el("thead", {}, el("tr", {}, ["Preparo", "Oferta", "Vasilhas"].map(t => el("th", {}, t)))),
      el("tbody", {}, q.cols.map(o => el("tr", {}, el("td", {}, el("b", { cls: "h " + (o.tipo || "") }, o.prep || "–"), el("small", {}, o.nome + (am(o) ? ", " + AMANHA() : ""))), el("td", {}, o.oferta || "–"), el("td", {}, vasos(o, f)))))), feito, el("div", { cls: "vao" }), datas),
    el("div", { cls: "dir" }, el("div", { cls: "pesa" + (l.length > 6 ? " duas" : ""), style: `--r:${l.length > 6 ? Math.ceil(l.length / 2) : 6}` }, l.map(y => el("div", { cls: "pi" }, quanto(y.i, y.o), el("div", { cls: "pn" }, el("b", {}, y.x.nome), el("small", {}, forma(y.x))), el("div", { cls: "ph" }, y.em.map(e => el("span", { cls: "h " + (e.o.tipo || "") + (e.am ? " am" : "") }, e.o.prep || Ficha.curto(e.o), e.am ? el("em", {}, P.amanha ? "seguinte" : "amanhã") : null)))))), obs));
}
// A maior letra em que a ficha inteira cabe em uma tela. Só no celular as refeições podem se dividir em mais de uma.
function encaixa(f) {
  const m = $("#tela"), q = Ficha.trabalho(f, nDia(dia())), n = q.cols.length, cel = innerWidth < 700, nc = cel ? Math.max(1, Math.floor((innerWidth - 150) / 100)) : n > 3 ? Math.max(5, n) : 3, telas = [];
  if (!emPe()) telas.push(() => lista2(f, q)); else for (let c = 0; c < Math.max(1, n); c += nc) telas.push(() => tabela(f, q, q.cols.map((_, k) => k).slice(c, c + nc), nc));
  pag = Math.min(pag, telas.length - 1); const fx = telas[pag](); m.replaceChildren(fx); m.scrollTop = 0;
  const cabe = () => m.scrollHeight <= m.clientHeight + 1 && [...fx.querySelectorAll(".pi,.esq,.pesa")].every(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1) &&
    [...fx.querySelectorAll(".cima .q > *, .pi > *")].every(e => { const p = e.parentNode.getBoundingClientRect(), r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && r.left >= p.left - 1 && r.right <= p.right + 1; });
  for (const g of LETRAS) { LETRAS.forEach(x => fx.classList.toggle(x, x === g)); if (cabe()) break; }
  return telas;
}

/* ---------- tela ---------- */
function desenha() {
  const n = nDia(dia()), b = P.bancada, m = $("#tela"), tem = todas().length > 0;
  lista = b ? doDia(b) : [];
  const k = lista.findIndex(f => f.id === P.id); if (k >= 0) pos = k; else { pos = Math.max(0, Math.min(P.id ? pos : 0, lista.length - 1)); pag = 0; }
  const f = !fim && lista[pos];
  $("#onde").replaceChildren(b && tem ? b : "Fichas de preparo", ...(b && tem ? [el("span", {}, ` · ${P.amanha ? "amanhã, " : ""}${Ficha.NOMEDIA[n]}, ${dia().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`)] : []));
  $("#conta").textContent = f ? `${pos + 1} de ${lista.length}` : ""; $("#nav").classList.toggle("hidden", !(b && lista.length)); $("#bMenu").classList.toggle("hidden", !tem);
  const c = cofre(), velha = c.lida && Date.now() - new Date(c.lida) > 864e5;
  $("#aviso").textContent = [window.EXEMPLO_FICHAS?.aviso, P.amanha && "Fichas de AMANHÃ", velha && `Sem atualização desde ${new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. As dietas podem ter mudado.`, tem && Nuvem.estado().erro && navigator.onLine && !window.EXEMPLO_FICHAS && Nuvem.estado().t + ": abra o Menu"].filter(Boolean).join(" · ");
  if (!tem) return m.replaceChildren(inicio());
  if (!b) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Qual é a bancada?"), el("div", { cls: "escolhas" }, bancadas().map(x => el("button", { onclick: () => troca({ bancada: x }) }, x, el("small", {}, quantas(doDia(x).length)))))));
  if (!lista.length) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Nenhuma ficha para este dia"), el("p", {}, `A bancada ${b} não tem dieta liberada para ${Ficha.NOMEDIA[n]}.`)));
  const ant = $("#bAnt"), px = $("#bProx"); ant.disabled = !fim && !pos && !pag;
  if (fim) { m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Fim da lista"), el("p", {}, `${quantas(lista.length)} da bancada ${b}.`))); px.replaceChildren("Voltar ao início"); return; }
  paginas = encaixa(f);
  if (paginas.length > 1) $("#conta").textContent += ` · parte ${pag + 1} de ${paginas.length}`;
  const prox = lista[pos + 1];
  px.replaceChildren(...(pag < paginas.length - 1 ? ["Mais refeições", el("small", {}, "desta mesma ficha")] : prox ? ["Próxima", el("small", {}, (prox.vet ? "Veterinária: " : "") + chama(prox))] : ["Terminar a lista"]));
}
const quantas = n => n > 1 ? n + " fichas" : n ? "1 ficha" : "nenhuma ficha";
function troca(o) { fim = false; pag = 0; pos = 0; poe({ id: null, ...o }); desenha(); }
// Mão molhada costuma tocar duas vezes: o segundo toque logo em seguida não conta.
let ultimo = 0; const repetido = () => { const t = Date.now(), r = t - ultimo < 450; if (!r) ultimo = t; return r; };
function anda(d) {
  if (repetido() || !lista.length || $("#dlg").open) return; acorda();
  if (d > 0) { if (fim) return troca({}); if (pag < paginas.length - 1) pag++; else if (pos < lista.length - 1) { pos++; pag = 0; } else fim = true; }
  else if (fim) fim = false; else if (pag) pag--; else if (pos) { pos--; pag = 0; } else return;
  poe({ id: lista[pos].id }); desenha();
}
$("#bProx").onclick = () => anda(1); $("#bAnt").onclick = () => anda(-1);
addEventListener("keydown", e => {
  if (e.repeat || $("#dlg").open || /INPUT|BUTTON/.test(e.target.tagName) && [" ", "Enter"].includes(e.key) && !e.target.closest("nav")) return;
  const d = { " ": 1, Enter: 1, ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); anda(d); }
});

/* ---------- primeira vez e menu ---------- */
function inicio() {
  const con = Nuvem.conectado(), es = Nuvem.estado(), c = (t, ...x) => el("div", { cls: "centro" }, el("h1", {}, t), ...x);
  if (!Nuvem.disponivel()) return c("Fichas de preparo", el("p", {}, navigator.onLine ? "Abrindo…" : "Sem internet. Conecte para buscar as fichas pela primeira vez."));
  if (!con) return c("Fichas de preparo", el("p", {}, "Entre com a conta Microsoft deste tablet. Só é preciso na primeira vez."), el("button", { cls: "btn pri", onclick: () => Nuvem.entrar() }, "Entrar"));
  if (es.t === "Pasta não encontrada") return pedeLink(c);
  if (es.erro) return c(es.t, el("button", { cls: "btn pri", onclick: () => Nuvem.sincronizar() }, "Tentar de novo"));
  if (es.t !== "Atualizado") return c("Buscando as fichas…", el("p", {}, "Na primeira vez demora um pouco."));
  return c("Nenhuma ficha liberada ainda", el("p", {}, "As fichas aparecem aqui quando a dieta é liberada para a bancada."), el("button", { cls: "btn", onclick: () => Nuvem.sincronizar() }, "Procurar de novo"));
}
function pedeLink(c) {
  const i = el("input", { type: "url", placeholder: "https://1drv.ms/…", "aria-label": "Link da pasta Dietas", value: P.link || "" });
  return c("Falta o link da pasta", el("p", {}, `A conta ${Nuvem.quem()} não tem a pasta das dietas. Cole aqui o link de compartilhamento da pasta Dietas do OneDrive.`), i, el("button", { cls: "btn pri", onclick: () => { poe({ link: i.value.trim() }); Nuvem.sincronizar(); } }, "Usar este link"), " ", el("button", { cls: "btn", onclick: () => Nuvem.entrar() }, "Trocar de conta"));
}
function menu() {
  const d = $("#dlg"), fecha = f => () => { d.close(); f && f(); }, c = cofre(), es = Nuvem.estado(), dias = o => el("button", { cls: "btn", "aria-pressed": String(!!P.amanha === o), onclick: fecha(() => troca({ amanha: o })) }, o ? "Amanhã" : "Hoje");
  d.replaceChildren(el("div", { cls: "linha" }, dias(false), dias(true), el("button", { cls: "btn", onclick: fecha(() => troca({ bancada: null })) }, "Trocar bancada")),
    el("div", { cls: "linha" }, lista[pos] ? el("button", { cls: "btn", onclick: fecha(() => Ficha.imprime([lista[pos]])) }, "Imprimir esta") : null, lista.length ? el("button", { cls: "btn", onclick: fecha(() => Ficha.imprime(Ficha.ordena(todas().filter(f => f.bancada === P.bancada)))) }, "Imprimir todas da bancada") : null, el("button", { cls: "btn", onclick: fecha() }, "Fechar")),
    window.EXEMPLO_FICHAS ? null : el("div", { cls: "linha" }, el("button", { cls: "btn", onclick: fecha(() => Nuvem.conectado() ? Nuvem.sincronizar() : Nuvem.entrar()) }, Nuvem.conectado() ? "Atualizar agora" : "Entrar na conta"), el("span", {}, [es.t, c.lida && "última atualização " + new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · "))),
    ...lista.map((f, k) => el("button", { cls: "ir", "aria-current": k === pos && !fim ? "true" : null, onclick: fecha(() => { fim = false; pag = 0; poe({ id: f.id }); desenha(); }) }, el("small", {}, k + 1), el("span", {}, f.vet ? el("span", { cls: "tagv" }, "Veterinária · ") : null, chama(f)), el("small", {}, Ficha.doDia(f, nDia(dia())).map(o => o.prep).filter(Boolean)[0] || ""))));
  d.showModal();
}
$("#bMenu").onclick = menu;

/* ---------- atualização e tela acesa ---------- */
let trava = null;
async function acorda() { if (trava || document.visibilityState !== "visible") return; try { trava = await navigator.wakeLock.request("screen"); trava.addEventListener("release", () => { trava = null; }); } catch { /* o aparelho não deixa: vale o tempo de tela dele */ } }
// Dia novo: a lista recomeça, no dia de hoje.
function viraDia() { const h = diaTxt(new Date()); if (P.hoje !== h) { poe({ hoje: h, amanha: false, id: null }); fim = false; pag = pos = 0; return true; } }
const ponte = {
  aoMudar: () => { const c = JSON.stringify([Nuvem.estado(), Nuvem.conectado(), Nuvem.disponivel()]); if (c !== ponte.ja) { ponte.ja = c; if (!todas().length || Nuvem.estado().t !== "Atualizando…") desenha(); } },
  fichas: {
    link: () => P.link || "", guardadas: () => cofre().f,
    recebe(f) { const c = { lida: new Date().toISOString(), f }; memoria = guarda.por("fichas", c) ? null : c; desenha(); },
    // O login vence. Renova sozinho, no máximo uma vez a cada 6 horas; se não der, as fichas guardadas continuam na tela.
    expirou(conta) { if (Date.now() - (P.renovou || 0) > 216e5) { poe({ renovou: Date.now() }); Nuvem.entrar(conta); } }
  }
};
viraDia(); desenha(); acorda();
let gira; addEventListener("resize", () => { clearTimeout(gira); gira = setTimeout(desenha, 150); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { acorda(); if (viraDia()) desenha(); if (!window.EXEMPLO_FICHAS) Nuvem.sincronizar(); } });
if (!window.EXEMPLO_FICHAS) {
  setInterval(() => { if (viraDia()) desenha(); Nuvem.sincronizar(); }, 3e5);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage("conferir"));
  Nuvem.iniciar(ponte);
}
