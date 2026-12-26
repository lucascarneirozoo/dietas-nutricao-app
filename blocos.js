"use strict";
// Blocos de preparo: em cada bancada, as dietas parecidas, de itens e de animais, são feitas em sequência, com os mesmos itens já na bancada (Lucas, 26/12/2026).
// O bloco é escolhido na etapa 1 da formulação, depois da bancada (campo `bloco`, o nome). A lista de cada bancada fica em Configurações (ajustes.js).
// Na ficha vão `bloco` e `blocoN`, a posição dele na lista, porque o tablet só lê as fichas. A ordem é a da lista, qualquer que seja a hora de preparo (Lucas, 26/12/2026, 13h02); a hora ordena as dietas dentro do bloco. É feita por Ficha.ordena.
// As rações, que são todas da véspera, não entram nos blocos (Lucas): vão em um último bloco da bancada, uma tela para cada uma, com o que pôr em cada vasilha de cada dieta. As da Veterinária ficam na ficha dela.
// "Rações" também pode ser o bloco de uma dieta, a que só tem ração e suplementos: tudo o que ela adianta vai para esse bloco, e os mesmos itens das outras dietas da bancada também (sal, linhaça, óleo).
// Geladeira (Lucas): nas bancadas marcadas em Configurações, os legumes, e as recompensas das dietas do bloco Rações, são picados no fim do dia e só porcionados no dia do preparo. Na ficha, são os itens com cx (Ajustes.comCaixa), nunca com ant: 1 na caixa comum, 2 na caixa só da dieta (as escolhidas em Configurações: rinocerontes, elefante e veado-catingueiro, Lucas, 13h17). Cada caixa é uma tela, em um bloco antes de Rações.
// A Veterinária continua na frente, fora dos blocos. Sem blocos, tudo segue como antes.
const Blocos = (() => {
  const RACOES = "Rações", GELADEIRA = "Legumes e recompensas para a geladeira", JUNTO = /^(agua|farinha de mosca)$/; // JUNTO: o que se mistura à ração quando também é da véspera (tamanduás)
  // Os trechos da lista do dia, já na ordem: [{ k, t: título, bloco, so: só para adiantar, l: fichas }]. As dietas sem bloco que ficam juntas são um trecho só.
  function trechos(l, d) {
    const r = []; l.forEach(f => { const b = f.vet ? "" : f.bloco || "", so = !Ficha.horaDoDia(f, d), c = [so && !b ? 1 : 0, f.vet ? "vet" : f.racao ? "racao" : "", b].join("|"), u = r[r.length - 1]; if (u?.c === c) { u.l.push(f); u.so &&= so; } else r.push({ c, so, bloco: b, t: f.vet ? "Veterinária" : b === RACOES && !f.racao ? "Porcionar no dia" : b || "Dietas sem bloco", l: [f] }); });
    r.forEach((x, n) => x.k = x.bloco ? x.c : x.c + "|" + n); return r;
  }
  /* ---------- rações ---------- */
  // Os nomes das rações. As fichas liberadas antes de guardarem isso (secos) não dizem: nelas, é o que se adianta seco e não é semente.
  function racoes(l) {
    const s = new Set(); l.forEach(f => { for (const n in f.secos) if (f.secos[n] === 1) s.add(n); if (!f.secos) f.refeicoes.forEach(o => o.itens.forEach(i => { if (i.ant && i.forma === "Seco" && !Ficha.SEMENTE.test(limpa(i.nome))) s.add(i.nome); })); });
    return s;
  }
  const vaiJunto = (i, nomes) => nomes.has(i.nome) || JUNTO.test(limpa(i.nome));
  const semRacao = (f, nomes) => f.vet ? f : { ...f, refeicoes: f.refeicoes.map(o => ({ ...o, itens: o.itens.map(i => i.ant && vaiJunto(i, nomes) ? { ...i, rl: 1 } : i) })) };
  /* Uma ficha para cada ração a adiantar no dia d: { id, racao: 1, nome, total: g, linhas: [{ t: dieta, r: refeições, o: onde, n: vasilhas, q: em cada uma }], dietas: ids }. As fichas l dão a ordem das linhas.
     liberada é um resumo do conteúdo: se alguma quantidade muda, a que estava pronta volta a faltar. */
  function deRacao(l, d, nomes) {
    const m = new Map(), am = (d + 1) % 7;
    l.forEach(f => { if (f.vet) return; const { t } = Ficha.titulo(f); (f.recintos ? Ficha.grupos(f) : [null]).forEach(g => f.refeicoes.forEach(o => o.itens.forEach(i => {
      if (!i.ant || !vaiJunto(i, nomes) || !i.dias.includes(am)) return;
      const x = g ? Ficha.serve(i, i, o, g) : i, n = !g ? o.vasilhas : g.recs.reduce((y, r) => y + Ficha.vasNo(o, r.n), 0), q = Ficha.quanto(x), forma = i.forma === "Seco" ? "" : i.forma, onde = !g || g.t && !f.parte ? g?.t || Ficha.onde(f) : g.recs.length > 3 ? g.recs.length + " recintos" : g.recs.length > 1 ? "Recintos " + g.recs.map(r => r.r).join(", ") : "Recinto " + g.recs[0].r;
      if (!m.has(i.nome)) m.set(i.nome, { total: 0, linhas: [], dietas: new Set() }); const y = m.get(i.nome), k = [f.id, onde, g && g.n, q, forma].join("|"), z = y.linhas.find(v => v.k === k);
      y.total += x.g * n; y.dietas.add(f.id); if (z) { z.n += n; z.r.push(Ficha.curto(o)); } else y.linhas.push({ k, t: g?.n && !g.t && !f.parte ? `${t} · ${Ficha.rotGrupo(g)}` : t, o: f.parte?.t ? "" : onde, forma, n, q, med: Medidores.texto(f, i, x.g), r: [Ficha.curto(o)] });
    }))); });
    return [...m].sort((a, b) => b[1].total - a[1].total).map(([nome, y]) => { const linhas = y.linhas.map(({ k, ...z }) => z); return { id: "racao|" + nome, racao: 1, nome, comum: "", bancada: l[0].bancada, setor: "", recinto: "", refeicoes: [], bloco: RACOES, total: y.total, linhas, dietas: [...y.dietas], liberada: JSON.stringify(linhas.map(({ med, ...z }) => z)) }; });
  }
  // O dia d de uma bancada. l: as fichas dela; todas: as de onde sai a lista de rações. lista: o que preparar, na ordem; resto: as que não têm o que preparar, só o que já ficou pronto ontem.
  // Sem blocos na bancada, é a lista de sempre.
  function doDia(l, d, todas = l) {
    const serve = x => Ficha.ordena(x.filter(f => Ficha.temTrabalho(f, d)), d); if (!tem(l)) return { lista: serve(l), resto: [], racoes: [], gel: [] };
    const nomes = racoes(todas); l.forEach(f => { if (!f.vet && f.bloco === RACOES) f.refeicoes.forEach(o => o.itens.forEach(i => { if (i.ant) nomes.add(i.nome); })); }); const x = serve(l.map(f => semRacao(f, nomes))), com = f => f.vet || Ficha.trabalho(f, d).linhas.length > 0;
    return { lista: x.filter(com), resto: x.filter(f => !com(f)), racoes: deRacao(Ficha.ordena(l, d), d, nomes), gel: daGeladeira(l, d) };
  }
  // O que se deixa picado na geladeira para o dia seguinte: uma ficha para cada caixa, como as das rações: [{ id, racao: 1, gel: 1, nome, linhas: [{ nome, forma, am }] }]. As dietas com caixa própria (cx 2) vêm depois da caixa comum.
  function daGeladeira(l, d) {
    const m = new Map([["", []]]), id = f => f.dieta || f.id, so = (f, vale) => ({ ...f, refeicoes: f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(i => vale(i, o)) })) });
    Ficha.ordena(l, d).forEach(f => { if (f.vet) return; m.get("").push(so(f, i => i.cx === 1)); const p = so(f, i => i.cx === 2); if (p.refeicoes.some(o => o.itens.length)) m.set(id(f), [...(m.get(id(f)) || []), p]); });
    return [...m].map(([k, v]) => {
      const linhas = itens(v, d, true).map(({ nome, forma, am }) => ({ nome, forma, am })), premio = v.every(f => f.refeicoes.every(o => o.tipo || !o.itens.length));
      return linhas.length && { id: "geladeira" + (k && "|" + k), racao: 1, gel: 1, nome: !k ? m.size > 1 ? "Legumes das demais dietas" : "Legumes" : `${premio ? "Recompensas" : "Legumes"}: ${v[0].nome}`, comum: "", bancada: l[0].bancada, setor: "", recinto: "", refeicoes: [], bloco: GELADEIRA, linhas, dietas: [], liberada: JSON.stringify(linhas) };
    }).filter(Boolean);
  }
  // A tabela de uma caixa.
  const tabelaGeladeira = (f, t, r = f.linhas) => tabela(null, 0, ["", t], r);
  // A tabela de uma ração, com a coluna dos medidores quando o formulador escolheu algum. r: as linhas, quando a tela divide em duas.
  const tabelaRacao = (f, r = f.linhas, med = f.linhas.some(x => x.med)) => el("table", { cls: "blItens blRacao" }, el("thead", {}, el("tr", {}, ["Dieta", "Vasilhas", "Em cada", med && "Medidor"].filter(Boolean).map(t => el("th", {}, t)))),
    el("tbody", {}, r.map(x => el("tr", {}, el("td", {}, el("b", {}, x.t), el("small", {}, " " + [x.o, x.r.join(", "), x.forma].filter(Boolean).join(" · "))), el("td", {}, String(x.n)), el("td", { cls: "hoje" }, x.q), med ? el("td", { cls: "med" }, x.med || "na balança") : null))));
  const tem = l => l.some(f => f.bloco && !f.vet);
  /* O que separar para um grupo de fichas no dia d: uma linha para cada alimento e forma de preparo, [{ nome, forma, hoje, am }], com hoje e am (o que se adianta para o dia seguinte) já escritos, ou nada.
     Soma o que vai em todas as vasilhas, depois do arredondamento de cada uma, para bater com o que a pessoa pesa. O mesmo alimento fica junto, e o de maior peso vem antes. */
  // gel: só o que se pica hoje para a geladeira, na coluna am. No dia, esses itens aparecem como já picados.
  function itens(l, d, gel) {
    const m = new Map(), total = new Map();
    l.forEach(f => (f.recintos ? Ficha.grupos(f) : [null]).forEach(g => f.refeicoes.forEach(o => o.itens.forEach(i => {
      const q = i.ant || gel ? "am" : "hoje", forma = [i.forma, i.cx && !gel && "já na geladeira"].filter(Boolean).join(", "); if (gel && !i.cx || i.ant && i.rl || !i.dias.includes(q === "am" ? (d + 1) % 7 : d)) return;
      const x = g ? Ficha.serve(i, i, o, g) : i, n = !g ? o.vasilhas : g.recs.reduce((s, r) => s + (o.porAnimal ? r.n : o.vasilhas), 0), tam = i.pr ? Ficha.presa(x).c : "", un = i.med || i.pr ? 0 : i.un, k = [i.nome, forma, i.pr ? "presa" : un ? un + "|" + (i.nu || "") : "", tam].join("|");
      let y = m.get(k); if (!y) m.set(k, y = { nome: i.nome, forma, un, nu: i.nu, tam, pr: i.pr, s: {} }); const z = y.s[q] ||= { g: 0, n: 0 }; z.g += x.g * n; z.n += (x.pr?.n || 0) * n; total.set(i.nome, (total.get(i.nome) || 0) + x.g * n);
    }))));
    const escreve = (y, z) => !z ? "" : y.pr ? Ficha.quanto({ g: z.g, pr: { t: y.pr.t, n: z.n, c: y.tam } }) : y.un ? `${Ficha.quanto({ g: +z.g.toFixed(3), un: y.un, nu: y.nu })} (${inteiro(z.g)})` : inteiro(z.g);
    const peso = y => (y.s.hoje?.g || 0) + (y.s.am?.g || 0);
    return [...m.values()].sort((a, b) => total.get(b.nome) - total.get(a.nome) || a.nome.localeCompare(b.nome, "pt") || peso(b) - peso(a)).map(y => ({ nome: y.nome, forma: y.forma, hoje: escreve(y, y.s.hoje), am: escreve(y, y.s.am) }));
  }
  const inteiro = g => Ficha.pesa(g < 1000 ? Math.ceil(+g.toFixed(4)) : g); // no total, a grama inteira basta
  // A mesma tabela na tela e no papel. t: os nomes das duas colunas; sem eles, os dias da semana. r: as linhas, quando a tela divide a tabela em duas.
  function tabela(l, d, t = [Ficha.NOMEDIA[d].replace(/^./, x => x.toUpperCase()), "Para " + Ficha.NOMEDIA[(d + 1) % 7]], r = itens(l, d)) {
    const cols = [["hoje", t[0]], ["am", t[1]]].filter(([k]) => r.some(x => x[k]));
    return el("table", { cls: "blItens" }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), cols.map(([, t]) => el("th", {}, t)))),
      el("tbody", {}, r.map((x, n) => el("tr", { cls: r[n - 1]?.nome === x.nome ? "mesmo" : "" }, el("td", {}, el("b", {}, x.nome), x.forma ? el("small", {}, " " + x.forma) : null), cols.map(([k]) => el("td", { cls: x[k] ? k : "" }, x[k]))))));
  }
  // A ficha f com o bloco da ficha de origem.
  const acerta = (f, de) => { if (!f || f.bloco === de.bloco && f.blocoN === de.blocoN) return f; const { bloco, blocoN, ...x } = f; return { ...x, ...(de.bloco && { bloco: de.bloco, ...(de.blocoN != null && { blocoN: de.blocoN }) }) }; };
  return { RACOES, GELADEIRA, tabelaGeladeira, racoes, trechos, tem, itens, tabela, acerta, doDia, tabelaRacao, inteiro };
})();
