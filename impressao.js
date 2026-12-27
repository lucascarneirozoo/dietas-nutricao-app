"use strict";
// Impressões das fichas de preparo, para o computador ligado à impressora. Usado pelas fichas de preparo (preparo.html) e pelo Painel da formulação, na aba Bancadas.
// Cada página diz de onde vêm as fichas (liga): { fichas(): as que estão nas bancadas, cada uma com id, bancadas(), bancada(): a já escolhida, aberta(): a ficha da tela, situacao(): se as fichas estão em dia, atualiza(), volta(): a tela que abriu esta, se houver }.
// Guardado no aparelho, em "impressas", o mesmo registro para as duas páginas: { "id|bancada": { l: versão (a liberação ou a última mudança nos recintos), t: nome, r: onde, s: 1 se é de vários recintos } }, as fichas que saíram deste computador e devem estar na pasta de cada bancada. As folhas dos blocos e das rações ficam no mesmo registro, com o id "folha:nome", l: um resumo do conteúdo e d: quando saíram.
const Impressao = (() => {
  let quais = null, amanha = false; // quais: a bancada escolhida; nada: todas
  let fonte = null;
  function liga(f) { fonte = f; const d = $("#dlg"); d.addEventListener("close", () => { if (!d.open) d.classList.remove("impr"); }); }
  // Terminou: volta para a tela que abriu esta ou só fecha.
  const encerra = () => { const d = $("#dlg"); d.classList.remove("impr"); if (fonte.volta) fonte.volta(); else d.close(); };
  const papeis = () => guarda.ler("impressas", {}), chave = f => f.id + "|" + f.bancada;
  const escolhidas = () => quais ? [quais] : fonte.bancadas();
  const daBancada = b => Ficha.ordena(fonte.fichas().filter(f => f.bancada === b && f.refeicoes.length));
  const oDia = () => { const d = new Date(); if (amanha) d.setDate(d.getDate() + 1); return d; };
  const porExtenso = d => d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const quadrinho = t => el("span", { cls: "qd" }, el("i", {}), t);

  /* ---------- as folhas que ficam na pasta: uma para cada bloco, antes das fichas dele, e as das rações, no fim ----------
     [{ id, bancada, l: muda quando o conteúdo muda, t: nome, folha(): o papel, antes: as fichas que vêm depois dela }] */
  const resumo = x => { let h = 5381; for (const c of JSON.stringify(x)) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
  function fixas(b) {
    const s = Blocos.semana(daBancada(b), fonte.fichas()), r = s.blocos.map(x => ({ id: "folha:" + x.nome, bancada: b, l: resumo([x.linhas, x.vesp, x.fichas.map(naLista)]), t: x.nome === Blocos.PORCIONAR ? "Folha " + x.nome : "Folha do bloco " + x.nome, folha: () => folhaBloco(b, x), fichas: x.fichas.map(f => f.id) }));
    if (s.gel.length || s.racoes.length) { const { gel, racoes } = s, t = gel.length ? "Geladeira e rações" : "Rações"; r.push({ id: "folha:" + Blocos.RACOES, bancada: b, l: resumo([gel, racoes.map(({ vas, ...x }) => x)]), t: "Folha " + t, folha: () => folhaRacoes(b, t, s), fichas: daBancada(b).filter(f => !f.vet && f.bloco === Blocos.RACOES && !s.noDia.has(f.id)).map(f => f.id) }); }
    return r;
  }
  // A pasta inteira, na ordem: cada folha antes das fichas dela; a das rações, depois de todos os blocos.
  function pasta(b, fx = fixas(b)) {
    const l = daBancada(b), dona = new Map(fx.flatMap(x => x.fichas.map(id => [id, x]))), ultima = fx.find(x => x.id === "folha:" + Blocos.RACOES), r = [], foi = new Set(), poe = x => { if (!foi.has(x)) { foi.add(x); r.push(x); } };
    const fim = f => dona.get(f.id) === ultima || f.vet && !Ficha.horaDoDia(f); // as que só têm ração e as da Veterinária que são só para adiantar
    l.filter(f => !ultima || !fim(f)).forEach(f => { if (dona.has(f.id)) poe(dona.get(f.id)); r.push(f); });
    if (ultima) { poe(ultima); r.push(...l.filter(fim)); }
    return r;
  }
  const versao = x => x.folha ? x.l : Ficha.versao(x);
  // O que trocar e o que retirar da pasta da bancada, desde a última impressão deste computador.
  function mudancas(b) {
    const p = papeis(), tudo = pasta(b), novas = tudo.filter(x => p[chave(x)]?.l !== versao(x)), sai = [];
    for (const k in p) {
      const [id, onde] = k.split("|"); if (onde !== b) continue;
      const f = tudo.find(x => x.id === id), agora = f || fonte.fichas().find(x => x.id === id);
      if (!f || versao(f) !== p[k].l) sai.push({ k, ...p[k], por: f ? "Mudou: trocar pela nova" : agora && agora.bancada !== b ? "Passou para a bancada " + agora.bancada : "Saiu de uso", troca: !!f });
    }
    return { tudo, novas, sai: sai.sort((x, y) => x.troca - y.troca || x.t.localeCompare(y.t, "pt", { numeric: true })), ja: Object.keys(p).some(k => k.split("|")[1] === b) };
  }

  /* ---------- folhas ---------- */
  const cabecalho = (t, b, c) => el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("small", {}, t), el("b", {}, "Bancada " + b), c ? el("strong", {}, c) : null), el("small", {}, "Impressa em " + new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })));
  const nomeia = f => { const { t } = Ficha.titulo(f); return [el("b", {}, t), f.vet ? el("em", { cls: "vt" }, "Veterinária") : null]; };
  // "1ª, 2ª (07:00), 3ª (14:30)": a hora aparece uma vez para as refeições seguidas da mesma hora.
  const comHora = l => l.map((o, k) => Ficha.curto(o) + (o.prep && o.prep !== l[k + 1]?.prep ? ` (${o.prep})` : "")).join(", ");
  // Refeição inteira pelo nome; em parte, com o V que marca os itens dela na ficha.
  const daVespera = l => { const n = t => l.filter(x => x.tudo === t).map(x => Ficha.curto(x.o)), i = n(true), p = n(false); return [i.length ? i.join(", ") + (i.length > 1 ? " inteiras" : " inteira") : "", i.length && p.length ? " · " : "", p.length ? [el("i", { cls: "fv" }, "V"), " " + p.join(", ")] : ""]; };
  // Comprida, a tabela das rações é partida por ponto de distribuição, para nenhuma parte ficar sem o nome dele.
  const partida = f => f.linhas.length > 20 ? [...new Set(f.linhas.map(x => x.p))].map(p => f.linhas.filter(x => x.p === p)) : [f.linhas];
  function folhaDoDia(b, data) {
    const d = nDia(data), todas = fonte.fichas(), dd = Blocos.doDia(todas.filter(f => f.bancada === b), d, todas), l = Ficha.ordena([...dd.lista, ...dd.resto], d), seg = Ficha.NOMEDIA[(d + 1) % 7], conf = f => diaTxt(new Date(Ficha.versao(f))) === diaTxt(data) ? "*" : "";
    if (!l.length && !dd.racoes.length && !dd.gel.length) return null;
    const semRl = v => v.flatMap(x => { const itens = x.itens.filter(i => !i.rl); return itens.length ? [{ ...x, itens, tudo: x.tudo && itens.length === x.itens.length }] : []; }); // a ração vai na folha dela
    const turnos = Ficha.expede(l, d), prontas = turnos.some(x => x.length);
    const linhas = l.map(f => ({ f, h: Ficha.horaDoDia(f, d), hoje: Ficha.trabalho(f, d).cols.filter(o => o.itens.some(i => !i.ant && i.dias.includes(d))), ontem: Ficha.trabalho(f, d).feito.filter(x => !x.tudo), am: semRl(Ficha.trabalho(f, (d + 1) % 7).feito) })).filter(x => x.h || x.am.length);
    const linha = x => el("tr", {}, el("td", { cls: "c" }, x.h ? quadrinho("") : null), el("td", { cls: "c" }, x.h && x.h !== "99" ? x.h : ""), el("td", {}, nomeia(x.f), Ficha.onde(x.f) ? el("small", {}, " " + Ficha.onde(x.f)) : null),
      el("td", {}, comHora(x.hoje)), el("td", {}, x.ontem.length ? el("span", { cls: "vsp" }, el("span", {}, daVespera(x.ontem), conf(x.f)), quadrinho("Não achei")) : null), el("td", { cls: "am" }, x.am.length ? [quadrinho(""), daVespera(x.am)] : null));
    // Com blocos, cada um tem o seu título na sequência, e a folha seguinte diz o que separar para ele.
    const tr = Blocos.tem(l) ? Blocos.trechos(l, d) : null, vai = new Map(linhas.map(x => [x.f, x])), seq = so => tr ? tr.flatMap(t => { const v = t.l.map(f => vai.get(f)).filter(Boolean); return v.length ? [el("tr", { cls: "bl" }, el("td", { colspan: 6 }, t.t)), ...v.map(linha)] : []; }) : linhas.filter(x => !x.h === so).map(linha);
    const so = tr ? [] : linhas.filter(x => !x.h), itens = tr?.map(t => t.bloco && Blocos.itens(t.l, d).length ? el("section", { cls: Blocos.altura(Blocos.itens(t.l, d)) > 20 ? "longo" : "" }, el("h3", {}, t.t, el("small", {}, `${conta(new Set(t.l.map(f => f.id)).size, "dieta", "dietas")}`)), Blocos.tabela(t.l, d)) : null).filter(Boolean);
    const folha = el("section", { cls: "folha dia" }, cabecalho("Folha do dia", b, porExtenso(data)),
      prontas ? el("div", { cls: "pront" }, el("h2", {}, "Prontas de ontem, separar para expedição"), el("div", { cls: "tn" }, turnos.map((g, k) => g.length ? el("div", { cls: k === 2 ? "semh" : "" }, el("h3", {}, Ficha.TURNOS[k]), g.map(x => el("p", {}, el("span", {}, nomeia(x.f), conf(x.f), el("small", {}, [Ficha.quais(x.l), Ficha.onde(x.f)].filter(Boolean).map(t => " " + t).join(" ·")), x.f.recintos?.length > 1 ? el("span", { cls: "falt" }, "Faltou em: ", x.f.recintos.map(r => quadrinho(r.r))) : null), quadrinho("Achei"), quadrinho("Não achei")))) : null))) : null,
      prontas || linhas.some(x => x.ontem.length) ? el("p", { cls: "nota" }, el("b", {}, "Não achou? "), "Prepare na hora, pela coluna de ", el("b", {}, Ficha.NOMEDIA[d]), " da ficha", l.some(f => f.recintos) ? ". Ficha sem os dias da semana: a quantidade é a mesma todos os dias." : ".", linhas.concat(turnos.flat()).some(x => conf(x.f)) ? " * Dieta ou recintos mudaram no próprio dia: confira antes de separar." : "") : null,
      linhas.length ? el("table", { cls: "seq" }, el("colgroup", {}, [13, 14, 88, 62, 56, 48].map(w => el("col", { style: `width:${w}mm` }))),
        el("thead", {}, el("tr", { cls: "rep" }, el("td", { colspan: 6 }, `Bancada ${b}, ${porExtenso(data)}`)), el("tr", {}, ["Feito", "Hora", "Dieta", "Preparar hoje", "Já pronto de ontem", `Adiantar para ${seg}`].map(t => el("th", {}, t)))),
        el("tbody", {}, seq(false), so.length ? el("tr", { cls: "sub" }, el("td", { colspan: 6 }, `Só para adiantar para ${seg}`)) : null, so.length ? seq(true) : null)) : null,
      linhas.some(x => x.am.length) ? el("p", { cls: "nota" }, "Para adiantar, use a coluna de ", el("b", {}, seg), " da ficha. ", el("i", { cls: "fv" }, "V"), " Só os itens com V na ficha.") : null);
    const rac = dd.racoes.length || dd.gel.length ? el("section", { cls: "folha dia" }, cabecalho(dd.gel.length ? `Geladeira e rações para ${seg}` : `Rações para ${seg}`, b, porExtenso(data)), el("div", { cls: "bls" }, dd.gel.map(f => el("section", {}, el("h3", {}, f.nome, el("small", {}, "geladeira")), Blocos.tabelaGeladeira(f))), dd.racoes.flatMap(f => {
      return partida(f).map((r, n) => el("section", { cls: r.length > 26 ? "longo" : "" }, el("h3", {}, f.nome, el("small", {}, n ? "continuação" : f.rs.map(x => Blocos.inteiro(x.total)).join(" + "))), Blocos.tabelaRacao(f, r)));
    })),
      el("p", { cls: "nota" }, dd.gel.length ? `Geladeira: ${dd.gel.length > 1 ? "uma caixa para cada tabela" : "tudo em uma caixa"}, para porcionar só no dia. ` : "", "As rações são o último bloco do dia, e as vasilhas ficam separadas por ponto de distribuição. As rações da Veterinária estão nas fichas dela.")) : null;
    return itens?.length || rac ? [folha, itens?.length && el("section", { cls: "folha dia" }, cabecalho("O que separar para cada bloco", b, porExtenso(data)), el("div", { cls: "bls" }, itens), el("p", { cls: "nota" }, "Total de todas as dietas do bloco, sem casca nem perda da limpeza. A Veterinária e as dietas sem bloco não entram. As rações vão em outra folha.")), rac] : folha;
  }
  // "Seriema (10:30)", na ordem do preparo, para conferir se as fichas do bloco estão atrás da folha dele.
  const naLista = f => { const h = Ficha.horaDoDia(f); return Ficha.titulo(f).t + (h && h !== "99" ? ` (${h})` : ""); };
  // O cabeçalho se repete no alto de cada página, para nenhuma ficar na pasta sem o nome da bancada e do bloco.
  const paginada = (cls, cab, ...f) => el("section", { cls }, el("table", { cls: "pag" }, el("thead", {}, el("tr", {}, el("td", {}, cab))), el("tbody", {}, el("tr", {}, el("td", {}, f)))));
  function folhaBloco(b, x) {
    const varia = x.linhas.some(Blocos.muda);
    return paginada("folha fsem", cabecalho("O que separar", b, x.nome),
      el("p", { cls: "ler" }, varia ? [el("b", {}, "Separe o que está em Todos os dias e na coluna de hoje. ")] : null, "É o total de todas as dietas do bloco.", x.vesp ? [" Já soma o que tem ", el("i", { cls: "fv" }, "V"), " na ficha e é preparado hoje para amanhã."] : ""),
      Blocos.tabelaSemana(x.linhas),
      el("p", { cls: "nota" }, el("b", {}, `${conta(x.fichas.length, "dieta", "dietas")}, nesta ordem: `), x.fichas.map(naLista).join(" · ") + "."),
      el("p", { cls: "nota" }, "Peso sem casca nem perda da limpeza.", daBancada(b).some(f => f.vet) ? " A Veterinária não entra." : "", " As rações estão na folha das rações, no fim da pasta. Vale até ser trocada por uma nova."));
  }
  function folhaRacoes(b, t, { gel, racoes }) {
    const so = racoes.some(f => f.linhas.some(x => x.ds.length < 7)), total = f => f.tot.length > 1 ? f.tot.map(([q, ds]) => `${q} (${Blocos.osDias(ds)})`).join(" · ") : f.tot[0][0] + (f.tot[0][1].length < 7 ? ` (${Blocos.osDias(f.tot[0][1])})` : "");
    return paginada("folha dia fsem", cabecalho("Para o dia seguinte", b, t),
      el("p", { cls: "ler" }, el("b", {}, "Pesar hoje o que será servido amanhã. "), "As vasilhas ficam separadas por ponto de distribuição.", so ? [" Onde houver ", el("em", { cls: "dds" }, "Pesar só"), ", o dia marcado é o dia de pesar. Sem isso, é todos os dias."] : null),
      el("div", { cls: "bls" }, gel.map(f => el("section", { cls: f.linhas.some(Blocos.muda) ? "toda" : "" }, el("h3", {}, f.nome, el("small", {}, "geladeira")), Blocos.tabelaSemana(f.linhas))), racoes.map(f => el("section", { cls: f.linhas.length > 9 ? "longo" : "" }, Blocos.tabelaRacao(f, f.linhas, [el("b", {}, f.nome), el("small", {}, total(f))])))),
      el("p", { cls: "nota" }, gel.length ? `Geladeira: ${gel.length > 1 ? "uma caixa para cada tabela" : "tudo em uma caixa"}, para porcionar só no dia. ` : "", daBancada(b).some(f => f.vet) ? "As rações da Veterinária estão nas fichas dela. " : "", "Vale até ser trocada por uma nova."));
  }
  const folhaRetirar = (b, sai) => el("section", { cls: "folha dia" }, cabecalho("Fichas a retirar da pasta", b),
    el("table", { cls: "seq" }, el("colgroup", {}, [18, 120, 80, 63].map(w => el("col", { style: `width:${w}mm` }))), el("thead", {}, el("tr", {}, ["Retirada", "Dieta", "Motivo", "Ficha antiga de"].map(t => el("th", {}, t)))),
      el("tbody", {}, sai.map(x => el("tr", {}, el("td", { cls: "c" }, quadrinho("")), el("td", {}, el("b", {}, x.t), x.r ? el("small", {}, " " + (x.s || /recinto/i.test(x.r) ? x.r : "Recinto " + x.r)) : null), el("td", {}, x.por), el("td", {}, Ficha.data(x.d || x.l)))))),
    el("p", { cls: "nota" }, "Jogue fora as fichas retiradas, para que só a nova fique na pasta."));

  /* ---------- imprimir e confirmar ---------- */
  // O navegador não conta se a folha saiu. Por isso a pergunta: só com o sim estas fichas passam a valer como as que estão na pasta.
  function imprimeFichas(folhas, fichas, apaga) {
    addEventListener("afterprint", () => confirma(fichas, apaga), { once: true }); Ficha.imprime(folhas.map(x => typeof x.folha === "function" ? x.folha() : x));
  }
  function confirma(fichas, apaga) {
    const d = $("#dlg"), fim = sim => () => { if (sim) { const p = papeis(); apaga.forEach(k => delete p[k]); fichas.forEach(f => p[chave(f)] = f.folha ? { l: f.l, t: f.t, r: "", d: new Date().toISOString() } : { l: Ficha.versao(f), t: Ficha.titulo(f).t, r: Ficha.onde(f), ...(f.recintos && { s: 1 }) }); guarda.por("impressas", p); } encerra(); };
    d.className = "impr"; d.replaceChildren(el("h2", {}, "As folhas saíram da impressora?"), el("p", {}, "Com o Sim, o app guarda que estas fichas estão na pasta e, da próxima vez, mostra só o que mudar."),
      el("div", { cls: "linha" }, el("button", { cls: "btn pri", onclick: fim(true) }, "Sim, saíram"), el("button", { cls: "btn", onclick: fim(false) }, "Não")));
    if (!d.open) d.showModal();
  }
  const uma = f => imprimeFichas([f], [f], []);
  // Troca a pasta inteira: tudo o que constava nela sai do registro.
  function tudo() { const bs = escolhidas(), l = bs.flatMap(b => pasta(b)); imprimeFichas(l, l, Object.keys(papeis()).filter(k => bs.includes(k.split("|")[1]))); }
  function mudou() { const m = escolhidas().map(b => ({ b, ...mudancas(b) })); imprimeFichas(m.flatMap(x => [x.sai.length ? folhaRetirar(x.b, x.sai) : null, ...x.novas]).filter(Boolean), m.flatMap(x => x.novas), m.flatMap(x => x.sai.map(s => s.k))); }

  /* ---------- tela ---------- */
  const conta = (n, um, varios) => n === 1 ? "1 " + um : n + " " + varios;
  const quantas = l => { const n = l.filter(x => x.folha).length; return conta(l.length - n, "ficha", "fichas") + (n ? ` e ${conta(n, "folha", "folhas")} de blocos e rações` : ""); };
  function tela() {
    const d = $("#dlg"), f = fonte.aberta?.(), m = escolhidas().map(mudancas), novas = m.flatMap(x => x.novas).length, sai = m.flatMap(x => x.sai), some = sai.filter(x => !x.troca).length, dia = escolhidas().map(b => () => folhaDoDia(b, oDia()));
    const escolha = (t, sim, vai) => el("button", { cls: "btn", "aria-pressed": String(sim), onclick: () => { vai(); tela(); } }, t);
    const opcao = (t, s, vai, pode = true) => el("button", { cls: "opc", disabled: !pode, onclick: () => { d.close(); vai(); } }, el("b", {}, t), el("small", {}, s));
    d.className = "impr"; d.replaceChildren(el("div", { cls: "topo" }, el("h2", {}, "Imprimir"), el("button", { cls: "btn", onclick: encerra }, fonte.volta ? "Voltar" : "Fechar")),
      el("div", { cls: "linha" }, escolha("Todas", !quais, () => { quais = null; }), fonte.bancadas().map(b => escolha(b, quais === b, () => { quais = b; }))),
      opcao("Só o que mudou", !m.some(x => x.ja) ? "Imprima a pasta inteira uma vez neste computador. Depois, aqui aparece só o que mudar." : novas + sai.length ? [novas && conta(novas, "folha nova", "folhas novas"), some && conta(some, "folha para só retirar", "folhas para só retirar") + " da pasta"].filter(Boolean).join(" e ") : "Nada mudou desde a última impressão", mudou, m.some(x => x.ja) && novas + sai.length > 0),
      opcao("A pasta inteira", quantas(m.flatMap(x => x.tudo)) + ", na ordem", tudo, escolhidas().some(b => daBancada(b).length)),
      f && (!quais || f.bancada === quais) ? opcao("Só a ficha aberta", Ficha.titulo(f).t, () => uma(f)) : "",
      el("div", { cls: "linha dois" }, opcao("Folha do dia de hoje", porExtenso(new Date()), () => { amanha = false; doDiaImprime(dia); }), opcao("Folha do dia de amanhã", porExtenso(new Date(new Date().setDate(new Date().getDate() + 1))), () => { amanha = true; doDiaImprime(dia); })),
      el("p", { cls: "lida" }, fonte.situacao()));
    if (!d.open) d.showModal();
  }
  function doDiaImprime(dia) { const l = dia.flatMap(x => x()).filter(Boolean); if (!l.length) return encerra(); if (fonte.volta) addEventListener("afterprint", encerra, { once: true }); Ficha.imprime(l); }
  // Busca as dietas antes, para não imprimir ficha velha. A tela se refaz quando elas chegam.
  function abre() { quais = fonte.bancada?.() || null; tela(); fonte.atualiza(); }
  const refaz = () => { const d = $("#dlg"); if (d.open && d.classList.contains("impr") && $(".opc")) tela(); };
  return { liga, abre, refaz, folhaDoDia, mudancas, pasta };
})();
