"use strict";
// Ficha de preparo: o que a bancada precisa saber para montar as refeições de um animal ou grupo.
// Ao liberar uma dieta, o app guarda nela esta ficha pronta, com as quantidades já calculadas. A bancada só vê a ficha liberada:
// mudanças na dieta, no Banco ou na marca em uso só chegam lá quando o formulador libera de novo.
// Formato: { v: 1, nome, comum, setor, recinto, bancada, animais, vet, obs, elaborada, liberada,
//   refeicoes: [{ nome, tipo, prep, oferta, vasilhas, vesp (preparada inteira um dia antes), itens: [{ nome, g (em cada vasilha), un (peso de uma unidade, se for contado), med (é uma medida de suplemento),
//     forma, dias em que é servido (segunda é 0), ant (o item é preparado um dia antes) }] }] }
// Dieta de vários recintos: recintos [{ r: nome, n: animais, setor (só quando não é o da ficha), obs }], animais é o total e recinto fica vazio. No lugar de g, cada item traz a (o ideal de 1 animal em cada vez)
//   e s (o passo da balança): a porção de cada recinto é calculada aqui, a partir do ideal, e arredondada para cima uma vez só. Assim, mudar o número de animais não exige liberar de novo.
//   Na refeição, porAnimal: uma vasilha para cada animal. rec: { em, mudou: ["R-01: de 2 para 3 animais"] }, a última mudança na lista depois da liberação.
const Ficha = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], NOMEDIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
  const VARIADOS = { "Frutas": "Frutas variadas", "Legumes": "Legumes variados", "Verduras": "Folhas variadas" }; // na dieta, é a média da categoria
  const data = iso => iso ? new Date(iso).toLocaleDateString("pt-BR") : "–";
  // Na ficha, kg sempre com duas casas, para cima. O toFixed tira o resíduo da conta: 1,57 não vira 1,58.
  const acima = v => Math.ceil(+(v * 100).toFixed(4)) / 100;
  const pesa = g => g >= 1000 ? acima(g / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kg" : nf(acima(g), 2) + " g";
  const quanto = i => { const n = i.g / i.un; return !i.un ? pesa(i.g) : nf(n, 1) + (i.med ? n >= 2 ? " medidas" : " medida" : " un"); };
  const uma = i => i.un ? (i.med ? "medida de " : "un de ") + pesa(i.un) : ""; // quanto pesa uma
  // Nome da dieta e, depois, a espécie, quando o nome já não a diz. "Veterinária" sai do nome porque a ficha tem aviso próprio.
  const plano = x => limpa(x).replace(/[^a-z0-9]+/g, " ").trim();
  const titulo = f => {
    const n = f.nome.normalize("NFC"), t = (f.vet && n.replace(/\s*\(Veterin[áa]ria\)$/i, "")) || n, e = f.comum ? f.comum.split(",") : [];
    return { t: f.parte ? `${t} · ${f.setor || "Sem setor"}` : t, s: e.length > 2 ? e.length + " espécies" : e.length && !plano(t).startsWith(plano(f.comum)) ? f.comum : "" };
  };

  // Monta a ficha da dieta aberta (D) com o resultado do cálculo.
  function monta(r) {
    const l = CATS.flatMap(c => r.itens.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id)), v = Manejo.vasilhas(), rs = D.recintos && Recintos.daFicha(D.recintos, D.setor);
    const nome = i => { const c = CAT[ALIM[i.alimento]["Grupo alimentar"]]; return c.media === i.alimento && VARIADOS[c.id] || i.alimento; };
    return { v: 1, nome: D.nome, comum: (D.especie || "").replace(/\s*\([^)]*\)/g, "").trim(), setor: D.setor || "", recinto: D.recinto || "", bancada: D.bancada || "", animais: rs ? Recintos.total(rs) : +D.animais || 1, ...(rs && { recintos: rs }), vet: !!D.vet, obs: (D.obs || "").trim(),
      // O que o tratador oferece direto no recinto não passa pela cozinha.
      refeicoes: D.refeicoes.map((o, k) => ({ nome: Manejo.rot(k) + (o.tipo ? "" : " refeição"), tipo: o.tipo || "", prep: o.prep || "", oferta: o.oferta || "", vasilhas: rs ? +o.vasilhas || 1 : v[k], ...(rs && o.porAnimal && { porAnimal: 1 }), ...(Manejo.todaVespera(k) && { vesp: 1 }),
        itens: l.flatMap(x => { const dias = Manejo.grade(x.item)[k]; return dias.length && !x.item.tratador ? [{ nome: nome(x.item), ...(rs ? { a: +x.porcoes[k].toFixed(6), s: Manejo.passo(x.item) } : { g: +x.porcoes[k].toFixed(3) }), un: x.item.gUn > 0 ? x.item.gUn : 0, ...(x.item.gUn > 0 && ALIM[x.item.alimento]["Grupo alimentar"] === "Suplementos" && { med: 1 }), forma: Manejo.forma(x.item), dias, ...(Manejo.naVespera(x.item, k) && { ant: 1 }) }] : []; }) })).filter(o => o.itens.length) };
  }
  const igual = (a, b) => { const s = f => { const { elaborada, liberada, rec, ...x } = f; return JSON.stringify(x); }; return s(a) === s(b); };
  // A última vez em que algo da ficha mudou para a bancada: a liberação ou, depois dela, a lista de recintos.
  const versao = f => f.rec?.em || f.liberada;
  const onde = f => f.recintos ? f.recintos.length === 1 ? "Recinto " + f.recintos[0].r : f.recintos.length + " recintos" + (setores(f).length > 1 ? ` em ${setores(f).length} setores` : "") : f.recinto ? "Recinto " + f.recinto : "";

  /* ---------- vários recintos ---------- */
  // Setor: onde a cozinha deixa a dieta para os tratadores. Os da ficha, na ordem do nome, e os recintos de cada um.
  const setorDe = (f, x) => (x.setor || f.setor || "").trim();
  const setores = f => { const m = new Map(); (f.recintos || [{}]).forEach(x => { const s = setorDe(f, x); if (s && !m.has(limpa(s))) m.set(limpa(s), s); }); return [...m.values()].sort((a, b) => a.localeCompare(b, "pt", { numeric: true })); };
  // Os recintos de cada setor: [{ s, recs }]. Quem não tem setor fica por último, com s vazio.
  const porSetor = f => [...setores(f), ""].map(s => ({ s, recs: f.recintos.filter(x => limpa(setorDe(f, x)) === limpa(s)) })).filter(x => x.recs.length);
  /* Na bancada e no papel, a dieta que vai para mais de um setor vira uma ficha por setor, com as porções e os recintos dele. Cada uma é marcada, procurada e impressa à parte.
     dieta: o id da dieta, igual em todas; parte: { k, de, setor (o da dieta, que decide a vez dela na ordem do dia) }. rec.s: a última mudança na lista de cada setor, para as outras não voltarem a faltar. */
  function separa(f) {
    const l = f.recintos ? porSetor(f) : []; if (!l.length) return [f];
    const recs = p => p.recs.map(({ setor, ...x }) => x); if (l.length < 2) return [{ ...f, setor: l[0].s, recintos: recs(l[0]) }];
    return l.map((p, k) => { const { rec, ...x } = f, r = rec?.s ? rec.s[limpa(p.s)] : rec, rs = recs(p);
      return { ...x, id: `${f.id}~${limpa(p.s).replace(/[^a-z0-9]+/g, "-")}`, dieta: f.id, parte: { k, de: l.length, setor: f.setor }, setor: p.s, recintos: rs, animais: rs.reduce((s, y) => s + y.n, 0), ...(r && { rec: r }) }; });
  }
  const vasNo = (o, n) => o.porAnimal ? n : o.vasilhas;
  const porcao = (i, o, n) => Motor.arredondaCima(i.a * n / vasNo(o, n), i.s);
  // Recintos com o mesmo número de animais recebem porções iguais: [{ n, recs }], do maior para o menor. Com uma vasilha por animal em tudo, a porção é uma só e n é 0.
  function grupos(f, cols = f.refeicoes) {
    if (cols.length && cols.every(o => o.porAnimal)) return [{ n: 0, recs: f.recintos }];
    return [...new Set(f.recintos.map(x => x.n))].sort((a, b) => b - a).map(n => ({ n, recs: f.recintos.filter(x => x.n === n) }));
  }
  const rotGrupo = g => !g.n ? "cada animal" : g.n === 1 ? "1 animal" : g.n + " animais";
  // Vasilhas iguais a separar para o grupo em cada refeição. As refeições com a mesma regra ficam juntas: [{ os, conta(grupo): { total, cada recinto } }].
  function vasRegras(cols) {
    const l = []; cols.forEach(o => { const c = o.porAnimal ? "a" : o.vasilhas, x = l.find(y => y.c === c); if (x) x.os.push(o); else l.push({ c, os: [o] }); });
    return l.map(x => ({ os: x.os, conta: g => ({ total: g.recs.reduce((s, y) => s + vasNo(x.os[0], y.n), 0), um: g.n ? vasNo(x.os[0], g.n) : 0 }) }));
  }
  // Uma linha por alimento, com as refeições em que ele vai na mesma quantidade. linhas: as do quadro(). Devolve [{ nome, forma, un, med, am, i, o, os }].
  const junta = (linhas, cols) => linhas.flatMap(x => { const l = []; x.cels.forEach((c, k) => { if (!c) return; const o = cols[k], y = l.find(z => z.am === c.am && z.i.a === c.i.a && z.i.s === c.i.s && !z.o.porAnimal === !o.porAnimal && z.o.vasilhas === o.vasilhas); if (y) y.os.push(o); else l.push({ nome: x.nome, forma: x.forma, un: x.un, med: x.med, am: c.am, i: c.i, o, os: [o] }); }); return l; });
  // O que se serve no dia e o que se adianta nele para o dia seguinte: as refeições que têm algum item.
  const soCom = (f, vale) => f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(vale) })).filter(o => o.itens.length);
  const doDia = (f, d) => soCom(f, i => i.dias.includes(d));
  const adianta = (f, d) => soCom(f, i => i.ant && i.dias.includes((d + 1) % 7));
  const temTrabalho = (f, d) => doDia(f, d).length + adianta(f, d).length > 0;

  /* O que a bancada pesa no dia: uma linha por alimento, uma coluna por refeição, na ordem do preparo.
     O que é adiantado aparece com a quantidade do dia seguinte (am), na mesma linha, para pesar tudo de uma vez. O que foi feito na véspera sai da conta e vai para "feito".
     Linhas: { nome, forma, un, cels: [{ i, am } ou nada, em cada coluna] }. feito: [{ o, k (a refeição na ficha), itens, tudo }]. */
  const hora = o => (o.vesp ? "0" : "1") + (o.prep || "99");
  const emOrdem = l => l.map((o, k) => ({ o, k })).sort((a, b) => hora(a.o).localeCompare(hora(b.o)) || a.k - b.k).map(x => x.o);
  function quadro(f, hoje, amanha) {
    const linhas = [];
    const cols = emOrdem(f.refeicoes.filter(o => o.itens.some(i => hoje(i) || amanha(i))));
    f.refeicoes.forEach(o => { const k = cols.indexOf(o); o.itens.forEach(i => {
      const am = !!amanha(i); if (!am && !hoje(i)) return;
      let x = linhas.find(y => y.nome === i.nome && y.forma === i.forma && y.un === i.un && !y.cels[k]); if (!x) linhas.push(x = { nome: i.nome, forma: i.forma, un: i.un, med: i.med, cels: cols.map(() => null) });
      x.cels[k] = { i, am };
    }); });
    return { cols, linhas };
  }
  function trabalho(f, d) {
    const feito = emOrdem(f.refeicoes).flatMap(o => { const l = o.itens.filter(i => i.dias.includes(d)), p = l.filter(i => i.ant); return p.length ? [{ o, k: f.refeicoes.indexOf(o), itens: p, tudo: p.length === l.length }] : []; });
    return { ...quadro(f, i => !i.ant && i.dias.includes(d), i => i.ant && i.dias.includes((d + 1) % 7)), feito };
  }
  // O que devia estar pronto da véspera nas refeições ks e não foi achado: a porção do próprio dia, para preparar na hora.
  const refaz = (f, d, ks) => ({ ...quadro({ ...f, refeicoes: ks.map(k => f.refeicoes[k]) }, i => i.ant && i.dias.includes(d), () => false), feito: [] });
  const curto = o => o.nome.replace(" refeição", "");
  const obsRecintos = f => (f.recintos || []).filter(x => x.obs).map(x => `${x.r}: ${x.obs}`);
  /* Folha A4 da dieta de vários recintos: uma coluna por porção, com as vasilhas e os recintos no alto. Os dias viram uma coluna só. */
  function folhaVarios(f) {
    const { t, s } = titulo(f), { cols, linhas } = semana(f), gs = grupos(f), V = () => el("i", { cls: "fv" }, "V"), nomeRef = o => o.tipo ? el("em", { cls: o.tipo }, curto(o)) : curto(o), regras = vasRegras(cols);
    const dado = (r, v) => el("div", {}, el("small", {}, r), el("b", {}, v || "–")), muitas = gs.length > 7, larg = g => muitas ? 1 : g.recs.length > 5 ? 2 : g.recs.length > 2 ? 1.4 : 1, tot = gs.reduce((x, g) => x + larg(g), 0), obs = [f.obs, ...obsRecintos(f)].filter(Boolean).join("\n");
    return el("section", { cls: "folha", style: `--l:${linhas.length > 14 ? 14 / linhas.length : 1}` },
      el("div", { cls: "fcab" }, el("img", { src: document.querySelector("header img")?.src || "logo.png", alt: "Zoo São Paulo" }), el("div", {}, el("small", {}, "Ficha de preparo"), el("b", {}, "Bancada " + (f.bancada || "–"))), f.vet ? el("div", { cls: "fvet" }, "VETERINÁRIA: preparar primeiro") : null),
      el("div", { cls: "fdados" }, el("h1", {}, t, s ? el("small", {}, s) : null), dado("Recintos", f.recintos.length), dado("Setor", [f.setor || "–", f.parte ? ` (${f.parte.k + 1} de ${f.parte.de})` : ""]), dado("Animais", f.animais), dado("Liberada para o preparo em", f.liberada ? data(f.liberada) : "ainda não"), f.rec ? dado("Recintos atualizados em", data(f.rec.em)) : null, dado("Impressa em", data(new Date().toISOString()))),
      el("div", { cls: "fdieta varios" }, el("table", { cls: muitas ? "muitas" : "" }, el("colgroup", {}, (muitas ? [16, 8, 6] : [19, 9, 7]).map(w => el("col", { style: `width:${w}%` })), gs.map(g => el("col", { style: `width:${(muitas ? 59 : 53) * larg(g) / tot}%` })), el("col", { style: `width:${muitas ? 11 : 12}%` })),
        el("thead", {}, el("tr", {}, el("th", { colspan: 3 }, "Porção para"), gs.map(g => el("th", {}, rotGrupo(g))), el("th")),
          regras.map(x => el("tr", { cls: "vs" }, el("td", { colspan: 3 }, "Vasilhas", regras.length > 1 ? ": " + x.os.map(curto).join(", ") : ""), gs.map(g => { const c = x.conta(g); return el("td", {}, el("b", {}, c.total), c.um > 1 ? el("small", {}, ` (${c.um} por recinto)`) : null); }), el("td"))),
          el("tr", { cls: "rs" }, el("td", { colspan: 3 }, "Recintos"), gs.map(g => el("td", {}, g.recs.map((x, k) => [k ? ", " : "", el("span", {}, x.r + (g.n ? "" : ` (${x.n})`))]))), el("td")),
          el("tr", { cls: "tt" }, ["Item", "Refeição", "Dias"].map(x => el("th", {}, x)), gs.map((g, k) => k ? "" : el("th", { colspan: gs.length }, "Quantidade em cada vasilha")).filter(Boolean), el("th", {}, "Apresentação"))),
          el("tbody", {}, linhas.map(x => el("tr", { cls: x.parcial ? "parcial" : "" }, el("td", {}, x.nome, x.med ? el("small", { cls: "med" }, " " + uma(x)) : null), el("td", { cls: "re" }, x.refs.map((r, k) => [k ? ", " : "", nomeRef(r.o), r.ant ? V() : null])), el("td", { cls: "di" }, x.dias.length === 7 ? "todos" : x.dias.map(d => DIAS[d]).join(", ")),
            gs.map(g => { const [n, u] = quanto({ ...x, g: porcao(x, x.refs[0].o, g.n || 1) }).split(" "); return el("td", { cls: "n" }, n, el("small", {}, " " + (x.med ? "med." : u))); }), el("td", { cls: "ap" }, x.forma, x.un && !x.med ? el("small", {}, " " + uma(x)) : null)))))),
      el("div", { cls: "fpe" }, quadroHoras(cols, V),
        el("div", { cls: "fobs" + (obs.split("\n").length > 4 ? " longa" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, (obs || "–").split("\n").map(l => el("p", {}, l))))),
      linhas.some(x => x.refs.some(r => r.ant)) ? el("p", { cls: "fleg" }, V(), " Preparar um dia antes do dia marcado.") : null,
      el("p", { cls: "frod" }, "Vale até a dieta ser liberada de novo ou o número de animais mudar."));
  }
  const quadroHoras = (cols, V) => el("table", {}, el("thead", {}, el("tr", {}, ["Refeição", "Preparo", "Oferta"].map(x => el("th", {}, x)))),
    el("tbody", {}, cols.map(o => el("tr", {}, el("td", {}, o.tipo ? el("em", { cls: o.tipo }, curto(o)) : el("b", {}, curto(o))), el("td", {}, el("b", {}, o.prep || "–"), o.vesp ? V() : null), el("td", {}, o.oferta || "–")))));
  /* Folha A4 em pé, para a semana toda, no desenho da planilha antiga: ao lado do alimento, em quais refeições ele entra; os horários ficam embaixo.
     Uma linha por alimento. Refeições com outra quantidade, outros dias ou outra forma ficam em outra linha, para nunca somar nem trocar porções. */
  function semana(f) {
    const cols = emOrdem(f.refeicoes), l = [];
    f.refeicoes.forEach(o => o.itens.forEach(i => {
      const igual = y => y.nome === i.nome && y.forma === i.forma && y.un === i.un, dias = String(i.dias), x = l.find(y => igual(y) && y.g === i.g && y.a === i.a && y.s === i.s && (!f.recintos || y.refs.every(r => !r.o.porAnimal === !o.porAnimal && r.o.vasilhas === o.vasilhas)) && String(y.dias) === dias && !y.refs.some(r => r.o === o));
      if (x) return x.refs.push({ o, ant: i.ant });
      const k = l.findLastIndex(igual), novo = { ...i, refs: [{ o, ant: i.ant }] }; if (k < 0) l.push(novo); else l.splice(k + 1, 0, novo);
    }));
    const comuns = cols.filter(o => !o.tipo);
    l.forEach(x => { x.refs.sort((a, b) => cols.indexOf(a.o) - cols.indexOf(b.o)); x.parcial = !comuns.every(o => x.refs.some(r => r.o === o)); });
    return { cols, linhas: l };
  }
  // No alto, porque é a primeira coisa que o preparador separa.
  function vasilhas(cols, f) {
    const v = o => o.vasilhas === 1 && f.animais > 1 ? "1 (grupo)" : String(o.vasilhas), iguais = cols.every(o => v(o) === v(cols[0]));
    return el("div", { cls: "fvas" }, el("b", {}, "Vasilhas"), iguais ? el("span", {}, el("strong", {}, cols.length ? v(cols[0]) : "–"), cols.length > 1 ? " em cada refeição" : "") : cols.map(o => el("span", {}, o.tipo ? el("em", { cls: o.tipo }, curto(o)) : curto(o), " ", el("strong", {}, v(o)))), el("small", {}, "Quantidades da tabela: por vasilha"));
  }
  function folha(f) {
    if (f.recintos) return folhaVarios(f);
    const { t, s } = titulo(f), { cols, linhas } = semana(f), V = () => el("i", { cls: "fv" }, "V");
    const dado = (r, v, c = "") => el("div", { cls: c }, el("small", {}, r), el("b", {}, v || "–"));
    return el("section", { cls: "folha", style: `--l:${linhas.length > 18 ? 18 / linhas.length : 1}` },
      el("div", { cls: "fcab" }, el("img", { src: document.querySelector("header img")?.src || "logo.png", alt: "Zoo São Paulo" }), el("div", {}, el("small", {}, "Ficha de preparo"), el("b", {}, "Bancada " + (f.bancada || "–"))), f.vet ? el("div", { cls: "fvet" }, "VETERINÁRIA: preparar primeiro") : null),
      el("div", { cls: "fdados" }, el("h1", {}, t, s ? el("small", {}, s) : null), dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais), dado("Liberada para o preparo em", f.liberada ? data(f.liberada) : "ainda não"), dado("Impressa em", data(new Date().toISOString()))),
      el("div", { cls: "fdieta" }, vasilhas(cols, f),
        el("table", {}, el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Item"), el("th", { cls: "re" }, "Refeição"), el("th", { cls: "u" }, "Un"), DIAS.map(d => el("th", {}, d)), el("th", { cls: "ap" }, "Apresentação"))),
          el("tbody", {}, linhas.map(x => { const [n, u] = quanto(x).split(" "); return el("tr", { cls: x.parcial ? "parcial" : "" }, el("td", {}, x.nome, x.med ? el("small", { cls: "med" }, " " + uma(x)) : null),
            el("td", { cls: "re" }, x.refs.map((r, k) => [k ? ", " : "", r.o.tipo ? el("em", { cls: r.o.tipo }, curto(r.o)) : curto(r.o), r.ant ? V() : null])), el("td", { cls: "u" }, x.med ? el("small", {}, "med.") : u), DIAS.map((_, d) => el("td", { cls: "n" }, x.dias.includes(d) ? n : "")), el("td", { cls: "ap" }, x.forma, x.un && !x.med ? el("small", {}, " " + uma(x)) : null)); })))),
      el("div", { cls: "fpe" },
        quadroHoras(cols, V),
        el("div", { cls: "fobs" + (f.obs.split("\n").length > 4 ? " longa" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, (f.obs || "–").split("\n").map(l => el("p", {}, l))))),
      linhas.some(x => x.refs.some(r => r.ant)) ? el("p", { cls: "fleg" }, V(), " Preparar um dia antes do dia marcado.") : null,
      el("p", { cls: "frod" }, "Vale até a dieta ser liberada de novo."));
  }
  // "1ª inteira · 2ª, 3ª: ração": as refeições com os mesmos alimentos ficam juntas.
  function pronto(feito) {
    const g = {}; feito.forEach(x => (g[x.tudo ? " inteira" : ": " + x.itens.map(i => i.nome).join(", ")] ||= []).push(curto(x.o)));
    return Object.entries(g).map(([o, l]) => l.join(", ") + (l.length > 1 ? o.replace("inteira", "inteiras") : o)).join(" · ");
  }
  // As refeições inteiras que ficaram prontas na véspera, por turno, cada animal uma vez. As que ainda levam algo do dia ficam só na ficha, porque não podem sair antes disso.
  const TURNOS = ["Dietas manhã", "Dietas tarde", "Sem horário preenchido"];
  function expede(lista, d) {
    const t = TURNOS.map(() => []);
    lista.forEach(f => {
      const g = {}; trabalho(f, d).feito.filter(x => x.tudo).forEach(x => { const h = x.o.prep || x.o.oferta; (g[!h ? 2 : h < "12:00" ? 0 : 1] ||= []).push(x); });
      Object.entries(g).forEach(([k, l]) => t[k].push({ f, l, h: l.map(x => x.o.prep || x.o.oferta || "").sort()[0] }));
    });
    t.forEach(l => l.sort((a, b) => a.h.localeCompare(b.h))); return t;
  }
  const quais = l => l.length > 1 || l[0].o.tipo ? l.map(x => curto(x.o)).join(" + ") : "";
  // Fichas ou folhas já montadas.
  function imprime(l) {
    document.getElementById("papel")?.remove();
    document.body.append(el("div", { id: "papel" }, l.map(x => x.nodeType ? x : folha(x))));
    Promise.all([...document.querySelectorAll("#papel img")].map(i => i.decode().catch(() => {}))).then(() => print());
  }
  // A primeira hora do que se prepara no próprio dia; sem dia, na semana. O que fica pronto na véspera não conta. "99": sem hora. Nada: a dieta só tem o que adiantar para o dia seguinte.
  const cedo = l => l.map(o => o.prep || "99").sort()[0] || "";
  const horaDoDia = (f, d) => cedo(soCom(f, i => !i.ant && (d == null || i.dias.includes(d))));
  // Primeiro as que têm preparo no dia, com as da Veterinária na frente; por último, as que são só para adiantar. Em cada grupo: hora, setor e recinto.
  function ordena(l, d) {
    const h = f => horaDoDia(f, d), v = f => h(f) || cedo(d == null ? f.refeicoes : adianta(f, d)), c = (a, b) => a.localeCompare(b, "pt", { numeric: true });
    const st = f => f.parte ? f.parte.setor : f.setor, tt = f => titulo(f.parte ? { ...f, parte: null } : f).t; // as fichas da mesma dieta, uma por setor, ficam juntas
    return l.slice().sort((a, b) => !h(a) - !h(b) || b.vet - a.vet || c(v(a), v(b)) || c(st(a), st(b)) || c(a.recinto, b.recinto) || c(tt(a), tt(b)) || c(a.nome, b.nome) || (a.dieta && b.dieta ? c(a.dieta, b.dieta) || a.parte.k - b.parte.k : 0));
  }
  return { monta, igual, versao, onde, setores, porSetor, separa, grupos, rotGrupo, vasRegras, junta, porcao, obsRecintos, doDia, temTrabalho, trabalho, refaz, pronto, TURNOS, expede, quais, curto, pesa, folha, imprime, ordena, horaDoDia, titulo, data, quanto, uma, NOMEDIA };
})();
