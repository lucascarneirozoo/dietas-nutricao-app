"use strict";
// Resumo técnico da dieta, para imprimir ou salvar em PDF (Lucas, 28/12/2026). Segue a aba "Relatório de dieta" da planilha dele: identificação, perfil alimentar, perfil nutricional, energia, consumo, distribuição e o nome do responsável no fim.
// Mostra a dieta aberta, com os valores reais, os do que é pesado (real.js), por dia de 1 animal. É o único impresso com o nome científico.
// Os nutrientes do resumo são escolhidos à parte dos da formulação, e a escolha fica neste computador.
const Resumo = (() => {
  const GRUPOS = ["Básicos", "Minerais", "Vitaminas", "Aminoácidos", "Gorduras", "Fibras e açúcares"];
  const n1 = v => nf(v, 1), pct = v => nf(v, casas(v)) + "%", gramas = v => nf(v, v < 10 ? 1 : 0);
  // Quanto da dieta, em matéria seca, tem este nutriente informado no Banco. Na relação, vale o menor dos dois. O zero do Banco só conta quando é verdadeiro (temDado, app.js).
  function dados(real, col) {
    if (col === "Relação Ca/P") return Math.min(dados(real, "Ca (%MN)"), dados(real, "P (%MN)")); if (col === "EM/PB") return dados(real, "PB (%MN)");
    return real.ms ? real.todos.reduce((s, x) => s + (temDado(x.a, col) ? x.msG : 0), 0) / real.ms * 100 : 0;
  }
  const tab = (cls, cab, linhas) => el("table", { cls }, el("thead", {}, el("tr", {}, cab.map(t => el("th", {}, t)))), el("tbody", {}, linhas));
  const td = (...f) => el("td", {}, ...f), dado = (r, v) => v ? el("div", {}, el("small", {}, r), el("b", {}, v)) : null;
  // 100% fica no meio da barra, para ver de longe o que falta e o que passa.
  const barra = (p, cor) => el("span", { cls: "rtB" }, el("i", { cls: cor, style: `width:${Math.min(100, p * 50)}%` }));
  function alimentar(real) {
    const l = CATS.flatMap(c => real.todos.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id && x.ofertaG > 0));
    return tab("rtA", ["Item", "g/dia", "% MN", "% MS", "Refeições", "Dias na semana", "Apresentação"], [...l.map(x => { const g = Manejo.grade(x.item), ks = g.map((d, k) => d.length ? k : -1).filter(k => k >= 0);
      return el("tr", {}, td(Manejo.nomeInteiro(x.item)), td(gramas(x.ofertaG)), td(n1(x.ofertaG / real.porAnimal * 100)), td(real.ms ? n1(x.msG / real.ms * 100) : "–"), td(ks.map(k => Manejo.rot(k)).join(", ")), td(String(new Set(g.flat()).size)), td(Manejo.forma(x.item) || "–")); }),
      el("tr", { cls: "tot" }, td("Total"), td(gramas(real.porAnimal)), td("100"), td("100"), td(), td(), td())]);
  }
  function nutricional(r, real, cols) {
    const l = NUTS.filter(n => cols.includes(n.col)), un = n => /Ca\/P|EM\/PB/.test(n.col) ? "" : n.un.trim();
    return tab("rtN", ["Nutriente", "Ofertado", "Recomendado", "% dados", "Atendimento"], l.map(n => { const v = real.nutriente(n.col), ref = refNut(n), t = x => nf(x, casas(x)), cor = poucoDado(r, n) ? "pouco" : estaBaixo(r, n) ? "baixo" : "";
      return el("tr", {}, td(n.nome, un(n) ? el("small", {}, ` (${un(n)})`) : null), td(el("b", {}, t(v))), td(ref ? t(ref) : "–"), td(nf(dados(real, n.col)) + "%"), td(ref ? [barra(v / ref, cor), el("span", { cls: "rtP " + cor }, nf(v / ref * 100) + "%")] : "–")); }));
  }
  // De que categoria vem cada parte da dieta.
  function distribuicao(real) {
    const pb = real.nutriente("PB (%MN)"), soma = (c, f) => real.todos.reduce((s, x) => s + (ALIM[x.item.alimento]["Grupo alimentar"] === c.id ? f(x) : 0), 0);
    const L = [["Matéria natural", x => x.ofertaG / real.porAnimal], ["Matéria seca", x => real.ms ? x.msG / real.ms : 0], ["Energia", x => real.kcal ? x.comidoG * x.em / real.kcal : 0], ["Proteína bruta", x => pb ? real.parte(x, "PB (%MN)") / pb : 0]], cs = CATS.filter(c => soma(c, x => x.ofertaG) > 0);
    return el("div", { cls: "rtD" }, L.map(([t, f]) => el("div", {}, el("small", {}, t), el("span", {}, cs.map(c => { const p = soma(c, f) * 100; return p > 0 ? el("i", { style: `width:${p}%;background:${c.cor}` }, p >= 6 ? nf(p) + "%" : "") : null; })))), el("p", {}, cs.map(c => el("span", {}, el("i", { style: `background:${c.cor}` }), c.nome))));
  }
  function folha(cols) {
    const r = calcula(); if (!r) return null; const { real } = Real.de(r), an = D.recintos ? Recintos.total(D.recintos) : +D.animais || 1, kg = +D.peso, e = real.energia, guardada = olhaSalva(D.id), S = (t, ...f) => el("section", {}, el("h2", {}, t), ...f);
    const nome = D.padrao ? D.nome : Nomes.animal(D), comum = Nomes.comum(D), cient = Nomes.cientifico(D), por = guardada?.historico?.findLast(x => !x.direto && x.por)?.por || Nuvem.quem();
    const onde = D.recintos ? [...new Set(D.recintos.map(x => x.r).filter(Boolean))] : [D.recinto], cs = D.individual && real.casos || [], de = t => D.recintos.find(x => Recintos.rotulo(x) === t);
    const come = (t, g) => el("div", {}, el("small", {}, t), el("b", {}, Manejo.media(g) + "/dia"), " ", el("i", {}, nf(g / (kg * 10), 2) + "% do peso"));
    const energiaS = S("Energia e consumo, por animal", el("div", { cls: "rtE" }, el("h3", {}, "Energia"), dado("Necessidade", nf(real.kcal / e) + " kcal/dia"), dado("Ofertado", nf(real.kcal) + " kcal/dia"), el("div", {}, el("small", {}, "Energia atendida"), el("b", { cls: energiaFora(e) === "falta" ? "baixo" : "" }, nf(e * 100) + "%")),
      el("h3", {}, "Consumo"), come("Matéria natural", real.porAnimal), come("Matéria seca", real.ms))), fim = [energiaS, S("Distribuição na dieta", distribuicao(real))], muitos = cols.length > 14; // com muitos nutrientes, o resto passa para a coluna da esquerda
    return el("section", { cls: "folha resumoT" },
      el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("b", {}, "Resumo técnico da dieta")), el("small", {}, "Emitido em " + Ficha.data(new Date().toISOString()))),
      el("div", { cls: "rtT" }, el("h1", {}, nome || comum), nome && comum && limpa(nome) !== limpa(comum) ? el("b", {}, comum) : null, cient ? el("em", {}, cient) : null),
      el("div", { cls: "rtI" }, D.padrao ? null : dado(onde.length > 1 ? "Recintos" : "Recinto", Ficha.lugares(onde).join(" ")), D.padrao ? null : dado("Animais", String(an)), dado("Peso de cálculo", nf(kg, 3) + " kg"), dado("Refeições por dia", String(D.refeicoes.filter(o => !o.tipo).length))),
      el("div", { cls: "rtC" },
        el("div", {}, S("Perfil alimentar, por animal", alimentar(real)),
          S("Manejo alimentar", tab("rtH", ["Refeição", "Preparo", "Oferta"], D.refeicoes.map((o, k) => el("tr", {}, td(Manejo.rot(k)), td(o.prep || "–"), td(o.oferta || "–"))))), muitos ? fim : null),
        el("div", {}, S("Perfil nutricional, na matéria seca", nutricional(r, real, cols)), muitos ? null : fim)),
      cs.length ? S("Cada animal", tab("rtH", ["Animal", "Recinto", "Peso", "Data da pesagem", "Necessidade", "Energia atendida"], cs.map(c => { const x = de(c.t) || {}; return el("tr", {}, td(c.t), td(x.r || "–"), td(x.kg ? nf(x.kg, 3) + " kg" : "sem peso, usa o de cálculo"), td(x.kg ? x.em ? x.em.split("-").reverse().join("/") : "sem data *" : "–"), td(nf(c.pede) + " kcal/dia"), td(nf(c.energia * 100) + "%")); }))) : null,
      por ? el("p", { cls: "rtR" }, el("b", {}, "Responsável: "), por) : null,
      el("p", { cls: "frod" }, "Valores médios por dia, do que é pesado na cozinha. % dados: parte da matéria seca da dieta com o nutriente informado no Banco." + (cols.some(c => poucoDado(r, NUTS.find(n => n.col === c))) ? ` Em cinza: abaixo do recomendado, mas com menos de ${POUCO}% dos dados; o teor real pode ser maior.` : "") + (cs.some(c => { const x = de(c.t); return x?.kg && !x.em; }) ? " * Sem a data da pesagem, o peso pode não ser o atual." : "")));
  }
  // As escolhas prontas de nutrientes. Fica guardada a escolha, e não a lista, porque em outra dieta ela dá outros nutrientes.
  function escolhas() {
    const real = Real.de(calcula()).real, de = f => NUTS.filter(f).map(n => n.col);
    return [["formulacao", "Os da formulação", D.nuts.slice()], D.recom && ["recom", "Os que têm recomendação", de(n => refNut(n) > 0)], ["dados", `Com ${POUCO}% ou mais dos dados`, de(n => Math.round(dados(real, n.col)) >= POUCO)], ["todos", "Todos", de(() => true)]].filter(Boolean);
  }
  const iguais = (a, b) => a.length === b.length && a.every(c => b.includes(c));
  function tela() {
    if (!calcula()) return toast("Termine a dieta antes de imprimir o resumo.");
    const ops = escolhas(), lista = guarda.ler("resumoNuts", null)?.filter(c => NUTS.some(n => n.col === c)), guardado = guarda.ler("resumoModo", null);
    // modo: a escolha pronta em uso, ou "" quando os nutrientes foram marcados à mão.
    let modo = guardado ?? (lista ? ops.find(o => iguais(o[2], lista))?.[0] || "" : "formulacao"); if (modo && !ops.some(o => o[0] === modo)) modo = "formulacao";
    let cols = modo ? ops.find(o => o[0] === modo)[2] : lista || D.nuts.slice();
    const corpo = el("div", { cls: "corpo" }), poe = (l, m = "") => { cols = l; modo = m; guarda.por("resumoNuts", l); guarda.por("resumoModo", m); mostra(); };
    const mostra = () => corpo.replaceChildren(
      el("button", { cls: "btn pri", "data-f": "resumoImprime", disabled: !cols.length, onclick: () => Ficha.imprime([folha(cols)]) }, "Imprimir ou salvar em PDF"),
      el("h3", {}, `Nutrientes no resumo: ${cols.length}`),
      el("div", { cls: "chips" }, ops.map(([m, t, l]) => el("button", { type: "button", "data-f": "resumo-" + m, "aria-pressed": String(modo === m), onclick: () => { poe(l, m); corpo.querySelector(`[data-f="resumo-${m}"]`).focus(); } }, t))),
      ...GRUPOS.flatMap(g => [el("h3", {}, g), ...NUTS.filter(n => n.grupo === g).map(n => el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: cols.includes(n.col), onchange: e => { const y = $("#dlg").scrollTop; poe(e.target.checked ? [...cols, n.col] : cols.filter(c => c !== n.col)); $("#dlg").scrollTop = y; } }), n.nome))]));
    mostra(); janela("Resumo técnico", null, corpo);
  }
  return { tela, folha, dados };
})();
