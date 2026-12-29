"use strict";
// Proteção das dietas na pasta do OneDrive: o aviso quando muitas somem de uma vez e a cópia de segurança semanal.
// Quem mexe na pasta é o nuvem.js. Cada cópia é uma pasta com a data em "Cópia de segurança das dietas", ao lado da pasta de dados:
// "Dietas.json", { versao: 1, feita, dietas: [{ ..., fora }], internados }, o Banco e os outros arquivos .json da pasta de dados.
// Guardado no aparelho em "copia": { data: "2026-12-24" }, a última que existe na pasta.
const Copia = (() => {
  const dataTxt = d => d.split("-").reverse().join("/"), nDietas = n => n === 1 ? "1 dieta" : n + " dietas", ultima = () => guarda.ler("copia", {}).data;
  const corpo = (...f) => el("div", { cls: "corpo" }, ...f), chips = (...f) => el("div", { cls: "chips" }, ...f);
  const conteudo = () => JSON.stringify({ versao: 1, feita: new Date().toISOString(), dietas: salvas().map(({ od, pend, ...x }) => x), internados: JSON.parse(Internados.conteudo()) });
  const resumo = () => ultima() ? `Última em ${dataTxt(ultima())}. O app faz uma por semana` : "O app faz uma por semana";

  /* ---------- dietas que sumiram da pasta ---------- */
  function faixa() {
    const s = Nuvem.sumico(), f = $("#sumico"), k = JSON.stringify(s); if (faixa.k === k) return; faixa.k = k; f.classList.toggle("hidden", !s); if (!s) return f.replaceChildren();
    f.replaceChildren(el("div", { cls: "aviso", role: "alert" }, el("b", {}, s.pasta ? `A pasta “${s.pasta}” não está mais no lugar.` : `${nDietas(s.ids.length)} sumiram da pasta do OneDrive.`), " As dietas continuam aqui. Até resolver, nada do que você salvar ou liberar chega à bancada.", el("div", {}, el("button", { onclick: telaSumico }, "Resolver"))));
  }
  function telaSumico() {
    const s = Nuvem.sumico(); if (!s) return; if (!Acesso.aprova()) return toast("Avise o responsável técnico: é ele quem resolve.");
    const d = $("#dlg"), fecha = f => () => { d.close(); f(); }, n = s.ids.length, nomes = salvas().filter(x => s.ids.includes(x.id)).map(x => x.nome).sort((a, b) => a.localeCompare(b, "pt"));
    const op = (t, sub, vai) => el("button", { cls: "op", onclick: vai }, el("b", {}, t), el("small", {}, sub));
    const apaga = el("div", {}, op("Eu apaguei de propósito", `Tira ${n > 1 ? "essas " + nDietas(n) : "essa dieta"} deste app também`, () => {
      const p = pergunta([el("b", {}, `Tirar ${nDietas(n)} do app?`), " A bancada deixa de ver as fichas delas."], "Tirar", fecha(() => { s.ids.forEach(ponte.retira); pedeDesenho(); Nuvem.sincronizar(); }), () => p.replaceWith(apaga)); apaga.replaceWith(p); focaPergunta(p);
    }));
    janela("O que aconteceu com as dietas?", null, corpo(
      el("p", {}, s.achada ? `A pasta “${s.pasta}” ${s.achada.nome !== s.pasta ? `agora se chama “${s.achada.nome}”` : `foi movida para ${s.achada.onde || "outro lugar"}`}. Os arquivos continuam lá.` : s.pasta ? `Não achei a pasta “${s.pasta}” no OneDrive.` : `${n > 1 ? "Os arquivos delas" : "O arquivo dela"} não ${n > 1 ? "estão" : "está"} mais na pasta.`),
      s.achada ? op("Pôr a pasta de volta", "Volta com o nome e o lugar certos. É o recomendado", fecha(() => Nuvem.voltaPasta())) : op("Devolver as dietas à pasta", `Envia de novo ${n > 1 ? "as " + nDietas(n) : "a dieta"} que ${n > 1 ? "estão" : "está"} neste aparelho. É o recomendado`, fecha(devolve)),
      op("Já arrumei no OneDrive", "Confere a pasta outra vez", fecha(async () => { await Nuvem.sincronizar(); if (Nuvem.sumico()) toast("Ainda não está certo na pasta."); })), s.achada || !n ? null : apaga,
      n ? el("details", { cls: "sumidas" }, el("summary", {}, "Ver quais são ▾"), el("p", {}, nomes.join(" · "))) : null));
  }
  function devolve() {
    const s = Nuvem.sumico(); if (!s) return;
    if (!guarda.por("lista", salvas().map(x => { if (!s.ids.includes(x.id)) return x; const { od, ...y } = x; return { ...y, pend: true }; }))) return toast("Não consegui guardar neste navegador.");
    Internados.reenvia(); Nuvem.sincronizar();
  }

  /* ---------- cópias ---------- */
  function tela(recado) {
    const protege = guarda.ler("gravaDireta", null); // o teste da gravação neste navegador (nuvem.js)
    const l = el("div", {}, el("p", { cls: "muted" }, "Procurando as cópias…")), diz = el("div", { cls: "recado", role: "status" }, recado);
    const faz = el("button", { onclick: async () => { faz.disabled = true; diz.replaceChildren("Fazendo a cópia…"); const ok = await Nuvem.fazCopia(); if (diz.isConnected) tela(ok ? "Cópia feita." : "Não consegui fazer a cópia. Confira a internet e o aviso no alto da tela."); } }, "Fazer uma cópia agora");
    janela("Cópia de segurança", null, corpo(el("p", { cls: "muted" }, "Uma por semana, no OneDrive. Ficam as 12 últimas."), chips(faz), diz, l, protege && el("p", { cls: "muted" }, `Proteção quando duas pessoas salvam ao mesmo tempo: ${protege.ok ? "completa" : "parcial"}.`)));
    Nuvem.copias().then(c => l.replaceChildren(...(c.length ? c.map((x, k) => el("button", { cls: "op", onclick: () => abreCopia(x) }, el("b", {}, dataTxt(x.data)), el("small", {}, k ? "Ver e recuperar" : "A mais recente. Ver e recuperar"))) : [el("p", { cls: "muted" }, "Nenhuma cópia ainda.")])),
      () => l.replaceChildren(el("p", { cls: "muted" }, "Não consegui ver as cópias. Confira a internet e tente de novo.")));
  }
  async function abreCopia(c) {
    const l = el("div", {}, el("p", { cls: "muted" }, "Abrindo a cópia…")); const atras = ["Cópias", () => tela()]; janela("Cópia de " + dataTxt(c.data), null, corpo(l), atras);
    try { const j = await Nuvem.leCopia(c.id); if (!Array.isArray(j?.dietas)) throw new Error("formato"); if (l.isConnected) telaCopia(c, j.dietas.map(renomeia)); }
    catch (e) { console.warn(e); l.replaceChildren(el("p", {}, "Não consegui abrir esta cópia. Tente de novo ou escolha outra.")); }
  }
  function telaCopia(c, dietas, recado) {
    const hoje = new Map(salvas().map(x => [x.id, x])), ordem = l => l.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
    const faltam = ordem(dietas.filter(x => !hoje.has(x.id))), mudaram = ordem(dietas.filter(x => hoje.has(x.id) && essencia(x) !== essencia(hoje.get(x.id))));
    const linha = (x, t, vai) => el("div", { cls: "marca" }, el("div", {}, el("b", {}, x.nome), el("small", {}, [Recintos.onde(x) || x.setor, x.data && "salva em " + dataTxt(x.data.slice(0, 10))].filter(Boolean).join(" · "))), el("button", { cls: "btn uso1", "aria-label": `${t}: ${x.nome}`, onclick: vai }, t));
    const recupera = l => { if (!guarda.por("lista", [...l.map(x => ({ ...x, pend: true })), ...salvas()])) return toast("Não consegui guardar neste navegador."); pedeDesenho(); Nuvem.sincronizar(); telaCopia(c, dietas, l.length > 1 ? `${nDietas(l.length)} de volta.` : `${l[0].nome}: de volta.`); };
    // A dieta antiga só abre na tela: vale depois de salvar, e a bancada segue com a ficha de hoje até liberar.
    const abreAntiga = x => { const h = hoje.get(x.id); if (sujo && D.itens.length && !confirm("As mudanças da dieta aberta não foram salvas. Continuar mesmo assim?")) return; $("#dlg").close(); const { ficha, saiuDe, ...y } = x; abre({ ...y, fora: h.fora, ...(h.ficha && { ficha: h.ficha }), ...(h.saiuDe && { saiuDe: h.saiuDe }) }); sujo = true; desenha(); scrollTo(0, 0); toast(`Dieta como estava em ${dataTxt(c.data)}. Para valer, toque em Salvar.`); };
    janela("Cópia de " + dataTxt(c.data), null, corpo(el("div", { cls: "recado", role: "status" }, recado), el("p", { cls: "muted" }, `${nDietas(dietas.length)} nesta cópia.`),
      faltam.length ? [el("h3", {}, "Não estão mais no app"), el("p", { cls: "muted" }, "Voltam como estavam. A que estava liberada volta também para a bancada."), faltam.length > 1 ? chips(el("button", { onclick: () => recupera(faltam) }, `Recuperar as ${faltam.length}`)) : null, faltam.map(x => linha(x, "Recuperar", () => recupera([x])))] : null,
      mudaram.length ? [el("h3", {}, "Mudaram depois desta cópia"), el("p", { cls: "muted" }, "Abre a versão antiga para você conferir. Nada muda até salvar."), mudaram.map(x => linha(x, "Abrir a antiga", () => abreAntiga(x)))] : null,
      faltam.length || mudaram.length ? null : el("p", {}, "Tudo igual ao que está no app hoje.")), ["Cópias", () => tela()]);
  }
  return { conteudo, resumo, faixa, telaSumico, tela, ultima, anota: data => guarda.por("copia", { data }) };
})();
