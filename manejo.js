"use strict";
// Manejo alimentar: em que dias e refeições, com que corte e em quantas vasilhas a dieta sai da cozinha.
// Junta o que na planilha fica nas abas Energia (dias, vezes, vasilhas) e Manejo Alimentar (horários, apresentação).
// Na refeição: prep, oferta, vasilhas (1 é uma só, para o grupo todo) e tipo ("enriquecimento" ou "condicionamento"
// quando é preparada separada das dietas; conta na dieta como as outras).
// diretos, em qualquer refeição (sal, óleo, frutas do enriquecimento): [{ alimento, g (gramas, como digitado; sem ele, falta preencher), grupo (true: g é para o grupo; sem ele, para cada animal), med (g ou kg), dias, corte, vespera, tratador }].
// É o que entra em quantidade fixa: soma na energia e nos nutrientes, por cima dos 100% da formulação, e não muda os outros itens. Na conta, vira um item com direto (o registro acima) e k (a refeição).
// No item: grade [dias em cada refeição, segunda é 0], como [[0,1,2,3,4,5,6], [0,2,4]]; corte (forma de preparo);
// vespera (posições das refeições em que o item é preparado um dia antes, como [0]; a ficha mostra na véspera, com as quantidades do dia em que é servido);
// tratador (o próprio tratador oferece no recinto, como os volumosos: conta na dieta, mas não vai para a ficha da cozinha, e a véspera não vale);
// parte (quanto do total da semana vai em cada refeição, como [.33, .67]; sem ela, a divisão é igual);
// un (servido em unidade), gUn (peso de uma, em g; se o alimento tem peso registrado, vale sempre o de lá, em Medidas.acerta) e med (g ou kg, como a pessoa digitou);
// Na dieta: ordem [alimentos], só quando o formulador arrastou os itens. É a sequência da ficha, uma só para todas as refeições (Ficha.sequencia).
// presas (quantas presas inteiras em cada porção, ou 0,5, para meio coelho, escolhido pelo formulador; o tamanho sai do peso, pela escala de Configurações, e a dieta conta o peso calculado, não o da faixa);
// revisto (como estava o Animal quando o formulador decidiu as porções do item; enquanto não mudar, a sugestão não volta). Sem grade: todos os dias, na 1ª refeição.
const Manejo = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], TODOS = [0, 1, 2, 3, 4, 5, 6];
  // Os nomes curtos são os da lista "Apresentação" da planilha.
  const CORTES = [["Inteiro", "Inteiro"], ["1/2", "Metade"], ["1/3", "Um terço"], ["1/4", "Um quarto"], ["Pic. Grd.", "Picado grande"], ["Pic. Méd.", "Picado médio"], ["Pic. Peq.", "Picado pequeno"], ["Moído", "Moído"], ["Cozido", "Cozido"], ["Seco", "Seco"], ["Úmido", "Úmido"], ["Pó", "Pó"], ["Polvilhado", "Polvilhado"]];
  // O mais usado em cada categoria nas fichas atuais.
  const COMUM = { "Ração": "Seco", "Legumes": "Pic. Méd.", "Frutas": "Pic. Méd.", "Suplementos": "Polvilhado", "Carnes": "Pic. Grd.", "Gorduras": "Polvilhado", "Bebidas": "Úmido", "Sucedâneo": "Úmido" };
  const TIPOS = { enriquecimento: "Enriquecimento", condicionamento: "Condicionamento" };
  const NOMEDIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

  const grupo = i => ALIM[i.alimento]?.["Grupo alimentar"];
  const monta = (h, d, n = Math.max(...h)) => Array.from({ length: n }, (_, k) => h.includes(k + 1) ? d.slice() : []);
  // Versões de teste guardavam dias e horas separados.
  const normal = () => Math.max(0, D.refeicoes.findIndex(o => !o.tipo)); // onde entra o item que ainda não tem refeição
  // Nome da refeição k: "1ª" conta só as comuns; as separadas têm o próprio nome.
  function rot(k) {
    const t = D.refeicoes[k]?.tipo, n = D.refeicoes.slice(0, k + 1).filter(o => o.tipo === t).length; if (!t) return n + "ª";
    return TIPOS[t] + (D.refeicoes.filter(o => o.tipo === t).length > 1 ? " " + n : "");
  }
  const longo = k => D.refeicoes[k]?.tipo ? rot(k) : rot(k) + " refeição";
  const gradeDe = i => i.grade || monta(i.horas?.length ? i.horas : [1], i.dias?.length ? i.dias : TODOS);
  function grade(i) {
    const g = (i.grade || i.dias || i.horas ? gradeDe(i) : []).slice(0, D.refeicoes.length).map(d => d.slice()); while (g.length < D.refeicoes.length) g.push([]);
    if (!g.some(d => d.length)) g[normal()] = TODOS.slice(); return g;
  }
  const vezes = i => grade(i).map(d => d.length);
  // Quanto do total da semana vai em cada refeição (soma 1), ou null quando a divisão é igual.
  // Refeição em que o item acabou de entrar recebe a parte que teria na divisão igual, e as outras cedem na mesma proporção.
  function partes(i, g = grade(i)) {
    const v = g.map(d => d.length), n = v.reduce((a, b) => a + b, 0), tem = k => v[k] && i.parte[k] > 0; if (!i.parte || v.filter(Boolean).length < 2) return null;
    const soma = v.reduce((s, _, k) => s + (tem(k) ? i.parte[k] : 0), 0), novas = v.reduce((s, d, k) => s + (d && !tem(k) ? d / n : 0), 0);
    return v.map((d, k) => !d ? 0 : tem(k) && soma ? i.parte[k] / soma * (1 - novas) : d / n);
  }
  const partesOuIgual = (i, g = grade(i)) => { const n = g.reduce((s, d) => s + d.length, 0); return partes(i, g) || g.map(d => d.length / n); };
  function poeGrade(i, g) { const p = partes(i, g); i.grade = g; if (p) i.parte = p; else delete i.parte; poeVespera(i, i.vespera, g); }
  // Só valem as refeições em que o item está. Sem nenhuma, o campo sai.
  function poeVespera(i, l, g = grade(i)) { const v = [...new Set(l || [])].filter(k => g[k]?.length).sort((a, b) => a - b); if (v.length) i.vespera = v; else delete i.vespera; }
  // Lucas: toda ração é preparada na véspera. O item entra já marcado, e o formulador pode desmarcar.
  const racaoNaVespera = (i, g = grade(i)) => { if (grupo(i) === "Ração") poeVespera(i, g.map((_, k) => k), g); return i; };
  // Lucas: nenhum volumoso é pesado na cozinha. O item entra marcado para o tratador, e o formulador pode desmarcar.
  const volumoso = nome => ALIM[nome]?.["Grupo alimentar"] === "Volumosos";
  const doTratador = i => { if (volumoso(i.alimento)) i.tratador = true; return i; };
  // Lucas: o volumoso já entra por unidade, com o peso registrado (feixe, fardo). O formulador pode passar para kg.
  const volumosoEmUn = i => { const p = volumoso(i.alimento) && Medidas.pesoPadrao(i.alimento); if (p) { i.un = true; i.gUn = p; } return i; };
  // Lucas: rato, camundongo e pintinho já entram em unidade. O pintinho, com o peso de Configurações; rato e camundongo esperam o formulador escolher o tamanho.
  const presaEmUn = i => { if (Medidas.soInteira(i.alimento)) { i.un = true; if (!Medidas.escala(i.alimento) && Medidas.pesoPadrao(i.alimento)) i.gUn = Medidas.pesoPadrao(i.alimento); } return i; };
  const comPadroes = i => presaEmUn(volumosoEmUn(doTratador(racaoNaVespera(i))));
  // As dietas que já existiam recebem cada marca uma única vez, ao serem lidas. Nas já liberadas para a bancada, a ração fica como está,
  // e os volumosos são marcados junto com a ficha (Liberacao.poeTratador).
  function marcaPadroes(d) {
    if (d.racaoVista && d.volumosoVisto || !Object.keys(ALIM).length) return d; // sem o Banco não dá para saber o que é cada alimento
    if (!d.racaoVista) { if (!d.ficha) comDieta(d, () => d.itens.forEach(i => racaoNaVespera(i))); d.racaoVista = true; }
    if (!d.volumosoVisto && !(d.ficha && temVolumoso(d))) { d.itens.forEach(doTratador); d.volumosoVisto = true; }
    return d;
  }
  const temVolumoso = d => d.itens.some(i => volumoso(i.alimento)) || !!d.ficha?.refeicoes?.some(o => o.itens.some(i => volumoso(i.nome)));
  const naVespera = (i, k) => !i.tratador && !!i.vespera?.includes(k);
  /* ---------- quantidade digitada, em qualquer refeição ---------- */
  // Os alimentos em quantidade fixa, de todas as refeições ou da k, com o jeito de um item da dieta.
  const fixos = so => D.refeicoes.flatMap((o, k) => so != null && so !== k ? [] : (o.diretos || []).map(d => ({ alimento: d.alimento, inc: 0, come: 100, corte: d.corte, precisao: passoFixo(d.g || 0), grade: D.refeicoes.map((_, z) => z === k ? d.dias : []), ...(d.vespera && { vespera: [k] }), ...(d.tratador && { tratador: true }), direto: d, k })));
  const valeFixo = i => i.direto.g > 0 && ALIM[i.alimento];
  const passoFixo = g => Number.isInteger(g) ? 1 : .01; // o valor digitado sai como está; só a divisão entre vasilhas é arredondada, para cima
  const paraGrupo = d => !!d.grupo && !D.recintos;
  function contaDireto(i) {
    const d = i.direto, an = D.recintos ? 1 : +D.animais || 1, v = vas(i.k + 1), g = d.g * (paraGrupo(d) ? 1 : an) / v, p = D.recintos ? g : Motor.arredondaCima(g, i.precisao);
    return { alimento: i.alimento, g: p * v * d.dias.length / 7, porcoes: D.refeicoes.map((_, k) => k === i.k ? p : 0) };
  }
  // Uma dieta de n animais que passa a ser escrita por animal: a quantidade do grupo é dividida, para cima.
  const diretosPorAnimal = (d, n) => d.refeicoes.forEach(o => o.diretos?.forEach(x => { if (x.grupo && x.g > 0 && n > 1) { const g = x.g / n; x.g = Motor.arredondaCima(g, g >= 10 ? 1 : .1); } delete x.grupo; }));
  const textoDireto = d => peso(d.g, .1) + (D.recintos || +D.animais > 1 ? paraGrupo(d) ? " para o grupo" : " por animal" : "");
  const tiposFixos = () => { const tem = t => D.refeicoes.some(o => (o.tipo || "") === t && o.diretos?.length); return lista([...Object.keys(TIPOS).filter(tem), ...(tem("") ? ["quantidade fixa"] : [])]); };
  const nomeInteiro = i => nomeItem(i) + (i.direto ? ` (${longo(i.k).toLowerCase()})` : "");
  // O nome do item nos campos da tela. O mesmo alimento pode estar na formulação e também em quantidade fixa.
  const id = i => (i.direto ? `@${i.k}` : "") + i.alimento, doId = t => fixos().find(i => id(i) === t);
  const semQtd = i => !valeFixo(i) && !jaViu("qtd " + id(i));
  function incluiDireto(k) {
    const o = D.refeicoes[k], ja = new Set([...(o.diretos || []).map(d => d.alimento), ...D.itens.filter(i => i.inc > 0 && vezes(i)[k]).map(i => i.alimento)]);
    const ops = CATS.flatMap(c => Object.values(ALIM).filter(a => a["Grupo alimentar"] === c.id && !ja.has(a.Alimento)).sort((a, b) => (b.Alimento === c.media) - (a.Alimento === c.media) || a.Alimento.localeCompare(b.Alimento, "pt")).map(a => ({ v: a.Alimento, t: a.Alimento === c.media ? c.nome + " (média)" : a.Alimento, s: c.nome + Marcas.rotulo(a.Alimento) })));
    escolher("Incluir em " + longo(k), ops, v => {
      const d = { alimento: v, dias: TODOS.slice() }, g = ALIM[v]["Grupo alimentar"]; if (g === "Ração") d.vespera = true; if (g === "Volumosos") d.tratador = true;
      o.diretos = [...(o.diretos || []), d]; setTimeout(() => $(`[data-f="${CSS.escape(`qtd@${k}${v}`)}"]`)?.focus(), 50);
    });
  }
  function tiraDireto(i) { muda(() => { const o = D.refeicoes[i.k]; o.diretos = o.diretos.filter(d => d !== i.direto); if (!o.diretos.length) delete o.diretos; }, `${nomeItem(i)}: retirado de ${longo(i.k)}.`); }
  // A linha da quantidade, com o efeito dela na energia. x: o resultado da conta, se já houver quantidade.
  function linhaQtd(i, x) {
    const d = i.direto, f = id(i), m = d.med || "g", an = +D.animais || 1, falta = semQtd(i), kc = x ? contaDireto(i).porcoes[i.k] * vas(i.k + 1) / an * x.em : 0;
    const poe = t => { const n = lerNum(t); if (/kg/i.test(t)) d.med = "kg"; else if (/\d\s*g/i.test(t)) d.med = "g"; if (n > 0) d.g = +(n * (d.med === "kg" ? 1000 : 1)).toFixed(2); else delete d.g; };
    // Como no peso da unidade: trocar g por kg vale para o número digitado, a não ser que ele deixe de fazer sentido.
    const troca = v => { if (d.g > 0 && v !== m) { const n = d.g / (m === "kg" ? 1000 : 1); if (v === "kg" ? n < 1000 : n >= 1) d.g = n * (v === "kg" ? 1000 : 1); } d.med = v; };
    return el("div", { cls: "qtd" }, el("input", { cls: "sel" + (falta ? " falta" : ""), "data-f": "qtd" + f, "aria-label": "Quantidade de " + nomeItem(i), inputmode: "decimal", autocomplete: "off", placeholder: "quanto", value: d.g > 0 ? nf(d.g / (m === "kg" ? 1000 : 1), 3) : "", onfocus: e => e.target.select(), onchange: e => mudou(() => poe(e.target.value)) }),
      el("select", { cls: "sel", "data-f": "qmed" + f, "aria-label": "Medida", onchange: e => mudou(() => troca(e.target.value)) }, ["g", "kg"].map(u => el("option", { value: u, selected: u === m }, u))),
      D.recintos ? el("span", {}, "por animal") : an > 1 ? el("select", { cls: "sel quem", "data-f": "qpor" + f, "aria-label": "Para quem é a quantidade", onchange: e => mudou(() => { if (e.target.value) d.grupo = true; else delete d.grupo; }) }, el("option", { value: "", selected: !d.grupo }, "por animal"), el("option", { value: "g", selected: !!d.grupo }, "para o grupo")) : null,
      falta ? bCiente("qtd " + f) : null,
      el("small", {}, !ALIM[i.alimento] ? "Fora do Banco atual: não conta na dieta" : !x ? "" : x.em > 0 ? `${nf(kc, kc < 10 ? 1 : 0)} kcal${an > 1 || D.recintos ? " por animal" : ""}, ${nf(kc / energia() * 100, 1)}% do requerimento` : "Sem energia no Banco"));
  }
  const daCozinha = k => [...D.itens.filter(i => i.inc > 0 && ALIM[i.alimento]), ...fixos(k).filter(valeFixo)].filter(i => !i.tratador && vezes(i)[k]);
  const soTratador = k => !daCozinha(k).length && [...D.itens.filter(i => i.inc > 0), ...fixos(k)].some(i => i.tratador && vezes(i)[k]);
  const todaVespera = k => { const l = daCozinha(k); return l.length > 0 && l.every(i => naVespera(i, k)); };
  const dias = i => TODOS.filter(k => grade(i).some(d => d.includes(k)));
  const horas = i => grade(i).flatMap((d, k) => d.length ? [k + 1] : []);
  const vas = n => D.recintos ? 1 : +D.refeicoes[n - 1]?.vasilhas || +D.vasilhas || 1;
  const vasilhas = () => D.refeicoes.map((_, k) => vas(k + 1));
  // Dois itens que viram um só (troca de marca): vale a soma dos dias.
  const une = (a, b) => { const x = gradeDe(a), y = gradeDe(b); return Array.from({ length: Math.max(x.length, y.length) }, (_, k) => TODOS.filter(d => x[k]?.includes(d) || y[k]?.includes(d))); };
  function normaliza(d) {
    d.refeicoes = d.refeicoes.map(o => ({ ...o, vasilhas: +o.vasilhas || +d.vasilhas || 1, ...(o.diretos && { diretos: o.diretos.map(x => ({ ...x, alimento: nomeAtual(x.alimento) })) }) })); delete d.vasilhas; if (d.ordem) d.ordem = d.ordem.map(nomeAtual); else delete d.ordem;
    d.itens.forEach(i => { if (i.dias || i.horas) i.grade = gradeDe(i); delete i.dias; delete i.horas; delete i.ciente;
      // Antes, a marca era do item em todas as refeições ou da refeição inteira.
      const g = i.grade || d.refeicoes.map((_, k) => k === Math.max(0, d.refeicoes.findIndex(o => !o.tipo)) ? TODOS : []);
      poeVespera(i, g.flatMap((_, k) => i.vespera === true || i.vespera?.includes?.(k) || d.refeicoes[k]?.vespera ? [k] : []), g); });
    d.refeicoes.forEach(o => delete o.vespera); return d;
  }
  const corte = i => i.corte || COMUM[grupo(i)] || "Inteiro";
  const nomeItem = i => { const c = CAT[grupo(i)]; return c?.media === i.alimento ? c.nome + " (média)" : i.alimento; };
  const lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0];
  const rotDias = d => d.length === 7 ? "todo dia" : d.length === 6 ? "todo dia, menos " + DIAS[TODOS.find(k => !d.includes(k))] : lista(d.map(k => DIAS[k]));
  const media = g => g < 1000 ? nf(g, g < 10 ? 1 : 0) + " g" : nf(g / 1000, 2) + " kg";
  // O contado sai com o nome da unidade: "1,5 feixe", "2 ¼ medidas de 0,5 g". No quadro da semana, os dois mais comuns ficam curtos: "2 ¼ med.", "2 un".
  const emMedida = i => i.gUn > 0 && grupo(i) === "Suplementos", nomeUn = i => Medidas.nome(i.alimento, i.gUn);
  // Presa inteira: { n, t, c } para a ficha de uma porção de g gramas. Com vários recintos, vai a escala no lugar do tamanho, porque o peso muda com o recinto.
  function presaDe(i, g, varios) {
    const p = Medidas.escala(i.alimento), l = Medidas.faixas(p).map(x => [x.c, x.de]);
    return varios ? { n: i.presas, t: p.t, l, ...(p.ate && { ate: p.ate }) } : { n: i.presas, t: p.t, c: tamanho(p, g / i.presas) };
  }
  const tamanho = (p, g) => { const w = Ficha.presaUma(g); return (!p.ate || w <= p.ate) && Medidas.faixas(p).findLast(x => x.de <= w)?.c || ""; };
  const plural = (n, t) => Ficha.conta(n, t.toLowerCase()), cadaUma = (n, g) => Ficha.cada(n, g);
  // A porção de cada refeição, sem arredondar.
  const cruas = x => Motor.porcoes(x.idealG, vezes(x.item), vasilhas(), 0, partes(x.item)).porcoes;
  // As porções de um item: [{ q: quem recebe ou em que refeição, g }]. Na dieta individual, a de cada animal.
  function porcoesDe(x) {
    const i = x.item, p = passoDe(i.presas ? i : { ...i, gUn: 0, presas: 1 }, D.precisao), g = grade(i), base = simula({ ...x, item: { ...i, gUn: 0, presas: 1 } }, D.precisao).porcoes, l = base.map((q, k) => ({ q: rot(k), g: q })).filter((_, k) => g[k].length);
    if (!D.recintos) return l;
    const cru = cruas(x).map((q, k) => ({ q: rot(k), g: q })).filter((_, k) => g[k].length), arr = v => Motor.arredondaCima(v, p);
    return D.individual ? D.recintos.flatMap(r => cru.map(o => ({ q: Recintos.rotulo(r), g: arr(o.g * Ficha.fator(Ficha.pesoBase(), r)) }))) : cru.map(o => ({ ...o, g: arr(o.g) }));
  }
  // Quantas presas servem para a porção, com o tamanho de cada caso. Só as que existem na escala, em todas as porções: [{ n, t }].
  function opcoesPresa(x, max = 12) {
    const p = Medidas.escala(x.item.alimento), l = p ? porcoesDe(x).filter(o => o.g > 0) : [], r = []; if (!l.length) return r;
    for (const n of [...(p.meia ? [.5, 1, 1.5] : [1]), ...Array.from({ length: Math.floor(max) - 1 }, (_, k) => k + 2)]) { // meia presa, só nas espécies em que se usa
      const cs = l.map(o => ({ ...o, c: tamanho(p, o.g / n) })); if (cs.some(o => !o.c)) continue;
      const por = new Map(); cs.forEach(o => { const k = o.c + "|" + o.g, y = por.get(k); if (!y) por.set(k, { ...o, qs: [o.q] }); else if (!y.qs.includes(o.q)) y.qs.push(o.q); });
      const v = [...por.values()]; r.push({ n, t: v.length === 1 ? `${plural(n, p.t)} ${v[0].c}` : plural(n, p.t), ...(v.length > 1 && { v: `${plural(n, p.t)} ${[...new Set(v.map(o => o.c))].join(" / ")}` }), s: v.map(o => (v.length > 1 ? `${lista(o.qs)}: ${o.c}, ` : "") + cadaUma(n, o.g)).join(" · ") });
    }
    return r;
  }
  function poePresas(i, n) { i.un = true; i.presas = n; delete i.gUn; delete i.gAntes; }
  // Presa inteira sem tamanho escolhido: o app mostra as possibilidades para a quantidade calculada, e o formulador escolhe.
  function pedeTamanho(x) {
    const i = x.item, p = Medidas.escala(i.alimento); if (!p || corte(i) !== "Inteiro" || i.tratador) return null;
    if (i.presas) { // a ficha já diz o tamanho: a observação antiga pode dizer outro
      const v = (D.obs || "").split("\n").filter(t => limpa(t).includes(limpa(p.t)) && /\d\s*g|\b[A-E][1-4]\b/i.test(t)); if (!v.length) return opcoesPresa(x, i.presas).some(o => o.n === i.presas) ? null : aviso("tamanho " + i.alimento, `${nomeItem(i)}: fora da escala de tamanho`, "Tamanho da presa", el("b", {}, `${plural(i.presas, p.t)} não ${i.presas > 1 ? "servem" : "serve"} mais para esta porção.`), " Escolha outra quantidade.", botoesPresa(x));
      return aviso("obsPresa " + i.alimento, `${p.t}: as observações também dizem um tamanho`, "Tamanho nas obs.", el("b", {}, `As observações também falam do tamanho: “${v.join("” e “")}”.`), " A ficha já mostra o tamanho e o peso.",
        el("div", {}, el("button", { "data-f": "obsPresa" + i.alimento, onclick: () => { const antes = D.obs, id = D.id; mudou(() => D.obs = antes.split("\n").filter(t => !v.includes(t)).join("\n").trim()); toast("Tirado das observações.", () => { if (D.id === id) mudou(() => D.obs = antes); }); } }, "Tirar das observações")));
    }
    if (i.gUn > 0) return null; // peso de uma, digitado
    const b = botoesPresa(x); return b && aviso("tamanho " + i.alimento, `${nomeItem(i)}: escolher o tamanho`, "Tamanho da presa", el("b", {}, `Que ${p.t.toLowerCase()} mandar?`), " Estes servem para a quantidade calculada.", b);
  }
  function botoesPresa(x) {
    // Um prato para o grupo: primeiro as quantidades que dão o mesmo para cada animal.
    const k = D.recintos ? 1 : Math.max(1, Math.round((+D.animais || 1) / Math.min(...horas(x.item).map(vas)))), todas = opcoesPresa(x, Math.max(12, 4 * k)), passo = Medidas.escala(x.item.alimento)?.meia ? .5 : 1, iguais = todas.filter(o => o.n / k % passo === 0), l = (iguais.length ? iguais : todas).slice(0, 4); if (!l.length) return null;
    return el("div", { cls: "presas" }, l.map(o => el("button", { "data-f": `presa${o.n}${x.item.alimento}`, onclick: () => mudou(() => poePresas(x.item, o.n)) }, o.t, el("small", {}, o.s))));
  }
  const quanto = (g, i, curto) => i.presas ? textoPresa(g, i, curto) : i.gUn > 0 ? contado(g / i.gUn, i, curto) : peso(g);
  function contado(n, i, curto) { const t = nomeUn(i), c = curto && { medida: "med.", unidade: "un" }[t]; return c ? `${emMedida(i) ? Ficha.fracao(n) : nf(n, 1)} ${c}` : Ficha.conta(n, t, emMedida(i) || !!Medidas.outra(i.alimento)) + (emMedida(i) && !curto ? ` de ${nf(i.gUn, 2)} g` : ""); }
  function textoPresa(g, i, curto) { const p = Medidas.escala(i.alimento), c = tamanho(p, g / i.presas); return curto ? `${Ficha.conta(i.presas, "").trim()} ${c || "un"}` : `${plural(i.presas, p.t)}${c ? " " + c : ""}, ${cadaUma(i.presas, g)}`; }
  // "2×16 g": duas refeições de 16 g. Quando muda de uma para outra: "1ª 500 g, 2ª 1 kg".
  function porcoes(l, i) {
    const u = l.map((p, k) => [p, k]).filter(x => x[0] > 0);
    return u.every(x => x[0] === u[0][0]) ? (u.length > 1 ? u.length + "×" : "") + quanto(u[0][0], i) : u.map(([p, k]) => rot(k) + " " + quanto(p, i)).join(", ");
  }
  const cada = g => g.some((d, k) => d.length && vas(k + 1) > 1) ? " por vasilha" : D.recintos ? " por animal" : D.animais > 1 ? " para o grupo" : "";
  const resumo = x => { const g = grade(x.item), v = g.filter(d => d.length).map(d => d.length); return porcoes(x.porcoes, x.item) + cada(g) + (v.every(n => n === 7) ? "" : v.every(n => n === v[0]) ? `, ${v[0]}x na semana` : `, ${v.reduce((a, b) => a + b)} vezes na semana`); };

  // A sugestão de arredondamento aparece até o formulador decidir o item, aceitando uma opção ou mexendo no quadro da semana.
  // Só volta se algo mudar no quadro 1, fora o nome. Mudar a proporção não a traz de volta.
  const doAnimal = () => JSON.stringify(["peso", "animais", "taxa", "tmb", "ajuste", "kcalFixa", "modelo", "recom"].map(k => String((k === "animais" && D.recintos ? "menor " + menorGrupo() : D[k]) ?? "")));
  const menorGrupo = () => Math.min(...D.recintos.map(x => x.n * (D.individual ? +Ficha.fator(Ficha.pesoBase(), x).toFixed(4) : 1))); // onde o arredondamento mais pesa
  const revisa = i => { i.revisto = doAnimal(); };

  /* ---------- conta ---------- */
  // O que seria pesado com outra precisão ou outra grade: { porcoes, media por dia }.
  const passoUn = (i, g = i.gUn) => g / Medidas.divide(i.alimento, g); // Lucas: a medida de suplemento e o fardo vão de quarto em quarto; a placa e o pintinho, inteiros; o resto, de meia em meia unidade
  const passoDe = (i, prec) => i.gUn > 0 ? passoUn(i) : i.precisao || (i.presas ? Math.min(prec || 5, 5) : prec); // a presa não é pesada na balança, e 10 em 10 g pularia tamanhos
  const folga = i => i.gUn > 0 && Medidas.ehFeixe(i.alimento) ? .1 : 0; // Lucas: o feixe pode ficar até 10% abaixo do ideal
  const simula = (x, prec, g = grade(x.item)) => Motor.porcoes(x.idealG, g.map(d => d.length), vasilhas(), passoDe(x.item, prec), partes(x.item, g), folga(x.item));
  const pesado = (x, prec) => simula(x, prec).media;
  // O mesmo, com a porção arredondada para baixo. Só para itens servidos por unidade, até 10% abaixo do ideal.
  function abaixo(x, g) {
    const t = partesOuIgual(x.item, g), p = passoDe(x.item), v = vasilhas(), l = g.map((d, k) => d.length ? Math.floor(+(x.idealG * 7 * t[k] / d.length / v[k] / p).toFixed(9)) * p : 0);
    return { porcoes: l, media: l.reduce((s, q, k) => s + q * v[k] * g[k].length, 0) / 7, ok: l.every((q, k) => q > 0 || !g[k].length) };
  }
  // Escolhe os dias mais vazios, para que os itens pequenos se alternem na semana.
  function escolheDias(i, n) {
    const ops = { 1: [[2], [4], [1], [3], [0]], 2: [[1, 4], [0, 3], [2, 5]], 3: [[1, 3, 5], [0, 2, 4]] }[n];
    const carga = TODOS.map(k => D.itens.filter(o => o !== i && o.inc > 0 && dias(o).length < 7 && dias(o).includes(k)).length);
    const peso = d => d.reduce((s, k) => s + carga[k], 0);
    return ops.reduce((a, b) => peso(b) < peso(a) ? b : a);
  }
  // Muda a parte do item para que o ideal seja alvoG por dia. A energia total fica igual e os outros cedem ou sobem na mesma proporção.
  function proporcao(x, r, alvoG) {
    const an = +D.animais || 1, come = y => (y.item.come || 100) / 100, c = y => y.idealG / an * come(y);
    const alvo = alvoG / an * come(x) * .998, K = r.itens.reduce((s, y) => s + c(y) * y.em, 0), resto = K - c(x) * x.em; // .998: folga para não cair no degrau de cima
    const f = resto > 0 ? (K - alvo * x.em) / resto : 0;
    if (!(f >= .9)) return null; // mexeria demais no restante da dieta
    const novo = r.itens.map(y => y === x ? alvo : c(y) * f), t = novo.reduce((s, v) => s + v, 0), tot = r.itens.reduce((s, y) => s + y.item.inc, 0);
    return novo.map(v => v / t * tot);
  }
  // Como ficam a energia e os nutrientes com uma opção, sem mudar a dieta. Mostra os que faltam agora ou passariam a faltar.
  function efeito(muda) {
    const d = structuredClone(D), ref = NUTS.filter(n => D.nuts.includes(n.col) && refNut(n) > 0 && !/Ca\/P|EM\/PB/.test(n.col)), a = calcula();
    return comDieta(d, () => {
      muda(d); const b = calcula(), t = v => nf(v, casas(v));
      const l = ref.filter(n => Math.min(a.nutriente(n.col), b.nutriente(n.col)) < refNut(n) * .995).slice(0, 3);
      return el("small", {}, [`energia ${nf(b.kcal / energia() * 100)}%`, ...l.map(n => { const x = t(a.nutriente(n.col)), y = t(b.nutriente(n.col)); return `${n.nome.toLowerCase()} ${x === y ? "" : x + " → "}${y}${n.un}`; })].join(" · "));
    });
  }
  // Suplemento em que o arredondamento dá 1,5 vez a dose ou mais. Fica até ser resolvido, mesmo com o item já revisto.
  // Só duas medidas (Lucas), que estão em Configurações: a de 2 g é o padrão, e a de 0,5 g fica para quando a de 2 g ainda daria 1,5 vez a dose ou mais. No máximo 5 por vez.
  // Quando o excesso é de até um quarto da medida pequena, não há o que melhorar.
    function doseAlta(x) {
    const i = x.item, vz = x.pesadoG / x.idealG; if (grupo(i) !== "Suplementos" || !(vz >= 1.5)) return null;
    const g = grade(i).map(d => d.length), v = vasilhas(), conta = m => Motor.porcoes(x.idealG, g, v, passoUn(i, m), partes(i));
    if ((x.pesadoG - x.idealG) * 7 / g.reduce((s, n, k) => s + n * v[k], 0) <= passoUn(i, Medidas.suplemento().at(-1)) + 1e-9) return null;
    const m = Medidas.suplemento().find(m => { const q = conta(m); return (m === Medidas.suplemento().at(-1) || q.media / x.idealG < 1.5) && q.media < x.pesadoG - 1e-9 && Math.max(...q.porcoes) <= 5 * m; });
    return aviso("dose " + i.alimento, `${nomeItem(i)}: ${nf(vz, 1)} vezes a dose`, `Dose ${nf(vz, 1)}×`, el("b", {}, `${nomeItem(i)}: o arredondamento dá ${nf(vz, 1)} vezes a dose calculada.`), ` São ${porcoes(x.porcoes, i)}${cada(grade(i))}. `,
      m ? el("div", {}, el("button", { "data-f": "dose" + i.alimento, onclick: () => mudou(() => { i.un = true; i.gUn = m; i.med = "g"; revisa(i); }) }, "Servir " + porcoes(conta(m).porcoes, { ...i, gUn: m }))) : "Para acertar, use uma medida maior, em unidade, ou sirva em menos dias.");
  }
  // Vários recintos: em quais o arredondamento para cima passa de 30%. Se o ideal de 1 animal está logo acima de um número redondo, propõe acertar a proporção:
  // 5,01 g por animal viram 10, 15 e 20 g para 1, 2 e 3 animais; com 5 g, são 5, 10 e 15.
  function emRecintos(x, r) {
    const i = x.item, p = passoDe(i, D.precisao), g = grade(i), v = g.map(d => d.length), t = partes(i), gs = D.individual ? D.recintos.map(y => ({ n: 1, t: Recintos.rotulo(y), f: Ficha.fator(Ficha.pesoBase(), y) })).sort((a, b) => a.f - b.f) : [...new Set(D.recintos.map(y => y.n))].sort((a, b) => a - b).map(n => ({ n, f: 1 })); if (i.revisto === doAnimal() || !(x.idealG > 0) || i.tratador) return null;
    const conta = (ideal, n, passo = p) => Motor.porcoes(ideal * n, v, D.refeicoes.map(o => o.porAnimal ? n : +o.vasilhas || 1), passo, t);
    // Na mesma porção para todos, a medida de suplemento é arredondada por animal, e o recinto recebe um múltiplo dela.
    const umSo = !D.individual, porUm = umSo && emMedida(i), cadaUm = ideal => gs.map(o => ({ ...o, n: 1, t: "cada animal", ideal }));
    const pesam = (ideal, passo = p, med = emMedida(i)) => (med && umSo ? cadaUm(ideal).map(o => ({ ...o, q: Motor.porcoes(ideal, v, vasilhas(), passo, t) })) : gs.map(o => ({ ...o, q: conta(ideal * o.f, o.n, passo), ideal: ideal * o.f }))).filter(o => o.q.media / (o.ideal * o.n) > 1.3), l = pesam(x.idealG); if (!l.length) return null;
    const uma = Math.min(...(porUm ? x.porcoes : cruas(x)).filter(q => q > 0)), alvo = Math.floor(+(uma / (p / 2)).toFixed(6)) * p / 2, meta = x.idealG * alvo / uma, prop = alvo > 0 && uma > alvo && uma / alvo <= 1.05 && proporcao(x, r, meta), melhora = prop && pesam(meta).length < l.length;
    const soma = l => l.reduce((s, o) => s + o.q.media / o.ideal / o.n, 0), sup = grupo(i) === "Suplementos" && Medidas.suplemento().map(m => ({ m, l: pesam(x.idealG, passoUn(i, m), true) })).find(o => (o.m === Medidas.suplemento().at(-1) || o.l.every(y => y.q.media / (y.ideal * y.n) < 1.5)) && soma(o.l) < soma(l) - .01);
    const muitos = l => l[0].t === "cada animal" ? [diz(l[0])] : l.length > 4 ? [...l.slice(0, 3).map(diz), `mais ${l.length - 3} animais também passam de 30%`] : l.map(diz), menores = D.individual ? "animais menores" : "recintos menores";
    const diz = o => `${o.t ? o.t : o.n === 1 ? "1 animal" : o.n + " animais"}: ${nf((o.q.media / (o.ideal * o.n) - 1) * 100)}% a mais`;
    return aviso("arredondamento " + i.alimento, `${nomeItem(i)}: arredondamento alto${porUm ? "" : " nos " + menores}`, D.individual ? "Animal pequeno" : porUm ? "Arredondamento" : "Recinto pequeno", el("b", {}, `${nomeItem(i)}: o arredondamento pesa${porUm ? "" : " nos " + menores}.`), ` O ideal é ${peso1(uma)} por animal${D.refeicoes.length > 1 ? " em cada vez" : ""}. Com ${muitos(l).join("; com ")}.`,
      melhora ? el("div", {}, el("button", { "data-f": "acerta" + i.alimento, onclick: () => mudou(() => r.itens.forEach((y, k) => y.item.inc = prop[k])) }, `Acertar para ${peso1(alvo)} por animal`), el("small", {}, pesam(meta).length ? "Continua alto só com " + muitos(pesam(meta)).join("; com ") : D.individual ? "Resolve para todos" : "Resolve em todos os recintos")) : null,
      sup ? el("div", {}, el("button", { "data-f": "medida" + i.alimento, onclick: () => mudou(() => { i.un = true; i.gUn = sup.m; i.med = "g"; }) }, `Servir em ${nomeUn({ ...i, gUn: sup.m })} de ${nf(sup.m, 1)} g`)) : null,
      el("div", {}, el("button", { "data-f": "fica" + i.alimento, onclick: () => mudou(() => revisa(i)) }, "Deixar assim")));
  }
  const peso1 = g => g < 100 ? nf(g, 2) + " g" : peso(g);
  // O arredondamento pesa demais neste item: propõe o que se faz na prática, servir em menos dias ou acertar a proporção.
  // Item por unidade (feixe, ovo): se a meia unidade de baixo fica até 10% abaixo do ideal, ela vem primeiro. Suplemento nunca é reduzido.
  function sugestao(x, r) {
    if (D.recintos) return emRecintos(x, r);
    if (jaViu("dose " + x.item.alimento)) return null; const dose = doseAlta(x); if (dose) return dose;
    const i = x.item, un = i.gUn > 0, atual = x.pesadoG / x.idealG - 1; if (!(atual > .3) || i.revisto === doAnimal()) return null;
    const g0 = grade(i), h0 = horas(i), n0 = dias(i).length, N = D.refeicoes.length, uma = [h0.reduce((a, b) => vas(b) < vas(a) ? b : a)], varias = h0.length > 1 && !i.parte && !h0.some(h => D.refeicoes[h - 1].tipo); // enriquecimento e divisão escolhida não somem por sugestão
    const op = (n, h) => ({ d: n < n0 ? escolheDias(i, n) : null, junta: h.length < h0.length, h, g: n < n0 ? monta(h, escolheDias(i, n), N) : h.length < h0.length ? monta(h, dias(i), N) : g0 });
    const ops = [...(varias ? [op(n0, uma)] : []), ...(i.inc > 20 ? [] : [3, 2, 1].filter(n => n < n0).flatMap(n => varias ? [op(n, h0), op(n, uma)] : [op(n, h0)]))];
    const desvio = q => q.media / x.idealG - 1, pc = s => `${nf(Math.abs(s) * 100)}% ${s < 0 ? "abaixo" : "acima"} do ideal`;
    const texto = (o, q) => `Servir ${porcoes(q.porcoes, i)}${cada(o.g)}` + (o.junta ? ` só na ${longo(o.h[0] - 1)}` : "") + (o.d ? `, ${o.d.length === 1 ? "1 vez" : o.d.length + " vezes"} na semana (${rotDias(o.d)})` : "");
    const poe = (d, o, p, q) => { const it = d.itens.filter(y => y.inc > 0 && ALIM[y.alimento]), k = r.itens.indexOf(x); if (o && o.g !== g0) poeGrade(it[k], o.g.map(d => d.slice()));
      if (q && it[k].parte) it[k].parte = q.porcoes.map((b, z) => b * vas(z + 1) * o.g[z].length / 7 / q.media); // a divisão acompanha as unidades inteiras
      if (p) it.forEach((y, z) => y.inc = p[z]); };
    const bt = (f, t, por, ver) => el("div", {}, el("button", { "data-f": f + i.alimento, onclick: () => mudou(() => { por(D); revisa(D.itens.find(y => y.alimento === i.alimento)); }) }, t), ver && efeito(por));
    const cima = ops.map(o => ({ ...o, q: simula(x, D.precisao, o.g) })).map(o => ({ ...o, s: desvio(o.q) }));
    const m = cima.find(o => o.s <= .15) || cima.filter(o => o.s < atual - .1).sort((a, b) => a.s - b.s)[0], l = [];
    if (un && grupo(i) !== "Suplementos") {
      const b = [{ g: g0, h: h0 }, ...ops].map(o => ({ ...o, q: abaixo(x, o.g) })).find(o => o.q.ok && desvio(o.q) >= -.1 && desvio(o.q) <= 0), p = b && proporcao(x, r, b.q.media);
      if (p) l.push(bt("su", `${texto(b, b.q)}: ${pc(desvio(b.q))}`, d => poe(d, b, p, b.q), true));
    }
    if (m && !(l.length && m.s > .15)) l.push(bt("sd", texto(m, m.q) + (un ? ": " + pc(m.s) : ""), d => poe(d, m), un));
    if (un) l.push(bt("sc", `Deixar ${porcoes(x.porcoes, i)}: ${pc(atual)}`, () => {}, true));
    else {
      const v = vasilhas(), nv = vezes(i), t = partesOuIgual(i); // nenhuma refeição passa do que já é pesado
      const cabe = Math.min(...x.porcoes.map((p, k) => nv[k] ? p * v[k] * nv[k] / t[k] : Infinity)) / 7, p = cabe > x.idealG && proporcao(x, r, cabe);
      if (p) l.push(bt("sp", `Manter ${porcoes(x.porcoes, i)}${cada(g0)} e subir para ${nf(p[r.itens.indexOf(x)], 1)}% da dieta`, d => poe(d, null, p)));
    }
    return l.length ? aviso("arredondamento " + i.alimento, `${nomeItem(i)}: ${atual >= 2 ? nf(1 + atual) + " vezes o ideal" : nf(atual * 100) + "% acima do ideal"}`, atual >= 2 ? `Item ${nf(1 + atual)}× o ideal` : `Item +${nf(atual * 100)}%`, el("b", {}, `${nomeItem(i)}: o arredondamento dá ${media(x.pesadoG)} por dia`), ` ${D.animais > 1 ? `para os ${D.animais} animais ` : ""}e o ideal é ${x.idealG < 1000 ? nf(x.idealG, 1) + " g" : media(x.idealG)}.`, l) : null;
  }

  /* ---------- mudanças, sempre com desfazer ---------- */
  function muda(f, msg) {
    const antes = JSON.stringify([D.itens, D.refeicoes, D.ordem]), id = D.id; mudou(f);
    toast(typeof msg === "function" ? msg() : msg, () => { if (D.id === id) mudou(() => { [D.itens, D.refeicoes, D.ordem] = JSON.parse(antes); if (!D.ordem) delete D.ordem; }); });
  }
  function marca(alimento, k, ds, liga) {
    const fx = doId(alimento);
    if (fx) { const n = TODOS.filter(d => ds.includes(d) ? liga : fx.direto.dias.includes(d)); if (n.length) return mudou(() => fx.direto.dias = n); pedeDesenho(); return toast("Deixe pelo menos um dia. Para tirar o alimento, use o ✕."); }
    const i = D.itens.find(y => y.alimento === alimento), g = grade(i), entrou = !g[k].length && grupo(i) === "Ração", p = () => { const x = calcula()?.itens.find(y => y.item === i); return x ? porcoes(x.porcoes, i) : ""; }, a = p();
    g[k] = TODOS.filter(d => ds.includes(d) ? liga : g[k].includes(d));
    if (!g.some(d => d.length)) { pedeDesenho(); return toast("Deixe pelo menos um dia. Para tirar da dieta, use o quadro 2."); }
    muda(() => { poeGrade(i, g); if (entrou) marcaVespera(i, k, true); revisa(i); }, () => { const b = p(); return a === b ? `${nomeItem(i)}: a porção continua ${b}.` : `${nomeItem(i)}: de ${a} para ${b}, para manter a média da semana.`; });
  }
  // ordem: posição atual de cada refeição, já na ordem nova. Itens e divisão acompanham.
  function reordena(ordem, msg) {
    const passa = l => ordem.map(k => l[k]);
    muda(() => { dividindo = null; D.itens.forEach(i => { i.grade = passa(grade(i)); if (i.vespera) i.vespera = ordem.flatMap((k, z) => i.vespera.includes(k) ? [z] : []); if (i.parte) i.parte = passa(D.refeicoes.map((_, k) => i.parte[k] || 0)); }); D.refeicoes = passa(D.refeicoes); }, msg);
  }
  function moveRefeicao(de, para) { const o = D.refeicoes.map((_, k) => k); o.splice(para, 0, o.splice(de, 1)[0]); reordena(o, "Ordem alterada."); }
  // Pelo preparo e, no empate, pela oferta. Sem horário vai para o fim.
  function ordenaPreparo() {
    const h = (k, c) => (c === "prep" && !todaVespera(k) ? "1" : "0") + (D.refeicoes[k][c] || "99"), o = D.refeicoes.map((_, k) => k).sort((a, b) => h(a, "prep").localeCompare(h(b, "prep")) || h(a, "oferta").localeCompare(h(b, "oferta")) || a - b);
    if (o.every((k, z) => k === z)) toast("As refeições já estão na ordem de preparo."); else reordena(o, "Refeições na ordem de preparo.");
  }
  // Refeições fora da ordem de preparo: { posição: aviso }. Aponta o menor número delas; as outras já formam uma sequência certa.
  function foraDeOrdem() {
    const l = D.refeicoes.flatMap((o, k) => o.prep && !todaVespera(k) && !soTratador(k) ? [{ k, h: o.prep }] : []), melhor = (a, b) => b.length > a.length || b.length === a.length && b.length && b.at(-1).h < a.at(-1).h ? b : a;
    const de = k => D.refeicoes[k].tipo ? "do " + rot(k).toLowerCase() : "da " + longo(k), fim = []; l.forEach((x, z) => fim.push([...fim.slice(0, z).filter(s => s.at(-1).h <= x.h).reduce(melhor, []), x]));
    const certas = fim.reduce(melhor, []), r = {};
    l.filter(x => !certas.includes(x)).forEach(x => { const d = l.find(y => y.k > x.k && y.h < x.h), a = l.find(y => y.k < x.k && y.h > x.h); r[x.k] = `Preparo ${d ? "depois" : "antes"} ${de((d || a).k)}`; });
    return r;
  }
  // Quem só estava na refeição retirada passa para a primeira que sobrar. A quantidade fixa de uma refeição comum (o sal) também; a do enriquecimento sai com ele.
  function passaDiretos(o) {
    const n = D.refeicoes[normal()], an = +D.animais || 1, porAn = x => x.grupo ? x.g / an : x.g || 0; if (o.tipo || !o.diretos || n.tipo) return;
    n.diretos = n.diretos || []; o.diretos.forEach(x => { const ja = n.diretos.find(y => y.alimento === x.alimento); if (!ja) return n.diretos.push(x);
      if (!ja.grupo === !x.grupo) ja.g = (ja.g || 0) + (x.g || 0); else { ja.g = porAn(ja) + porAn(x); delete ja.grupo; } ja.dias = TODOS.filter(d => ja.dias.includes(d) || x.dias.includes(d)); });
  }
  function tiraRefeicao(k) {
    const nome = longo(k), gs = D.itens.map(grade), o = D.refeicoes[k];
    muda(() => { dividindo = null; D.refeicoes = D.refeicoes.filter((_, z) => z !== k); passaDiretos(o); D.itens.forEach((i, z) => { const g = gs[z], [d] = g.splice(k, 1), mudou = !g.some(q => q.length), antes = mudou && naVespera(i, k); if (mudou) g[normal()] = d; i.parte?.splice(k, 1); if (i.vespera) i.vespera = i.vespera.filter(z => z !== k).map(z => z > k ? z - 1 : z); poeGrade(i, g); if (antes) marcaVespera(i, normal(), true); }); }, nome + ": retirado do manejo.");
  }

  /* ---------- ordem dos itens ---------- */
  // Os alimentos que a cozinha prepara, na ordem da ficha: a arrastada ou a automática.
  function sequencia() {
    const c = i => CATS.findIndex(c => c.id === grupo(i)), l = D.refeicoes.flatMap((_, k) => daCozinha(k).sort((a, b) => c(a) - c(b)).map(i => ({ nome: i.alimento, ant: naVespera(i, k), seco: Ficha.SECO[grupo(i)] })));
    return Ficha.sequencia(l, D.ordem);
  }
  // Põe o alimento a antes ou depois do alimento b, em todas as refeições.
  function moveItem(a, b, depois) {
    const l = sequencia().filter(n => n !== a), k = l.indexOf(b); if (k < 0) return; l.splice(k + depois, 0, a); if (l.join("|") === sequencia().join("|")) return;
    muda(() => { D.ordem = l; }, D.refeicoes.length > 1 ? "Ordem alterada, em todas as refeições." : "Ordem alterada.");
  }

  /* ---------- quanto de cada item em cada refeição ---------- */
  let dividindo = null; // { id, a: alimento, k: refeição em que foi aberto, mao: refeições já digitadas, da mais antiga para a mais nova }
  // O valor digitado vale. A diferença vai para as refeições ainda não digitadas; se não couber, para a digitada há mais tempo.
  function divide(i, k, v) {
    const at = horas(i).map(h => h - 1), p = partesOuIgual(i), min = .01; if (!(v > 0)) return toast("Para tirar o item da refeição, use o ✕.");
    p[k] = Math.min(v, 1 - min * (at.length - 1)); const mao = dividindo.mao.filter(z => z !== k && at.includes(z)), solta = at.filter(z => z !== k && !mao.includes(z));
    const resta = () => 1 - p[k] - mao.reduce((s, z) => s + p[z], 0);
    while (!solta.length || resta() < min * solta.length - 1e-9) solta.push(mao.shift());
    const r = resta(), s = solta.reduce((t, z) => t + p[z], 0), folga = r - min * solta.length;
    solta.forEach(z => p[z] = min + folga * p[z] / s); dividindo.mao = [...mao, k];
    muda(() => { i.grade = grade(i); i.parte = p; revisa(i); }, () => `${nomeItem(i)}: ${porcoes(calcula().itens.find(x => x.item === i).porcoes, i)}.`);
  }
  function painel(x, k) {
    const i = x.item, p = partesOuIgual(i), at = horas(i).map(h => h - 1);
    return el("div", { cls: "divide", role: "group", "aria-label": `Quanto de ${nomeItem(i)} vai em cada refeição` },
      el("div", { cls: "partes" }, at.map(z => el("label", {}, rot(z), el("span", { cls: "pc" }, el("input", { cls: "sel", "data-f": `parte${z}${i.alimento}`, inputmode: "decimal", autocomplete: "off", value: nf(p[z] * 100, 1), onchange: e => { divide(i, z, lerNum(e.target.value) / 100); pedeDesenho(); } }), "%")))),
      el("div", { cls: "maisrf" }, i.parte ? el("button", { cls: "lnk", "data-f": "igual", onclick: () => { dividindo.mao = []; muda(() => { delete i.parte; revisa(i); }, `${nomeItem(i)}: partes iguais.`); } }, "Partes iguais") : null,
        el("button", { cls: "lnk", "data-f": "fechaparte", onclick: () => { dividindo = null; pedeDesenho(); } }, "Pronto")));
  }

  /* ---------- arrastar ---------- */
  // Refeições: durante o arraste só os cabeçalhos aparecem, para caber na tela. No teclado, setas para cima e para baixo.
  function arrasta(ev, k) {
    if (ev.button) return; ev.preventDefault();
    const bl = ev.currentTarget.closest(".rf"), pai = bl.parentNode, pega = ev.currentTarget, y0 = ev.clientY; let on = false, folga = 0;
    const segue = y => {
      bl.style.transform = "";
      for (let p; (p = bl.previousElementSibling) && y < p.getBoundingClientRect().top + p.offsetHeight / 2;) bl.after(p);
      for (let n; (n = bl.nextElementSibling) && y > n.getBoundingClientRect().top + n.offsetHeight / 2;) bl.before(n);
      bl.style.transform = `translateY(${y - folga - bl.getBoundingClientRect().top}px)`;
    };
    const move = e => {
      if (e.pointerId !== ev.pointerId) return;
      if (!on) { if (Math.abs(e.clientY - y0) < 6) return; on = true; const a = pega.getBoundingClientRect().top; folga = y0 - a + pega.getBoundingClientRect().top - bl.getBoundingClientRect().top; pai.classList.add("arrastando"); bl.classList.add("pego"); scrollBy(0, pega.getBoundingClientRect().top - a); }
      const m = 70; if (e.clientY < m + 50) scrollBy(0, -12); else if (e.clientY > innerHeight - m) scrollBy(0, 12);
      segue(e.clientY);
    };
    const fim = e => {
      if (e.pointerId !== ev.pointerId) return;
      removeEventListener("pointermove", move); removeEventListener("pointerup", fim); removeEventListener("pointercancel", fim);
      const para = [...pai.children].indexOf(bl); pai.classList.remove("arrastando"); bl.classList.remove("pego"); bl.style.transform = "";
      if (on && para !== k && e.type === "pointerup") moveRefeicao(k, para); else if (on) desenha(); else toast("Segure e arraste para mudar a ordem.");
    };
    addEventListener("pointermove", move); addEventListener("pointerup", fim); addEventListener("pointercancel", fim);
  }
  // Itens: uma linha mostra onde ele vai entrar. No teclado, setas para cima e para baixo.
  function arrastaItem(ev, a) {
    if (ev.button) return; ev.preventDefault();
    const nm = ev.currentTarget.closest(".nm"), gr = nm.parentNode, ls = [...gr.querySelectorAll(".nm[data-o]")], de = ls.indexOf(nm), y0 = ev.clientY, risco = el("div", { cls: "risco" }); let on = false, para = de;
    const topo = k => k < ls.length ? ls[k].getBoundingClientRect().top : fimDe(ls.at(-1));
    // Até onde vai o último item, com as linhas de baixo dele (a quantidade, a divisão).
    const fimDe = n => { let b = n.getBoundingClientRect().bottom; for (let e = n.nextElementSibling; e && !e.classList.contains("nm") && e !== risco; e = e.nextElementSibling) b = Math.max(b, e.getBoundingClientRect().bottom); return b + 4; };
    const move = e => {
      if (e.pointerId !== ev.pointerId) return;
      if (!on) { if (Math.abs(e.clientY - y0) < 6) return; on = true; nm.classList.add("pegoItem"); gr.classList.add("arrastandoItem"); gr.append(risco); }
      if (e.clientY < 120) scrollBy(0, -12); else if (e.clientY > innerHeight - 70) scrollBy(0, 12);
      para = ls.findIndex((_, k) => e.clientY < (topo(k) + topo(k + 1)) / 2); if (para < 0) para = ls.length;
      risco.style.top = topo(para) - gr.getBoundingClientRect().top - 4 + "px";
    };
    const fim = e => {
      if (e.pointerId !== ev.pointerId) return;
      removeEventListener("pointermove", move); removeEventListener("pointerup", fim); removeEventListener("pointercancel", fim);
      nm.classList.remove("pegoItem"); gr.classList.remove("arrastandoItem"); risco.remove();
      if (!on) toast("Segure e arraste para mudar a ordem."); else if (e.type === "pointerup" && para !== de && para !== de + 1) para ? moveItem(a, ls[para - 1].dataset.o, 1) : moveItem(a, ls[0].dataset.o, 0);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", fim); addEventListener("pointercancel", fim);
  }
  // Dias: um toque muda um dia; segurando e passando por cima, muda vários do mesmo item.
  function pinta(ev, alimento, k, liga) {
    if (ev.button) return; const linha = ev.currentTarget.parentNode, ds = new Set();
    if (ev.currentTarget.hasPointerCapture?.(ev.pointerId)) ev.currentTarget.releasePointerCapture(ev.pointerId);
    const por = b => { if (b?.dataset.d && b.parentNode === linha && b.dataset.k === String(k) && b.dataset.a === alimento) { ds.add(+b.dataset.d); b.setAttribute("aria-pressed", String(liga)); } }; por(ev.currentTarget);
    const move = e => { if (e.pointerId === ev.pointerId) por(document.elementFromPoint(e.clientX, e.clientY)?.closest(".dia")); };
    const fim = e => { if (e.pointerId !== ev.pointerId) return; removeEventListener("pointermove", move); removeEventListener("pointerup", fim); removeEventListener("pointercancel", fim); if (e.type === "pointerup") marca(alimento, k, [...ds], liga); else desenha(); };
    addEventListener("pointermove", move); addEventListener("pointerup", fim); addEventListener("pointercancel", fim);
  }

  const marcaVespera = (i, k, liga) => i.direto ? liga ? i.direto.vespera = true : delete i.direto.vespera : poeVespera(i, liga ? [...(i.vespera || []), k] : (i.vespera || []).filter(z => z !== k));

  /* ---------- tela ---------- */
  const hora = (k, c, rot) => el("label", { cls: "c" }, rot, el("input", { type: "time", "data-f": c + k, value: D.refeicoes[k][c], onchange: e => mudou(() => D.refeicoes[k][c] = e.target.value) }));
  // O Ciente da ordem de preparo vale para os horários como estão: se mudarem e continuarem fora de ordem, o aviso volta.
  const chaveOrdem = () => "ordem " + D.refeicoes.map(o => o.prep).join(), ordemAvisada = () => jaViu(chaveOrdem()) ? {} : foraDeOrdem();
  const semPeso = i => emUn(i) && !(i.gUn > 0) && !i.presas && !jaViu("peso " + i.alimento);
  // Vários recintos: quantas vasilhas em cada um, ou uma para cada animal.
  const lista2 = k => { const o = D.refeicoes[k], n = +o.vasilhas || 1; return el("label", { cls: "c", title: "Em cada recinto" }, "Vasilhas", el("select", { "data-f": "vasilhas" + k, onchange: e => mudou(() => { if (e.target.value === "a") { o.porAnimal = true; o.vasilhas = 1; } else { delete o.porAnimal; o.vasilhas = +e.target.value; } }) },
    [...new Set([1, 2, 3, 4, n])].sort((a, b) => a - b).map(q => el("option", { value: q, selected: !o.porAnimal && q === n }, String(q))), el("option", { value: "a", selected: !!o.porAnimal }, "1/animal"))); };
  let visto = { id: null, t: {} }; // porções da última tela, para destacar o que mudou
  // Com vários recintos, o que a ficha manda pesar, quando não é o mesmo que está no quadro: "Na ficha: 2 animais 155 g · 3 animais 230 g".
  function naFicha(x, k) {
    if (!D.recintos || x.item.tratador || !(x.porcoes[k] > 0)) return null;
    const l = Ficha.servidas(x, k); if (l.every(o => Math.abs(o.g - x.porcoes[k]) < 1e-6)) return null;
    const m = new Map(); l.forEach(o => { const t = x.item.presas ? Ficha.pesa(o.g) : x.item.gUn > 0 ? quanto(o.g, x.item, true) : Ficha.pesa(o.g); m.set(t, [...(m.get(t) || []), o.t]); });
    const vs = !D.refeicoes[k].porAnimal && +D.refeicoes[k].vasilhas > 1;
    return el("div", { cls: "nf" }, "Na ficha: " + [...m].map(([t, q]) => (D.individual && m.size === 1 && q.length > 1 ? "cada animal" : lista(q)) + " " + t).join(" · ") + (vs ? ", em cada vasilha" : ""));
  }
  function quadro(todos) {
    const seq = sequencia(), lugar = x => x.item.tratador ? 1e4 : seq.indexOf(x.item.alimento) + 1 || 1e3; // o que a cozinha não prepara fica por último
    const l = todos.filter(x => !x.item.direto);
    const novo = {}, an = +D.animais || 1, antes = visto.id === D.id ? visto.t : null, so = D.refeicoes.length === 1;
    const kcal = (k, d) => todos.reduce((s, x) => s + (grade(x.item)[k].includes(d) ? x.porcoes[k] * vas(k + 1) / an * (x.item.come || 100) / 100 * x.em : 0), 0) / energia() * 100;
    const en = D.refeicoes.map((_, k) => TODOS.map(d => kcal(k, d))), linhaEn = (rot, v, cls) => [el("div", { cls: "nm " + cls }, rot), v.map(e => el("div", { cls: "en " + cls }, nf(e) + "%"))];
    const fora = ordemAvisada(), refs = D.refeicoes.map((o, k) => {
      const v = vas(k + 1), fx = fixos(k).map(i => todos.find(x => x.item.direto === i.direto) || { item: i, porcoes: [] }), dentro = [...l.filter(x => vezes(x.item)[k]), ...fx].sort((a, b) => lugar(a) - lugar(b)), cozinha = dentro.filter(x => !x.item.tratador), moveis = cozinha.filter(x => seq.includes(x.item.alimento)), pega = moveis.length > 1, toda = todaVespera(k), faltam = l.filter(x => !vezes(x.item)[k] && !fx.some(y => y.item.alimento === x.item.alimento));
      return el("div", { cls: "rf " + (o.tipo || "") + (fora[k] ? " desordem" : "") },
        el("div", { cls: "cabeca" }, el("div", { cls: "tipo" }, so ? el("b", {}, longo(k)) : el("button", { cls: "pega", "data-f": "pega" + k, "aria-label": `${longo(k)}. Arraste ou use as setas para mudar a ordem`, onpointerdown: e => arrasta(e, k), onkeydown: e => { const p = k + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0); if (p !== k && D.refeicoes[p]) { e.preventDefault(); moveRefeicao(k, p); } } }, el("span", { "aria-hidden": "true" }, "⠿"), longo(k)), o.tipo ? el("small", {}, "preparo separado") : null, fora[k] ? [el("small", { cls: "fora" }, fora[k]), bCiente(chaveOrdem())] : null,
          dentro.length && !cozinha.length ? el("small", { cls: "trat" }, "Só tratador, fora da ficha") : el("button", { cls: "vesp", "data-f": "vesp" + k, "aria-pressed": String(toda), "aria-label": "Preparar tudo na véspera: " + longo(k), onclick: () => mudou(() => cozinha.forEach(x => marcaVespera(x.item, k, !toda))) }, "Tudo na véspera"),
          cozinha.length && !D.semEtiqueta && !D.padrao ? el("button", { cls: "vesp", "data-f": "etq" + k, "aria-pressed": String(!o.semEtiqueta), "aria-label": "Imprimir etiquetas: " + longo(k), onclick: () => mudou(() => { if (o.semEtiqueta) delete o.semEtiqueta; else o.semEtiqueta = true; }) }, "Etiquetas") : null),
        el("div", { cls: "ref" + (D.recintos ? " varios" : "") },
          hora(k, "prep", "Preparo"), hora(k, "oferta", "Oferta"), D.recintos ? lista2(k) : campo("Vasilhas", "vasilhas" + k, v, t => { D.refeicoes[k].vasilhas = Math.max(1, Math.round(lerNum(t))); delete D.refeicoes[k].porAnimal; }),
          so ? el("span") : el("button", { cls: "x", "aria-label": `Retirar: ${longo(k)}`, onclick: () => tiraRefeicao(k) }, "✕"))),
        el("div", { cls: "grade", role: "group", "aria-label": longo(k) },
          el("div", { cls: "nm cab" }, el("span", {}, v > 1 ? "Por vasilha" : D.recintos ? "Por animal" : an > 1 ? "Para o grupo" : ""), cozinha.length ? el("span", { cls: "vp" }, "Véspera") : null), DIAS.map(d => el("div", { cls: "en cab" }, d)),
          dentro.map(x => {
            const i = x.item, fi = id(i), g = grade(i), q = x.porcoes[k] > 0 ? quanto(x.porcoes[k], i, true) : "–", [, n, u] = q.match(/^([^ ]+) ?(.*)$/), ch = k + "|" + fi; novo[ch] = q; const mexeu = antes && antes[ch] && antes[ch] !== q;
            const varias = horas(i).length > 1, aberto = varias && dividindo?.id === D.id && dividindo.a === i.alimento && dividindo.k === k;
            const z = pega ? moveis.indexOf(x) : -1, vizinho = p => { const y = moveis[z + p]; if (y) moveItem(i.alimento, y.item.alimento, p > 0 ? 1 : 0); };
            return [el("div", { cls: "nm", "data-o": z >= 0 ? i.alimento : null }, z >= 0 ? el("button", { cls: "pega", "data-f": `ord${k}${fi}`, title: "Arraste para mudar a ordem na ficha", "aria-label": `${nomeItem(i)}, ${longo(k)}. Arraste ou use as setas para mudar a ordem na ficha`, onpointerdown: e => arrastaItem(e, i.alimento), onkeydown: e => { const p = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (p) { e.preventDefault(); vizinho(p); } } }, "⠿") : pega ? el("i", { cls: "semPega" }) : null, el("span", {}, nomeItem(i), i.tratador ? [" ", el("em", { cls: "etq" }, "Tratador")] : null),
              varias ? el("button", { cls: "parte", "data-f": `div${k}${i.alimento}`, "aria-expanded": String(aberto), "aria-label": `${nomeItem(i)}: ${nf(partesOuIgual(i)[k] * 100)}% em ${longo(k)}. Mudar a divisão`, onclick: () => { dividindo = aberto ? null : { id: D.id, a: i.alimento, k, mao: [] }; pedeDesenho(); } }, nf(partesOuIgual(i)[k] * 100) + "%") : null,
              varias ? el("button", { cls: "tira", "data-f": `tira${k}${i.alimento}`, "aria-label": `Tirar ${nomeItem(i)} de: ${longo(k)}`, onclick: () => marca(i.alimento, k, TODOS, false) }, "✕") : i.direto ? el("button", { cls: "tira", "data-f": "tira" + fi, "aria-label": `Tirar ${nomeItem(i)} de: ${longo(k)}`, onclick: () => tiraDireto(i) }, "✕") : null,
              i.tratador ? el("span", { cls: "vp vazia" }) : el("label", { cls: "vp" }, el("input", { type: "checkbox", "data-f": `vespi${k}${fi}`, "aria-label": `${nomeItem(i)}, ${longo(k)}: preparar na véspera`, checked: naVespera(i, k), onchange: e => mudou(() => marcaVespera(i, k, e.target.checked)) }), el("em", {}, "Véspera"))),
              TODOS.map(d => { const on = g[k].includes(d); return el("button", { cls: "dia" + (on && mexeu ? " mexeu" : ""), "data-f": `d${k}${d}${fi}`, "data-d": d, "data-k": k, "data-a": fi, "aria-pressed": String(on), "aria-label": `${nomeItem(i)}, ${NOMEDIA[d]}, ${longo(k)}` + (on ? ": " + q : ": não vai"), onpointerdown: e => pinta(e, fi, k, !on), onclick: e => { if (!e.detail) marca(fi, k, [d], !on); } }, on ? [el("b", {}, n), " " + u] : "+"); }), i.direto && !x.a ? null : naFicha(x, k), aberto ? painel(x, k) : i.direto ? linhaQtd(i, x.a && x) : null];
          }),
          dentro.length && !so ? linhaEn("Energia da refeição", en[k], "aux") : null),
        o.tipo ? el("button", { cls: "btn incluiDir", "data-f": "inclui" + k, onclick: () => incluiDireto(k) }, "+ Incluir alimento e quantidade") : null,
        faltam.length || !o.tipo ? el("div", { cls: "chips poe" }, el("span", {}, o.tipo ? "Ou puxar da formulação" : "Incluir"), faltam.map(x => el("button", { "data-f": `poe${k}${x.item.alimento}`, onclick: () => marca(x.item.alimento, k, TODOS, true) }, "+ " + nomeItem(x.item))), o.tipo ? null : el("button", { cls: "fixa", "data-f": "inclui" + k, title: "Sal, óleo e outros que não dependem da formulação", onclick: () => incluiDireto(k) }, "+ Alimento em g ou kg")) : null);
    });
    visto = { id: D.id, t: novo };
    return [el("div", { cls: "rfs" }, refs), D.refeicoes.length < 10 ? el("div", { cls: "maisrf" }, [["", "Outra refeição"], ...Object.entries(TIPOS)].map(([t, n]) => el("button", { cls: "btn", "data-f": "maisRef" + t, onclick: () => mudou(() => { D.itens.forEach(i => poeGrade(i, grade(i))); D.refeicoes = [...D.refeicoes, { prep: "", oferta: "", vasilhas: 1, ...(t && { tipo: t }) }]; }) }, "+ " + n)), D.ordem ? el("button", { cls: "lnk", "data-f": "ordemAuto", onclick: () => muda(() => { delete D.ordem; }, "Itens na ordem automática.") }, "Voltar à ordem automática dos itens") : null) : null,
      energiaDoDia(todos, TODOS.map(d => en.reduce((s, e) => s + e[d], 0)))];
  }
  // Energia do item em cada dia, em % da necessidade: { v: total, sep: a parte em enriquecimento e condicionamento }.
  function energiaItem(x) {
    const f = (x.item.come || 100) / 100 * x.em / (+D.animais || 1) / energia() * 100, g = grade(x.item);
    const conta = quais => TODOS.map(d => g.reduce((s, q, k) => s + (q.includes(d) && quais(D.refeicoes[k]) ? x.porcoes[k] * vas(k + 1) : 0), 0) * f);
    return { v: conta(() => true), sep: conta(o => o.tipo) };
  }
  // Lucas: enriquecimento e condicionamento, somados, em geral não passam de 10% da energia do dia, para o animal não ser forçado a interagir.
  const LIMITE = 10, passa = e => e > LIMITE + .05;
  const separada = r => r ? TODOS.map(d => r.todos.reduce((s, x) => s + energiaItem(x).sep[d], 0)) : [];
  // Uma barra por dia, em % do requerimento, com a parte de cada item. O que vai em enriquecimento ou condicionamento fica no começo, listrado: faz parte da dieta, e o que passa de 100% é excesso do dia todo.
  // O nome entra no pedaço em que couber.
  function energiaDoDia(l, total) {
    const alt = Math.max(104, ...total) * 1.01, conta = {}, x100 = 100 / alt * 100;
    const its = l.map(x => ({ x, nome: nomeItem(x.item), inteiro: nomeInteiro(x.item), ...energiaItem(x) })).filter(o => o.v.some(e => e >= .05)).map((o, n) => { const c = CAT[grupo(o.x.item)], t = conta[c.id] = (conta[c.id] ?? -1) + 1; return { ...o, c, n: n + 1, cor: tom(c.cor, t) }; });
    const cx = el("div", { cls: "energia" });
    // Mouse em cima (ou toque) de um alimento destaca só ele; de uma categoria, pelo nome na legenda ou pela faixa sob a barra, destaca todos os dela.
    let aceso = "";
    const acende = (q, v) => { aceso = q ? q + v : ""; cx.querySelectorAll(".pedaco,.leg,.legCat>b").forEach(e => e.classList.toggle("apaga", !!q && q in e.dataset && e.dataset[q] !== String(v))); };
    const mouse = f => e => { if (e.pointerType === "mouse") f(); };
    const luz = (q, v) => ({ onpointerenter: mouse(() => acende(q, v)), onpointerleave: mouse(() => acende()), onclick: e => { if (e.pointerType !== "mouse") aceso === q + v ? acende() : acende(q, v); } });
    const liga = o => ({ "data-n": o.n, "data-g": o.c.id, ...luz("n", o.n) }), ligaCat = c => ({ "data-g": c.id, ...luz("g", c.id) });
    const pc = e => e < .05 ? "–" : e < 1 ? "<1%" : nf(e, passa(e) && e < LIMITE + .5 ? 1 : 0) + "%", tinta = c => `background-color:${c.fundo};color:${c.letra}`;
    const barra = d => [true, false].flatMap(sep => its.map(o => {
      const e = sep ? o.sep[d] : o.v[d] - o.sep[d]; if (e < .05) return null;
      return el("i", { ...liga(o), cls: "pedaco" + (sep ? " listra" : ""), title: `${o.nome}${sep ? ", preparo separado" : ""}: ${pc(e)}`, style: `width:${e / alt * 100}%;${tinta(o.cor)}` }, el("span", { style: tinta(o.cor) }, el("em", {}, o.nome + " "), el("b", {}, pc(e))));
    }));
    // Faixa sob a barra: o total de cada categoria no dia. Quando parte dela é preparo separado, o total fica escrito no pedaço comum.
    const cats = CATS.filter(c => its.some(o => o.c.id === c.id)).map(c => { const l = its.filter(o => o.c.id === c.id); return { c, l, v: TODOS.map(d => l.reduce((s, o) => s + o.v[d], 0)), sep: TODOS.map(d => l.reduce((s, o) => s + o.sep[d], 0)) }; });
    const faixa = d => [true, false].flatMap(sep => cats.map(({ c, l, v, sep: s }) => {
      const e = sep ? s[d] : v[d] - s[d], so = sep && v[d] - s[d] >= .05; if (e < .05) return null;
      const t = `${c.nome}: ${pc(v[d])} no dia` + (s[d] >= .05 ? `, ${pc(s[d])} em preparo separado` : "");
      return el("i", { ...ligaCat(c), cls: "pedaco", title: t, style: `width:${e / alt * 100}%;--c:${c.cor}` }, el("span", {}, so ? null : [el("em", {}, c.nome + " "), el("b", {}, pc(v[d]))]));
    }));
    const sep = TODOS.map(d => its.reduce((s, o) => s + o.sep[d], 0)), tem = sep.some(e => e >= .05), muito = sep.some(passa) && !jaViu("enriquecimento"), req = energia();
    const tipos = lista(Object.keys(TIPOS).filter(t => D.refeicoes.some(o => o.tipo === t)).map((t, k) => k ? TIPOS[t].toLowerCase() : TIPOS[t]));
    cx.append(el("div", { cls: "enTopo" }, el("b", {}, "Energia do dia"), el("span", {}, `% do requerimento, ${nf(req)} kcal por animal`)),
      ...(tem && muito ? [el("div", { cls: "sepa" }, el("small", {}, `${tipos} acima de ${LIMITE}% do requerimento (${nf(req * LIMITE / 100)} kcal)`), bCiente("enriquecimento"))] : []),
      el("div", { cls: "dias" + (tem ? " comSep" : ""), style: `--cem:${x100}%` },
        el("span"), el("div", { cls: "marca100" }, el("span", {}, "100%")), el("span", { cls: "ct" }, "Total"), tem ? el("span", { cls: "ct" }, el("i", { cls: "listra", title: tipos }), " " + (tipos.includes(" e ") ? "Enriq. e cond." : tipos === TIPOS.enriquecimento ? "Enriq." : "Condic.")) : null,
        TODOS.map(d => [el("span", { cls: "dd" }, DIAS[d]), el("div", { cls: "trilho" }, el("div", { cls: "itens" }, barra(d)), el("div", { cls: "faixa" }, faixa(d))), el("b", { cls: "totDia" }, nf(total[d]) + "%"), tem ? el("span", { cls: "sepDia" + (muito && passa(sep[d]) ? " muito" : "") }, pc(sep[d])) : null])),
      el("div", { cls: "legenda" }, cats.map(({ c, l }) => el("div", { cls: "legCat" }, el("b", ligaCat(c), c.nome), l.map(o => el("span", { cls: "leg", ...liga(o) }, el("i", { style: tinta(o.cor) }), o.inteiro))))));
    // Mostra o nome e o valor só onde cabem inteiros.
    // Primeiro muda todos os pedaços, depois mede todos: alternar um a um faria o navegador refazer a página a cada pedaço.
    new ResizeObserver(() => {
      const ps = [...cx.querySelectorAll(".pedaco")], aperta = p => p.firstChild.offsetWidth > p.clientWidth; ps.forEach(p => p.classList.remove("so", "mini", "nada"));
      let l = ps.filter(aperta); for (const c of ["so", "mini", "nada"]) { l.forEach(p => p.classList.add(c)); l = l.filter(aperta); }
      // O texto sai de baixo da linha dos 100%, quando há espaço no pedaço.
      const cem = cx.querySelector(".marca100").getBoundingClientRect(), x = cem.left + cem.width * x100 / 100, cruza = p => { const q = p.firstChild.getBoundingClientRect(); return q.left - 2 < x && q.right + 2 > x; };
      const desvia = l => ["", "flex-start", "flex-end"].reduce((r, lado) => { r.forEach(p => p.style.justifyContent = lado); return r.filter(cruza); }, l); // devolve os que continuam embaixo da linha
      const ficam = desvia(ps); ficam.forEach(p => p.classList.add("so")); desvia(ficam).forEach(p => p.style.justifyContent = "");
    }).observe(cx);
    return cx;
  }
  // Itens da mesma categoria: a cor dela e tons cada vez mais distantes, um mais escuro e um mais claro por vez. A letra é a que contrasta mais.
  function tom(cor, t) {
    const [alvo, f] = [[0, 0], [0, .38], [255, .42], [0, .6], [255, .66], [0, .2], [255, .22]][t % 7], c = [1, 3, 5].map(k => Math.round(parseInt(cor.slice(k, k + 2), 16) * (1 - f) + alvo * f));
    const lum = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, k) => s + v * [.2126, .7152, .0722][k], 0);
    return { fundo: `rgb(${c})`, letra: 1.05 / (lum + .05) >= (lum + .05) / .0616 ? "#fff" : "#1E2A1D" };
  }
  /* Peso da unidade: guardado em gramas, mostrado como a pessoa escolheu. */
  const emUn = i => i.un ?? (i.gUn > 0 || !!i.presas), med = i => i.med || (i.gUn >= 1000 ? "kg" : "g"), num = i => i.gUn / (med(i) === "kg" ? 1000 : 1);
  function marcaUn(i, liga) { i.un = liga; if (liga) { if (Medidas.pesoPadrao(i.alimento)) i.gUn = Medidas.pesoPadrao(i.alimento); else if (i.gAntes) i.gUn = i.gAntes; else if (grupo(i) === "Suplementos") i.gUn = Medidas.suplemento()[0]; } else if (i.presas) delete i.presas; else if (i.gUn) { i.med = med(i); i.gAntes = i.gUn; delete i.gUn; } }
  // Trocar g por kg vale para o número digitado (10 g vira 10 kg). Só converte quando manter o número não faria sentido (10.000 g vira 10 kg; 0,5 kg vira 500 g).
  function trocaMed(i, m) { if (i.gUn > 0 && m !== med(i)) { const n = num(i); if (m === "kg" ? n < 1000 : n >= 1) i.gUn = n * (m === "kg" ? 1000 : 1); } i.med = m; }
  // Na linha do item: quantas presas, com o tamanho de cada opção, ou o peso de uma digitado.
  function celulaPresa(x) {
    const i = x.item, l = opcoesPresa(x, Math.max(12, 2 * (+D.animais || 1), i.presas || 0));
    return el("div", { cls: "pun presa" }, el("select", { cls: "sel" + (semPeso(i) ? " falta" : ""), "data-f": "presas" + i.alimento, "aria-label": "Tamanho de " + nomeItem(i), onchange: e => mudou(() => { const n = +e.target.value; if (n) poePresas(i, n); else if (e.target.value) { const g = Math.max(...x.porcoes) / (i.presas || 1); delete i.presas; i.gUn = Math.round(g) || 1; i.med = "g"; } }) },
      !i.presas ? el("option", { value: "", selected: true }, "Escolher o tamanho") : !l.some(o => o.n === i.presas) ? el("option", { value: i.presas, selected: true }, `${i.presas}: fora da escala`) : null,
      l.map(o => el("option", { value: o.n, selected: o.n === i.presas }, o.v || `${o.t}, ${o.s}`)), Medidas.soInteira(i.alimento) ? null : el("option", { value: "peso" }, "Digitar o peso de uma")), semPeso(i) ? bCiente("peso " + i.alimento) : null);
  }
  // Com o peso da presa digitado: o atalho para a escala.
  const outroPeso = i => Medidas.escala(i.alimento) && el("button", { cls: "lnk", "data-f": "padraoUn" + i.alimento, onclick: () => mudou(() => { i.un = true; delete i.gUn; delete i.gAntes; }) }, "Escolher pelo tamanho");
  // Lucas: o peso tem um lugar só. Aqui ele aparece, e é mudado no Painel (feixe) ou em Configurações.
  const pesoRegistrado = i => el("div", { cls: "pun fixo1" }, el("b", {}, `${nomeUn(i)} de ${peso(i.gUn, .1)}`), el("small", {}, Medidas.fonte(i.alimento)));
  // O feno tem duas unidades com peso certo, em Configurações: a pessoa escolhe entre fardo e placa.
  function duasUnidades(i) {
    const o = Medidas.outra(i.alimento), l = [Medidas.pesoPadrao(i.alimento), o.g].filter(Boolean); if (i.gUn > 0 && !l.includes(i.gUn)) l.unshift(i.gUn);
    return el("div", { cls: "pun presa" }, el("select", { cls: "sel", "data-f": "un" + i.alimento, "aria-label": "Unidade de " + nomeItem(i), onchange: e => mudou(() => { i.gUn = +e.target.value; i.med = i.gUn >= 1000 ? "kg" : "g"; }) }, i.gUn > 0 ? null : el("option", { value: "", selected: true }, "Escolher"), l.map(g => el("option", { value: g, selected: g === i.gUn }, `${Medidas.nome(i.alimento, g)} de ${nf(g / 1000, 3)} kg`))));
  }
  function cartao(r) {
    if (!r) return null;
    const l = CATS.flatMap(c => r.todos.filter(x => grupo(x.item) === c.id));
    const medidor = Medidores.escolha(r);
    return el("section", { cls: "card manejo" }, el("div", { cls: "topo" }, tituloEtapa(3, "Manejo alimentar"), D.refeicoes.length > 1 ? el("button", { cls: "btn", "data-f": "ordena", onclick: ordenaPreparo }, "Ordenar pelo preparo") : null),
      quadro(l),
      el("h3", { cls: "sec" }, "Forma de preparo, tratador e unidades"), el("div", { cls: "cortes" }, el("div", { cls: "rot" }, "Item"), el("div", { cls: "rot" }, "Forma de preparo"), el("div", { cls: "rot un" }, "Direto pelo tratador"), el("div", { cls: "rot un" }, "Em unidade"), el("div", { cls: "rot" }, l.some(x => emUn(x.item)) ? "Peso da unidade" : ""),
        l.map(({ item: i }) => [el("div", { cls: "nm" }, nomeInteiro(i)),
          el("select", { cls: "sel", "data-f": "corte" + id(i), "aria-label": "Forma de preparo de " + nomeInteiro(i), onchange: e => mudou(() => (i.direto || i).corte = e.target.value) }, CORTES.map(([v, t]) => el("option", { value: v, selected: v === corte(i) }, t))),
          el("label", { cls: "un" }, el("input", { type: "checkbox", "data-f": "trat" + id(i), "aria-label": nomeInteiro(i) + ": oferecido direto pelo tratador, fora da ficha da cozinha", checked: !!i.tratador, onchange: e => mudou(() => { const o = i.direto || i; if (e.target.checked) o.tratador = true; else delete o.tratador; }) }), el("span", {}, "Pelo tratador")),
          i.direto ? [el("div", { cls: "pun vazio" }), el("div", { cls: "pun vazio" })] : [el("label", { cls: "un" }, el("input", { type: "checkbox", "data-f": "emun" + i.alimento, "aria-label": nomeItem(i) + " em unidade", checked: emUn(i), disabled: emUn(i) && Medidas.soInteira(i.alimento) && corte(i) === "Inteiro", onchange: e => mudou(() => marcaUn(i, e.target.checked)) }), el("span", {}, "Em unidade")),
          emUn(i) && Medidas.escala(i.alimento) && !(i.gUn > 0) ? celulaPresa(l.find(x => x.item === i)) : emUn(i) && Medidas.outra(i.alimento) ? duasUnidades(i) : emUn(i) && i.gUn > 0 && Medidas.pesoPadrao(i.alimento) ? pesoRegistrado(i) : emUn(i) ? el("div", { cls: "pun" }, el("input", { cls: "sel" + (semPeso(i) ? " falta" : ""), "data-f": "un" + i.alimento, "aria-label": `Peso de 1 ${nomeUn(i)} de ${nomeItem(i)}`, inputmode: "decimal", autocomplete: "off", placeholder: "peso", value: i.gUn ? nf(num(i), 3) : "", onchange: e => mudou(() => { const n = lerNum(e.target.value); i.med = med(i); if (n > 0) i.gUn = n * (i.med === "kg" ? 1000 : 1); else delete i.gUn; }) }),
            el("select", { cls: "sel", "data-f": "med" + i.alimento, "aria-label": "Medida", onchange: e => mudou(() => trocaMed(i, e.target.value)) }, ["g", "kg"].map(m => el("option", { value: m, selected: m === med(i) }, m))), semPeso(i) ? bCiente("peso " + i.alimento) : null, el("small", { cls: "de1" }, "peso de 1 " + nomeUn(i)), outroPeso(i)) : el("div", { cls: "pun vazio" })], i.direto ? null : medidor(i)])),
      el("label", { cls: "rot", style: "display:block;margin-top:12px" }, "Observações", el("textarea", { "data-f": "obs", onchange: e => mudou(() => D.obs = e.target.value.trim()) }, D.obs)));
  }
  function resumoEtapa(r) {
    const q = jaViu("enriquecimento") ? 0 : separada(r).filter(passa).length;
    const n = Object.keys(ordemAvisada()).length, sp = D.itens.filter(i => i.inc > 0 && semPeso(i)), p = sp.length, sq = fixos().filter(semQtd);
    return { t: D.refeicoes.map((o, k) => longo(k) + (o.oferta ? " às " + o.oferta : "")).join(" · "), falta: [n && { c: chaveOrdem(), t: (n > 1 ? n + " refeições" : "1 refeição") + " fora da ordem de preparo", b: "Ordem de preparo", s: ".fora" }, p && { c: sp.map(i => "peso " + i.alimento), t: (p > 1 ? p + " itens" : "1 item") + " sem o peso da unidade", b: "Falta peso", s: ".cortes .falta" }, sq.length && { c: sq.map(i => "qtd " + id(i)), t: `${lista(sq.map(nomeInteiro))}: falta a quantidade`, b: "Falta quantidade", s: ".qtd .falta" }, q && { c: "enriquecimento", t: `Enriquecimento e condicionamento acima de ${LIMITE}% do requerimento em ${q > 1 ? q + " dias" : "1 dia"}`, b: `Enriq. > ${LIMITE}%`, s: ".sepa small" }].filter(Boolean) };
  }
  return { sequencia, fixos, contaDireto, diretosPorAnimal, textoDireto, tiposFixos, nomeInteiro, rotDias, presaDe, pedeTamanho, passo: i => passoDe(i, D.precisao), folga, volumosoEmUn, emMedida, cruas, cartao, resumoEtapa, sugestao, normaliza, comPadroes, marcaPadroes, volumoso, doTratador, temVolumoso, une, poeVespera, naVespera, todaVespera, grade, partes, rot, dias, horas, vezes, vasilhas, pesado, resumo, media, nomeItem, forma: i => CORTES.find(c => c[0] === corte(i))?.[1] || corte(i) };
})();
