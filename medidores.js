"use strict";
// Medidores de ração (Lucas, 26/12/2026): a dieta é formulada em gramas e, no fim da etapa 3, o formulador escolhe os medidores (PP, P, M, G) que aparecem para o preparador no bloco das rações, ao lado dos gramas.
// Os pesos de cada medidor cheio ficam em Configurações (medidas.js). A escolha fica no item da dieta (medidor: ["P", "PP"]) e chega à bancada ao liberar, com os pesos, em medR, porque o tablet só lê as fichas.
// O medidor vem em destaque, e os gramas da dieta, ao lado, para a pessoa conferir na balança (Lucas, 26/12/2026, 14h11). Quando o medidor passa mais de 10% da dieta, a diferença aparece destacada, ou o formulador manda essa quantidade para a balança: medidorAte é o maior excesso que ele aceita no item.
const Medidores = (() => {
  const BANCADAS = ["Aves"]; // só nas aves, por enquanto (Lucas)
  const FOLGA = .1, MAX = 12;
  const PARTES = [[1 / 4, "¼"], [1 / 2, "½"], [2 / 3, "⅔"]]; // as divisões que a cozinha já usa (Lucas, 26/12/2026, 14h24)
  // Os medidores que dão g gramas, com os pesos m ({ P: 95 }): { t: "1½ P + 2 PP", g: quanto dá, em gramas inteiros, x: a parte a mais, n: o trabalho }. Nunca a menos (errar para mais, regra do Lucas).
  // Entre as contas com até 10% a mais, a mais simples: menos medidas, menos tamanhos, sem fração quando empata, e a mais perto da dieta. No máximo uma fração em cada conta. Sem nenhuma até 10%, a que passa menos. Nada: seriam medidores demais.
  function conta(g, m) {
    const l = Object.entries(m || {}).sort((a, b) => b[1] - a[1]); let r = null; if (!(g > 0) || !l.length) return null;
    const melhor = y => { if (!r) return true; const a = y.x <= FOLGA + 1e-9, b = r.x <= FOLGA + 1e-9, d = a && b ? y.n - r.n || y.x - r.x : a !== b ? (a ? -1 : 1) : y.x - r.x || y.n - r.n; return d < -1e-9; };
    // qs: os inteiros de cada tamanho; f: a fração, [tamanho, parte].
    const fecha = (qs, f, falta) => {
      const x = Math.max(0, -falta / g), tams = l.filter((_, k) => qs[k] || f?.[0] === k).length, y = { g: Math.round(g - falta), x, n: qs.reduce((s, q) => s + q, 0) + (f ? 1.25 : 0) + (tams - 1) * .25 + x * 5 };
      if (melhor(y)) r = { ...y, t: l.map(([nome], k) => { const p = f?.[0] === k ? f[1][1] : ""; return qs[k] || p ? `${qs[k] || ""}${p} ${nome}` : ""; }).filter(Boolean).join(" + ") };
    };
    const tenta = (k, falta, n, qs, f) => {
      if (falta <= 1e-6) return fecha([...qs, ...l.slice(k).map(() => 0)], f, falta); if (k === l.length) return;
      for (let q = 0; n + q <= MAX; q++) { const resta = falta - q * l[k][1]; tenta(k + 1, resta, n + q, [...qs, q], f); if (resta <= 1e-6) break; }
    };
    tenta(0, g, 0, []); l.forEach(([, peso], k) => PARTES.forEach(p => tenta(0, g - p[0] * peso, 1, [], [k, p]))); return r;
  }
  // O que a cozinha põe em cada vasilha de uma ração, sem repetir: [{ t: refeições e grupo, g }].
  function porcoes(f, nome) {
    const m = new Map(), gs = f.recintos ? Ficha.grupos(f) : [null];
    gs.forEach(g => f.refeicoes.forEach(o => o.itens.forEach(i => { if (i.nome !== nome || i.un) return; const v = (g ? Ficha.serve(i, i, o, g) : i).g, t = gs.length < 2 ? "" : g.t || Ficha.rotGrupo(g), k = [t, v].join("|"), x = m.get(k); if (x) x.r.push(Ficha.curto(o)); else m.set(k, { t, g: v, r: [Ficha.curto(o)] }); })));
    return [...m.values()].map(x => ({ g: x.g, t: [x.t, [...new Set(x.r)].join(", ")].filter(Boolean).join(" · ") }));
  }
  const vale = d => !d.vet && BANCADAS.includes(d.bancada);
  // Só os tamanhos escolhidos que têm peso em Configurações.
  const escolhidos = i => { const t = Medidas.racao(i.alimento) || {}, l = Object.entries(t).filter(([k]) => i.medidor?.includes(k)).sort((a, b) => a[1] - b[1]); return l.length ? Object.fromEntries(l) : null; };
  const limite = i => i.medidorAte == null ? Infinity : Math.max(FOLGA, i.medidorAte), cabe = (i, c) => c && c.x <= limite(i) + 1e-3;
  // Põe na ficha a escolha da dieta aberta. x: o maior excesso que o formulador aceitou ao liberar. Se depois a lista de recintos mudar e a conta passar disso, a tela manda para a balança.
  function naFicha(f) {
    if (!vale(D)) return f; const medR = {};
    D.itens.forEach(i => { const m = escolhidos(i), l = m ? porcoes(f, i.alimento).map(p => conta(p.g, m)).filter(c => cabe(i, c)) : []; if (l.length) medR[i.alimento] = { m, x: +Math.max(FOLGA, ...l.map(c => c.x)).toFixed(4) }; });
    return Object.keys(medR).length ? { ...f, medR } : f;
  }
  // Para o preparador: os medidores de g gramas do item i da ficha f: { med: "1½ P + 2 PP", medG: quanto dá, só quando passa muito da dieta }. Vazio: na balança.
  function naBancada(f, i, g) { const r = f.medR?.[i.nome], c = r && !i.un && conta(g, r.m); return !c || c.x > r.x + 1e-3 ? {} : { med: c.t, ...(c.x > FOLGA + 1e-9 && { medG: c.g }) }; }
  // Quanto vai de verdade em uma vasilha da dieta aberta, com os medidores escolhidos no item i. g: o que a ficha pede nessa vasilha, já arredondado e somado para o grupo. Sem escolha, é o próprio g.
  const real = (i, g) => { const m = vale(D) && !(i.gUn > 0) && escolhidos(i); const c = m && conta(g, m); return cabe(i, c) ? c.g : g; };
  // Os tamanhos que servem todas as porções com até 10% a mais, com poucos tamanhos na mão e poucos medidores em cada vasilha. Nada: melhor na balança.
  function sugestao(t, ps) {
    const ks = Object.keys(t); let r = null;
    for (let b = 1; b < 1 << ks.length; b++) { const s = ks.filter((_, k) => b >> k & 1), c = ps.map(p => conta(p.g, Object.fromEntries(s.map(k => [k, t[k]])))); if (c.some(x => !x || x.x > FOLGA + 1e-9)) continue; const n = s.length + c.reduce((y, x) => y + x.n, 0) / ps.length; if (!r || n < r.n) r = { s, n }; }
    return r?.s || null;
  }
  // No fim da etapa 3 (Lucas, 26/12/2026, 13h12), logo abaixo da linha de cada ração. r: a dieta calculada. Devolve a função que dá a linha do item i, ou nada.
  function escolha(r) {
    if (!vale(D) || D.fora || !D.itens.some(i => Medidas.racao(i.alimento))) return () => null;
    const f = Ficha.monta(r), gr = v => Ficha.pesa(v);
    return i => {
      const t = Medidas.racao(i.alimento), ps = t ? porcoes(f, i.alimento) : []; if (!ps.length) return null;
      const m = escolhidos(i), s = m ? null : sugestao(t, ps), sel = Object.keys(m || {}), poe = v => mudou(() => { delete i.medidorAte; if (v.length) i.medidor = v; else delete i.medidor; });
      return el("div", { cls: "medE" }, el("div", { cls: "chips", role: "group", "aria-label": "Medidores de " + i.alimento }, el("span", {}, "Medidor"),
        Object.entries(t).sort((a, b) => a[1] - b[1]).map(([k, v]) => el("button", { type: "button", "data-f": `medidor ${k} ${i.alimento}`, "aria-pressed": String(sel.includes(k)), onclick: () => poe(sel.includes(k) ? sel.filter(x => x !== k) : [...sel, k]) }, el("b", {}, k), ` ${gr(v)}`)),
        s ? el("button", { type: "button", cls: "sug", "data-f": "medidorSug" + i.alimento, onclick: () => poe(s) }, "Usar sugestão: " + s.join(" e ")) : null),
        m ? ps.map(p => { const c = conta(p.g, m), usa = cabe(i, c), muito = c && c.x > FOLGA + 1e-9; return el("small", { cls: !c || muito && usa ? "muito" : "" }, p.t + ": ", usa ? [el("b", {}, c.t), `, ${gr(c.g)}`, c.g - p.g > .005 ? ` no lugar de ${gr(p.g)}` : ""] : `${gr(p.g)}, na balança`,
          // O limite é um só no item: mandar uma quantidade para a balança manda também as que passam mais do que ela.
          muito ? el("button", { type: "button", cls: "troca", "data-f": `medidorAte ${p.t} ${i.alimento}`, onclick: () => mudou(() => { i.medidorAte = usa ? Math.max(FOLGA, ...ps.map(y => conta(y.g, m)?.x || 0).filter(x => x < c.x - 1e-3)) : c.x; }) }, usa ? "Pesar na balança" : "Usar o medidor") : null); }) : s ? null : el("small", {}, "Melhor na balança"));
    };
  }
  return { conta, naFicha, naBancada, real, sugestao, escolha };
})();
