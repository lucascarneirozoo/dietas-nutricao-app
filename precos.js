"use strict";
// Preços: a parte do Painel onde se anota o preço de cada entrega de hortifrúti e de capins, que não passam pelo Estoque. O preço dos itens do Estoque vai entrar por lá, na nota.
// A tela mostra só a última entrega. As outras ficam guardadas e, quando o mês termina, a média de cada item é registrada como a daquele mês.
// O preço é digitado como vem na nota, por kg, por caixa ou por feixe; a conta é sempre por kg. A média é a simples, de uma entrega para outra, porque o app não sabe quantos kg vieram.
// Na pasta de dados, em "Precos.json", à parte do Painel.json, porque a versão anterior do app não guardaria um campo novo dele:
//   { versao: 1, entregas: { feira: { "2026-12-28": { "Banana": { v: 4.5, un: "kg", em } } }, capim: { … { v: 6, un: "feixe", p: 9000, em } } }, medias: { feira: { "2026-12": { "Banana": { m: 4.45, n: 8 } } }, capim: {} } }.
//   v: R$ por un; p: gramas da caixa ou do feixe naquela entrega; em: quando foi anotado. Preço apagado fica com v: 0, para não voltar de outro computador. m: R$ por kg; n: de quantas entregas.
// Da nota fiscal (nota.js, telaNota) vêm também: q, em cada preço, quanto chegou, na unidade dele; nomes: { "nome na nota": { n: item, ou "-" para não usar, em } }, para não perguntar de novo; notas: { chave de acesso: { n: número, d: entrega, t: total, i: itens, em, x: 1 se foi desfeita } }.
// Dúzia e unidade não viram kg: a média desses itens fica na própria unidade, em un, ao lado de m.
// As médias saem das entregas: corrigir uma entrega antiga corrige a média do mês dela. As entregas ficam por 12 meses, e as médias, para sempre.
const Precos = (() => {
  const ARQUIVO = "Precos.json", QUAIS = { feira: "Hortifrúti", capim: "Capins" }, MESES = 12;
  // Quem vê e quem preenche. O Líder preenche, porque recebe as entregas (Lucas).
  const VE = ["rt", "formulador", "lider"], PREENCHE = ["rt", "lider"], ve = () => VE.includes(Acesso.atual()), preenche = () => PREENCHE.includes(Acesso.atual());
  const obj = x => !!x && typeof x === "object" && !Array.isArray(x), ordem = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1));
  const iso = t => t.toLocaleDateString("sv"), mesDe = d => d.slice(0, 7), mesAntes = n => { const t = new Date(); return iso(new Date(t.getFullYear(), t.getMonth() - n, 1)).slice(0, 7); };
  const estado = () => { const e = guarda.ler("precos", {}); return { ...e, entregas: { feira: {}, capim: {}, ...e.entregas }, medias: { feira: {}, capim: {}, ...e.medias }, nomes: { ...e.nomes }, notas: { ...e.notas } }; };
  // R$ por kg. Nada quando falta o preço ou o peso da caixa.
  const porKg = x => !x?.v ? 0 : x.un === "kg" ? x.v : x.p ? x.v / (x.p / 1000) : 0;
  // Os preços só se comparam, e só entram na mesma média, na mesma base: kg, dúzia ou unidade.
  const SOLTAS = ["dúzia", "unidade"], base = x => SOLTAS.includes(x?.un) ? x.un : "kg", naBase = x => !x?.v ? 0 : SOLTAS.includes(x.un) ? x.v : porKg(x);

  /* ---------- médias e pasta de dados ---------- */
  function mediaDe(dias) {
    const m = {}; dias.forEach(d => Object.entries(d).forEach(([n, x]) => { const v = naBase(x); if (v) ((m[n] ||= {})[base(x)] ||= []).push(v); }));
    return ordem(Object.fromEntries(Object.entries(m).map(([n, bs]) => { const [b, l] = Object.entries(bs).sort((p, q) => q[1].length - p[1].length)[0]; return [n, { m: +(l.reduce((s, v) => s + v, 0) / l.length).toFixed(4), n: l.length, ...(b !== "kg" && { un: b }) }]; })));
  }
  // Refaz as médias dos meses já terminados que ainda têm as entregas, e tira as entregas antigas, um mês inteiro de cada vez.
  function fecha({ entregas, medias, nomes = {}, notas = {} }) {
    const agora = mesAntes(0), limite = mesAntes(MESES), s = { entregas: {}, medias: {}, nomes: ordem(nomes), notas: ordem(Object.fromEntries(Object.entries(notas).filter(([, x]) => mesDe(x.d || "") >= limite))) };
    for (const q of Object.keys(QUAIS)) {
      const es = Object.entries(entregas[q] || {}), ms = { ...medias[q] };
      [...new Set(es.map(([d]) => mesDe(d)))].filter(m => m < agora && m >= limite).forEach(m => { const r = mediaDe(es.filter(([d]) => mesDe(d) === m).map(x => x[1])); if (Object.keys(r).length) ms[m] = r; else delete ms[m]; });
      s.entregas[q] = ordem(Object.fromEntries(es.filter(([d]) => mesDe(d) >= limite).map(([d, x]) => [d, ordem(x)]))); s.medias[q] = ordem(ms);
    }
    return s;
  }
  const cheio = o => o && Object.keys(o).length ? o : undefined, escreve = ({ entregas, medias, nomes, notas }) => JSON.stringify({ versao: 1, entregas, medias, nomes: cheio(nomes), notas: cheio(notas) }, null, 1), conteudo = () => escreve(estado());
  function grava(e) { if (!guarda.por("precos", { ...fecha(e), tag: e.tag, pend: true })) { recado = { t: "Não consegui guardar neste navegador." }; return false; } Nuvem.sincronizar(); return true; }
  const vale = x => obj(x) && typeof x.v === "number" && x.v >= 0 && ["kg", "caixa", "feixe", ...SOLTAS].includes(x.un) && (x.p == null || typeof x.p === "number");
  // De cada item em cada entrega vale a anotação mais nova: duas pessoas podem preencher ao mesmo tempo.
  function junta(la, tag) {
    if (!obj(la?.entregas) || !obj(la.medias) || [la.nomes, la.notas].some(x => x != null && !(obj(x) && Object.values(x).every(obj))) || Object.keys(QUAIS).some(q => !Object.values(la.entregas[q] || {}).every(d => obj(d) && Object.values(d).every(vale)) || !Object.values(la.medias[q] || {}).every(obj))) throw new Error("formato");
    const c = estado(), n = { entregas: {}, medias: {} };
    for (const q of Object.keys(QUAIS)) {
      const r = n.entregas[q] = structuredClone(la.entregas[q] || {}); Object.entries(c.entregas[q]).forEach(([d, l]) => Object.entries(l).forEach(([i, x]) => { const y = r[d]?.[i]; if (!y || (x.em || "") > (y.em || "")) (r[d] ||= {})[i] = x; }));
      n.medias[q] = { ...c.medias[q], ...la.medias[q] };
    }
    for (const k of ["nomes", "notas"]) { const r = n[k] = { ...la[k] }; Object.entries(c[k]).forEach(([i, x]) => { if (!r[i] || (x.em || "") > (r[i].em || "")) r[i] = x; }); }
    const f = fecha(n); guarda.exige("precos", { ...f, tag, pend: escreve(f) !== escreve({ entregas: la.entregas, medias: la.medias, nomes: la.nomes, notas: la.notas }) });
    if (naTela && $("#dlg").open && $("#dlg .prTab") && !/INPUT|SELECT/.test(document.activeElement?.tagName)) naTela();
  }
  function enviado(texto, tag) { guarda.exige("precos", { ...estado(), tag, pend: conteudo() !== texto }); }

  /* ---------- consultas ---------- */
  // O último preço de um item até uma data: { ...anotação, d: data da entrega }. Entrega sem o preço dele não conta: continua valendo o anterior.
  function ultimo(q, nome, ate = "9999") {
    const es = estado().entregas[q], d = Object.keys(es).filter(d => d <= ate && es[d][nome]?.v).sort().at(-1); return d ? { ...es[d][nome], d } : null;
  }
  // O peso do feixe foi registrado em Volumosos depois do preço: vale o daquela entrega.
  function pesou(id, peso) {
    const e = estado(), l = e.entregas.capim[id]; if (!l) return; let mudou = false;
    Object.entries(peso || {}).forEach(([n, g]) => { if (l[n]?.un === "feixe" && l[n].p !== g) { l[n] = { ...l[n], p: g, em: new Date().toISOString() }; mudou = true; } }); if (mudou) grava(e);
  }

  /* ---------- tela ---------- */
  let qual = "feira", escolhida = null, naTela = null, mais = { feira: [], capim: [] }, abertos = new Set(), recado = null; // recado: { t, desfaz }, escrito na própria tela, porque o aviso de baixo (toast) fica atrás desta janela; mais: os itens incluídos nesta tela e ainda sem preço
  const real = v => "R$\u00a0" + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), uns = q => q === "feira" ? ["kg", "caixa", ...SOLTAS] : ["kg", "feixe"];
  const data = d => new Date(d + "T12:00"), nomeMes = m => { const t = data(m + "-01").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t[0].toUpperCase() + t.slice(1); };
  const diz = x => `${real(x.v)} por ${x.un}`;
  // P: o que vem do Painel: { ultimaEntrega(qual), itens(qual): [{ n, c }], grupos(qual): [[c, título]], outros(qual): nomes, peso(qual, item, data): g, poeCaixa, dia(data), dm, escolhe, tela, chegou(data da nota): data da entrega }.
  function tela(P) {
    naTela = P.tela; if (lida) return telaNota(P); const e = estado(), f = fecha(e); if (escreve(f) !== escreve(e)) grava({ ...e, ...f }); // o mês terminou: registra a média
    const q = qual, hoje = iso(new Date()), es = estado().entregas[q], temPreco = d => Object.values(es[d] || {}).some(x => x.v), ult = [P.ultimaEntrega(q), ...Object.keys(es).filter(d => d <= hoje && temPreco(d))].sort().at(-1), id = escolhida || ult, pode = preenche();
    const nela = es[id] || {}, vai = d => { recado = null; escolhida = d === ult ? null : d; P.tela(); };
    // Os itens das dietas em uso, os que já têm preço nesta entrega ou na última e os incluídos agora.
    const itens = P.itens(q), poe = n => { if (!itens.some(x => x.n === n)) itens.push({ n, c: P.grupoDe(q, n) }); }; Object.keys(nela).filter(n => nela[n].v).forEach(poe); Object.keys(es).filter(d => d < id && temPreco(d)).sort().slice(-1).forEach(d => Object.keys(es[d]).filter(n => es[d][n].v).forEach(poe)); mais[q].forEach(poe);
    itens.sort((a, b) => a.n.localeCompare(b.n, "pt"));
    const antes = new Map(itens.map(x => [x.n, ultimo(q, x.n, iso(new Date(data(id) - 864e5)))])), faltam = itens.filter(x => !nela[x.n]?.v), repete = faltam.filter(x => antes.get(x.n));
    const anota = l => { recado = null; const e = estado(), d = { ...e.entregas[q][id] }, em = new Date().toISOString(); Object.entries(l).forEach(([n, x]) => { d[n] = { ...x, em }; }); e.entregas[q][id] = d; return grava(e); };
    // O campo seguinte continua escolhido depois de a tela ser refeita.
    const refaz = () => setTimeout(() => { const a = document.activeElement?.closest?.(".prTab") && document.activeElement.getAttribute("aria-label"); if (!$("#dlg").open || !$("#dlg .prTab")) return; P.tela(); if (a) { const c = $(`#dlg .prTab [aria-label="${CSS.escape(a)}"]`); c?.focus({ preventScroll: true }); c?.select?.(); } });
    const unDe = n => rasc.get(n)?.un || (nela[n]?.v ? nela[n].un : antes.get(n)?.un) || "kg", pesoDe = (n, un) => un === "kg" || SOLTAS.includes(un) ? 0 : (nela[n]?.un === un && nela[n].p) || P.peso(q, n, id) || (antes.get(n)?.un === un && antes.get(n).p) || 0;
    const nota = (n, un, v, p) => ({ v, un, ...(un !== "kg" && p && { p }), ...(nela[n]?.v && nela[n].un === un && nela[n].q && { q: nela[n].q }) });
    const linha = ({ n }) => {
      const x = nela[n]?.v ? nela[n] : null, a = antes.get(n), un = unDe(n), p = pesoDe(n, un), k = porKg(x), kb = naBase(x), ka = naBase(a), longe = kb && ka && base(x) === base(a) && (kb > ka * 2.5 || kb < ka / 2.5);
      const preco = el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${n}: preço, em R$`, placeholder: "–", value: x ? x.v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "", onfocus: v => v.target.select(), onchange: v => { const c = Math.round(Math.max(0, lerNum(v.target.value.replace(/r\$\s*/i, ""))) * 100) / 100; if (c || x) anota({ [n]: nota(n, un, c, p) }); refaz(); } });
      const por = el("select", { cls: "sel", "aria-label": `${n}: preço por`, onchange: v => { const u = v.target.value; rasc.set(n, { un: u }); if (x) anota({ [n]: nota(n, u, x.v, pesoDe(n, u)) }); refaz(); } }, uns(q).map(u => el("option", { value: u, selected: u === un }, u)));
      // O peso da caixa é o mesmo do pedido de hortifrúti; o do feixe é o registrado em Volumosos.
      const caixa = un === "caixa" ? el("label", {}, "de", el("input", { cls: "sel" + (x && !p ? " prFalta" : ""), inputmode: "decimal", autocomplete: "off", placeholder: "–", "aria-label": `${n}: peso da caixa, em kg`, value: p ? nf(p / 1000, 1) : "", onfocus: v => v.target.select(), onchange: v => { const g = Math.round(Math.max(0, lerNum(v.target.value)) * 1000); if (x) anota({ [n]: nota(n, un, x.v, g) }); if (id === ult) P.poeCaixa(n, g / 1000); refaz(); } }), "kg") : un === "feixe" ? el("span", {}, p ? `de ${nf(p / 1000, 2)} kg` : "") : null;
      return el("div", { cls: "prL" + (x ? " ok" : ""), "data-n": n }, el("span", {}, n, a && !x ? el("small", {}, `Último: ${diz(a)}, em ${P.dm(data(a.d))}`) : null, longe ? el("small", { cls: "at" }, `Confira: em ${P.dm(data(a.d))} era ${real(ka)} por ${base(a)}`) : null, x?.q ? el("small", {}, `Na nota: ${deQ(x.q, x.un)}`) : null, x && !kb ? el("small", { cls: "at" }, "Falta o peso da caixa") : null),
        pode ? [preco, el("div", { cls: "prU" }, "por", por, caixa)] : el("span", { cls: "prV" }, x ? diz(x) + (x.p ? ` de ${nf(x.p / 1000, 2)} kg` : "") : "–"), el("b", {}, k ? real(k) : "–"));
    };
    const cab = () => el("div", { cls: "prL prC" }, ["Item", ...(pode ? ["Preço (R$)", ""] : ["Preço"]), "Por kg"].map(t => el("small", {}, t))), nomes = pode ? P.outros(q).filter(n => !itens.some(x => x.n === n)) : [];
    const inclui = el("select", { cls: "sel", "aria-label": "Incluir outro item", onchange: v => { const n = v.target.value; if (!n) return; mais[q].push(n); P.tela(); $(`#dlg .prL[data-n="${CSS.escape(n)}"] input`)?.focus(); } }, el("option", { value: "" }, "+ Outro item"), nomes.map(n => el("option", { value: n }, n)));
    const feitos = itens.length - faltam.length, tabelas = P.grupos(q).map(([c, t]) => [t, itens.filter(x => x.c === c)]).filter(x => x[1].length);
    return [P.escolhe("Tipo de preço", Object.values(QUAIS), Object.keys(QUAIS).indexOf(q), k => { qual = Object.keys(QUAIS)[k]; escolhida = recado = null; rasc.clear(); P.tela(); }),
      el("div", { cls: "pAcao" }, el("h3", { cls: "prD" }, `Entrega de ${P.dia(data(id))}`, id === ult ? el("small", {}, " última entrega") : null), el("label", { cls: "prData" }, "Outra data", el("input", { cls: "sel", type: "date", max: hoje, min: mesAntes(MESES - 1) + "-01", value: id, "aria-label": "Data da entrega", onchange: v => { const d = v.target.value; if (!d) return; if (d > hoje || mesDe(d) < mesAntes(MESES - 1)) { recado = { t: d > hoje ? "Escolha uma entrega que já chegou." : "Escolha uma data dos últimos 12 meses." }; return P.tela(); } rasc.clear(); vai(d); } })), escolhida ? el("button", { cls: "btn", onclick: () => { rasc.clear(); vai(ult); } }, "Voltar à última entrega") : null),
      pode && q === "feira" ? botaoNota(P) : null,
      el("p", { cls: "muted" }, itens.length ? `${feitos} de ${itens.length} ${itens.length > 1 ? "itens" : "item"} com preço nesta entrega. Sem preço novo, continua valendo o último.` : "Nenhuma dieta em uso tem item deste grupo."),
      pode && repete.length ? el("button", { cls: "btn", onclick: () => { const ant = estado().entregas[q][id] || {}, l = Object.fromEntries(repete.map(x => { const a = antes.get(x.n); return [x.n, nota(x.n, a.un, a.v, a.un === "feixe" ? P.peso(q, x.n, id) || a.p : a.p)]; })); if (!anota(l)) return P.tela(); rasc.clear(); recado = { t: "Preços repetidos. Mude só os que forem diferentes.", desfaz: () => { recado = null; const e = estado(), d = e.entregas[q][id], em = new Date().toISOString(); Object.keys(l).forEach(n => { d[n] = { ...(ant[n] || l[n]), v: 0, em }; }); grava(e); P.tela(); } }; P.tela(); } }, feitos ? `Repetir o último preço nos outros ${repete.length}` : "Repetir os últimos preços") : null,
      recado?.erro ? el("p", { cls: "prRec at", role: "alert" }, recado.erro) : null,
      recado?.t ? el("p", { cls: "prRec", role: "status" }, recado.t + " ", recado.desfaz ? el("button", { cls: "lnk", onclick: recado.desfaz }, "Desfazer") : null) : null,
      el("div", { cls: "prTab" }, tabelas.map(([t, l]) => el("section", {}, t ? el("h4", {}, t) : null, cab(), l.map(linha))), nomes.length ? inclui : null),
      historico(P, q, es, temPreco, vai)];
  }

  /* ---------- nota fiscal ---------- */
  let lida = null; // a nota na tela de conferência: { nota, data, linhas: [{ nome, un, q, v, t, alvo: item, "-" para não usar ou "" quando falta escolher, novo: nome escrito, jeito: "duvida" para conferir }], falta }
  const deQ = (q, un) => un === "dúzia" ? `${nf(q, 2)} ${q > 1 ? "dúzias" : "dúzia"}` : un === "unidade" ? `${nf(q, 2)} ${q > 1 ? "unidades" : "unidade"}` : un === "caixa" ? `${nf(q, 2)} ${q > 1 ? "caixas" : "caixa"}` : `${nf(q, 2)} kg`;
  const unNota = u => /^KG|^QUILO/.test(u) ? "kg" : /^(DZ|DUZ)/.test(u) ? "dúzia" : /^CX|^CAIXA/.test(u) ? "caixa" : /^(UN|PC|PEC)/.test(u) ? "unidade" : "";
  // Nomes de feira que não se parecem com o do Banco, ou que enganam (salsão não é salsa, alho-poró não é alho). O segundo é o nome para um item que o Banco não tem.
  const APELIDOS = [[/^alho ?por/, "Cebola de alho-poró", "Alho-poró"], [/^mo(i|y)ash?i/, "Broto de Feijão", "Broto de feijão"], [/^sals(ao|on)/, "Salsão", "Salsão"], [/^aipo/, "Aipo", "Aipo"], [/^coco verde/, "Coco verde", "Coco verde"], [/^ovos? .*codorna/, "Ovo de codorna", "Ovo de codorna"], [/^ovos?\b/, "Ovo de galinha", "Ovo de galinha"]];
  const palavras = t => limpa(t).replace(/[^a-z]+/g, " ").trim().split(" ").filter(w => w.length > 2), chaveNome = t => limpa(t).replace(/\s+/g, " ").trim();
  // Uma letra trocada, em palavra comprida: "brocolos".
  const quase = (a, b) => a.length > 6 && a.length === b.length && [...a].filter((c, k) => c !== b[k]).length === 1;
  // O item de um nome da nota: { alvo, jeito }. Sempre pelo nome: o código do fornecedor se repete em itens diferentes.
  function liga(nome, nomes, guardados) {
    const g = guardados[chaveNome(nome)]; if (g?.n) return { alvo: g.n, jeito: "" };
    const ap = APELIDOS.find(x => x[0].test(limpa(nome))); if (ap) return { alvo: nomes.includes(ap[1]) ? ap[1] : ap[2], jeito: "duvida" };
    // O nome começa igual e todas as palavras do item aparecem na nota. Vale o mais completo: "Batata doce" antes de "Batata".
    const w = palavras(nome), ls = nomes.map(n => [n, palavras(n)]).filter(x => x[1].length), certo = ls.filter(([, b]) => b[0] === w[0] && b.every(x => w.includes(x))).sort((a, b) => b[1].length - a[1].length)[0];
    if (certo) return { alvo: certo[0], jeito: "" };
    const parece = ls.filter(([, b]) => b[0] === w[0] || w[0] && quase(b[0], w[0])); return parece.length === 1 ? { alvo: parece[0][0], jeito: "duvida" } : { alvo: "", jeito: "" };
  }
  const nomesNota = P => { const e = estado(); return [...new Set([...P.itens("feira").map(x => x.n), ...P.outros("feira"), ...Object.values(e.entregas.feira).flatMap(d => Object.keys(d).filter(n => d[n].v)), ...Object.values(e.nomes).map(x => x.n).filter(n => n && n !== "-")])].sort((a, b) => a.localeCompare(b, "pt")); };
  function botaoNota(P) {
    const inp = el("input", { type: "file", accept: ".pdf,application/pdf", cls: "hidden", "aria-label": "Nota fiscal em PDF", onchange: async v => {
      const f = v.target.files[0]; v.target.value = ""; if (!f) return; bt.disabled = true; bt.textContent = "Lendo a nota…";
      try {
        const nota = await Nota.le(f); if (!nota.itens.length) throw new Error("Não achei os itens nesta nota. Se ela foi escaneada ou fotografada, peça ao fornecedor o PDF original.");
        const nomes = nomesNota(P), g = estado().nomes, linhas = nota.itens.map(i => ({ ...i, bruta: i.un, un: unNota(i.un), novo: "", ...liga(i.nome, nomes, g) }));
        if (!linhas.some(l => l.alvo && l.alvo !== "-")) throw new Error("Nenhum item desta nota é de hortifrúti. Por enquanto, só a nota de hortifrúti pode ser lida aqui.");
        lida = { nota, linhas, data: nota.data ? P.chegou(nota.data) : P.ultimaEntrega("feira"), falta: "" }; recado = null;
      } catch (e) { lida = null; recado = { erro: e.message }; }
      if (bt.isConnected) { P.tela(); $("#dlg").scrollTop = 0; } else lida = null;
    } }), bt = el("button", { cls: "btn", onclick: () => inp.click() }, "Ler nota fiscal (PDF)");
    return el("div", { cls: "prBt" }, bt, inp);
  }
  const itemDe = l => l.alvo === "+" ? l.novo.trim() : l.alvo;
  // O que a nota anota: um preço por item. Dois itens da nota no mesmo alimento, na mesma unidade, viram um só, com o preço médio pelo que chegou de cada um.
  function junto(linhas, P) {
    const r = {}, choque = new Set();
    linhas.forEach(l => { const n = itemDe(l); if (!n || n === "-") return; const x = r[n]; if (!x) r[n] = { un: l.un, q: l.q, t: l.q * l.v }; else if (x.un !== l.un) choque.add(n); else { x.q += l.q; x.t += l.q * l.v; } });
    return { choque: [...choque], l: Object.fromEntries(Object.entries(r).map(([n, x]) => { const p = x.un === "caixa" ? P.peso("feira", n) : 0; return [n, { v: +(x.t / x.q).toFixed(4), un: x.un, q: +x.q.toFixed(3), ...(p && { p }) }]; })) };
  }
  function telaNota(P) {
    const { nota, linhas } = lida, nomes = nomesNota(P), hoje = iso(new Date()), sai = () => { lida = null; P.tela(); $("#dlg").scrollTop = 0; }, e = estado(), jaLida = e.notas[nota.id], j = junto(linhas, P), troca = Object.keys(j.l).filter(n => e.entregas.feira[lida.data]?.[n]?.v);
    linhas.forEach(l => { if (l.alvo && !["-", "+"].includes(l.alvo) && !nomes.includes(l.alvo)) nomes.push(l.alvo); }); nomes.sort((a, b) => a.localeCompare(b, "pt"));
    const falta = l => !itemDe(l) || itemDe(l) !== "-" && !l.un, refaz = a => { lida.falta = ""; const y = $("#dlg").scrollTop; P.tela(); $("#dlg").scrollTop = y; $(`#dlg [aria-label="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); };
    const linha = (l, k) => {
      const rot = `${l.nome}: item do sistema`, usa = itemDe(l) !== "-";
      return el("div", { cls: "prN" + (falta(l) ? " falta" : l.jeito ? " duvida" : "") + (usa ? "" : " fora") }, el("span", {}, l.nome, falta(l) ? el("small", { cls: "at" }, itemDe(l) ? "Escolha a unidade" : "Escolha o item") : l.jeito ? el("small", { cls: "at" }, "Confira se é este item") : null),
        el("div", {}, el("select", { cls: "sel", "aria-label": rot, onchange: v => { l.alvo = v.target.value; l.jeito = ""; if (l.alvo === "+") l.novo ||= l.nome[0] + l.nome.slice(1).toLowerCase(); refaz(l.alvo === "+" ? `${l.nome}: nome do item novo` : rot); } }, l.alvo ? null : el("option", { value: "", selected: true }, "Escolha…"), nomes.map(n => el("option", { value: n, selected: n === l.alvo }, n)), el("option", { value: "+", selected: l.alvo === "+" }, "Item que não está na lista…"), el("option", { value: "-", selected: l.alvo === "-" }, "Não usar")),
          l.alvo === "+" ? el("input", { cls: "sel", maxlength: 60, autocomplete: "off", "aria-label": `${l.nome}: nome do item novo`, value: l.novo, onchange: v => { const t = v.target.value.trim(), n = nomes.find(n => limpa(n) === limpa(t)); if (n) l.alvo = n; l.novo = t; setTimeout(() => lida && P.tela()); } }) : null),
        el("span", {}, unNota(l.bruta) ? deQ(l.q, l.un) : [nf(l.q, 2) + " ", el("select", { cls: "sel", "aria-label": `${l.nome}: unidade`, onchange: v => { l.un = v.target.value; refaz(`${l.nome}: unidade`); } }, l.un ? null : el("option", { value: "", selected: true }, l.bruta), uns("feira").map(u => el("option", { value: u, selected: u === l.un }, u)))]), el("b", {}, real(l.v), el("small", {}, l.un ? `por ${l.un}` : "")));
    };
    const confirma = () => {
      const f = linhas.filter(falta).length, diz = t => { lida.falta = t; P.tela(); $("#dlg .prFim")?.scrollIntoView({ block: "center" }); };
      if (f) return diz(f > 1 ? `Faltam ${f} itens. Em cada um, escolha o item do sistema ou "Não usar".` : 'Falta 1 item. Escolha o item do sistema ou "Não usar".');
      if (j.choque.length) return diz(`${j.choque[0]} aparece em dois itens da nota, com unidades diferentes. Mude um deles.`);
      const e = estado(), d = lida.data, em = new Date().toISOString(), l = Object.fromEntries(Object.entries(j.l).map(([n, x]) => [n, { ...x, em }])); if (!Object.keys(l).length) return diz("Todos os itens estão em \"Não usar\".");
      const antes = e.entregas.feira[d] || {}; e.entregas.feira[d] = { ...antes, ...l }; linhas.forEach(x => { e.nomes[chaveNome(x.nome)] = { n: itemDe(x), em }; }); e.notas[nota.id] = { n: nota.numero, d, t: nota.total, i: nota.itens.length, em };
      lida = null; if (!grava(e)) return P.tela(); escolhida = d === P.ultimaEntrega("feira") ? null : d; rasc.clear(); const n = Object.keys(l).length;
      // Desfazer volta os preços; os nomes conferidos continuam valendo para a próxima nota.
      recado = { t: `Nota lida: ${n} ${n > 1 ? "itens" : "item"} com preço.`, desfaz: () => { recado = null; const e = estado(), em = new Date().toISOString(), r = e.entregas.feira[d]; Object.keys(l).forEach(n => { r[n] = { ...(antes[n] || { ...l[n], v: 0 }), em }; }); if (jaLida) e.notas[nota.id] = { ...jaLida, em }; else e.notas[nota.id] = { ...e.notas[nota.id], x: 1, em }; grava(e); P.tela(); } };
      P.tela(); $("#dlg").scrollTop = 0;
    };
    const duv = linhas.filter(l => l.jeito && !falta(l)).length, semI = linhas.filter(falta).length, ordemDe = l => falta(l) ? 0 : l.jeito ? 1 : 2, inicial = lida.ordem ||= linhas.map((l, k) => [ordemDe(l), k]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => linhas[x[1]]);
    return [el("div", { cls: "pAcao" }, botaoVoltar("Preços", sai), el("h3", {}, `Conferir a nota${nota.numero ? " " + nf(+nota.numero) : ""}`)),
      el("div", { cls: "pAcao" }, el("p", {}, nota.data ? `Emitida em ${data(nota.data).toLocaleDateString("pt-BR")}. ` : "", `${nota.itens.length} ${nota.itens.length > 1 ? "itens" : "item"}, total de ${real(nota.total)}.`), el("label", { cls: "prData" }, "Data da entrega", el("input", { cls: "sel", type: "date", max: hoje, min: mesAntes(MESES - 1) + "-01", value: lida.data, "aria-label": "Data da entrega", onchange: v => { const d = v.target.value; if (d && d <= hoje && mesDe(d) >= mesAntes(MESES - 1)) { lida.data = d; lida.falta = ""; } else lida.falta = "Escolha uma data dos últimos 12 meses que já passou."; setTimeout(() => lida && P.tela()); } }))),
      nota.bate ? null : el("p", { cls: "pAt", role: "alert" }, "A soma dos itens não bate com o total da nota. Pode faltar item ou haver número errado: confira com o papel antes de confirmar."),
      jaLida && !jaLida.x ? el("p", { cls: "pAt", role: "alert" }, `Esta nota já foi lida, na entrega de ${P.dm(data(jaLida.d))}.${jaLida.d === lida.data ? " Confirmar de novo só troca os preços dela." : " Confirmar vai repetir os preços em outra data."}`) : null,
      troca.length && !(jaLida && !jaLida.x) ? el("p", { cls: "pAt" }, troca.length > 1 ? `${troca.length} itens já têm preço nesta entrega. Vale o da nota.` : `${troca[0]} já tem preço nesta entrega. Vale o da nota.`) : null,
      el("p", { cls: "muted" }, semI || duv ? `Confira primeiro ${semI + duv > 1 ? "os " + (semI + duv) + " itens marcados" : "o item marcado"}. Na próxima nota, o sistema já sabe.` : "Todos os itens foram reconhecidos."),
      el("div", { cls: "prNota" }, el("div", { cls: "prN prNC" }, ["Na nota", "No sistema", "Chegou", "Preço"].map(t => el("small", {}, t))), inicial.map(linha)),
      el("div", { cls: "prFim" }, lida.falta ? el("p", { cls: "prRec at", role: "alert" }, lida.falta) : null, el("button", { cls: "btn pri", onclick: confirma }, "Confirmar os preços"), el("button", { cls: "btn", onclick: sai }, "Cancelar"))];
  }
  const rasc = new Map(); // a unidade escolhida antes de digitar o preço
  // Fechado: as médias dos meses terminados e as entregas guardadas, para conferir ou corrigir.
  function historico(P, q, es, temPreco, vai) {
    const ms = estado().medias[q], agora = mesAntes(0), meses = [...new Set([...Object.keys(ms), ...Object.keys(es).filter(temPreco).map(mesDe)])].sort().reverse(); if (!meses.length) return null;
    return [el("h3", {}, "Médias por mês"), meses.map(m => {
      const l = Object.entries(ms[m] || {}).sort((a, b) => a[0].localeCompare(b[0], "pt")), ds = Object.keys(es).filter(d => mesDe(d) === m && temPreco(d)).sort(), k = q + m;
      return el("details", { cls: "pAlim prMes", open: abertos.has(k), ontoggle: v => { if (v.target.open) abertos.add(k); else abertos.delete(k); } }, el("summary", {}, el("b", {}, nomeMes(m)), el("span", {}, m >= agora ? "Mês em andamento" : `Média de ${l.length} ${l.length === 1 ? "item" : "itens"}`)),
        m >= agora ? el("p", { cls: "muted" }, "A média é registrada quando o mês terminar.") : l.map(([n, x]) => el("p", {}, el("span", {}, n, el("small", {}, ` ${x.n} ${x.n > 1 ? "entregas" : "entrega"}`)), el("b", {}, real(x.m) + " por " + (x.un || "kg")))),
        ds.length ? el("div", { cls: "prDs" }, el("small", {}, "Entregas:"), ds.map(d => el("button", { cls: "lnk", "aria-label": `Ver a entrega de ${P.dm(data(d))}`, onclick: () => { rasc.clear(); vai(d); $("#dlg").scrollTop = 0; } }, P.dm(data(d))))) : null);
    })];
  }
  return { ARQUIVO, ve, tela, liga, abre: () => { qual = "feira"; escolhida = recado = lida = null; mais = { feira: [], capim: [] }; abertos = new Set(); rasc.clear(); }, porKg, ultimo, fecha, pesou, conteudo, junta, enviado, pend: () => !!guarda.ler("precos", {}).pend, tag: () => guarda.ler("precos", {}).tag };
})();
