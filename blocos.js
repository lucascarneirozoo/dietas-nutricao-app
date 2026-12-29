"use strict";
// Blocos de preparo: em cada bancada, as dietas parecidas, de itens e de animais, são feitas em sequência, com os mesmos itens já na bancada (Lucas, 26/12/2026).
// O bloco é escolhido na etapa 1 da formulação, depois da bancada (campo `bloco`, o nome). A lista de cada bancada fica em Configurações (ajustes.js).
// Na ficha vão `bloco` e `blocoN`, a posição dele na lista, porque o tablet só lê as fichas. A ordem é a da lista, qualquer que seja a hora de preparo (Lucas, 26/12/2026, 13h02); a hora ordena as dietas dentro do bloco. É feita por Ficha.ordena.
// As rações, que são todas da véspera, não entram nos blocos (Lucas): vão em um último bloco da bancada, uma tela para cada combinação de rações, com o que pôr em cada vasilha de cada dieta. As da Veterinária ficam na ficha dela.
// "Rações" também pode ser o bloco de uma dieta, a que só tem ração e suplementos: tudo o que ela adianta vai para esse bloco, e os mesmos itens das outras dietas da bancada também (sal, linhaça, óleo).
// Geladeira (Lucas): nas bancadas marcadas em Configurações, os legumes, e as recompensas das dietas do bloco Rações, são picados no fim do dia e só porcionados no dia do preparo. Na ficha, são os itens com cx (Ajustes.comCaixa), nunca com ant: 1 na caixa comum, 2 na caixa só da dieta (as escolhidas em Configurações: rinocerontes, elefante e veado-catingueiro, Lucas, 13h17). Cada caixa é uma tela, em um bloco antes de Rações.
// Frutas, legumes e folhas variados (Lucas, 26/12/2026, 14h06): a linha traz o total da mistura, que é o que se pesa, e, embaixo, quanto separar de cada alimento, na proporção do Painel, a do pedido e das contas. O que já está na geladeira não é separado de novo.
// A Veterinária continua na frente, fora dos blocos. Sem blocos, tudo segue como antes.
const Blocos = (() => {
  const RACOES = "Rações", GELADEIRA = "Legumes e recompensas para a geladeira", JUNTO = /^(agua|farinha de mosca)$/; // JUNTO: o que se mistura à ração quando também é da véspera (tamanduás)
  /* ---------- as partes da mistura ---------- */
  // O tablet só lê as fichas, e a proporção é uma só: vale a da ficha liberada por último, porque mudar a proporção no Painel libera de novo as fichas (Proporcao.aplica). Sem nenhuma, partes iguais do que se serve.
  const COMUNS = { "Frutas variadas": "mamão, banana, maçã e goiaba", "Legumes variados": "cenoura, abóbora, beterraba e batata doce", "Folhas variadas": "acelga, catalonha, couve e almeirão" };
  // "mamão, banana e goiaba, em partes iguais" ou "mamão 40%, banana 33,3% e goiaba 26,7%": o contrário de Proporcao.texto.
  const leTexto = t => t.replace(", em partes iguais", "").split(/, | e /).map(x => { const [, n, p] = /^(.*?)(?: ([\d.,]+)%)?$/.exec(x); return [n, p ? +p.replace(",", ".") : 1]; });
  let naFicha = {};
  function guardaPartes(l) { const v = {}; naFicha = {}; l.forEach(f => Object.entries(f.mix || {}).forEach(([n, t]) => { const q = Ficha.versao(f); if (!(q < v[n])) { v[n] = q; naFicha[n] = t; } })); }
  // [[nome, parte de 0 a 1]], da maior para a menor, ou nada, se o item não é uma mistura.
  function partes(nome) {
    if (!COMUNS[nome]) return []; const c = Object.keys(Ficha.VARIADOS).find(c => Ficha.VARIADOS[c] === nome);
    const l = (typeof Proporcao === "undefined" ? leTexto(naFicha[nome] || COMUNS[nome]) : Object.entries(Proporcao.atual()[c])).filter(x => x[1] > 0), t = l.reduce((s, x) => s + x[1], 0);
    return l.map(([n, p]) => [n.replace(/^./, x => x.toUpperCase()), p / t]).sort((a, b) => b[1] - a[1]);
  }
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
  /* Uma ficha para cada combinação de rações a adiantar no dia d (Lucas, 26/12/2026, 15h21): a dieta que leva duas rações aparece uma vez, com as duas lado a lado, e a vasilha sai completa; as vasilhas ficam separadas pelo ponto de distribuição.
     { id, racao: 1, nome, rs: [{ nome, total: g }], cols: rações e o que vai junto, total, linhas: [{ p: ponto, t: dieta, r: refeições, o: onde, n: vasilhas, q: { ração: { q: em cada vasilha, med, forma } } }], dietas: ids }. Dentro do ponto, a ordem é a das fichas l.
     A combinação é a da dieta no dia inteiro, mesmo que uma refeição não leve todas (o sal só de manhã). liberada é um resumo do conteúdo: se alguma quantidade muda, a que estava pronta volta a faltar. */
  function deRacao(l, d, nomes) {
    const m = new Map(), am = (d + 1) % 7, vai = i => i.ant && vaiJunto(i, nomes) && i.dias.includes(am), alfa = (a, b) => a.localeCompare(b, "pt", { numeric: true });
    // O mesmo ponto escrito de dois jeitos (Safari, SAFARI) é um só, com o nome mais usado.
    const jeitos = new Map(); l.forEach(f => (f.recintos || [{}]).forEach(x => { const s = Ficha.setorDe(f, x), j = jeitos.get(limpa(s)) || {}; j[s] = (j[s] || 0) + 1; jeitos.set(limpa(s), j); })); const ponto = s => Object.entries(jeitos.get(limpa(s)) || { [s]: 1 }).sort((a, b) => b[1] - a[1])[0][0];
    l.forEach(f => {
      if (f.vet) return; const { t } = Ficha.titulo(f), todos = [...new Set(f.refeicoes.flatMap(o => o.itens.filter(vai).map(i => i.nome)))].sort(alfa); if (!todos.length) return;
      const so = todos.filter(n => !JUNTO.test(limpa(n))), k = (so.length ? so : todos).join("|"); if (!m.has(k)) m.set(k, { chave: k.split("|"), g: new Map(), linhas: [], dietas: new Set() }); const y = m.get(k); y.dietas.add(f.id);
      (f.recintos ? Ficha.grupos(f).flatMap(g => Ficha.porSetor({ ...f, recintos: g.recs }).map(x => ({ ...g, recs: x.recs, s: x.s }))) : [null]).forEach(g => f.refeicoes.forEach(o => {
        const its = o.itens.filter(vai); if (!its.length) return; const n = !g ? o.vasilhas : g.recs.reduce((y, r) => y + Ficha.vasNo(o, r.n), 0), p = ponto(g ? g.s : Ficha.setorDe(f, {})), q = {}, med = {};
        const onde = !g || g.t && !f.parte ? g?.t || Ficha.onde(f) : g.recs.length > 3 ? g.recs.length + " recintos" : g.recs.length > 1 ? "Recintos " + Ficha.lugares(g.recs.map(r => r.r)).join(" ") : "Recinto " + g.recs[0].r;
        its.forEach(i => { const x = g ? Ficha.serve(i, i, o, g) : i; y.g.set(i.nome, (y.g.get(i.nome) || 0) + x.g * n); q[i.nome] = { q: Ficha.quanto(x), forma: i.forma === "Seco" ? "" : i.forma, ...Medidores.naBancada(f, i, x.g) }; });
        const c = JSON.stringify([f.id, p, onde, g?.n, q]), z = y.linhas.find(v => v.c === c); if (z) { z.n += n; z.r.push(Ficha.curto(o)); } else y.linhas.push({ c, p, t: g?.n && !g.t && !f.parte ? `${t} · ${Ficha.rotGrupo(g)}` : t, o: f.parte?.t ? "" : onde, n, q, r: [Ficha.curto(o)] });
      }));
    });
    const r = [...m.values()].map(y => {
      const peso = (a, b) => y.g.get(b) - y.g.get(a), rs = y.chave.sort(peso).map(nome => ({ nome, total: y.g.get(nome) })), cols = [...y.chave, ...[...y.g.keys()].filter(n => !y.chave.includes(n)).sort(peso)], linhas = y.linhas.map(({ c, ...z }) => z).sort((a, b) => alfa(a.p, b.p));
      linhas.forEach((x, n) => { if (x.p !== linhas[n - 1]?.p) x.faixa = 1; });
      return { id: "racao|" + [...y.chave].sort(alfa).join("|"), racao: 1, nome: rs.map(x => x.nome).join(" + "), rs, cols, pesos: Object.fromEntries(y.g), comum: "", bancada: l[0].bancada, setor: "", recinto: "", refeicoes: [], bloco: RACOES, total: rs.reduce((s, x) => s + x.total, 0), linhas, dietas: [...y.dietas], liberada: JSON.stringify(linhas.map(({ q, ...z }) => [z, Object.entries(q).map(([n, x]) => [n, x.q, x.forma])])) };
    }).sort((a, b) => b.total - a.total);
    // Em seguida, as combinações que usam a mesma ração, para o saco já aberto continuar na bancada.
    const fila = []; while (r.length) { const u = fila[fila.length - 1], iguais = x => u ? x.rs.filter(y => u.rs.some(z => z.nome === y.nome)).length : 0; let k = 0; r.forEach((x, n) => { if (iguais(x) > iguais(r[k])) k = n; }); fila.push(...r.splice(k, 1)); }
    return fila;
  }
  // O total de cada ração, somadas as combinações l: [[nome, g]].
  const totais = l => { const m = new Map(); l.forEach(f => Object.entries(f.pesos).forEach(([n, g]) => m.set(n, (m.get(n) || 0) + g))); return [...m].filter(x => !JUNTO.test(limpa(x[0]))).sort((a, b) => b[1] - a[1]); };
  // O dia d de uma bancada. l: as fichas dela; todas: as de onde sai a lista de rações. lista: o que preparar, na ordem; resto: as que não têm o que preparar, só o que já ficou pronto ontem.
  // Sem blocos na bancada, é a lista de sempre.
  function doDia(l, d, todas = l) {
    guardaPartes(todas);
    const serve = x => Ficha.ordena(x.filter(f => Ficha.temTrabalho(f, d)), d); if (!tem(l)) return { lista: serve(l), resto: [], racoes: [], gel: [] };
    const nomes = racoes(todas); l.forEach(f => { if (!f.vet && f.bloco === RACOES) f.refeicoes.forEach(o => o.itens.forEach(i => { if (i.ant) nomes.add(i.nome); })); }); const x = serve(l.map(f => semRacao(f, nomes))), com = f => f.vet || Ficha.trabalho(f, d).linhas.length > 0;
    return { lista: x.filter(com), resto: x.filter(f => !com(f)), racoes: deRacao(Ficha.ordena(l, d), d, nomes), gel: daGeladeira(l, d) };
  }
  // O que se deixa picado na geladeira para o dia seguinte: uma ficha para cada caixa, como as das rações: [{ id, racao: 1, gel: 1, nome, linhas: as de itens }]. As dietas com caixa própria (cx 2) vêm depois da caixa comum.
  function daGeladeira(l, d) {
    const m = new Map([["", []]]), id = f => f.dieta || f.id, so = (f, vale) => ({ ...f, refeicoes: f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(i => vale(i, o)) })) });
    Ficha.ordena(l, d).forEach(f => { if (f.vet) return; m.get("").push(so(f, i => i.cx === 1)); const p = so(f, i => i.cx === 2); if (p.refeicoes.some(o => o.itens.length)) m.set(id(f), [...(m.get(id(f)) || []), p]); });
    return [...m].map(([k, v]) => {
      const linhas = itens(v, d, true), premio = v.every(f => f.refeicoes.every(o => o.tipo || !o.itens.length));
      return linhas.length && { id: "geladeira" + (k && "|" + k), racao: 1, gel: 1, nome: !k ? m.size > 1 ? "Legumes das demais dietas" : "Legumes" : `${premio ? "Recompensas" : "Legumes"}: ${v[0].nome}`, comum: "", bancada: l[0].bancada, setor: "", recinto: "", refeicoes: [], bloco: GELADEIRA, linhas, dietas: [], liberada: JSON.stringify(linhas.map(({ partes, k, g, ...x }) => x)) };
    }).filter(Boolean);
  }
  // A tabela de uma caixa.
  const tabelaGeladeira = (f, r = f.linhas) => tabela(null, 0, r);
  // cab, só no papel: o nome da ração vai no alto da própria tabela e cada ponto é um corpo, para tudo se repetir ou ficar junto quando a folha acaba.
  // A tabela de uma combinação de rações, com uma faixa para cada ponto de distribuição. Quando o formulador escolheu algum medidor, ele vem em destaque, e os gramas são a referência para conferir na balança. r: as linhas, quando a tela divide em colunas.
  function tabelaRacao(f, r = f.linhas, cab) {
    const uma = f.cols.length === 1, med = f.linhas.some(x => Object.values(x.q).some(y => y.med)), vas = p => f.vas ? f.vas.get(p) : f.linhas.reduce((s, x) => s + (x.p === p ? x.n : 0), 0), chip = t => t ? el("small", { cls: "forma" }, t) : null;
    // A forma de preparo igual na coluna inteira vai só no título dela.
    const formas = Object.fromEntries(f.cols.map(n => { const s = new Set(f.linhas.filter(x => x.q[n]).map(x => x.q[n].forma)); return [n, s.size === 1 ? [...s][0] : ""]; }));
    const cels = x => uma ? (y => [med ? el("td", { cls: y.med ? "med" : "bal" }, y.med || "na balança") : null, el("td", { cls: y.med ? "blPeso" : "hoje" }, y.q)])(x.q[f.cols[0]]) : f.cols.map(n => { const y = x.q[n]; return el("td", { cls: y?.med ? "med" : "hoje" }, y ? [y.med || y.q, y.med ? el("span", { cls: "eq" }, y.q) : null, formas[n] ? null : chip(y.forma)] : ""); });
    const ths = ["Dieta", "Vasilhas", ...(uma ? med ? ["Medida em cada", "Peso"] : ["Em cada"] : f.cols.map(n => [n, chip(formas[n])]))];
    const linhas = r.map((x, n) => [!n || x.faixa ? el("tr", { cls: "blFaixa" }, el("td", { colspan: ths.length }, x.p || "Sem ponto de distribuição", el("span", {}, x.faixa ? `${vas(x.p)} ${vas(x.p) > 1 ? "vasilhas" : "vasilha"}` : "continuação"))) : null,
        el("tr", {}, el("td", {}, el("b", {}, x.t), el("small", {}, " " + [x.o, x.r.join(", ")].filter(Boolean).join(" · ")), x.ds?.length < 7 ? el("em", { cls: "dds" }, "Pesar só " + osDias(x.ds)) : null, uma ? chip(x.q[f.cols[0]].forma) : null), el("td", {}, String(x.n)), cels(x))]);
    const corpos = cab ? linhas.reduce((v, x, n) => { if (!n || r[n].faixa) v.push([]); v[v.length - 1].push(x); return v; }, []) : [linhas];
    return el("table", { cls: "blItens blRacao" + (uma ? "" : " varias") }, cab && uma ? el("colgroup", {}, (med ? [52, 13, 19, 16] : [62, 16, 22]).map(w => el("col", { style: `width:${w}%` }))) : null, el("thead", {}, cab ? el("tr", { cls: "nomeR" }, el("td", { colspan: ths.length }, cab)) : null, el("tr", {}, ths.map(t => el("th", {}, t)))), corpos.map(c => el("tbody", {}, c)));
  }
  const tem = l => l.some(f => f.bloco && !f.vet);
  /* O que separar para um grupo de fichas no dia d: uma linha para cada alimento e forma de preparo, [{ nome, forma, q, partes: [{ nome, q }], só nas misturas }], com q já escrito. É tudo o que se separa no dia, com o que se adianta para o dia seguinte: em todas as telas de separar, o que é para amanhã não é indicado, só na ficha, na hora de fazer (Lucas, 26/12/2026, 17h19).
     Soma o que vai em todas as vasilhas, depois do arredondamento de cada uma, para bater com o que a pessoa pesa. O mesmo alimento fica junto, e o de maior peso vem antes. */
  // gel: só o que se pica hoje para a geladeira. No dia, esses itens aparecem como já picados.
  function itens(l, d, gel) {
    const m = new Map(), total = new Map();
    l.forEach(f => (f.recintos ? Ficha.grupos(f) : [null]).forEach(g => f.refeicoes.forEach(o => o.itens.forEach(i => {
      const forma = [i.forma, i.cx && !gel && "já na geladeira"].filter(Boolean).join(", "); if (gel && !i.cx || i.ant && i.rl || !i.dias.includes(i.ant || gel ? (d + 1) % 7 : d)) return;
      const x = g ? Ficha.serve(i, i, o, g) : i, n = !g ? o.vasilhas : g.recs.reduce((s, r) => s + (o.porAnimal ? r.n : o.vasilhas), 0), tam = i.pr ? Ficha.presa(x).c : "", un = i.med || i.pr ? 0 : i.un, k = [i.nome, forma, i.pr ? "presa" : un ? un + "|" + (i.nu || "") : "", tam].join("|");
      let y = m.get(k); if (!y) m.set(k, y = { k, nome: i.nome, forma, un, nu: i.nu, tam, pr: i.pr, partes: i.cx && !gel ? [] : partes(i.nome), g: 0, n: 0 }); y.g += x.g * n; y.n += (x.pr?.n || 0) * n; total.set(i.nome, (total.get(i.nome) || 0) + x.g * n);
    }))));
    // Unidades: inteiras, menos o que é grande (feixe, fardo) e a única metade.
    const un = n => n <= 1 ? n : Math.ceil(+n.toFixed(4)), total1 = y => { const n = y.un < 500 ? un(+(y.g / y.un).toFixed(4)) : y.g / y.un; return `${Ficha.quanto({ g: +(n * y.un).toFixed(3), un: y.un, nu: y.nu })} (${inteiro(n * y.un)})`; };
    // Na mistura, o total é a soma das partes já arredondadas, para a conta fechar na bancada.
    const escreve = (y, ps) => y.pr ? Ficha.quanto({ g: y.g, pr: { t: y.pr.t, n: un(y.n), c: y.tam } }) : y.un ? total1(y) : ps.length ? Ficha.pesa(ps.reduce((s, p) => s + p.g, 0)) : inteiro(y.g);
    return [...m.values()].sort((a, b) => total.get(b.nome) - total.get(a.nome) || a.nome.localeCompare(b.nome, "pt") || b.g - a.g).map(y => { const ps = y.partes.map(([nome, p]) => ({ nome, g: redondo(y.g * p) })); return { k: y.k, g: y.g, nome: y.nome, forma: y.forma, q: escreve(y, ps), partes: ps.map(p => ({ nome: p.nome, q: Ficha.pesa(p.g) })) }; });
  }
  // O que se separa para o bloco é redondo e sempre para cima (Lucas, 28/12/2026): ninguém precisa separar gramas quebrados. A porção de cada vasilha, na ficha, não muda.
  const PASSOS = [[50, 1], [200, 5], [1000, 10], [10000, 50], [Infinity, 100]];
  const redondo = g => { const p = PASSOS.find(x => g < x[0])[1]; return Math.ceil(+(g / p).toFixed(4)) * p; }, inteiro = g => Ficha.pesa(redondo(g));
  // A mesma tabela na tela e no papel. r: as linhas, quando a tela divide a tabela em colunas.
  function tabela(l, d, r = itens(l, d)) {
    const valor = x => { const [, n, g] = /^(.*?)( \(.*\))$/.exec(x.q) || []; return el("td", { cls: "hoje" }, g ? [n, el("span", { cls: "eq" }, g)] : x.q); };
    return el("table", { cls: "blItens" }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), el("th", {}, "Quantidade"))),
      el("tbody", {}, r.flatMap((x, n) => [el("tr", { cls: r[n - 1]?.nome === x.nome ? "mesmo" : "" }, el("td", {}, el("b", {}, x.nome), x.forma ? el("small", { cls: "forma" }, x.forma) : null), valor(x)), ...x.partes.map(p => el("tr", { cls: "blParte" }, el("td", {}, p.nome), valor(p)))])));
  }
  /* ---------- a semana, para as folhas que ficam na pasta (impressao.js) ----------
     Pedido do Lucas (26/12/2026, 22h05): no papel, manter os blocos com o resumo dos pesos e, no fim, só as rações, sem folha com data.
     O dia é sempre o de trabalho: o que se separa nele, com o que se adianta para o seguinte, como na tela. Na ficha da dieta é outro: o dia em que o animal come. Por isso cada folha diz como ler.
     { blocos: [{ nome, fichas, linhas: [{ nome, forma, qs: a quantidade em cada dia, ou "", partes: [{ nome, qs }] }], vesp: há algo da véspera }], gel: [{ nome, linhas }], racoes: as de deRacao, com ds, os dias de pesar, em cada linha, vas: as vasilhas de cada ponto, e tot: [[o total, os dias]] }.
     Em blocos, "Porcionar no dia" são as dietas do bloco Rações com algo a fazer no próprio dia. */
  const DS = [0, 1, 2, 3, 4, 5, 6], PORCIONAR = "Porcionar no dia";
  const osDias = ds => { const l = ds.map(d => Ficha.DIAS[d]); return l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l[0]; };
  function juntaDias(porDia) {
    const m = new Map(), peso = new Map();
    porDia.forEach((l, d) => l.forEach(x => {
      let y = m.get(x.k); if (!y) m.set(x.k, y = { nome: x.nome, forma: x.forma, g: 0, qs: DS.map(() => ""), partes: x.partes.map(p => ({ nome: p.nome, qs: DS.map(() => "") })) });
      y.qs[d] = x.q; y.g += x.g; x.partes.forEach((p, n) => y.partes[n].qs[d] = p.q); peso.set(x.nome, (peso.get(x.nome) || 0) + x.g);
    }));
    return [...m.values()].sort((a, b) => peso.get(b.nome) - peso.get(a.nome) || a.nome.localeCompare(b.nome, "pt") || b.g - a.g).map(({ g, ...x }) => x);
  }
  function semana(l, todas = l) {
    if (!tem(l)) return { blocos: [], gel: [], racoes: [] };
    const dias = DS.map(d => doDia(l, d, todas)), ordem = Ficha.ordena(l).filter(f => !f.vet && f.bloco), noDia = new Set(dias.flatMap(x => x.lista.filter(f => f.bloco === RACOES && !f.vet).map(f => f.id)));
    const um = (nome, fichas) => { const ids = new Set(fichas.map(f => f.id)), delas = d => dias[d].lista.filter(f => ids.has(f.id)); return { nome, fichas, linhas: juntaDias(DS.map(d => itens(delas(d), d))), vesp: DS.some(d => delas(d).some(f => f.refeicoes.some(o => o.itens.some(i => i.ant && !i.rl)))) }; };
    const blocos = [...[...new Set(ordem.map(f => f.bloco))].filter(b => b !== RACOES).map(b => um(b, ordem.filter(f => f.bloco === b))), um(PORCIONAR, ordem.filter(f => noDia.has(f.id)))].filter(b => b.linhas.length);
    const gel = [...new Map(dias.flatMap(x => x.gel.map(g => [g.id, g.nome])))].map(([id, nome]) => ({ nome, linhas: juntaDias(dias.map(x => x.gel.find(g => g.id === id)?.linhas || [])) }));
    const m = new Map(), de = x => x.p + "|" + x.t + "|" + x.o;
    dias.forEach((x, d) => x.racoes.forEach(f => {
      let y = m.get(f.id); if (!y) m.set(f.id, y = { id: f.id, nome: f.nome, cols: [], linhas: new Map(), vas: new Map(), tot: new Map() });
      f.cols.forEach(n => y.cols.includes(n) || y.cols.push(n)); const v = new Map(), t = f.rs.map(r => inteiro(r.total)).join(" + "); y.tot.set(t, [...(y.tot.get(t) || []), d]);
      f.linhas.forEach(({ faixa, ...z }) => { const c = JSON.stringify(z), u = y.linhas.get(c); if (u) u.ds.push(d); else y.linhas.set(c, { ...z, ds: [d] }); v.set(z.p, (v.get(z.p) || 0) + z.n); });
      v.forEach((n, p) => y.vas.set(p, Math.max(n, y.vas.get(p) || 0)));
    }));
    const racoes = [...m.values()].map(y => {
      const v = [...y.linhas.values()], vez = new Map(); v.forEach(x => vez.has(de(x)) || vez.set(de(x), vez.size));
      const linhas = v.sort((a, b) => a.p.localeCompare(b.p, "pt", { numeric: true }) || vez.get(de(a)) - vez.get(de(b)) || a.ds[0] - b.ds[0]); linhas.forEach((x, n) => { if (x.p !== linhas[n - 1]?.p) x.faixa = 1; }); return { ...y, linhas, tot: [...y.tot] };
    });
    return { blocos, gel, racoes, noDia };
  }
  // Uma linha para cada item e uma coluna para cada dia, com o valor repetido também no que é igual a semana toda (Lucas, 26/12/2026, 22h33), como na ficha. O que muda tem um fundo leve.
  // junta: uma coluna só quando nada muda, para a tabela estreita da geladeira.
  const muda = x => x.qs.some(q => q !== x.qs[0]);
  function tabelaSemana(l, junta) {
    const dias = !junta || l.some(muda), parte = q => { const [, n, g] = /^(.*?)( \(.*\))$/.exec(q) || []; return g ? [n.replace(/unidades?$/, "un"), el("span", { cls: "eq" }, g)] : q; };
    const cels = x => !dias ? el("td", { cls: "td1" }, parte(x.qs[0])) : x.qs.map(q => el("td", { cls: q ? "tdv" : "tdv nada" }, q ? parte(q) : "–"));
  // As partes da mistura: em uma linha só, como na ficha; por dia, se elas mudam.
    const partes = x => !x.partes.length ? null : x.partes.some(muda) ? x.partes.map(p => el("tr", { cls: "blParte" }, el("td", {}, p.nome), cels(p))) : el("tr", { cls: "blParte" }, el("td", { colspan: dias ? 8 : 2 }, x.partes.map(p => `${p.nome} ${p.qs[0]}`.replace(/ /g, "\u00a0")).join(" · ")));
    return el("table", { cls: "semT" + (dias ? "" : " fixa") }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), dias ? Ficha.DIAS.map(d => el("th", {}, d)) : el("th", {}, "Todos os dias"))),
      l.map((x, n) => el("tbody", { cls: (muda(x) ? "varia" : "") + (l[n - 1]?.nome === x.nome ? " mesmo" : "") }, el("tr", {}, el("td", {}, el("b", {}, x.nome), x.forma ? el("small", { cls: "forma" }, x.forma) : null), cels(x)), partes(x))));
  }
  // Quantas linhas a tabela ocupa, com as partes das misturas, que são mais baixas.
  const altura = r => r.reduce((s, x) => s + 1 + .8 * (x.partes?.length || 0), 0);
  // A ficha f com o bloco da ficha de origem.
  const acerta = (f, de) => { if (!f || f.bloco === de.bloco && f.blocoN === de.blocoN) return f; const { bloco, blocoN, ...x } = f; return { ...x, ...(de.bloco && { bloco: de.bloco, ...(de.blocoN != null && { blocoN: de.blocoN }) }) }; };
  return { semana, muda, tabelaSemana, osDias, PORCIONAR, leTexto, RACOES, GELADEIRA, tabelaGeladeira, racoes, trechos, tem, itens, tabela, acerta, doDia, tabelaRacao, totais, inteiro, altura };
})();
