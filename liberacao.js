"use strict";
// Etapa 4 da formulação: liberar a ficha de preparo para a bancada. A etapa 1 mostra a mesma situação, com o mesmo botão (faixa).
const Liberacao = (() => {
  // A dieta guardada d mudou, depois de liberada, em algo que a bancada vê ou que o tratador oferece?
  const mudou = d => comDieta(arruma(d), () => { const r = calcula(), f = r && Ficha.monta(r); return !f || !Ficha.igual(f, d.ficha) || Painel.mudouOferta(d, D, f).length > 0; });
  /* ---------- aprovação ---------- */
  // Quem formula e não aprova pede a aprovação: a dieta é salva com pedido { em, por } e aparece no Painel, em Conferir. Liberar é aprovar, e tira o pedido.
  const pedidos = () => olhaSalvas().filter(d => d.pedido && !d.fora);
  function pede() {
    if (!D.bancada) { animalAberto = true; desenha(); $('[data-f="bancada"]').focus(); return toast("Escolha a bancada que prepara."); }
    const antes = D.pedido; D.pedido = { em: new Date().toISOString(), por: Nuvem.quem() };
    if (!salvar("Dieta salva. O responsável técnico recebe o pedido de aprovação.")) { if (antes) D.pedido = antes; else delete D.pedido; desenha(); }
  }
  const pediu = d => d.pedido && `${d.pedido.por || "O formulador"} pediu aprovação em ${new Date(d.pedido.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.`;
  function libera(r) {
    if (!Acesso.aprova()) return pede();
    if (!D.nome) return salvar(); // pede o nome
    if (!D.bancada) { animalAberto = true; desenha(); $('[data-f="bancada"]').focus(); return toast("Escolha a bancada que prepara."); }
    const antes = D.ficha; D.ficha = { ...Ficha.monta(r), elaborada: elaboradaEm(), liberada: new Date().toISOString() }; const pedido = D.pedido; delete D.pedido;
    if (salvar(`Ficha liberada para a bancada ${D.bancada}${D.recintos ? ": " + Recintos.resumo(D.recintos) : ""}.`, Historico.libera(salvas().find(x => x.id === D.id), antes))) Historico.liberou(); else { if (antes) D.ficha = antes; else delete D.ficha; if (pedido) D.pedido = pedido; desenha(); }
  }
  /* ---------- liberar sem abrir a dieta, pelo Painel ---------- */
  // O que muda na bancada se a dieta guardada d for liberada agora. mudou: a dieta, comparada com a última liberada. gramas: de cada item, tudo o que a cozinha prepara em um dia em que ele é servido (a média desses dias, se eles forem diferentes).
  // baixos: os nutrientes selecionados abaixo da recomendação, com quanto tinham na dieta liberada. impede: por que só dá para liberar abrindo a dieta.
  function resumo(d) {
    const n = arruma(d), f = comDieta(n, () => { const r = calcula(); return r && Ficha.monta(r); });
    const dia = x => { const m = new Map(); x && Painel.linhas(x, d.id).forEach(l => l.itens.forEach(i => { const q = m.get(i.nome) || { g: 0, ds: new Set() }; q.g += i.g * i.dias.length; i.dias.forEach(k => q.ds.add(k)); m.set(i.nome, q); })); return new Map([...m].map(([n, q]) => [n, q.ds.size ? q.g / q.ds.size : 0])); }, a = dia(d.ficha), b = dia(f);
    const antes = d.ref ? baixosDe(arruma({ ...structuredClone(d.ref), id: d.id, racaoVista: true, volumosoVisto: true }), n.nuts) : {};
    return { d, f, mudou: (d.ref ? Historico.compara(d.ref, n) : []).filter(t => !t.startsWith("Observações: ")), obs: [d.ficha, f].map(x => x ? Ficha.observacoes({ ...x, recintos: null }).join("\n").trim() : ""),
      gramas: [...new Set([...a.keys(), ...b.keys()])].map(nome => ({ nome, a: a.get(nome) || 0, b: b.get(nome) || 0 })).filter(x => Math.abs(x.a - x.b) >= .005),
      trat: f ? Painel.mudouOferta(d, n, f) : [], baixos: Object.entries(baixosDe(n)).filter(x => x[1].baixo).map(([c, x]) => ({ nome: x.n.nome, p: x.p, a: antes[c]?.p })), pontos: pontosFora(n),
      impede: !f ? "Não consegui calcular esta dieta." : !n.bancada ? "Falta escolher a bancada." : d.saiuDe && !d.saiuDe.em ? "É a dieta própria de um animal que ainda está no grupo." : D.id === d.id && sujo ? "Esta dieta está aberta com mudanças não salvas." : "" };
  }
  // Libera a dieta que a pessoa acabou de conferir. Se ela mudou depois disso, não libera: devolve o que dizer.
  function liberaGuardada(d) {
    if (!Acesso.aprova()) return "Só o responsável técnico libera.";
    const s = salvas().find(x => x.id === d.id); if (!s || s.fora || s.data !== d.data || s.ficha?.liberada !== d.ficha.liberada) return "Esta dieta mudou agora há pouco. Confira de novo.";
    if (resumo(s).impede) return "Abra a dieta para liberar.";
    const x = comDieta(semGuardados(arruma(s)), () => {
      const antes = D.ficha, em = new Date().toISOString(); D.elaborada = elaboradaEm(); delete D.pedido; D.ficha = { ...Ficha.monta(calcula()), elaborada: D.elaborada, liberada: em };
      return { ...D, ...Historico.libera(s, antes), od: s.od, fora: false, data: em, pend: true };
    });
    if (!trocaNaLista(s.id, () => [x])) return "Não consegui salvar neste navegador.";
    Historico.liberou(); if (D.id === s.id) abre(x); Internados.refaz(); Nuvem.sincronizar(); return "";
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
  function retira() { if (!Acesso.aprova()) return; const b = D.ficha.bancada; delete D.ficha; salvar(`A bancada ${b} não vê mais esta ficha.`); }
  function ver(f) {
    const d = janela(f.liberada ? "Ficha de preparo" : "Ficha de preparo: prévia", null, el("div", { cls: "corpo" }, f.liberada ? el("button", { cls: "btn pri", style: "margin:10px 0", onclick: () => Ficha.imprime([f]) }, "Imprimir") : el("p", { cls: "muted" }, "A bancada só recebe depois que você liberar."), Ficha.folha(f)));
    d.classList.add("larga"); d.addEventListener("close", () => d.classList.remove("larga"), { once: true });
  }
  // Como a dieta aberta está em relação à bancada. f: a ficha que está lá; agora: como ela ficaria; novo: as duas são diferentes.
  function situacao(r) { const f = D.ficha, agora = Ficha.monta(r); const s = f && olhaSalva(D.id); return { f, agora, novo: !!f && (!Ficha.igual(agora, f) || !!s?.ref && Painel.mudouOferta({ ...s, ficha: f }, D, agora).length > 0) }; }
  const quando = f => new Date(f.liberada).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  // Na etapa 1: diz se a bancada já usa a dieta como está na tela e, se não usa, libera dali mesmo. Fica sempre à vista, sem Ciente.
  function faixa(r, { f, novo }, pontos) {
    if (D.fora) return null; // o alto da etapa já diz
    if (f && !novo) return el("div", { cls: "naBancada sim" }, el("div", {}, el("b", {}, `Liberada na bancada ${f.bancada}`), el("small", {}, `Desde ${quando(f)}. A bancada já usa a dieta como está aqui.`)));
    const n = jaViu("pontos") ? 0 : pontos, ap = Acesso.aprova();
    return el("div", { cls: "naBancada" }, el("div", {}, el("b", {}, D.pedido ? "Esperando aprovação" : f ? "Mudança ainda não liberada" : "Ainda não liberada para a bancada"),
      D.pedido ? el("small", {}, pediu(D)) : null,
      f ? el("small", {}, `A bancada ${f.bancada} continua com a versão de ${quando(f)}.`) : null, n ? el("small", {}, `Atenção: ${n > 1 ? n + " pontos" : "1 ponto"} para conferir na dieta.`) : null),
      el("button", { cls: "btn pri", "data-f": "libera1", type: "button", onclick: () => libera(r) }, !ap ? D.pedido ? "Pedir de novo" : "Pedir aprovação" : f ? "Liberar de novo" : "Liberar para a bancada"));
  }
  function cartao(r, { f, agora, novo }, pontos) {
    const ap = Acesso.aprova(), falta = pendencias(D), trat = [...D.itens.filter(i => i.inc > 0 && i.tratador), ...r.fixos.map(x => x.item).filter(i => i.tratador)].map(Manejo.nomeItem), kNovo = "liberar " + f?.liberada;
    const bt = (t, k, por, cls = "") => el("button", { cls: "btn " + cls, "data-f": k, onclick: por }, t);
    return el("section", { cls: "card ficha4" + (novo && !jaViu(kNovo) ? " pendente" : "") }, el("div", { cls: "topo" }, tituloEtapa(4, "Ficha de preparo")),
      el("div", { cls: "situ" }, `Dieta elaborada em ${Ficha.data(elaboradaEm())}. `, D.fora ? "Dieta fora de uso: a bancada não vê a ficha." : f ? `Na bancada ${f.bancada} desde ${quando(f)}.${f.rec ? ` ${f.rec.setor ? "Ponto de distribuição atualizado" : "Recintos atualizados"} em ${Ficha.data(f.rec.em)}.` : ""}` : "Ainda não liberada para a bancada."),
      Internados.naDieta(D) ? el("div", { cls: "situ" }, Internados.naDieta(D)) : null,
      trat.length ? el("div", { cls: "situ" }, agora.refeicoes.length ? "Fora da ficha, direto pelo tratador: " + trat.join(", ") + "." : "Tudo é oferecido direto pelo tratador: a cozinha não recebe ficha desta dieta.") : null,
      D.fora ? null : novo || (!f && (pontos || falta.length)) ? el("div", { cls: "pende" }, novo ? linhaPende(kNovo, "A dieta mudou depois disso. A bancada continua com a versão anterior.") : null, pontos ? linhaPende("pontos", `Atenção: ${pontos > 1 ? pontos + " pontos" : "1 ponto"} para conferir`) : null, falta.length ? linhaPende(chaveCadastro(D), faltaTexto(falta)) : null) : null,
      Medidores.escolha(agora),
      ap && !D.fora && (!f || novo) ? Historico.campoMotivo() : null,
      el("div", { cls: "botoes" }, !D.fora && (!f || novo) ? bt(!ap ? D.pedido ? "Pedir aprovação de novo" : "Pedir aprovação" : f ? "Liberar de novo" : "Liberar para a bancada" + (D.bancada ? " " + D.bancada : ""), "libera", () => libera(r), "pri") : null,
        (f && !novo ? f : agora).refeicoes.length ? bt(f && !novo ? "Ver e imprimir" : "Ver como vai ficar", "verFicha", () => ver(f && !novo ? f : { ...agora, elaborada: elaboradaEm() })) : null,
        ap && f && !D.fora ? bt("Retirar da bancada", "retiraFicha", retira) : null));
  }
  return { pedidos, pediu, resumo, liberaGuardada, situacao, faixa, cartao, mudou, poeTratador };
})();
