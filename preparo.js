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
function cabeca(f) {
  const { t, s } = Ficha.titulo(f), dado = (r, v, c = "") => el("div", { cls: c }, el("small", {}, r), el("b", {}, v || "–"));
  return el("div", { cls: "quem" + (f.vet ? " vet" : "") }, f.vet ? el("div", { cls: "tv" }, "VETERINÁRIA", el("small", {}, "preparar primeiro")) : null, el("h1", {}, t, s ? el("small", {}, s) : null), el("div", { cls: "dados" }, dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais), dado("Elaborada em", Ficha.data(f.elaborada), "dt"), dado("Liberada em", Ficha.data(f.liberada), "dt")));
}
// Uma tabela só, com letra, posições e larguras iguais em todas as fichas: muda apenas o número de linhas e de colunas usadas.
// O que não cabe continua em outra tela, com o mesmo desenho, e "Próxima" passa por elas. Devolve as telas: { linhas, cols }.
function monta(f) {
  const d = nDia(dia()), q = Ficha.tabela(f, d), larga = innerWidth >= 1000, w = $("#tela").clientWidth - 32, media = !larga && w >= 700, al = larga ? 460 : media ? w * .29 : Math.max(125, w * .32), nc = larga ? innerWidth >= 1200 ? 5 : 4 : media ? 5 : Math.max(1, Math.floor((w - al) / 104)); // media: tablet em pé
  const faixa = (t, cls, ks) => el("tr", { cls: "faixa " + cls }, el("td", { colspan: ks.length + (larga ? 3 : 2) }, t));
  const linha = (x, ks, am) => el("tr", {}, el("td", { cls: "al" }, x.nome, larga ? null : el("div", { cls: "ap" }, Ficha.apresenta(x))), larga ? el("td", { cls: "ap" }, Ficha.apresenta(x)) : null,
    ks.map(k => { const i = x.cels[k], o = q.cols[k], feito = i?.ant && !am; return el("td", { cls: "q " + o.tipo + (feito ? " feito" : "") }, i ? [el("b", {}, Ficha.quanto(i)), feito || o.vasilhas > 1 ? el("small", {}, feito ? "✓ feito ontem" : Ficha.cada(o)) : null] : el("span", { cls: "nao" }, "–")); }), el("td", { cls: "sobra" }));
  const linhas = [...q.hoje.map(x => ({ x })), ...(q.hoje.length ? [] : [{ t: "Hoje não tem alimentação. Só adiantar:", cls: "nada" }]), ...(q.amanha.length ? [{ t: `Adiantar para ${P.amanha ? "o dia seguinte" : "amanhã"}, ${Ficha.NOMEDIA[(d + 1) % 7]}`, cls: "" }, ...q.amanha.map(x => ({ x, am: true }))] : [])];
  // Dieta liberada hoje: o que aparece como feito ontem pode não ter sido, ou ter saído com outra quantidade.
  const confere = q.hoje.some(x => x.cels.some(i => i?.ant)) && diaTxt(new Date(f.liberada)) === diaTxt(dia());
  const tela = p => el("div", { cls: "fx" + (larga ? "" : media ? " estreita media" : " estreita") }, cabeca(f), el("div", { cls: "tab" }, el("table", { style: `--al:${larga ? 290 : al}px;--c:${(w - al) / nc}px` },
    el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Alimento"), larga ? el("th", { cls: "ap" }, "Apresentação") : null, p.cols.map(k => el("th", { cls: "q " + q.cols[k].tipo }, Ficha.cabecalho(q.cols[k], f))), el("th", { cls: "sobra" }))),
    el("tbody", {}, p.linhas.map(l => l.x ? linha(l.x, p.cols, l.am) : faixa(l.t, l.cls, p.cols))))),
    f.obs || confere ? el("div", { cls: "obs" }, el("h2", {}, "Observações"), el("p", {}, confere ? el("b", {}, "Dieta liberada hoje: confira o que foi feito ontem.\n") : null, f.obs)) : null);
  const telas = [];
  for (let c = 0; c < q.cols.length; c += nc) {
    const cols = q.cols.map((_, k) => k).slice(c, c + nc), ls = linhas.filter(l => !l.x || cols.some(k => l.x.cels[k])), fx = tela({ linhas: ls, cols }); $("#tela").replaceChildren(fx);
    const cabe = fx.querySelector(".tab").clientHeight - fx.querySelector("thead").offsetHeight, alt = [...fx.querySelectorAll("tbody tr")].map(t => t.offsetHeight); let p = [], s = 0;
    ls.forEach((l, k) => { if (p.length && s + alt[k] + (l.x ? 0 : alt[k + 1] || 0) > cabe + 1) { telas.push({ linhas: p, cols }); p = []; s = 0; } p.push(l); s += alt[k]; });
    telas.push({ linhas: p, cols });
  }
  return { telas, tela, nome: k => q.cols[k].nome };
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
  const { telas, tela, nome } = monta(f); paginas = telas; pag = Math.min(pag, telas.length - 1); m.replaceChildren(tela(telas[pag])); m.scrollTop = 0;
  if (paginas.length > 1) $("#conta").textContent += ` · parte ${pag + 1} de ${paginas.length}`;
  const prox = lista[pos + 1];
  px.replaceChildren(...(pag < paginas.length - 1 ? ["Continuar esta ficha", el("small", {}, falta(telas.slice(pag + 1), telas[pag], nome))] : prox ? ["Próxima", el("small", {}, (prox.vet ? "Veterinária: " : "") + chama(prox))] : ["Terminar a lista"]));
}
function falta(resto, esta, nome) {
  const n = resto.filter(p => p.cols[0] === esta.cols[0]).flatMap(p => p.linhas.filter(l => l.x)).length, c = [...new Set(resto.flatMap(p => p.cols))].filter(k => !esta.cols.includes(k));
  return [n && (n > 1 ? `faltam ${n} alimentos` : "falta 1 alimento"), c.length && "falta: " + c.map(nome).join(", ")].filter(Boolean).join(" · ");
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
