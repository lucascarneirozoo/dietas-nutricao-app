"use strict";
// Etiquetas das vasilhas, no Painel, aba Bancadas, para quem imprime (o Líder), no lugar das preenchidas a mão (Lucas, 27/12/2026).
// Em cada uma: a dieta, o recinto, a alimentação e a data do preparo, que é o dia escolhido na tela. Uma etiqueta por vasilha, só do que a cozinha prepara: o que o tratador oferece direto não está na ficha.
// As do dia são as vasilhas que ficam prontas nele, as mesmas que o Painel conta em "vasilhas preparadas", sem as das dietas que não levam etiqueta: as refeições servidas no dia, menos as que ficaram inteiras prontas na véspera, e as que ficam inteiras prontas para o dia seguinte. Assim a data do preparo é sempre a verdadeira. A vasilha que recebe a ração na véspera e o resto no dia tem uma etiqueta só, a do dia em que fica completa.
// A ordem é a da pasta de fichas impressas (Lucas, 30/12/2026): os blocos, as dietas e, em cada dieta, os grupos de animais, cada um com as suas refeições pela hora do preparo. No fim, as vasilhas só de ração, na ordem da folha das rações e, em cada uma, por ponto de distribuição.
// Cada bloco começa com uma etiqueta de título, para achar o lugar na folha. Ela ocupa uma posição, mas não é de nenhuma vasilha.
// No canto de cima, à esquerda, vai a abreviatura do ponto de distribuição (Ajustes.sigla; Lucas, 30/12/2026). A legenda, para o entregador, sai daqui e de Configurações.
// Dietas de vasilha única, como as dos leões, não levam etiqueta: o formulador tira a marca na etapa 1 ou, se for só uma refeição, como a recompensa do elefante, na etapa 3 (campo `semEtiqueta`, da dieta e da refeição; Lucas, 27/12/2026, 18h07 e 18h11). A tela diz quais ficaram de fora.
// No canto de baixo vai a logo da instituição, se houver (Lucas, 27/12/2026, 18h15). Ela só ocupa o que sobra ao lado da alimentação e da data, e não diminui o texto.
// Guardado no aparelho, em "etiquetas": { x, y }, o acerto da impressora, em mm.
const Etiquetas = (() => {
  // Folha Pimaco A4251, A4 em pé, 65 etiquetas de 38,2 × 21,2 mm. A caixa só traz o tamanho: as margens e o passo são os do padrão de 65 por folha (o mesmo da Avery L7651), centrados na página.
  const F = { cols: 5, lins: 13, l: 38.2, a: 21.2, x: 4.62, y: 10.7, px: 40.64, py: 21.2 }, POR = F.cols * F.lins;
  let fonte = null, dia = null, quais = null, pos = 1; // dia: o de preparo; quais: a bancada, ou nada, para todas; pos: a primeira etiqueta livre da folha
  const liga = f => { fonte = f; };
  const dlg = () => $(fonte.volta ? "#dlg2" : "#dlg");
  const conta = (n, um, varios) => `${nf(n)} ${n === 1 ? um : varios}`, dm = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), dono = f => f.dieta || f.id;

  /* ---------- quais etiquetas ---------- */
  // Quando a bandeja sai com o nome do animal, ele vem antes do recinto.
  const recinto = r => !r || /recinto/i.test(r) ? r || "" : `Recinto ${r}`, onde = x => x.onde != null ? { a: x.r, r: recinto(x.onde) } : { r: recinto(x.r) };
  // Os grupos da dieta, como na ficha: um para cada número de animais ou, na individual, para cada animal. Nada: dieta de um recinto só.
  const grupos = f => f.recintos ? Ficha.grupos(f) : [null];
  // As vasilhas de uma refeição para o grupo g, por ponto de distribuição e recinto.
  function vasilhas(f, o, g) {
    if (!g) return Array.from({ length: o.vasilhas }, () => ({ r: recinto(f.recinto), s: Ficha.setorDe(f, {}) }));
    return Ficha.porSetor({ ...f, recintos: g.recs }).flatMap(({ s, recs }) => recs.flatMap(x => Array.from({ length: Ficha.vasNo(o, x.n) }, () => ({ ...onde(x), s }))));
  }
  const alimentacao = o => o.nome.replace(/refeição$/i, "alimentação");
  // l: as fichas de uma bancada; todas: as de todas elas; d: o dia da semana do preparo. [{ t: dieta, vet, a: nome do animal, r: recinto, s: ponto de distribuição, o: alimentação, b: bloco, ou nada, se a bancada não tem blocos }].
  function doDia(l, d, todas = l) {
    const am = (d + 1) % 7, serve = (o, k) => o.itens.filter(i => i.dias.includes(k)), pronta = (o, k) => { const v = serve(o, k); return v.length > 0 && v.every(i => i.ant); };
    const x = Blocos.doDia(l, d, todas), tem = Blocos.tem(l), pasta = Ficha.ordena(l), fim = f => tem && f.vet && !Ficha.horaDoDia(f); // fim: na pasta, a da Veterinária que é só para adiantar vem depois das rações
    const bloco = f => !tem ? "" : f.vet ? "Veterinária" : f.bloco === Blocos.RACOES ? "Porcionar no dia" : f.bloco || "Dietas sem bloco";
    const etq = (f, o, g, b = bloco(f)) => f.semEtq === 1 || f.semEtq?.includes(o.nome) ? [] : vasilhas(f, o, g).map(v => ({ t: Ficha.titulo(f).t, vet: !!f.vet, ...v, o: alimentacao(o), b }));
    const porGrupo = (f, vai) => grupos(f).flatMap(g => Ficha.emOrdem(f.refeicoes).flatMap(o => vai(o, g)));
    const daRacao = new Map(x.racoes.flatMap(y => y.dietas.map(id => [id, y]))), soRacao = (f, o) => { const y = daRacao.get(f.id); return !!y && serve(o, am).every(i => y.cols.includes(i.nome)); };
    const das = v => v.flatMap(f => porGrupo(f, (o, g) => [...(serve(o, d).length && !pronta(o, d) ? etq(f, o, g) : []), ...(pronta(o, am) && !soRacao(f, o) ? etq(f, o, g) : [])]));
    const r = das(pasta.filter(f => !fim(f)));
    x.racoes.forEach(y => {
      const v = Ficha.ordena(l, d).filter(f => y.dietas.includes(f.id)).flatMap(f => porGrupo(f, (o, g) => pronta(o, am) && soRacao(f, o) ? etq(f, o, g, Blocos.RACOES) : []));
      r.push(...v.map((e, n) => ({ e, n })).sort((a, b) => limpa(a.e.s).localeCompare(limpa(b.e.s), "pt", { numeric: true }) || a.n - b.n).map(z => z.e));
    });
    return [...r, ...das(pasta.filter(fim))];
  }
  // Com uma etiqueta de título antes de cada bloco: { titulo, n: quantas são }.
  function comTitulos(l) {
    const r = []; let t = null; l.forEach((e, n) => { if (e.b && e.b !== l[n - 1]?.b) r.push(t = { titulo: e.b, n: 0 }); if (t) t.n++; r.push(e); }); return r;
  }

  /* ---------- papel ---------- */
  const acerto = () => ({ x: 0, y: 0, ...guarda.ler("etiquetas", {}) });
  const lugar = k => { const a = acerto(); return `left:${(F.x + a.x + k % F.cols * F.px).toFixed(2)}mm;top:${(F.y + a.y + Math.floor(k / F.cols) * F.py).toFixed(2)}mm;width:${F.l}mm;height:${F.a}mm`; };
  const lugares = e => { const vet = e.vet && /^recinto vet/i.test(e.r) ? "" : e.r, t = [e.vet && "Veterinária", vet].filter(Boolean).join(" · "); return e.a || t ? el("span", {}, e.a ? el("b", {}, e.a) : null, e.a && t ? " · " : "", t) : null; };
  const titulo = (e, b, data) => k => el("div", { cls: "etqV tit", style: lugar(k) }, el("div", {}, el("span", {}, `${b} · ${data}`), el("b", {}, e.titulo), el("span", {}, conta(e.n, "etiqueta", "etiquetas"))));
  const uma = (e, data) => k => el("div", { cls: "etqV", style: lugar(k) }, el("div", {}, el("b", {}, Ajustes.sigla(e.s) ? [el("i", { cls: "pt" }, Ajustes.sigla(e.s)), " "] : null, e.t), lugares(e), el("div", { cls: "pe" }, el("div", {}, el("strong", {}, e.o), el("span", { cls: "dt" }, "Preparo: ", el("b", {}, data))), Instituicao.img())));
  // l: funções que montam a etiqueta no lugar k; de: a primeira posição livre, a partir de 1.
  function folhas(l, de = 1) {
    const r = []; l.forEach((f, n) => { const k = n + de - 1; if (!r.length || k % POR === 0) r.push(el("section", { cls: "etqF" })); r[r.length - 1].append(f(k % POR)); });
    return r;
  }
  // O nome comprido diminui até tudo caber na etiqueta.
  function cabe(fs) {
    const m = el("div", { style: "position:absolute;left:-400mm;top:0;width:210mm" }, fs); document.body.append(m);
    m.querySelectorAll(".etqV>div").forEach(x => { for (let z = 1; (x.scrollHeight > x.clientHeight || x.scrollWidth > x.clientWidth) && z > .5; ) x.style.setProperty("--z", (z -= .04).toFixed(2)); });
    m.remove(); return fs;
  }
  // A folha de etiquetas é em pé e sem margem, ao contrário das outras: a regra vale só enquanto ela é impressa.
  function imprime(fs) {
    const pg = el("style", {}, "@page{size:A4 portrait;margin:0}"); document.head.append(pg);
    addEventListener("afterprint", () => { pg.remove(); $("#papel")?.remove(); }, { once: true }); Ficha.imprime(cabe(fs));
  }
  const teste = () => imprime(folhas(Array.from({ length: POR }, (_, n) => k => el("div", { cls: "etqV tst", style: lugar(k) }, el("div", {}, el("b", {}, String(n + 1)))))));

  // Para o entregador e para a parede da cozinha: o que quer dizer cada abreviatura.
  function legenda() {
    const l = Ajustes.setores(), meio = Math.ceil(l.length / 2), bus = Ajustes.busca();
    const lado = v => el("table", {}, el("tbody", {}, v.map(s => el("tr", {}, el("td", {}, el("i", { cls: "pt" }, Ajustes.sigla(s))), el("td", {}, el("b", {}, s), Entregas.buscam(s, bus) ? el("small", {}, "Busca na cozinha") : null)))));
    Ficha.imprime([el("section", { cls: "folha legP", style: `--h:${Math.min(19, 150 / meio).toFixed(1)}mm` }, el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("b", {}, "Pontos de distribuição"), el("small", {}, "O que quer dizer a abreviatura no canto da etiqueta")), el("small", {}, "Impressa em " + new Date().toLocaleDateString("pt-BR"))), el("div", { cls: "lados" }, lado(l.slice(0, meio)), lado(l.slice(meio))))]);
  }

  /* ---------- tela ---------- */
  const escolhidas = () => quais ? [quais] : fonte.bancadas();
  function tela() {
    const d = dlg(), y = d.scrollTop, aberto = !!$(".etqI[open]"), fichas = fonte.fichas(), data = dm(dia), hj = new Date(), am = new Date(hj.getFullYear(), hj.getMonth(), hj.getDate() + 1), de = quais ? pos : 1, a = acerto();
    const por = escolhidas().map(b => ({ b, l: doDia(fichas.filter(f => f.bancada === b && f.refeicoes.length), nDia(dia), fichas) })).filter(x => x.l.length).map(x => ({ ...x, p: comTitulos(x.l) })), nT = por.reduce((s, x) => s + x.p.length - x.l.length, 0); // p: as posições da folha, com os títulos
    const fora = [...new Set(fichas.filter(f => f.semEtq && f.refeicoes.length && escolhidas().includes(f.bancada)).flatMap(f => { const r = f.semEtq === 1 ? [] : f.refeicoes.filter(o => f.semEtq.includes(o.nome)).map(o => alimentacao(o)); return f.semEtq === 1 ? [Ficha.titulo(f).t] : r.length ? [`${Ficha.titulo(f).t} (só ${r.join(", ")})`] : []; }))].sort((a, b) => a.localeCompare(b, "pt", { numeric: true })), abreFora = !!$(".etqS[open]");
    const nf1 = x => Math.ceil((x.p.length + de - 1) / POR), n = por.reduce((s, x) => s + x.l.length, 0), nF = por.reduce((s, x) => s + nf1(x), 0), fim = por.length === 1 ? (por[0].p.length + de - 1) % POR : 0;
    const escolha = (t, sim, vai) => el("button", { cls: "btn", "aria-pressed": String(sim), onclick: () => { vai(); tela(); } }, t), noDia = (t, x) => escolha(`${t}, ${dm(x)}`, diaTxt(x) === diaTxt(dia), () => { dia = x; });
    const mm = (t, k) => el("label", {}, t, el("input", { cls: "sel", inputmode: "decimal", "data-f": "etq" + k, value: nf(a[k], 1), onchange: e => { guarda.por("etiquetas", { ...a, [k]: Math.max(-10, Math.min(10, lerNum(e.target.value))) }); tela(); } }), "mm");
    d.className = "impr"; d.replaceChildren(el("div", { cls: "topo" }, el("h2", {}, "Imprimir etiquetas"), botaoFechar(volta)),
      el("h3", {}, "Dia do preparo"),
      el("div", { cls: "linha" }, noDia("Hoje", hj), noDia("Amanhã", am), el("label", { cls: "etqD" }, "Outro dia", el("input", { type: "date", cls: "sel", "data-f": "etqDia", value: dia.toLocaleDateString("sv"), onchange: e => { const [A, M, D] = e.target.value.split("-").map(Number); if (A > 2000 && D) dia = new Date(A, M - 1, D); tela(); } }))),
      el("h3", {}, "Bancada"),
      el("div", { cls: "linha" }, escolha("Todas", !quais, () => { quais = null; pos = 1; }), fonte.bancadas().map(b => escolha(b, quais === b, () => { if (quais !== b) pos = 1; quais = b; }))),
      el("div", { cls: "etqT" }, el("div", {},
        el("p", { cls: "etqN" }, n ? [el("b", {}, conta(n, "etiqueta", "etiquetas")), ` em ${conta(nF, "folha", "folhas")}`] : "Nenhuma etiqueta para este dia"),
        nT ? el("p", { cls: "lida" }, "Na ordem da pasta de fichas. Cada bloco começa com uma etiqueta de título", nT > 1 ? ` (${nT} no total).` : ".") : null,
        por.length > 1 ? [el("ul", {}, por.map(x => el("li", {}, `${x.b}: ${conta(x.l.length, "etiqueta", "etiquetas")}, ${conta(nf1(x), "folha", "folhas")}`))), el("p", { cls: "lida" }, "Cada bancada começa em uma folha nova.")] : null,
        fim ? el("p", { cls: "lida" }, `Na última folha ${POR - fim > 1 ? "sobram" : "sobra"} ${conta(POR - fim, "etiqueta", "etiquetas")}.`) : null,
        el("button", { cls: "btn pri", disabled: !n, "data-f": "etqVai", onclick: () => imprime(por.flatMap(x => folhas(x.p.map(e => e.titulo ? titulo(e, x.b, data) : uma(e, data)), de))) }, "Imprimir etiquetas"),
        el("button", { cls: "btn", style: "width:100%;margin-top:10px", "data-f": "etqLeg", onclick: legenda }, "Imprimir a legenda dos pontos"),
        el("p", { cls: "lida" }, "Folha Pimaco A4251. Na impressora: papel A4, escala 100%."),
        el("p", { cls: "lida" }, fonte.situacao())),
      quais ? el("div", { cls: "etqG" }, el("p", {}, "Folha já começada? Toque na primeira etiqueta livre."), el("div", { role: "group", "aria-label": "Primeira etiqueta livre" }, Array.from({ length: POR }, (_, k) => el("button", { cls: k < de - 1 ? "foi" : k < de - 1 + n + nT ? "vai" : "", "aria-label": `Etiqueta ${k + 1}`, "aria-pressed": String(k === de - 1), onclick: () => { pos = k + 1; tela(); } })))) : null),
      fora.length ? el("details", { cls: "etqA etqS", open: abreFora }, el("summary", {}, `Sem etiqueta: ${conta(fora.length, "dieta", "dietas")}`), el("p", {}, fora.join(", ") + "."), el("p", { cls: "lida" }, "Para mudar, abra a dieta: etapa 1, para a dieta inteira, ou etapa 3, para uma refeição.")) : "",
      el("details", { cls: "etqA etqI", open: aberto }, el("summary", {}, "Acertar a impressora"), el("p", {}, "Imprima o teste em papel comum e ponha contra a luz, sobre uma folha de etiquetas. Se as linhas não baterem, mova a impressão. Para a esquerda ou para cima, use o sinal de menos."),
        el("div", { cls: "linha" }, el("button", { cls: "btn", "data-f": "etqTeste", onclick: teste }, "Imprimir teste"), mm("Para a direita", "x"), mm("Para baixo", "y"))));
    if (!d.open) d.showModal(); d.scrollTop = y;
  }
  const volta = () => { const d = dlg(); d.classList.remove("impr"); d.close(); fonte.volta?.(); };
  // Busca as dietas antes, e a tela se refaz quando elas chegam.
  function abre() { dia = new Date(); quais = null; pos = 1; tela(); fonte.atualiza(); }
  const refaz = () => { const d = fonte && dlg(); if (d?.open && d.classList.contains("impr") && $(".etqT") && document.activeElement?.tagName !== "INPUT") tela(); };
  return { liga, abre, refaz, doDia, comTitulos, legenda, POR };
})();
