"use strict";
// Resumo técnico da dieta, para imprimir ou salvar em PDF (Lucas, 28/12/2026). Segue a aba "Relatório de dieta" da planilha dele: identificação, perfil alimentar, perfil nutricional, energia, consumo, distribuição e referências.
// Mostra a dieta aberta, com os valores reais, os do que é pesado (real.js), por dia de 1 animal. É o único impresso com o nome científico.
// Os nutrientes do resumo são escolhidos à parte dos da formulação, e a escolha fica neste computador.
const Resumo = (() => {
  const GRUPOS = ["Básicos", "Minerais", "Vitaminas", "Aminoácidos", "Gorduras", "Fibras e açúcares"];
  const n1 = v => nf(v, 1), pct = v => nf(v, casas(v)) + "%", gramas = v => nf(v, v < 10 ? 1 : 0);
  // Quanto da dieta, em matéria seca, tem este nutriente informado no Banco. Na relação, vale o menor dos dois.
  function dados(real, col) {
    if (col === "Relação Ca/P") return Math.min(dados(real, "Ca (%MN)"), dados(real, "P (%MN)")); if (col === "EM/PB") return dados(real, "PB (%MN)");
    return real.ms ? real.todos.reduce((s, x) => s + (typeof x.a[col] === "number" ? x.msG : 0), 0) / real.ms * 100 : 0;
  }
  const tab = (cls, cab, linhas) => el("table", { cls }, el("thead", {}, el("tr", {}, cab.map(t => el("th", {}, t)))), el("tbody", {}, linhas));
  const td = (...f) => el("td", {}, ...f), dado = (r, v) => v ? el("div", {}, el("small", {}, r), el("b", {}, v)) : null;
  // 100% fica no meio da barra, para ver de longe o que falta e o que passa.
  const barra = (p, baixo) => el("span", { cls: "rtB" }, el("i", { cls: baixo ? "baixo" : "", style: `width:${Math.min(100, p * 50)}%` }));
  function alimentar(real) {
    const l = CATS.flatMap(c => real.todos.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id && x.ofertaG > 0));
    return tab("rtA", ["Item", "g/dia", "% MN", "% MS", "Refeições", "Dias na semana", "Apresentação"], [...l.map(x => { const g = Manejo.grade(x.item), ks = g.map((d, k) => d.length ? k : -1).filter(k => k >= 0);
      return el("tr", {}, td(Manejo.nomeInteiro(x.item)), td(gramas(x.ofertaG)), td(n1(x.ofertaG / real.porAnimal * 100)), td(real.ms ? n1(x.msG / real.ms * 100) : "–"), td(ks.map(k => Manejo.rot(k)).join(", ")), td(String(new Set(g.flat()).size)), td(Manejo.forma(x.item) || "–")); }),
      el("tr", { cls: "tot" }, td("Total"), td(gramas(real.porAnimal)), td("100"), td("100"), td(), td(), td())]);
  }
  function nutricional(r, real, cols) {
    const l = NUTS.filter(n => cols.includes(n.col)), un = n => /Ca\/P|EM\/PB/.test(n.col) ? "" : n.un === "%" ? "%" : n.un;
    return tab("rtN", ["Nutriente, na matéria seca", "Ofertado", "Recomendado", "% dados", "Atendimento"], l.map(n => { const v = real.nutriente(n.col), ref = refNut(n), t = x => nf(x, casas(x)) + un(n);
      return el("tr", {}, td(n.nome), td(el("b", {}, t(v))), td(ref ? t(ref) : "–"), td(nf(dados(real, n.col)) + "%"), td(ref ? [barra(v / ref, estaBaixo(r, n)), el("span", { cls: "rtP" + (estaBaixo(r, n) ? " baixo" : "") }, nf(v / ref * 100) + "%")] : "–")); }));
  }
  // De que categoria vem cada parte da dieta.
  function distribuicao(real) {
    const pb = real.nutriente("PB (%MN)"), soma = (c, f) => real.todos.reduce((s, x) => s + (ALIM[x.item.alimento]["Grupo alimentar"] === c.id ? f(x) : 0), 0);
    const L = [["Matéria natural", x => x.ofertaG / real.porAnimal], ["Matéria seca", x => real.ms ? x.msG / real.ms : 0], ["Energia", x => real.kcal ? x.comidoG * x.em / real.kcal : 0], ["Proteína bruta", x => pb ? real.parte(x, "PB (%MN)") / pb : 0]], cs = CATS.filter(c => soma(c, x => x.ofertaG) > 0);
    return el("div", { cls: "rtD" }, L.map(([t, f]) => el("div", {}, el("small", {}, t), el("span", {}, cs.map(c => { const p = soma(c, f) * 100; return p > 0 ? el("i", { style: `width:${p}%;background:${c.cor}` }, p >= 6 ? nf(p) + "%" : "") : null; })))), el("p", {}, cs.map(c => el("span", {}, el("i", { style: `background:${c.cor}` }), c.nome))));
  }
  function folha(cols) {
    const r = calcula(); if (!r) return null; const { real } = Real.de(r), an = D.recintos ? Recintos.total(D.recintos) : +D.animais || 1, kg = +D.peso, e = real.energia, guardada = olhaSalva(D.id), S = (t, ...f) => el("section", {}, el("h2", {}, t), ...f);
    const nome = D.padrao ? D.nome : Nomes.animal(D), comum = Nomes.comum(D), cient = Nomes.cientifico(D), sets = Recintos.setores(D).join(", "), por = guardada?.historico?.findLast(x => !x.direto && x.por)?.por || Nuvem.quem(), mods = MODELOS.find(m => m[0] === D.modelo)?.[1];
    const onde = D.recintos ? [...new Set(D.recintos.map(x => x.r).filter(Boolean))] : [D.recinto], cs = D.individual && real.casos || [], de = t => D.recintos.find(x => Recintos.rotulo(x) === t);
    const energiaS = S("Energia e consumo, por animal", el("div", { cls: "rtE" }, dado("Necessidade", nf(real.kcal / e) + " kcal/dia"), dado("Ofertado", nf(real.kcal) + " kcal/dia"), el("div", {}, el("small", {}, "Energia atendida"), el("b", { cls: energiaFora(e) === "falta" ? "baixo" : "" }, nf(e * 100) + "%")),
      dado("Matéria natural", `${Manejo.media(real.porAnimal)}/dia, ${nf(real.porAnimal / (kg * 10), 2)}% do peso`), dado("Matéria seca", `${Manejo.media(real.ms)}/dia, ${nf(real.ms / (kg * 10), 2)}% do peso`))), fim = [energiaS, S("Distribuição na dieta", distribuicao(real))], muitos = cols.length > 14; // com muitos nutrientes, o resto passa para a coluna da esquerda
    return el("section", { cls: "folha resumoT" },
      el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("b", {}, "Resumo técnico da dieta")), el("small", {}, "Emitido em " + Ficha.data(new Date().toISOString()))),
      el("div", { cls: "rtT" }, el("h1", {}, nome || comum), nome && comum && limpa(nome) !== limpa(comum) ? el("b", {}, comum) : null, cient ? el("em", {}, cient) : null),
      el("div", { cls: "rtI" }, D.padrao ? null : dado(onde.length > 1 ? "Recintos" : "Recinto", Ficha.lugares(onde).join(" ")), D.padrao ? null : dado("Animais", String(an)), dado(D.individual ? "Peso de referência" : "Peso", nf(kg, 3) + " kg"), dado("Refeições por dia", String(D.refeicoes.filter(o => !o.tipo).length)), dado("Ponto de distribuição", sets), dado("Bancada", D.bancada), dado("Elaborada em", Ficha.data(elaboradaEm())), D.ficha ? dado("Liberada em", Ficha.data(D.ficha.liberada)) : null),
      el("div", { cls: "rtC" },
        el("div", {}, S("Perfil alimentar, por animal", alimentar(real)),
          S("Manejo alimentar", tab("rtH", ["Refeição", "Preparo", "Oferta"], D.refeicoes.map((o, k) => el("tr", {}, td(Manejo.rot(k)), td(o.prep || "–"), td(o.oferta || "–"))))), muitos ? fim : null),
        el("div", {}, S("Perfil nutricional", nutricional(r, real, cols)), muitos ? null : fim)),
      cs.length ? S("Cada animal", tab("rtH", ["Animal", "Recinto", "Peso", "Data da pesagem", "Necessidade", "Energia atendida"], cs.map(c => { const x = de(c.t) || {}; return el("tr", {}, td(c.t), td(x.r || "–"), td(x.kg ? nf(x.kg, 3) + " kg" : "sem peso, o de referência"), td(x.kg ? x.em ? x.em.split("-").reverse().join("/") : "sem data *" : "–"), td(nf(c.pede) + " kcal/dia"), td(nf(c.energia * 100) + "%")); }))) : null,
      S("Referências", el("p", { cls: "rtR" }, [["Energia", +D.kcalFixa > 0 ? "kcal definida pelo formulador" : D.taxa && D.taxa + (D.ajuste ? `, com ajuste de ${D.ajuste > 0 ? "+" : ""}${D.ajuste}%` : "")], ["Fórmula da energia dos alimentos", mods], ["Nutrientes", D.recom || "sem recomendação escolhida"], ["Alimentos", "Banco de alimentos da instituição"], ["Responsável", por]].filter(x => x[1]).map(([t, v], k) => [k ? " · " : "", el("b", {}, t + ": "), v]))),
      el("p", { cls: "frod" }, "Valores médios por dia, do que é pesado na cozinha. % dados: parte da matéria seca da dieta com o nutriente informado no Banco." + (cs.some(c => { const x = de(c.t); return x?.kg && !x.em; }) ? " * Sem a data da pesagem, o peso pode não ser o atual." : "")));
  }
  function tela() {
    if (!calcula()) return toast("Termine a dieta antes de imprimir o resumo.");
    let cols = guarda.ler("resumoNuts", null)?.filter(c => NUTS.some(n => n.col === c)) || D.nuts.slice(); const corpo = el("div", { cls: "corpo" }), poe = l => { cols = l; guarda.por("resumoNuts", l); mostra(); };
    const mostra = () => corpo.replaceChildren(
      el("button", { cls: "btn pri", "data-f": "resumoImprime", disabled: !cols.length, onclick: () => Ficha.imprime([folha(cols)]) }, "Imprimir ou salvar em PDF"),
      el("h3", {}, `Nutrientes no resumo: ${cols.length}`),
      el("div", { cls: "chips" }, el("button", { onclick: () => poe(D.nuts.slice()) }, "Os da formulação"), D.recom ? el("button", { onclick: () => poe(NUTS.filter(n => refNut(n) > 0).map(n => n.col)) }, "Os que têm recomendação") : "", el("button", { onclick: () => poe(NUTS.map(n => n.col)) }, "Todos")),
      ...GRUPOS.flatMap(g => [el("h3", {}, g), ...NUTS.filter(n => n.grupo === g).map(n => el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: cols.includes(n.col), onchange: e => { const y = $("#dlg").scrollTop; poe(e.target.checked ? [...cols, n.col] : cols.filter(c => c !== n.col)); $("#dlg").scrollTop = y; } }), n.nome))]));
    mostra(); janela("Resumo técnico", null, corpo);
  }
  return { tela, folha, dados };
})();
