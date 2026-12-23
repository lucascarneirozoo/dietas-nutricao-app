"use strict";
// Manejo alimentar: em que dias, em que refeições, com que corte e em quantas vasilhas a dieta sai da cozinha.
// Junta o que na planilha fica nas abas Energia (dias, vezes, vasilhas) e Manejo Alimentar (horários, apresentação).
// Na refeição: prep, oferta e vasilhas (1 é uma só, para o grupo todo). Dietas antigas tinham um só número, em D.vasilhas.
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
  const vas = n => +D.refeicoes[n - 1]?.vasilhas || +D.vasilhas || 1;
  const vasilhas = (i, h = horas(i)) => h.map(vas);
  const corte = i => i.corte || COMUM[grupo(i)] || "Inteiro";
  const nomeItem = i => { const c = CAT[grupo(i)]; return c?.media === i.alimento ? c.nome + " (média)" : i.alimento; };
  const lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0];
  const rotDias = d => d.length === 7 ? "todo dia" : d.length === 6 ? "todo dia, menos " + DIAS[TODOS.find(k => !d.includes(k))] : lista(d.map(k => DIAS[k]));
  const rotHoras = h => lista(h.map(n => { const p = [D.refeicoes[n - 1]?.oferta, vas(n) > 1 && vas(n) + " vasilhas"].filter(Boolean); return n + "ª" + (p.length ? " (" + p.join(", ") + ")" : ""); }));
  const media = g => g < 1000 ? nf(g, g < 10 ? 1 : 0) + " g" : peso(Math.round(g));
  const quanto = (g, i) => i.gUn > 0 ? nf(g / i.gUn, 1) + " un" : peso(g);
  // "2×16 g": duas refeições de 16 g. Quando muda de uma para outra: "1ª 500 g, 2ª 1 kg".
  const porcoes = (l, i, h) => l.every(p => p === l[0]) ? (l.length > 1 ? l.length + "×" : "") + quanto(l[0], i) : l.map((p, k) => h[k] + "ª " + quanto(p, i)).join(", ");
  const noDia = x => porcoes(x.porcoes, x.item, horas(x.item));
  const cada = (i, h = horas(i)) => vasilhas(i, h).some(v => v > 1) ? " por vasilha" : "";
  const resumo = x => { const n = dias(x.item).length; return noDia(x) + cada(x.item) + (n < 7 ? `, ${n}x na semana` : ""); };

  /* ---------- conta ---------- */
  // O que seria pesado com outra precisão, outros dias ou outras refeições: { porcoes, media por dia }.
  const simula = (x, prec, n = dias(x.item).length, h = horas(x.item)) => Motor.porcoes(x.idealG, n, vasilhas(x.item, h), x.item.gUn > 0 ? x.item.gUn / 2 : x.item.precisao || prec);
  const pesado = (x, prec) => simula(x, prec).media;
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
    const v = vasilhas(x.item), cabe = Math.min(...x.porcoes.map((p, k) => p * v[k])) * v.length * dias(x.item).length / 7; // nenhuma refeição passa do que já é pesado
    if (!(cabe > x.idealG)) return null;
    const alvo = cabe / an * come * .998, K = r.itens.reduce((s, y) => s + c(y) * y.em, 0), resto = K - c(x) * x.em; // .998: folga para não cair no degrau de cima
    const f = resto > 0 ? (K - alvo * x.em) / resto : 0;
    if (!(f >= .9)) return null; // mexeria demais no restante da dieta
    const novo = r.itens.map(y => y === x ? alvo : c(y) * f), t = novo.reduce((s, v) => s + v, 0), tot = r.itens.reduce((s, y) => s + y.item.inc, 0);
    return novo.map(v => v / t * tot);
  }
  // O arredondamento pesa demais neste item: propõe o que se faz na prática, servir em menos dias ou acertar a proporção.
  function sugestao(x, r) {
    const i = x.item, atual = x.pesadoG / x.idealG - 1; if (!(atual > .3)) return null;
    const n0 = dias(i).length, h0 = horas(i), uma = [h0.reduce((a, b) => vas(b) < vas(a) ? b : a)], varias = h0.length > 1;
    const ops = [...(varias ? [[n0, uma]] : []), ...(i.inc > 20 ? [] : [3, 2, 1].filter(n => n < n0).flatMap(n => varias ? [[n, h0], [n, uma]] : [[n, h0]]))].map(([n, h]) => { const q = simula(x, D.precisao, n, h); return { n, h, q, s: q.media / x.idealG - 1 }; });
    const m = ops.find(o => o.s <= .15) || ops.filter(o => o.s < atual - .1).sort((a, b) => a.s - b.s)[0], p = proporcao(x, r);
    const bt = (f, t, por) => el("button", { "data-f": f + i.alimento, onclick: () => mudou(por) }, t);
    let sm = null;
    if (m) {
      const d = m.n < n0 ? escolheDias(i, m.n) : null, junta = m.h.length < h0.length;
      sm = bt("sd", `Servir ${porcoes(m.q.porcoes, i, m.h)}${cada(i, m.h)}` + (junta ? ` só na ${m.h[0]}ª refeição` : "") + (d ? `, ${m.n === 1 ? "1 vez" : m.n + " vezes"} na semana (${rotDias(d)})` : ""), () => { if (d) i.dias = d; if (junta) i.horas = m.h; });
    }
    const sp = p && bt("sp", `Manter ${noDia(x)}${cada(i)} e subir para ${nf(p[r.itens.indexOf(x)], 1)}% da dieta`, () => r.itens.forEach((y, k) => y.item.inc = p[k]));
    if (!sm && !sp) return null;
    return el("div", { cls: "aviso" }, `${nomeItem(i)}: o ideal é ${x.idealG < 1000 ? nf(x.idealG, 1) + " g" : media(x.idealG)} por dia, mas o arredondamento dá ${media(x.pesadoG)}. `, el("div", {}, sm), el("div", {}, sp));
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
      campo("Servir por unidade (indicar o peso de uma unidade (g))", "un" + f, i.gUn ? nf(i.gUn, 2) : "", v => { const n = lerNum(v); if (n > 0) i.gUn = n; else delete i.gUn; }, { placeholder: "vazio: em gramas" })),
      irmaos.length ? el("button", { cls: "lnk", "data-f": "copia" + f, onclick: () => { mudou(() => irmaos.forEach(o => { if (i.dias) o.dias = i.dias.slice(); else delete o.dias; o.horas = horas(i).slice(); o.corte = corte(i); })); toast("Dias, refeições e corte copiados."); } }, `Usar igual nos outros de ${CAT[grupo(i)].nome.toLowerCase()}`) : null);
  }
  const hora = (k, c, rot) => el("label", { cls: "c" }, rot, el("input", { type: "time", "data-f": c + k, value: D.refeicoes[k][c], onchange: e => mudou(() => D.refeicoes[k][c] = e.target.value) }));
  function tiraRefeicao(k) {
    D.itens.forEach(i => { if (i.horas) { i.horas = i.horas.filter(n => n !== k + 1).map(n => n > k + 1 ? n - 1 : n); if (!i.horas.length) delete i.horas; } });
    D.refeicoes.splice(k, 1);
  }
  // A tabela da ficha alimentar, separada por refeição: quantidade por vasilha, em cada dia.
  function semana(l) {
    const kc = TODOS.map(k => l.reduce((s, x) => s + (dias(x.item).includes(k) ? x.comidoG * 7 / dias(x.item).length * x.em : 0), 0) / energia() * 100);
    const linhas = D.refeicoes.map((o, k) => {
      const q = l.filter(x => horas(x.item).includes(k + 1)), v = vas(k + 1); if (!q.length) return null;
      return [D.refeicoes.length > 1 || v > 1 ? el("tr", { cls: "gr" }, el("td", { colspan: 8 }, `${k + 1}ª refeição` + (o.oferta ? ", " + o.oferta : "") + (v > 1 ? `: ${v} vasilhas, quantidade em cada uma` : D.refeicoes.some((_, z) => vas(z + 1) > 1) ? ": 1 vasilha para o grupo" : ""))) : null,
        q.map(x => el("tr", {}, el("td", {}, nomeItem(x.item)), TODOS.map(d => el("td", {}, dias(x.item).includes(d) ? quanto(x.porcoes[horas(x.item).indexOf(k + 1)], x.item) : "–"))))];
    });
    return el("div", { cls: "rolar", tabindex: "0", role: "region", "aria-label": "Semana" }, el("table", { cls: "sem" }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), DIAS.map(d => el("th", {}, d)))),
      el("tbody", {}, linhas, el("tr", { cls: "tot" }, el("td", {}, "Energia do dia"), kc.map(v => el("td", {}, nf(v) + "%"))))));
  }
  function cartao(r) {
    if (!r) return null;
    const l = CATS.flatMap(c => r.itens.filter(x => grupo(x.item) === c.id)), porVas = l.some(x => cada(x.item));
    return el("section", { cls: "card manejo" }, el("div", { cls: "topo" }, el("h2", {}, "3. Manejo alimentar")),
      el("div", { cls: "campos" }, campo("Recinto", "recinto", D.recinto, v => D.recinto = v.trim(), { inputmode: "text" })),
      D.refeicoes.map((o, k) => el("div", { cls: "ref" }, el("b", {}, k + 1 + "ª"), hora(k, "prep", "Preparo"), hora(k, "oferta", "Oferta"), campo("Vasilhas", "vasilhas" + k, vas(k + 1), v => D.refeicoes[k].vasilhas = Math.max(1, Math.round(lerNum(v)))), D.refeicoes.length > 1 ? el("button", { cls: "x", "aria-label": `Retirar a ${k + 1}ª refeição`, onclick: () => mudou(() => tiraRefeicao(k)) }, "✕") : el("span"))),
      D.refeicoes.length < 7 && el("button", { cls: "lnk", "data-f": "maisRef", onclick: () => mudou(() => D.refeicoes = [...D.refeicoes, { prep: "", oferta: "", vasilhas: 1 }]) }, "+ Outra refeição"),
      D.animais > 1 && el("div", { cls: "muted" }, "Vasilhas: 1 é uma só, para o grupo todo. Para servir separado, coloque uma por animal."),
      el("div", { cls: "muted", style: "margin:8px 0 4px" }, `Quantidade ${porVas ? "por vasilha" : "para pesar"}${l.some(x => horas(x.item).length > 1) ? ". 2×10 g quer dizer 10 g em cada uma de duas refeições" : ""}. Toque no item para mudar dias, refeição ou corte.`),
      l.map(x => { const i = x.item, ab = aberto === i.alimento; return [el("button", { cls: "mj", "aria-expanded": String(ab), "data-f": "mj" + i.alimento, onclick: () => { aberto = ab ? null : i.alimento; desenha(); } }, el("b", {}, nomeItem(i)), el("b", {}, noDia(x)), el("small", {}, `${rotDias(dias(i))} · ${rotHoras(horas(i))} · ${CORTES.find(c => c[0] === corte(i))?.[1] || corte(i)} ${ab ? "▴" : "▾"}`)), ab && detalhe(x)]; }),
      el("label", { cls: "rot", style: "display:block;margin-top:12px" }, "Observações", el("textarea", { "data-f": "obs", onchange: e => mudou(() => D.obs = e.target.value.trim()) }, D.obs)),
      D.refeicoes.length > 1 || l.some(x => dias(x.item).length < 7) ? [el("h3", {}, "Semana"), semana(l)] : null);
  }
  return { cartao, sugestao, dias, horas, vasilhas, pesado, resumo, media, nomeItem };
})();
