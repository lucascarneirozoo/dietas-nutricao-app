"use strict";
// Manejo alimentar: em que dias, em que refeições, com que corte e em quantas vasilhas a dieta sai da cozinha.
// Junta o que na planilha fica nas abas Energia (dias, vezes, vasilhas) e Manejo Alimentar (horários, apresentação).
// No item: dias [0 a 6, segunda é 0], horas [números das refeições, a partir de 1], corte, gUn (peso de uma unidade).
// Sem valor: todos os dias, na 1ª refeição, com o corte mais comum da categoria e pesado em gramas.
const Manejo = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], TODOS = [0, 1, 2, 3, 4, 5, 6];
  // Os nomes curtos são os da lista "Apresentação" da planilha.
  const CORTES = [["Inteiro", "Inteiro"], ["1/2", "Metade"], ["1/3", "Um terço"], ["1/4", "Um quarto"], ["Pic. Grd.", "Picado grande"], ["Pic. Méd.", "Picado médio"], ["Pic. Peq.", "Picado pequeno"], ["Moído", "Moído"], ["Seco", "Seco"], ["Úmido", "Úmido"], ["Pó", "Pó"], ["Polvilhado", "Polvilhado"]];
  // O mais usado em cada categoria nas fichas atuais.
  const COMUM = { "Ração": "Seco", "Legumes": "Pic. Méd.", "Frutas": "Pic. Méd.", "Suplementos": "Polvilhado", "Carnes": "Pic. Grd.", "Gorduras": "Polvilhado", "Bebidas": "Úmido", "Sucedâneo": "Úmido" };
  let aberto = null;

  const grupo = i => ALIM[i.alimento]?.["Grupo alimentar"];
  const dias = i => i.dias?.length ? i.dias : TODOS;
  const horas = i => { const h = (i.horas || []).filter(n => n <= D.refeicoes.length); return h.length ? h : [1]; };
  const corte = i => i.corte || COMUM[grupo(i)] || "Inteiro";
  const nomeItem = i => { const c = CAT[grupo(i)]; return c?.media === i.alimento ? c.nome + " (média)" : i.alimento; };
  const lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0];
  const rotDias = d => d.length === 7 ? "todo dia" : d.length === 6 ? "todo dia, menos " + DIAS[TODOS.find(k => !d.includes(k))] : lista(d.map(k => DIAS[k]));
  const rotHoras = h => lista(h.map(n => { const o = D.refeicoes[n - 1]?.oferta; return n + "ª" + (o ? " (" + o + ")" : ""); }));
  const media = g => g < 1000 ? nf(g, g < 10 ? 1 : 0) + " g" : peso(Math.round(g));
  const quanto = (g, i) => i.gUn > 0 ? nf(g / i.gUn, 1) + " un" : peso(g);
  const noDia = x => { const h = horas(x.item).length; return (h > 1 ? h + "×" : "") + quanto(x.porcaoG, x.item); }; // "2×16 g": duas refeições de 16 g
  const resumo = x => { const n = dias(x.item).length; return noDia(x) + (n < 7 ? `, ${n}x na semana` : ""); };

  /* ---------- conta ---------- */
  // Média por dia do que seria pesado com outra precisão, outros dias ou outras refeições.
  function pesado(x, prec, n = dias(x.item).length, v = horas(x.item).length) {
    const i = x.item, f = n / 7 * v * (+D.vasilhas || 1);
    return Motor.pesavel(x.idealG / f, i.gUn > 0 ? i.gUn / 2 : i.precisao || prec) * f;
  }
  // Escolhe os dias mais vazios, para que os itens pequenos se alternem na semana.
  function escolheDias(i, n) {
    const ops = { 1: [[2], [4], [1], [3], [0]], 2: [[1, 4], [0, 3], [2, 5]], 3: [[1, 3, 5], [0, 2, 4]] }[n];
    const carga = TODOS.map(k => D.itens.filter(o => o !== i && o.inc > 0 && dias(o).length < 7 && dias(o).includes(k)).length);
    const peso = d => d.reduce((s, k) => s + carga[k], 0);
    return ops.reduce((a, b) => peso(b) < peso(a) ? b : a);
  }
  // Muda a parte do item para que o ideal seja o que se consegue pesar. A energia total fica igual e os outros cedem na mesma proporção.
  function proporcao(x, r) {
    const come = (x.item.come || 100) / 100, an = +D.animais || 1, c = y => y.idealG / an * ((y.item.come || 100) / 100);
    const alvo = x.pesadoG / an * come * .998, K = r.itens.reduce((s, y) => s + c(y) * y.em, 0), resto = K - c(x) * x.em; // .998: folga para não cair no degrau de cima
    const f = resto > 0 ? (K - alvo * x.em) / resto : 0;
    if (!(f >= .9)) return null; // mexeria demais no restante da dieta
    const novo = r.itens.map(y => y === x ? alvo : c(y) * f), t = novo.reduce((s, v) => s + v, 0), tot = r.itens.reduce((s, y) => s + y.item.inc, 0);
    return novo.map(v => v / t * tot);
  }
  // O arredondamento pesa demais neste item: propõe o que se faz na prática, servir em menos dias ou acertar a proporção.
  function sugestao(x, r) {
    const i = x.item, atual = x.pesadoG / x.idealG - 1; if (!(atual > .3)) return null;
    const n0 = dias(i).length, v0 = horas(i).length, sobra = (n, v) => pesado(x, D.precisao, n, v) / x.idealG - 1;
    const ops = [...(v0 > 1 ? [[n0, 1]] : []), ...(i.inc > 20 ? [] : [3, 2, 1].filter(n => n < n0).flatMap(n => v0 > 1 ? [[n, v0], [n, 1]] : [[n, v0]]))].map(([n, v]) => ({ n, v, s: sobra(n, v) }));
    const m = ops.find(o => o.s <= .15) || ops.filter(o => o.s < atual - .1).sort((a, b) => a.s - b.s)[0], p = proporcao(x, r);
    const bt = (f, t, por) => el("button", { "data-f": f + i.alimento, onclick: () => mudou(por) }, t);
    let sm = null;
    if (m) {
      const d = m.n < n0 ? escolheDias(i, m.n) : null, q = quanto(pesado(x, D.precisao, m.n, m.v) / (m.n / 7 * m.v * (+D.vasilhas || 1)), i);
      sm = bt("sd", `Servir ${q}` + (m.v < v0 ? " em uma refeição só" : "") + (d ? `, ${m.n === 1 ? "1 vez" : m.n + " vezes"} na semana (${rotDias(d)})` : ""), () => { if (d) i.dias = d; if (m.v < v0) i.horas = [horas(i)[0]]; });
    }
    const sp = p && bt("sp", `Manter ${quanto(x.porcaoG, i)} e subir para ${nf(p[r.itens.indexOf(x)], 1)}% da dieta`, () => r.itens.forEach((y, k) => y.item.inc = p[k]));
    if (!sm && !sp) return null;
    return el("div", { cls: "aviso" }, `${nomeItem(i)}: o ideal é ${nf(x.idealG, 1)} g por dia, mas o arredondamento dá ${media(x.pesadoG)}. `, el("div", {}, sm), el("div", {}, sp));
  }

  /* ---------- tela ---------- */
  const botoes = (rot, ops, tem, por, f) => el("div", { cls: "larga", role: "group", "aria-label": rot }, el("div", { cls: "rot" }, rot), el("div", { cls: "tog" }, ops.map(([v, t]) => el("button", { type: "button", "aria-pressed": String(tem.includes(v)), "data-f": f + v, onclick: () => {
    const n = tem.includes(v) ? tem.filter(k => k !== v) : [...tem, v].sort((a, b) => a - b); if (!n.length) return toast("Deixe pelo menos um marcado."); mudou(() => por(n)); } }, t))));
  function detalhe(x) {
    const i = x.item, f = i.alimento, irmaos = itensDe(grupo(i)).filter(o => o !== i);
    return el("div", { cls: "det" }, el("div", { cls: "campos" },
      botoes("Dias", DIAS.map((t, k) => [k, t]), dias(i), n => { if (n.length === 7) delete i.dias; else i.dias = n; }, "dia" + f),
      D.refeicoes.length > 1 && botoes("Refeições", D.refeicoes.map((o, k) => [k + 1, k + 1 + "ª" + (o.oferta ? " " + o.oferta : "")]), horas(i), n => i.horas = n, "hora" + f),
      el("label", { cls: "c" }, "Corte", el("select", { "data-f": "corte" + f, onchange: e => mudou(() => i.corte = e.target.value) }, CORTES.map(([v, t]) => el("option", { value: v, selected: v === corte(i) }, t)))),
      campo("Servir por unidade: peso de uma (g)", "un" + f, i.gUn ? nf(i.gUn, 2) : "", v => { const n = lerNum(v); if (n > 0) i.gUn = n; else delete i.gUn; }, { placeholder: "vazio: em gramas" })),
      irmaos.length ? el("button", { cls: "lnk", "data-f": "copia" + f, onclick: () => { mudou(() => irmaos.forEach(o => { if (i.dias) o.dias = i.dias.slice(); else delete o.dias; o.horas = horas(i).slice(); o.corte = corte(i); })); toast("Dias, refeições e corte copiados."); } }, `Usar igual nos outros de ${CAT[grupo(i)].nome.toLowerCase()}`) : null);
  }
  const hora = (k, c, rot) => el("label", { cls: "c" }, rot, el("input", { type: "time", "data-f": c + k, value: D.refeicoes[k][c], onchange: e => mudou(() => D.refeicoes[k][c] = e.target.value) }));
  function tiraRefeicao(k) {
    D.itens.forEach(i => { if (i.horas) { i.horas = i.horas.filter(n => n !== k + 1).map(n => n > k + 1 ? n - 1 : n); if (!i.horas.length) delete i.horas; } });
    D.refeicoes.splice(k, 1);
  }
  // A mesma tabela da ficha alimentar: quantidade por vasilha, em cada dia.
  function semana(l) {
    const an = +D.animais || 1, kc = TODOS.map(k => l.reduce((s, x) => s + (dias(x.item).includes(k) ? x.comidoG * 7 / dias(x.item).length * x.em : 0), 0) / energia() * 100);
    return el("div", { cls: "rolar", tabindex: "0", role: "region", "aria-label": "Semana" }, el("table", { cls: "sem" }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), DIAS.map(d => el("th", {}, d)))),
      el("tbody", {}, l.map(x => el("tr", {}, el("td", {}, nomeItem(x.item)), TODOS.map(k => el("td", {}, dias(x.item).includes(k) ? noDia(x) : "–")))),
        el("tr", { cls: "tot" }, el("td", {}, "Energia do dia"), kc.map(v => el("td", {}, nf(v) + "%"))))));
  }
  function cartao(r) {
    if (!r) return null;
    const l = CATS.flatMap(c => r.itens.filter(x => grupo(x.item) === c.id)), vas = +D.vasilhas || 1;
    return el("section", { cls: "card manejo" }, el("div", { cls: "topo" }, el("h2", {}, "3. Manejo alimentar")),
      el("div", { cls: "campos" }, campo("Recinto", "recinto", D.recinto, v => D.recinto = v.trim(), { inputmode: "text" }), campo("Quantas vasilhas", "vasilhas", vas, v => D.vasilhas = Math.max(1, Math.round(lerNum(v))))),
      D.refeicoes.map((o, k) => el("div", { cls: "ref" }, el("b", {}, k + 1 + "ª"), hora(k, "prep", "Preparo"), hora(k, "oferta", "Oferta"), D.refeicoes.length > 1 ? el("button", { cls: "x", "aria-label": `Retirar a ${k + 1}ª refeição`, onclick: () => mudou(() => tiraRefeicao(k)) }, "✕") : el("span"))),
      D.refeicoes.length < 7 && el("button", { cls: "lnk", "data-f": "maisRef", onclick: () => mudou(() => D.refeicoes = [...D.refeicoes, { prep: "", oferta: "" }]) }, "+ Outra refeição"),
      el("div", { cls: "muted", style: "margin:8px 0 4px" }, `Quantidade ${vas > 1 ? "por vasilha" : "para pesar"}${l.some(x => horas(x.item).length > 1) ? ". 2×10 g quer dizer 10 g em cada uma de duas refeições" : ""}. Toque no item para mudar dias, refeição ou corte.`),
      l.map(x => { const i = x.item, ab = aberto === i.alimento; return [el("button", { cls: "mj", "aria-expanded": String(ab), "data-f": "mj" + i.alimento, onclick: () => { aberto = ab ? null : i.alimento; desenha(); } }, el("b", {}, nomeItem(i)), el("b", {}, noDia(x)), el("small", {}, `${rotDias(dias(i))} · ${rotHoras(horas(i))} · ${CORTES.find(c => c[0] === corte(i))?.[1] || corte(i)} ${ab ? "▴" : "▾"}`)), ab && detalhe(x)]; }),
      el("label", { cls: "rot", style: "display:block;margin-top:12px" }, "Observações", el("textarea", { "data-f": "obs", onchange: e => mudou(() => D.obs = e.target.value.trim()) }, D.obs)),
      l.some(x => dias(x.item).length < 7) ? [el("h3", {}, "Semana" + (vas > 1 ? ", por vasilha" : "")), semana(l)] : null);
  }
  return { cartao, sugestao, dias, horas, pesado, resumo, media };
})();
