"use strict";
// Comparar duas dietas lado a lado (Lucas, 29 e 30/12/2026): a tela dividida ao meio, com a Formulação inteira de cada lado, para ajustar uma dieta até equiparar à outra.
// Cada metade é a própria index.html em um quadro (lado.js): o que a Formulação faz, a metade faz, sem repetir código. "Ver diferenças" põe as duas em um quadro só, como estão na tela, com ou sem salvar.
// Serve para comparar duas formulações (alimentos, energia, nutrientes) e para entender a bancada e o motorista (ponto, horários, o que já foi liberado).
const Comparar = (() => {
  const lados = [null, null]; let soDif = false, vendo = false, aberta = false, voltar = false, ultima = "", pecas = null;
  const nomeDe = d => d.nome || "Dieta sem nome";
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

  // As duas como estão na tela agora.
  function quadro() {
    const ds = lados.map(l => l?.dieta()), prontas = ds.map(d => d?.itens.length ? dados(d) : null);
    if (!prontas[0] || !prontas[1]) return el("p", { cls: "muted cmpVazio" }, "Escolha a dieta de cada lado.");
    let difs = 0;
    const secoes = Object.keys(prontas[0]).map(t => {
      const l = pares(prontas[0][t], prontas[1][t]).map(p => ({ ...p, dif: !igual(p.lados[0], p.lados[1]) })); difs += l.filter(p => p.dif).length;
      const v = soDif ? l.filter(p => p.dif) : l;
      return v.length ? [el("h3", {}, t), v.map(p => el("div", { cls: "cmpL" + (p.dif ? " dif" : "") }, celula(p.lados[0], 1), el("div", { cls: "cmpR" }, p.cor ? el("i", { style: "background:" + p.cor }) : null, p.rot), celula(p.lados[1], 2)))] : null;
    });
    return el("div", {}, el("div", { cls: "cmpConta" }, el("span", { cls: "muted" }, difs ? `${difs === 1 ? "1 linha diferente" : difs + " linhas diferentes"}, em amarelo.` : "As duas são iguais em tudo o que aparece aqui."),
      el("label", { cls: "chk" }, el("input", { type: "checkbox", "data-f": "cmpDif", checked: soDif, onchange: e => { soDif = e.target.checked; pecas.quadro.replaceChildren(quadro()); } }), "Só o que é diferente")), secoes);
  }

  // O alto: o nome de cada dieta, se falta salvar, e os botões dela.
  function topo() {
    if (!aberta) return;
    lados.forEach((l, n) => {
      const d = l?.dieta(), p = pecas.nomes[n], falta = !!l?.sujo();
      p.nome.textContent = !d ? "Abrindo…" : d.nome || d.itens.length ? nomeDe(d) : "Nenhuma dieta escolhida"; p.nome.title = p.nome.textContent;
      p.estado.textContent = !d ? "" : falta ? "Não salva" : ""; p.salvar.disabled = !falta; p.trocar.disabled = !d;
    });
    [[pecas.editar, !vendo], [pecas.ver, vendo]].forEach(([b, sim]) => b.setAttribute("aria-pressed", String(sim))); pecas.ver.disabled = !lados.every(l => l?.dieta().itens.length);
  }
  function mostra(q) {
    vendo = q; pecas.quadro.classList.toggle("hidden", !q); pecas.meios.inert = q;
    if (q) { pecas.quadro.replaceChildren(quadro()); pecas.quadro.scrollTop = 0; }
    topo();
  }
  function nuvem() { if (!aberta) return; const e = Nuvem.estado(); pecas.nuvem.textContent = !Nuvem.conectado() ? "" : !navigator.onLine ? "Sem internet" : e.t; pecas.nuvem.classList.toggle("erro", !!e.erro && navigator.onLine); }

  // Pelo botão: a dieta que está aberta, com o que ainda não foi salvo, já vem do lado esquerdo. Do direito, a última comparada.
  function comeca() {
    if (aberta) return;
    aberta = true; vendo = false; voltar = doInicio; doInicio = false; lados.fill(null);
    const bt = (n, rot, f, cls, faz) => el("button", { cls: "btn " + cls, type: "button", "data-f": f + n, disabled: true, onclick: () => { if (vendo) mostra(false); faz(lados[n]); } }, rot);
    const nomes = [0, 1].map(n => ({ nome: el("b"), estado: el("small", { cls: "sujo" }), trocar: bt(n, "Trocar de dieta", "cmpTroca", "", l => l.lista()), salvar: bt(n, comIcone("salvar", "Salvar"), "cmpSalva", "pri", l => l.salvar()) }));
    const aba = (rot, f, q) => el("button", { type: "button", "data-f": f, onclick: () => mostra(q) }, rot);
    pecas = { nomes, editar: aba("Editar", "cmpEditar", false), ver: aba("Ver diferenças", "cmpVer", true), nuvem: el("span", { cls: "muted", role: "status" }), quadro: el("div", { cls: "cmpQuadro hidden" }),
      meios: el("div", { cls: "cmpMeios" }, [0, 1].map(n => el("iframe", { src: "index.html?lado=" + n, title: n ? "Dieta do lado direito" : "Dieta do lado esquerdo" }))) };
    const tela = el("section", { id: "cmp", "aria-label": "Comparar dietas" }, el("div", { cls: "cmpCab" }, el("h2", {}, "Comparar dietas"), el("div", { cls: "cmpAbas" }, pecas.editar, pecas.ver), pecas.nuvem, botaoFechar(fecha)),
      el("div", { cls: "cmpNomes" }, nomes.map(p => el("div", {}, el("div", { cls: "cmpN" }, p.nome, p.estado), p.trocar, p.salvar))), el("div", { cls: "cmpTela" }, pecas.meios, pecas.quadro));
    fundo(true); document.body.append(tela); topo(); nuvem();
  }
  // Enquanto a comparação está aberta, a página de trás fica parada.
  function fundo(para) { document.body.classList.toggle("comparando", para); [$("header"), $("#tela")].forEach(x => { x.inert = para; }); (para ? addEventListener : removeEventListener)("beforeunload", saindo); (para ? addEventListener : removeEventListener)("storage", guardou); }
  const saindo = e => { if (lados.some(l => l?.sujo())) e.preventDefault(); };
  // Uma das metades salvou a dieta que está aberta atrás, ou cadastrou um alimento.
  function guardou(e) {
    if (e.key === "dietas.alimentos") return Alimentos.refaz();
    if (e.key !== "dietas.lista") return;
    const s = olhaSalva(D.id); if (s && !D.padrao && (!sujo || lados.some(l => l?.dieta().id === D.id && !l.sujo()))) abre(s); mostraNuvem();
  }
  function fecha() {
    const perde = lados.filter(l => l?.sujo() && l.dieta().id !== D.id);
    if (perde.length && !confirm(`${perde.map(l => nomeDe(l.dieta())).join(" e ")}: as mudanças não foram salvas. Fechar mesmo assim?`)) return;
    lados.forEach(l => { if (l && l.dieta().id !== D.id) ultima = l.dieta().id; });
    const l = lados.find(l => l?.dieta().id === D.id); // a dieta de trás segue como ficou na comparação, com ou sem salvar
    if (l) { Solver.zera(); D = JSON.parse(JSON.stringify(l.dieta())); sujo = l.sujo(); guarda.por("rascunho", D); }
    aberta = false; fundo(false); $("#cmp").remove(); lados.fill(null); pecas = null; desenha(); if (voltar) voltaInicio();
  }

  // O que cada metade usa desta página (lado.js).
  window.CompararPai = {
    nuvem: Nuvem, banco: () => DB,
    inicio(n) {
      if (!n) return D.itens.length || D.nome ? { d: JSON.parse(JSON.stringify(D)), sujo } : { d: null, sujo: false };
      const s = ultima !== D.id && olhaSalva(ultima); return { d: s ? structuredClone(s) : null, sujo: false };
    },
    entra(n, l) { lados[n] = l; topo(); },
    // O rascunho da dieta de trás continua guardado enquanto ela é mexida aqui, como na página normal.
    desenhou(n) { const d = lados[n]?.dieta(); if (d?.id === D.id) guarda.por("rascunho", d); topo(); },
    // A metade n vai trocar a dieta "de" pela "para". Se a que sai é a de trás, a pessoa já aceitou perder o que não salvou.
    troca(n, de, para) {
      if (de !== para && lados[1 - n]?.dieta().id === para) return false;
      const s = de !== para && de === D.id && sujo && olhaSalva(de); if (s) abre(s); return true;
    }
  };
  return { abre: comeca, dados, nuvem, banco: b => { if (aberta) lados.forEach(l => l?.banco(b)); } };
})();
