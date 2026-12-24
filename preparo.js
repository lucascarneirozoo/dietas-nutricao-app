"use strict";
// Fichas de preparo do dia, por bancada. Depois de escolhida a bancada, a única interação é passar para a próxima ficha:
// no botão grande do alto, ou por teclado e pedal (espaço, Enter, setas, Page Up e Page Down).
// Guardado no aparelho: "fichas" { lida, f: { id: { tag, ficha } } } "preparo" { bancada, hoje, amanha, id, fora, link, renovou } e "prontas" (mais abaixo).
const BANCADAS = ["Aves", "Carnes", "Primatas", "Herbívoros"];
let P = guarda.ler("preparo", {}), pag = 0, paginas = [], memoria = null;
const poe = o => { P = { ...P, ...o }; guarda.por("preparo", P); };
const cofre = () => memoria || window.EXEMPLO_FICHAS || guarda.ler("fichas", { f: {} });
const todas = () => Object.entries(cofre().f).flatMap(([id, x]) => x.ficha ? [{ ...x.ficha, id }] : []);
const diaTxt = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const dia = () => { const d = new Date(); if (P.amanha) d.setDate(d.getDate() + 1); return d; };
const nDia = d => (d.getDay() + 6) % 7;
const bancadas = () => [...new Set([...BANCADAS, ...todas().map(f => f.bancada)])].filter(Boolean);
const doDia = b => { const d = nDia(dia()); return Ficha.ordena(todas().filter(f => f.bancada === b && Ficha.temTrabalho(f, d)), d); };
const chama = f => { const { t, s } = Ficha.titulo(f); return [t, s, f.recinto && "Recinto " + f.recinto].filter(Boolean).join(" · "); };
let lista = [], pos = 0;

/* ---------- ficha ---------- */
const LINHAS = ["c1", "c2", "c3", "c4"]; // altura da linha, da folgada à apertada. A letra é a mesma em todas as fichas; só na c4 ela diminui um pouco.
const quanto = (i, o) => { const [n, u] = Ficha.quanto(i).split(" "); return el("span", { cls: "qt" }, o.vasilhas > 1 ? el("i", {}, o.vasilhas + " ×") : null, el("b", {}, n), el("small", {}, i.med ? `${u} de ${Ficha.pesa(i.un)}` : u)); };
const forma = x => x.forma + (x.un && !x.med ? ", " + Ficha.uma(x) : "");
const vasos = (o, f) => o.vasilhas > 1 ? o.vasilhas : f.animais > 1 ? "1 (grupo)" : "1";
function cabeca(f) {
  const { t, s } = Ficha.titulo(f), dado = (r, v) => el("span", {}, r + " ", el("b", {}, v || "–"));
  return el("div", { cls: "quem" }, el("h1", {}, t, s ? el("small", {}, s) : null), f.vet ? el("div", { cls: "tv" }, "VETERINÁRIA" + (horaHoje(f) ? ": preparar primeiro" : "")) : null,
    el("div", { cls: "dados" }, dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais), dado("Liberada em", Ficha.data(f.liberada))));
}
// Dieta liberada hoje: o que consta como feito ontem pode não ter sido, ou ter saído com outra quantidade.
const recente = f => diaTxt(new Date(f.liberada)) === diaTxt(dia());
const ONTEM = () => P.amanha ? "Prontas da véspera" : "Prontas de ontem";
function rodape(f, q) {
  const nova = q.feito.length && recente(f), n = f.obs ? f.obs.split("\n").length : 0;
  return [q.feito.length ? el("div", { cls: "feito" }, el("b", {}, `✓ ${ONTEM()}, separar para expedição: `), q.feito.map(x => Ficha.curto(x.o) + (x.tudo ? " inteira" : ": " + x.itens.map(i => i.nome).join(", "))).join(" · "), nova ? el("b", {}, " Dieta liberada hoje: confira.") : null) : null,
    n ? el("div", { cls: "obs" + (n > 4 ? " col2" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, f.obs.split("\n").map(l => el("p", {}, l)))) : null];
}
const AMANHA = () => P.amanha ? "p/ dia seguinte" : "para amanhã";
// Um alimento por linha, uma refeição por coluna, na ordem do preparo. As vasilhas vêm antes dos alimentos, porque são a primeira coisa que o preparador separa; a oferta é a última linha.
function tabela(f, q, ks) {
  const tudoAm = k => q.linhas.every(x => !x.cels[k] || x.cels[k].am), pe = (c, r, v) => el("tr", { cls: c }, el("th", {}, r), ks.map(k => el("td", {}, v(q.cols[k]))));
  return el("div", { cls: "fx" }, el("table", { cls: "tab" + (ks.length > 3 ? " muitas" : ""), style: `--nc:${ks.length}` },
    el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Preparo"), ks.map(k => { const o = q.cols[k]; return el("th", { cls: "q " + (o.tipo || "") }, el("b", {}, o.prep || "–"), el("span", {}, o.nome), tudoAm(k) ? el("em", {}, AMANHA()) : null); })), pe("vas", "Vasilhas", o => vasos(o, f))),
    el("tbody", {}, q.linhas.filter(x => ks.some(k => x.cels[k])).map(x => el("tr", {}, el("td", { cls: "al" }, el("b", {}, x.nome), " ", el("small", {}, forma(x))), ks.map(k => { const c = x.cels[k], o = q.cols[k]; return el("td", { cls: "q " + (o.tipo || "") + (c?.am ? " am" : "") }, c ? [quanto(c.i, o), c.am && !tudoAm(k) ? el("em", {}, AMANHA()) : null] : null); })))),
    q.cols.some(o => o.oferta) ? el("tfoot", {}, pe("pe", "Oferta", o => o.oferta || "–")) : null), rodape(f, q));
}
// A linha mais folgada em que a ficha inteira cabe em uma tela. Só no celular as refeições podem se dividir em mais de uma.
function encaixa(f) {
  $("#quem").replaceChildren(cabeca(f)); const m = $("#tela"), q = Ficha.trabalho(f, nDia(dia())), n = q.cols.length, nc = innerWidth < 700 ? Math.max(1, Math.floor((innerWidth - 150) / 100)) : n, telas = [];
  for (let c = 0; c < Math.max(1, n); c += nc || 1) telas.push(q.cols.map((_, k) => k).slice(c, c + nc));
  pag = Math.min(pag, telas.length - 1); const fx = tabela(f, q, telas[pag]); m.replaceChildren(fx); m.scrollTop = 0;
  for (const g of LINHAS) { LINHAS.forEach(x => fx.classList.toggle(x, x === g)); if (m.scrollHeight <= m.clientHeight + 1) break; }
  return telas;
}

/* ---------- o que já foi feito ----------
   S, no aparelho em "prontas": { m: { lista: { id: liberada } }, onde: { lista: id ou "fim" } }, uma lista por bancada, para hoje e para amanhã. Recomeça a cada dia.
   Quem passa para a próxima termina a ficha da tela. Anterior e a Lista só mostram. P.fora: ficha aberta pela Lista, fora da ordem; ao terminar, volta para onde parou. */
let S = guarda.ler("prontas", {});
const qual = () => P.bancada + (P.amanha ? " amanhã" : ""), marcas = () => S.m?.[qual()] || {};
const pronta = f => marcas()[f.id] === f.liberada, mudou = f => !!marcas()[f.id] && !pronta(f); // liberada de novo depois de pronta: precisa ser refeita
const faltam = () => lista.filter(f => !pronta(f));
const guardaS = o => { S = { ...S, ...o }; guarda.por("prontas", S); };
function marca(f, sim) { const m = { ...marcas() }; if (sim) m[f.id] = f.liberada; else delete m[f.id]; guardaS({ m: { ...S.m, [qual()]: m } }); }
const paraEm = id => guardaS({ onde: { ...S.onde, [qual()]: id } });
const horaHoje = f => Ficha.horaDoDia(f, nDia(dia()));
// Depois da ficha f: a Veterinária que chegou no meio do dia; senão, a primeira da ordem que ainda falta.
const depois = f => { const r = lista.filter(x => x !== f && !pronta(x)), k = lista.indexOf(f); return r.find(x => x.vet && horaHoje(x)) || r.find(x => lista.indexOf(x) > k); };
// A ficha em que a sequência está. Nada: chegou ao fim da lista.
function parou() {
  const id = S.onde?.[qual()]; if (id === "fim") return null;
  const f = lista.find(x => x.id === id); return !f ? faltam()[0] : pronta(f) ? depois(f) : f;
}

/* ---------- tela ---------- */
function desenha() {
  const n = nDia(dia()), b = P.bancada, m = $("#tela"), tem = todas().length > 0;
  lista = b ? doDia(b) : [];
  if (!lista.some(f => f.id === P.id)) { const p = parou(); pag = 0; poe({ id: p ? p.id : null, fora: false }); }
  pos = lista.findIndex(f => f.id === P.id); const f = lista[pos], falta = faltam().length;
  $("#onde").replaceChildren(b && tem ? b : "Fichas de preparo", ...(b && tem ? [el("span", {}, ` · ${P.amanha ? "amanhã, " : ""}${Ficha.NOMEDIA[n]}, ${dia().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`)] : []));
  $("#conta").textContent = lista.length ? falta ? `falta${falta > 1 ? "m" : ""} ${falta}` : "tudo pronto" : ""; $("header").classList.toggle("ficha", !!(b && lista.length)); $("#quem").replaceChildren(); $("#bMenu").classList.toggle("hidden", !tem);
  const c = cofre(), velha = c.lida && Date.now() - new Date(c.lida) > 864e5, fora = f && P.fora, volta = fora && parou(), mud = lista.filter(mudou);
  $("#aviso").textContent = [window.EXEMPLO_FICHAS?.aviso, P.amanha && "Fichas de AMANHÃ", fora && "Fora da ordem" + (volta ? `: você parou em ${Ficha.titulo(volta).t}` : ""), mud.length && `Mudou depois de pronta, refazer: ${mud.map(x => Ficha.titulo(x).t).join(", ")}`, velha && `Sem atualização desde ${new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. As dietas podem ter mudado.`, tem && Nuvem.estado().erro && navigator.onLine && !window.EXEMPLO_FICHAS && Nuvem.estado().t + ": abra o Menu"].filter(Boolean).join(" · ");
  if (!tem) return m.replaceChildren(inicio());
  if (!b) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Qual é a bancada?"), el("div", { cls: "escolhas" }, bancadas().map(x => el("button", { onclick: () => troca({ bancada: x }) }, x, el("small", {}, quantas(doDia(x).length)))))));
  if (!lista.length) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Nenhuma ficha para este dia"), el("p", {}, `A bancada ${b} não tem dieta liberada para ${Ficha.NOMEDIA[n]}.`)));
  const ant = $("#bAnt"), px = $("#bProx"), nome = x => (x.vet ? "Veterinária: " : "") + chama(x); ant.disabled = !fora && !!f && !pos && !pag; ant.replaceChildren(fora ? "Voltar" : "Anterior");
  if (!f) {
    m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, falta ? `Fim da lista: ${falta > 1 ? "faltam " + falta : "falta 1"}` : "Tudo pronto"), falta ? null : el("p", {}, `${quantas(lista.length)} da bancada ${b}.`), falta ? el("div", { cls: "resta" }, faltam().map(linha)) : null));
    return px.replaceChildren(...(falta ? ["Fazer ›", el("small", {}, nome(faltam()[0]))] : ["Ver a lista"]));
  }
  paginas = encaixa(f); if (pronta(f)) $("#quem h1").after(el("div", { cls: "ok" }, "✓ Pronta"));
  if (paginas.length > 1) $("#conta").textContent += ` · parte ${pag + 1} de ${paginas.length}`;
  const prox = fora ? volta : depois(f);
  px.replaceChildren(...(pag < paginas.length - 1 ? ["Mais refeições", el("small", {}, "desta mesma ficha")] : fora ? ["✓ Pronta", el("small", {}, prox ? "e voltar para " + nome(prox) : "e voltar")] : prox ? ["Próxima ›", el("small", {}, nome(prox))] : ["Terminar a lista"]));
}
const quantas = n => n > 1 ? n + " fichas" : n ? "1 ficha" : "nenhuma ficha";
function troca(o) { pag = 0; poe({ id: null, fora: false, ...o }); desenha(); }
// Mão molhada costuma tocar duas vezes: o segundo toque logo em seguida não conta.
let ultimo = 0; const repetido = () => { const t = Date.now(), r = t - ultimo < 450; if (!r) ultimo = t; return r; };
function vai(f) { pag = 0; poe({ id: f ? f.id : null, fora: false }); }
function anda(d) {
  if (repetido() || !lista.length || $("#dlg").open) return; acorda();
  const f = lista[pos];
  if (d > 0) {
    if (!f) { const r = faltam()[0]; if (!r) return indice(); paraEm(r.id); vai(r); }
    else if (pag < paginas.length - 1) pag++;
    else { marca(f, true); if (P.fora) vai(parou()); else { const p = depois(f); paraEm(p ? p.id : "fim"); vai(p); } }
  } else if (pag) pag--; else if (P.fora) vai(parou()); else if (!f) vai(lista[lista.length - 1]); else if (pos) vai(lista[pos - 1]); else return;
  desenha();
}
$("#bProx").onclick = () => anda(1); $("#bAnt").onclick = () => anda(-1);
addEventListener("keydown", e => {
  if (e.repeat || $("#dlg").open || /INPUT|BUTTON/.test(e.target.tagName) && [" ", "Enter"].includes(e.key) && !e.target.closest("#bAnt,#bProx")) return;
  const d = { " ": 1, Enter: 1, ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); anda(d); }
});

/* ---------- lista do dia ---------- */
// Abrir pela lista não tira a sequência do lugar, a não ser que ela já tenha acabado.
function abre(f) {
  const p = parou(); $("#dlg").close(); pag = 0;
  if (!p && !pronta(f)) paraEm(f.id);
  poe({ id: f.id, fora: p ? p !== f : pronta(f) }); desenha();
}
function linha(f) {
  const p = parou(), aqui = p === f, ok = pronta(f), h = horaHoje(f), hora = h === "99" ? "" : h || (Ficha.trabalho(f, nDia(dia())).linhas.length ? AMANHA() : "já pronta"), { t, s } = Ficha.titulo(f);
  return el("div", { cls: "ir" + (ok ? " ok" : "") + (aqui ? " aqui" : "") },
    el("button", { cls: "marca", "aria-pressed": String(ok), "aria-label": (ok ? "Desmarcar " : "Marcar como pronta: ") + t, onclick: () => { marca(f, !ok); desenha(); if ($("#dlg").open) indice(true); } }),
    el("button", { cls: "nome", onclick: () => abre(f) }, el("span", {}, el("b", {}, t), el("small", {}, [f.vet && el("span", { cls: "tagv" }, "Veterinária "), mudou(f) && el("span", { cls: "tagm" }, "Mudou, refazer "), aqui && el("span", { cls: "taga" }, "Parou aqui "), [s, f.recinto && "Recinto " + f.recinto].filter(Boolean).join(" · ")])), el("small", {}, hora)));
}
// As refeições inteiras que ficaram prontas na véspera, por hora. As que ainda levam algo do dia ficam só na ficha, porque não podem sair antes disso.
function expedicao() {
  const h = {}; // hora: { nome: quantas refeições }
  lista.forEach(f => Ficha.trabalho(f, nDia(dia())).feito.filter(x => x.tudo).forEach(({ o }) => {
    const l = h[o.prep || o.oferta || "Sem hora"] ||= {}, n = Ficha.titulo(f).t + (o.tipo ? ` (${Ficha.curto(o).toLowerCase()})` : "") + (recente(f) ? "*" : ""); l[n] = (l[n] || 0) + 1;
  }));
  const horas = Object.keys(h).sort(); if (!horas.length) return null;
  return el("div", { cls: "exped" }, el("h3", {}, `✓ ${ONTEM()}, separar para expedição`), horas.map(k => el("p", {}, el("b", {}, k), el("span", {}, Object.entries(h[k]).map(([n, q]) => n + (q > 1 ? ` (${q} refeições)` : "")).join(" · ")))),
    lista.some(f => recente(f) && Ficha.trabalho(f, nDia(dia())).feito.some(x => x.tudo)) ? el("small", {}, "* Dieta liberada hoje: confira antes de separar.") : null);
}
function indice(fica) {
  const d = $("#dlg"), y = $(".itens")?.scrollTop, falta = faltam().length, p = parou(); d.className = "indice";
  d.replaceChildren(el("div", { cls: "topo" }, el("h2", {}, P.bancada, el("small", {}, falta ? `falta${falta > 1 ? "m" : ""} ${falta} de ${lista.length}` : "tudo pronto")),
    p ? el("button", { cls: "btn pri", onclick: () => { d.close(); vai(p); desenha(); } }, "Continuar em " + Ficha.titulo(p).t) : null, el("button", { cls: "btn", onclick: () => d.close() }, "Fechar")),
    el("div", { cls: "itens" }, expedicao(), lista.map(linha)));
  if (!d.open) d.showModal();
  if (fica) $(".itens").scrollTop = y; else if (falta < lista.length) $(".itens .aqui")?.scrollIntoView({ block: "center" });
}
$("#bLista").onclick = () => indice();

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
  const d = $("#dlg"), f = lista[pos], fecha = f => () => { d.close(); f && f(); }, c = cofre(), es = Nuvem.estado(), dias = o => el("button", { cls: "btn", "aria-pressed": String(!!P.amanha === o), onclick: fecha(() => troca({ amanha: o })) }, o ? "Amanhã" : "Hoje");
  d.className = ""; d.replaceChildren(el("div", { cls: "linha" }, dias(false), dias(true), el("button", { cls: "btn", onclick: fecha(() => troca({ bancada: null })) }, "Trocar bancada")),
    el("div", { cls: "linha" }, f ? el("button", { cls: "btn", onclick: fecha(() => Ficha.imprime([f])) }, "Imprimir esta") : null, lista.length ? el("button", { cls: "btn", onclick: fecha(() => Ficha.imprime(Ficha.ordena(todas().filter(f => f.bancada === P.bancada && f.refeicoes.length)))) }, "Imprimir todas da bancada") : null, el("button", { cls: "btn", onclick: fecha() }, "Fechar")),
    window.EXEMPLO_FICHAS ? null : el("div", { cls: "linha" }, el("button", { cls: "btn", onclick: fecha(() => Nuvem.conectado() ? Nuvem.sincronizar() : Nuvem.entrar()) }, Nuvem.conectado() ? "Atualizar agora" : "Entrar na conta"), el("span", {}, [es.t, c.lida && "última atualização " + new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · "))));
  d.showModal();
}
$("#bMenu").onclick = menu;

/* ---------- atualização e tela acesa ---------- */
let trava = null;
async function acorda() { if (trava || document.visibilityState !== "visible") return; try { trava = await navigator.wakeLock.request("screen"); trava.addEventListener("release", () => { trava = null; }); } catch { /* o aparelho não deixa: vale o tempo de tela dele */ } }
// Dia novo: a lista recomeça, no dia de hoje.
function viraDia() { const h = diaTxt(new Date()); if (P.hoje !== h) { poe({ hoje: h, amanha: false, id: null, fora: false }); pag = 0; S = {}; guardaS({}); return true; } }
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
