"use strict";
// Preços: a parte do Painel onde se anota o preço de cada entrega de hortifrúti e de capins, que não passam pelo Estoque. O preço dos itens do Estoque vai entrar por lá, na nota.
// A tela mostra só a última entrega. As outras ficam guardadas e, quando o mês termina, a média de cada item é registrada como a daquele mês.
// O preço é digitado como vem na nota, por kg, por caixa ou por feixe; a conta é sempre por kg. A média é a simples, de uma entrega para outra, porque o app não sabe quantos kg vieram.
// Na pasta de dados, em "Precos.json", à parte do Painel.json, porque a versão anterior do app não guardaria um campo novo dele:
//   { versao: 1, entregas: { feira: { "2026-12-28": { "Banana": { v: 4.5, un: "kg", em } } }, capim: { … { v: 6, un: "feixe", p: 9000, em } } }, medias: { feira: { "2026-12": { "Banana": { m: 4.45, n: 8 } } }, capim: {} } }.
//   v: R$ por un; p: gramas da caixa ou do feixe naquela entrega; em: quando foi anotado. Preço apagado fica com v: 0, para não voltar de outro computador. m: R$ por kg; n: de quantas entregas.
// As médias saem das entregas: corrigir uma entrega antiga corrige a média do mês dela. As entregas ficam por 12 meses, e as médias, para sempre.
const Precos = (() => {
  const ARQUIVO = "Precos.json", QUAIS = { feira: "Hortifrúti", capim: "Capins" }, MESES = 12;
  // Quem vê e quem preenche. O Líder preenche, porque recebe as entregas (Lucas).
  const VE = ["rt", "formulador", "lider"], PREENCHE = ["rt", "lider"], ve = () => VE.includes(Acesso.atual()), preenche = () => PREENCHE.includes(Acesso.atual());
  const obj = x => !!x && typeof x === "object" && !Array.isArray(x), ordem = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] < b[0] ? -1 : 1));
  const iso = t => t.toLocaleDateString("sv"), mesDe = d => d.slice(0, 7), mesAntes = n => { const t = new Date(); return iso(new Date(t.getFullYear(), t.getMonth() - n, 1)).slice(0, 7); };
  const estado = () => { const e = guarda.ler("precos", {}); return { ...e, entregas: { feira: {}, capim: {}, ...e.entregas }, medias: { feira: {}, capim: {}, ...e.medias } }; };
  // R$ por kg. Nada quando falta o preço ou o peso da caixa.
  const porKg = x => !x?.v ? 0 : x.un === "kg" ? x.v : x.p ? x.v / (x.p / 1000) : 0;

  /* ---------- médias e pasta de dados ---------- */
  function mediaDe(dias) {
    const m = {}; dias.forEach(d => Object.entries(d).forEach(([n, x]) => { const v = porKg(x); if (v) (m[n] ||= []).push(v); }));
    return ordem(Object.fromEntries(Object.entries(m).map(([n, l]) => [n, { m: +(l.reduce((s, v) => s + v, 0) / l.length).toFixed(4), n: l.length }])));
  }
  // Refaz as médias dos meses já terminados que ainda têm as entregas, e tira as entregas antigas, um mês inteiro de cada vez.
  function fecha({ entregas, medias }) {
    const agora = mesAntes(0), limite = mesAntes(MESES), s = { entregas: {}, medias: {} };
    for (const q of Object.keys(QUAIS)) {
      const es = Object.entries(entregas[q] || {}), ms = { ...medias[q] };
      [...new Set(es.map(([d]) => mesDe(d)))].filter(m => m < agora && m >= limite).forEach(m => { const r = mediaDe(es.filter(([d]) => mesDe(d) === m).map(x => x[1])); if (Object.keys(r).length) ms[m] = r; else delete ms[m]; });
      s.entregas[q] = ordem(Object.fromEntries(es.filter(([d]) => mesDe(d) >= limite).map(([d, x]) => [d, ordem(x)]))); s.medias[q] = ordem(ms);
    }
    return s;
  }
  const escreve = ({ entregas, medias }) => JSON.stringify({ versao: 1, entregas, medias }, null, 1), conteudo = () => escreve(estado());
  function grava(e) { if (!guarda.por("precos", { ...fecha(e), tag: e.tag, pend: true })) { recado = { t: "Não consegui guardar neste navegador." }; return false; } Nuvem.sincronizar(); return true; }
  const vale = x => obj(x) && typeof x.v === "number" && x.v >= 0 && ["kg", "caixa", "feixe"].includes(x.un) && (x.p == null || typeof x.p === "number");
  // De cada item em cada entrega vale a anotação mais nova: duas pessoas podem preencher ao mesmo tempo.
  function junta(la, tag) {
    if (!obj(la?.entregas) || !obj(la.medias) || Object.keys(QUAIS).some(q => !Object.values(la.entregas[q] || {}).every(d => obj(d) && Object.values(d).every(vale)) || !Object.values(la.medias[q] || {}).every(obj))) throw new Error("formato");
    const c = estado(), n = { entregas: {}, medias: {} };
    for (const q of Object.keys(QUAIS)) {
      const r = n.entregas[q] = structuredClone(la.entregas[q] || {}); Object.entries(c.entregas[q]).forEach(([d, l]) => Object.entries(l).forEach(([i, x]) => { const y = r[d]?.[i]; if (!y || (x.em || "") > (y.em || "")) (r[d] ||= {})[i] = x; }));
      n.medias[q] = { ...c.medias[q], ...la.medias[q] };
    }
    const f = fecha(n); guarda.exige("precos", { ...f, tag, pend: escreve(f) !== escreve({ entregas: la.entregas, medias: la.medias }) });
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
  const real = v => "R$\u00a0" + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), uns = q => q === "feira" ? ["kg", "caixa"] : ["kg", "feixe"];
  const data = d => new Date(d + "T12:00"), nomeMes = m => { const t = data(m + "-01").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t[0].toUpperCase() + t.slice(1); };
  const diz = x => `${real(x.v)} por ${x.un}`;
  // P: o que vem do Painel: { ultimaEntrega(qual), itens(qual): [{ n, c }], grupos(qual): [[c, título]], outros(qual): nomes, peso(qual, item, data): g, poeCaixa, dia(data), dm, escolhe, tela }.
  function tela(P) {
    naTela = P.tela; const e = estado(), f = fecha(e); if (escreve(f) !== escreve(e)) grava({ ...e, ...f }); // o mês terminou: registra a média
    const q = qual, hoje = iso(new Date()), es = estado().entregas[q], temPreco = d => Object.values(es[d] || {}).some(x => x.v), ult = [P.ultimaEntrega(q), ...Object.keys(es).filter(d => d <= hoje && temPreco(d))].sort().at(-1), id = escolhida || ult, pode = preenche();
    const nela = es[id] || {}, vai = d => { recado = null; escolhida = d === ult ? null : d; P.tela(); };
    // Os itens das dietas em uso, os que já têm preço nesta entrega ou na última e os incluídos agora.
    const itens = P.itens(q), poe = n => { if (!itens.some(x => x.n === n)) itens.push({ n, c: P.grupoDe(q, n) }); }; Object.keys(nela).filter(n => nela[n].v).forEach(poe); Object.keys(es).filter(d => d < id && temPreco(d)).sort().slice(-1).forEach(d => Object.keys(es[d]).filter(n => es[d][n].v).forEach(poe)); mais[q].forEach(poe);
    itens.sort((a, b) => a.n.localeCompare(b.n, "pt"));
    const antes = new Map(itens.map(x => [x.n, ultimo(q, x.n, iso(new Date(data(id) - 864e5)))])), faltam = itens.filter(x => !nela[x.n]?.v), repete = faltam.filter(x => antes.get(x.n));
    const anota = l => { recado = null; const e = estado(), d = { ...e.entregas[q][id] }, em = new Date().toISOString(); Object.entries(l).forEach(([n, x]) => { d[n] = { ...x, em }; }); e.entregas[q][id] = d; return grava(e); };
    // O campo seguinte continua escolhido depois de a tela ser refeita.
    const refaz = () => setTimeout(() => { const a = document.activeElement?.closest?.(".prTab") && document.activeElement.getAttribute("aria-label"); if (!$("#dlg").open || !$("#dlg .prTab")) return; P.tela(); if (a) { const c = $(`#dlg .prTab [aria-label="${CSS.escape(a)}"]`); c?.focus({ preventScroll: true }); c?.select?.(); } });
    const unDe = n => rasc.get(n)?.un || (nela[n]?.v ? nela[n].un : antes.get(n)?.un) || "kg", pesoDe = (n, un) => un === "kg" ? 0 : (nela[n]?.un === un && nela[n].p) || P.peso(q, n, id) || (antes.get(n)?.un === un && antes.get(n).p) || 0;
    const nota = (n, un, v, p) => ({ v, un, ...(un !== "kg" && p && { p }) });
    const linha = ({ n }) => {
      const x = nela[n]?.v ? nela[n] : null, a = antes.get(n), un = unDe(n), p = pesoDe(n, un), k = porKg(x), ka = porKg(a), longe = k && ka && (k > ka * 2.5 || k < ka / 2.5);
      const preco = el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${n}: preço, em R$`, placeholder: "–", value: x ? x.v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "", onfocus: v => v.target.select(), onchange: v => { const c = Math.round(Math.max(0, lerNum(v.target.value.replace(/r\$\s*/i, ""))) * 100) / 100; if (c || x) anota({ [n]: nota(n, un, c, p) }); refaz(); } });
      const por = el("select", { cls: "sel", "aria-label": `${n}: preço por`, onchange: v => { const u = v.target.value; rasc.set(n, { un: u }); if (x) anota({ [n]: nota(n, u, x.v, pesoDe(n, u)) }); refaz(); } }, uns(q).map(u => el("option", { value: u, selected: u === un }, u)));
      // O peso da caixa é o mesmo do pedido de hortifrúti; o do feixe é o registrado em Volumosos.
      const caixa = un === "caixa" ? el("label", {}, "de", el("input", { cls: "sel" + (x && !p ? " prFalta" : ""), inputmode: "decimal", autocomplete: "off", placeholder: "–", "aria-label": `${n}: peso da caixa, em kg`, value: p ? nf(p / 1000, 1) : "", onfocus: v => v.target.select(), onchange: v => { const g = Math.round(Math.max(0, lerNum(v.target.value)) * 1000); if (x) anota({ [n]: nota(n, un, x.v, g) }); if (id === ult) P.poeCaixa(n, g / 1000); refaz(); } }), "kg") : un === "feixe" ? el("span", {}, p ? `de ${nf(p / 1000, 2)} kg` : "") : null;
      return el("div", { cls: "prL" + (x ? " ok" : ""), "data-n": n }, el("span", {}, n, a && !x ? el("small", {}, `Último: ${diz(a)}, em ${P.dm(data(a.d))}`) : null, longe ? el("small", { cls: "at" }, `Confira: em ${P.dm(data(a.d))} era ${real(ka)} por kg`) : null, x && !k ? el("small", { cls: "at" }, "Falta o peso da caixa") : null),
        pode ? [preco, el("div", { cls: "prU" }, "por", por, caixa)] : el("span", { cls: "prV" }, x ? diz(x) + (x.p ? ` de ${nf(x.p / 1000, 2)} kg` : "") : "–"), el("b", {}, k ? real(k) : "–"));
    };
    const cab = () => el("div", { cls: "prL prC" }, ["Item", ...(pode ? ["Preço (R$)", ""] : ["Preço"]), "Por kg"].map(t => el("small", {}, t))), nomes = pode ? P.outros(q).filter(n => !itens.some(x => x.n === n)) : [];
    const inclui = el("select", { cls: "sel", "aria-label": "Incluir outro item", onchange: v => { const n = v.target.value; if (!n) return; mais[q].push(n); P.tela(); $(`#dlg .prL[data-n="${CSS.escape(n)}"] input`)?.focus(); } }, el("option", { value: "" }, "+ Outro item"), nomes.map(n => el("option", { value: n }, n)));
    const feitos = itens.length - faltam.length, tabelas = P.grupos(q).map(([c, t]) => [t, itens.filter(x => x.c === c)]).filter(x => x[1].length);
    return [P.escolhe("Tipo de preço", Object.values(QUAIS), Object.keys(QUAIS).indexOf(q), k => { qual = Object.keys(QUAIS)[k]; escolhida = recado = null; rasc.clear(); P.tela(); }),
      el("div", { cls: "pAcao" }, el("h3", { cls: "prD" }, `Entrega de ${P.dia(data(id))}`, id === ult ? el("small", {}, " última entrega") : null), el("label", { cls: "prData" }, "Outra data", el("input", { cls: "sel", type: "date", max: hoje, min: mesAntes(MESES - 1) + "-01", value: id, "aria-label": "Data da entrega", onchange: v => { const d = v.target.value; if (!d) return; if (d > hoje || mesDe(d) < mesAntes(MESES - 1)) { recado = { t: d > hoje ? "Escolha uma entrega que já chegou." : "Escolha uma data dos últimos 12 meses." }; return P.tela(); } rasc.clear(); vai(d); } })), escolhida ? el("button", { cls: "btn", onclick: () => { rasc.clear(); vai(ult); } }, "Voltar à última entrega") : null),
      el("p", { cls: "muted" }, itens.length ? `${feitos} de ${itens.length} ${itens.length > 1 ? "itens" : "item"} com preço nesta entrega. Sem preço novo, continua valendo o último.` : "Nenhuma dieta em uso tem item deste grupo."),
      pode && repete.length ? el("button", { cls: "btn", onclick: () => { const ant = estado().entregas[q][id] || {}, l = Object.fromEntries(repete.map(x => { const a = antes.get(x.n); return [x.n, nota(x.n, a.un, a.v, a.un === "feixe" ? P.peso(q, x.n, id) || a.p : a.p)]; })); if (!anota(l)) return P.tela(); rasc.clear(); recado = { t: "Preços repetidos. Mude só os que forem diferentes.", desfaz: () => { recado = null; const e = estado(), d = e.entregas[q][id], em = new Date().toISOString(); Object.keys(l).forEach(n => { d[n] = { ...(ant[n] || l[n]), v: 0, em }; }); grava(e); P.tela(); } }; P.tela(); } }, feitos ? `Repetir o último preço nos outros ${repete.length}` : "Repetir os últimos preços") : null,
      recado ? el("p", { cls: "prRec", role: "status" }, recado.t + " ", recado.desfaz ? el("button", { cls: "lnk", onclick: recado.desfaz }, "Desfazer") : null) : null,
      el("div", { cls: "prTab" }, tabelas.map(([t, l]) => el("section", {}, t ? el("h4", {}, t) : null, cab(), l.map(linha))), nomes.length ? inclui : null),
      historico(P, q, es, temPreco, vai)];
  }
  const rasc = new Map(); // a unidade escolhida antes de digitar o preço
  // Fechado: as médias dos meses terminados e as entregas guardadas, para conferir ou corrigir.
  function historico(P, q, es, temPreco, vai) {
    const ms = estado().medias[q], agora = mesAntes(0), meses = [...new Set([...Object.keys(ms), ...Object.keys(es).filter(temPreco).map(mesDe)])].sort().reverse(); if (!meses.length) return null;
    return [el("h3", {}, "Médias por mês"), meses.map(m => {
      const l = Object.entries(ms[m] || {}).sort((a, b) => a[0].localeCompare(b[0], "pt")), ds = Object.keys(es).filter(d => mesDe(d) === m && temPreco(d)).sort(), k = q + m;
      return el("details", { cls: "pAlim prMes", open: abertos.has(k), ontoggle: v => { if (v.target.open) abertos.add(k); else abertos.delete(k); } }, el("summary", {}, el("b", {}, nomeMes(m)), el("span", {}, m >= agora ? "Mês em andamento" : `Média de ${l.length} ${l.length === 1 ? "item" : "itens"}`)),
        m >= agora ? el("p", { cls: "muted" }, "A média é registrada quando o mês terminar.") : l.map(([n, x]) => el("p", {}, el("span", {}, n, el("small", {}, ` ${x.n} ${x.n > 1 ? "entregas" : "entrega"}`)), el("b", {}, real(x.m) + " por kg"))),
        ds.length ? el("div", { cls: "prDs" }, el("small", {}, "Entregas:"), ds.map(d => el("button", { cls: "lnk", "aria-label": `Ver a entrega de ${P.dm(data(d))}`, onclick: () => { rasc.clear(); vai(d); $("#dlg").scrollTop = 0; } }, P.dm(data(d))))) : null);
    })];
  }
  return { ARQUIVO, ve, tela, abre: () => { qual = "feira"; escolhida = recado = null; mais = { feira: [], capim: [] }; abertos = new Set(); rasc.clear(); }, porKg, ultimo, fecha, pesou, conteudo, junta, enviado, pend: () => !!guarda.ler("precos", {}).pend, tag: () => guarda.ler("precos", {}).tag };
})();
