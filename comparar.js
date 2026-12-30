"use strict";
// Comparar duas dietas lado a lado (Lucas, 29/12/2026): a tela dividida ao meio, com as mesmas informações de cada uma espelhadas e o nome delas no centro.
// Serve para comparar duas formulações (alimentos, energia, nutrientes) e para entender a bancada e o motorista (ponto, horários, o que já foi liberado).
// Só consulta: não muda nenhuma dieta. Cada lado é calculado como na Formulação (comDieta).
const Comparar = (() => {
  const TELA = "*tela", escolhidas = ["", ""]; let soDif = false;
  const rascunho = () => sujo && D.itens.length && !D.padrao;
  const origem = id => id === TELA ? rascunho() ? D : null : id ? olhaSalva(id) : null;
  const nomeDe = (id, d) => (d.nome || "Sem nome") + (id === TELA ? " (na tela, não salva)" : d.fora ? " (fora de uso)" : "");
  const junta = l => l.filter(Boolean).join(" · ");

  // Em que entregas a dieta aparece para o motorista. Vale a ficha liberada, que é a que a bancada tem (a mesma regra de entregas.js).
  function motorista(s) {
    if (s.fora) return ["Não aparece", "Fora de uso"];
    if (!s.ficha) return ["Não aparece", "Ainda não liberada para a bancada"];
    const f = s.ficha, pontos = (f.recintos ? Ficha.porSetor(f).map(p => p.s) : [f.setor || ""]).map(x => x.trim() || Entregas.SEM), leva = pontos.filter(p => !Entregas.buscam(p, Ajustes.busca()));
    if (!leva.length) return ["Não aparece", `${pontos.join(", ")}: a equipe busca na cozinha`];
    const turnos = [0, 1].map(t => [0, 1, 2, 3, 4, 5, 6].filter(dia => f.refeicoes.some(o => Entregas.turno(o) === t && o.itens.some(i => i.dias.includes(dia)))));
    const l = turnos.map((dias, t) => dias.length ? { t: Entregas.TURNOS[t], d: Manejo.rotDias(dias) } : null).filter(Boolean), mesmos = l.every(x => x.d === l[0]?.d);
    return l.length ? [mesmos ? `${l.map(x => x.t).join(" e ")}, ${l[0].d}` : l.map(x => `${x.t}, ${x.d}`).join("; "), "Entrega em " + [...new Set(leva)].join(", ")] : ["Não aparece", "Nada sai da cozinha para este ponto"];
  }

  // Tudo o que aparece de uma dieta: { seção: [{ k, o (ordem), rot, cor, v: principal, s: detalhe, ruim }] }.
  function dados(s) {
    const d = arruma(s);
    return comDieta(d, () => {
      const r = calcula(), R = r && Real.de(r).real, an = +D.animais || 1, kg = +D.peso;
      const sec = () => { const l = []; l.poe = (rot, v, sub, x) => l.push({ k: rot, o: l.length, rot, v: v || "–", s: sub || "", ...x }); return l; };
      const animal = sec(), mane = sec(), energ = sec(), alim = [], nut = [];
      animal.poe("Espécie", Nomes.comum(D), Nomes.cientifico(D));
      animal.poe("Animais", D.recintos ? Recintos.resumo(D.recintos) : Recintos.nAnimais(an));
      animal.poe("Peso de referência", kg > 0 ? nf(kg, 3) + " kg" : "");
      animal.poe("Recinto", D.recintos ? D.recintos.map(Recintos.rotulo).join(", ") : D.recinto);
      animal.poe("Ponto de distribuição", Recintos.setores(D).join(", "));
      animal.poe("Bancada", D.bancada);
      animal.poe("Bloco de preparo", D.bloco);
      animal.poe("Veterinária", D.vet ? "Sim, prioridade no preparo" : "Não");
      animal.poe("Observações", D.obs);
      const mudou = s.ficha && !s.fora && Liberacao.mudou(s);
      mane.poe("Situação", s.fora ? "Fora de uso" : s.ficha ? "Liberada em " + Ficha.data(s.ficha.liberada) : "Não liberada", mudou ? "Mudou depois de liberada: a bancada usa a versão anterior" : "");
      mane.poe("Lista do motorista", ...motorista(s));
      D.refeicoes.forEach((o, k) => {
        const cozinha = [...D.itens.filter(i => i.inc > 0), ...Manejo.fixos(k)].filter(i => Manejo.vezes(i)[k]), v = Manejo.vasilhas()[k];
        mane.push({ k: "ref" + k, o: 10 + k, rot: Manejo.rot(k) + " refeição", v: junta([o.prep && "Preparo " + o.prep, o.oferta && "Oferta " + o.oferta]) || "Sem horário", s: junta([!D.recintos && (v > 1 ? v + " vasilhas" : "1 vasilha"), cozinha.length && cozinha.every(i => i.tratador) && "Só pelo tratador", cozinha.some(i => Manejo.naVespera(i, k)) && "Tem item preparado na véspera"]) });
      });
      if (energia() > 0) energ.poe("Necessidade", nf(energia()) + " kcal por dia", +D.kcalFixa > 0 ? "definida pelo formulador" : junta([D.taxa, D.ajuste ? `ajuste de ${D.ajuste > 0 ? "+" : ""}${D.ajuste}%` : ""]));
      else energ.poe("Necessidade", "");
      energ.poe("Energia atendida", R ? nf(R.energia * 100) + "%" : "", R ? nf(R.kcal) + " kcal" : "");
      energ.poe("Alimento por dia", R ? Manejo.media(R.porAnimal) : "", R && kg > 0 ? `${nf(R.porAnimal / (kg * 10), 2)}% do peso` : "");
      energ.poe("Matéria seca", R ? Manejo.media(R.ms) : "", R && kg > 0 ? `${nf(R.ms / (kg * 10), 2)}% do peso` : "");
      energ.poe("Fórmula da energia", MODELOS.find(m => m[0] === D.modelo)?.[1]);
      energ.poe("Recomendação", D.recom);

      // Um alimento por linha, somando o que ele leva em todas as refeições, com ou sem quantidade fixa.
      const itens = [...D.itens.filter(i => i.inc > 0), ...Manejo.fixos().filter(i => i.direto.g > 0)];
      [...new Set(itens.map(i => i.alimento))].forEach(nome => {
        const l = itens.filter(i => i.alimento === nome), a = ALIM[nome], cat = a ? CATS.findIndex(c => c.id === a["Grupo alimentar"]) : CATS.length;
        const g = R && a ? R.todos.filter(x => l.includes(x.item) || x.item.direto && x.item.alimento === nome).reduce((t, x) => t + x.ofertaG, 0) : null, inc = l.reduce((t, i) => t + (+i.inc || 0), 0);
        const refs = D.refeicoes.map((_, k) => l.some(i => Manejo.vezes(i)[k]) ? Manejo.rot(k) : "").filter(Boolean), dias = [...new Set(l.flatMap(Manejo.dias))].sort();
        alim.push({ k: nome, o: cat, rot: a ? Manejo.nomeItem(l[0]) : nome, cor: CATS[cat]?.cor, v: !a ? "Fora do Banco" : g == null ? pctTela(inc) : Manejo.media(g),
          s: junta([g != null && inc > 0 && pctTela(inc), l.some(i => i.direto) && "quantidade fixa", a && Manejo.forma(l[0]), D.refeicoes.length > 1 && refs.length && refs.join(" e ") + " refeição", dias.length && dias.length < 7 && Manejo.rotDias(dias), l.some(i => i.tratador) && "pelo tratador"]) });
      });
      if (R) NUTS.forEach((n, k) => {
        if (!D.nuts.includes(n.col)) return; const v = R.nutriente(n.col), ref = refNut(n), t = x => nf(x, casas(x)) + n.un;
        nut.push({ k: n.col, o: k, rot: n.nome, v: t(v), s: ref > 0 ? `${nf(v / ref * 100)}% do recomendado (${t(ref)})` : "sem recomendação", ruim: estaBaixo(r, n) });
      });
      return { "Animal": animal, "Bancada e entrega": mane, "Energia, por animal": energ, "Alimentos, por animal no dia (média)": alim, "Nutrientes, na matéria seca": nut };
    });
  }

  // As linhas das duas, pareadas pela chave.
  function pares(a, b) {
    const m = new Map(); [a, b].forEach((l, n) => (l || []).forEach(x => { if (!m.has(x.k)) m.set(x.k, { o: x.o, rot: x.rot, cor: x.cor, lados: [] }); m.get(x.k).lados[n] = x; }));
    return [...m.values()].sort((x, y) => x.o - y.o || x.rot.localeCompare(y.rot, "pt"));
  }
  const celula = (x, n) => el("div", { cls: "cmpV cmp" + n + (x?.ruim ? " ruim" : "") }, x ? [el("b", {}, x.v), x.s ? el("small", {}, x.s) : null] : el("span", { cls: "muted" }, "não tem"));
  const igual = (x, y) => !!x && !!y && x.v === y.v && x.s === y.s;

  function quadro() {
    const fontes = escolhidas.map(origem), lados = fontes.map(d => d && dados(d));
    if (!lados[0] || !lados[1]) return el("p", { cls: "muted cmpVazio" }, "Escolha a dieta de cada lado.");
    let difs = 0;
    const secoes = Object.keys(lados[0]).map(t => {
      const l = pares(lados[0][t], lados[1][t]).map(p => ({ ...p, dif: !igual(p.lados[0], p.lados[1]) })); difs += l.filter(p => p.dif).length;
      const v = soDif ? l.filter(p => p.dif) : l;
      return v.length ? [el("h3", {}, t), v.map(p => el("div", { cls: "cmpL" + (p.dif ? " dif" : "") }, celula(p.lados[0], 1), el("div", { cls: "cmpR" }, p.cor ? el("i", { style: "background:" + p.cor }) : null, p.rot), celula(p.lados[1], 2)))] : null;
    });
    return el("div", {}, el("p", { cls: "muted cmpConta" }, difs ? `${difs === 1 ? "1 linha diferente" : difs + " linhas diferentes"}, marcadas em amarelo.` : "As duas são iguais em tudo o que aparece aqui."), secoes);
  }

  // A lista para escolher um lado. Procura por nome, espécie, recinto ou ponto, como em Minhas dietas.
  function escolhe(n) {
    const corpo = el("div", { cls: "corpo" }), q = el("input", { type: "search", placeholder: "Procurar por nome, espécie ou recinto", "aria-label": "Procurar por nome, espécie ou recinto", autocomplete: "off", oninput: () => mostra() });
    const todas = olhaSalvas().slice().sort((a, b) => !!a.fora - !!b.fora || a.nome.localeCompare(b.nome, "pt"));
    const op = (id, d) => el("button", { cls: "op", onclick: () => { escolhidas[n] = id; tela(); } }, el("b", {}, nomeDe(id, d)), el("small", {}, junta(Recintos.linha(d))));
    const mostra = () => { const l = q.value.trim() ? achaDietas(todas, q.value) : todas; corpo.replaceChildren(!q.value.trim() && rascunho() ? op(TELA, D) : "", ...l.map(d => op(d.id, d)), l.length ? "" : el("p", { cls: "muted" }, "Nenhuma dieta encontrada.")); };
    mostra(); janela(n ? "Dieta do lado direito" : "Dieta do lado esquerdo", q, corpo, ["Comparar", tela]); if (matchMedia("(pointer:fine)").matches) q.focus();
  }

  function tela() {
    escolhidas.forEach((id, n) => { if (!origem(id)) escolhidas[n] = ""; });
    const botao = n => { const d = origem(escolhidas[n]); return el("button", { cls: "cmpEscolhe" + (d ? "" : " vazio"), type: "button", "data-f": "cmp" + n, onclick: () => escolhe(n) }, d ? [el("b", {}, nomeDe(escolhidas[n], d)), el("small", {}, "Trocar de dieta")] : el("b", {}, "Escolher dieta")); };
    const corpo = el("div", { cls: "corpo" }, quadro());
    const alto = el("div", {}, el("div", { cls: "cmpTopo" }, botao(0), el("label", { cls: "chk" }, el("input", { type: "checkbox", "data-f": "cmpDif", checked: soDif, onchange: e => { soDif = e.target.checked; corpo.replaceChildren(quadro()); } }), "Só o que é diferente"), botao(1)));
    const d = janela("Comparar dietas", alto, corpo);
    if (!d.classList.contains("compara")) { d.classList.add("compara"); const fecha = () => { if (d.open) return; d.removeEventListener("close", fecha); d.classList.remove("compara"); }; d.addEventListener("close", fecha); }
    d.scrollTop = 0;
  }
  // Pelo botão: a dieta que está aberta já vem do lado esquerdo.
  function abre() {
    const id = rascunho() ? TELA : olhaSalva(D.id) ? D.id : "";
    if (id && !escolhidas.includes(id)) escolhidas[0] = id;
    tela();
  }
  return { abre, dados };
})();
