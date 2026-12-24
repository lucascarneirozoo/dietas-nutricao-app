"use strict";
// Etapa 4 da formulação: liberar a ficha de preparo para a bancada.
const Liberacao = (() => {
  // A dieta guardada d mudou em algo que a bancada vê, depois de liberada?
  const mudou = d => comDieta(arruma(d), () => { const r = calcula(); return !r || !Ficha.igual(Ficha.monta(r), d.ficha); });
  function libera(r) {
    if (!D.nome) return salvar(); // pede o nome
    if (!D.bancada) { animalAberto = true; desenha(); $('[data-f="bancada"]').focus(); return toast("Escolha a bancada que prepara."); }
    const antes = D.ficha; D.ficha = { ...Ficha.monta(r), elaborada: elaboradaEm(), liberada: new Date().toISOString() };
    if (salvar(`Ficha liberada para a bancada ${D.bancada}${D.recintos ? ": " + Recintos.resumo(D.recintos) : ""}.`, Historico.libera(salvas().find(x => x.id === D.id), antes))) Historico.liberou(); else { if (antes) D.ficha = antes; else delete D.ficha; desenha(); }
  }
  // Dieta já liberada, de antes de os volumosos virem marcados para o tratador: tira só eles da ficha que está na bancada.
  // O resto da ficha não muda, nem recebe o que foi salvo na dieta e ainda não liberado. Devolve a dieta nova, ou nada se não há o que fazer.
  function poeTratador(d, guardar) {
    if (d.fora || !d.ficha || d.volumosoVisto || !Object.keys(ALIM).length || !Manejo.temVolumoso(d)) return null;
    const n = structuredClone(d), saiu = new Set();
    n.itens.forEach(Manejo.doTratador); n.volumosoVisto = true;
    n.ficha.refeicoes = n.ficha.refeicoes.flatMap(({ vesp, itens, ...o }) => {
      const fica = itens.filter(i => !Manejo.volumoso(i.nome) || !saiu.add(i.nome));
      return fica.length ? [{ ...o, ...(fica.every(i => i.ant) && { vesp: 1 }), itens: fica }] : [];
    });
    if (!guardar) return n;
    return { ...Historico.poeTratador(n, [...saiu]), pend: true };
  }
  function retira() { const b = D.ficha.bancada; delete D.ficha; salvar(`A bancada ${b} não vê mais esta ficha.`); }
  function ver(f) {
    const d = janela(f.liberada ? "Ficha de preparo" : "Ficha de preparo: prévia", null, el("div", { cls: "corpo" }, f.liberada ? el("button", { cls: "btn pri", style: "margin:10px 0", onclick: () => Ficha.imprime([f]) }, "Imprimir") : el("p", { cls: "muted" }, "A bancada só recebe depois que você liberar."), Ficha.folha(f)));
    d.classList.add("larga"); d.addEventListener("close", () => d.classList.remove("larga"), { once: true });
  }
  function cartao(r, pontos) {
    const f = D.ficha, agora = Ficha.monta(r), novo = f && !Ficha.igual(agora, f), falta = pendencias(D), trat = [...D.itens.filter(i => i.inc > 0 && i.tratador), ...r.fixos.map(x => x.item).filter(i => i.tratador)].map(Manejo.nomeItem), kNovo = "liberar " + f?.liberada;
    const bt = (t, k, por, cls = "") => el("button", { cls: "btn " + cls, "data-f": k, onclick: por }, t);
    return el("section", { cls: "card ficha4" + (novo && !jaViu(kNovo) ? " pendente" : "") }, el("div", { cls: "topo" }, tituloEtapa(4, "Ficha de preparo")),
      el("div", { cls: "situ" }, `Dieta elaborada em ${Ficha.data(elaboradaEm())}. `, D.fora ? "Dieta fora de uso: a bancada não vê a ficha." : f ? `Na bancada ${f.bancada} desde ${new Date(f.liberada).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.${f.rec ? ` ${f.rec.setor ? "Setor atualizado" : "Recintos atualizados"} em ${Ficha.data(f.rec.em)}.` : ""}` : "Ainda não liberada para a bancada."),
      Internados.naDieta(D) ? el("div", { cls: "situ" }, Internados.naDieta(D)) : null,
      trat.length ? el("div", { cls: "situ" }, agora.refeicoes.length ? "Fora da ficha, direto pelo tratador: " + trat.join(", ") + "." : "Tudo é oferecido direto pelo tratador: a cozinha não recebe ficha desta dieta.") : null,
      D.fora ? null : novo || (!f && (pontos || falta.length)) ? el("div", { cls: "pende" }, novo ? linhaPende(kNovo, "A dieta mudou depois disso. A bancada continua com a versão anterior.") : null, pontos ? linhaPende("pontos", `Atenção: ${pontos > 1 ? pontos + " pontos" : "1 ponto"} para conferir`) : null, falta.length ? linhaPende(chaveCadastro(D), faltaTexto(falta)) : null) : null,
      !D.fora && (!f || novo) ? Historico.campoMotivo() : null,
      el("div", { cls: "botoes" }, !D.fora && (!f || novo) ? bt(f ? "Liberar de novo" : "Liberar para a bancada" + (D.bancada ? " " + D.bancada : ""), "libera", () => libera(r), "pri") : null,
        (f && !novo ? f : agora).refeicoes.length ? bt(f && !novo ? "Ver e imprimir" : "Ver como vai ficar", "verFicha", () => ver(f && !novo ? f : { ...agora, elaborada: elaboradaEm() })) : null,
        f && !D.fora ? bt("Retirar da bancada", "retiraFicha", retira) : null));
  }
  return { cartao, mudou, poeTratador };
})();
