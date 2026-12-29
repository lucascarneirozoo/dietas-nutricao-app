"use strict";
// Sugerir proporções (solver), na etapa 2: procura as proporções que atendem os nutrientes selecionados mudando o mínimo possível a dieta.
// É opcional e não muda nada sozinho: mostra o antes e o depois, e só entra na dieta quando o formulador aceita (Lucas, 27 e 28/12/2026).
// Mínimo e máximo de cada alimento: 10 pontos para cada lado da proporção de agora (30% vira 20% a 40%), e o formulador pode mudar.
//   Exceções nossas: o mínimo não chega a zero, porque o app não retira alimento sozinho, e o do suplemento é a proporção de agora.
// "Mudar o mínimo" é a menor soma dos pontos que sobem e descem. Empate: sai dos itens maiores.
// A conta é linear no planejado (motor.js). Depois, a dieta é refeita com o que sai pesado (Real); se o arredondamento derruba algum nutriente, o alvo dele sobe e a conta recomeça.
// Alimento que não está na dieta só entra quando o formulador clica nele, no quadro de sugestões. O quadro só traz o que dietas parecidas já usam.

// Programação linear: x entre lo e hi, soma igual a total e, para cada linha, soma(a[i] * x[i]) >= 0. Devolve a solução que menos se afasta de x0.
// Quando não há solução, a que chega mais perto (falta > 0, em parte do recomendado). null: os mínimos ou os máximos não deixam fechar o total.
const Linear = (() => {
  const EPS = 1e-9, MULTA = 1e5;
  function resolve({ x0, lo, hi, total, linhas }) {
    const n = x0.length, m = linhas.length, s = l => l.reduce((t, v) => t + v, 0);
    if (s(lo) > total + 1e-7 || s(hi) < total - 1e-7) return null;
    const p = x0.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
    // Colunas: sobe (n), desce (n), falta (m), folga das linhas (m), folga dos limites (2n), artificial (1) e o lado direito.
    const F = 2 * n, G = F + m, L = G + m, A = L + 2 * n, B = A + 1, T = [], base = [];
    const nova = () => new Float64Array(B + 1), custo = nova(), fase1 = nova();
    for (let i = 0; i < n; i++) custo[i] = custo[n + i] = 1 + .5 / (Math.max(0, x0[i]) + 10);
    for (let k = 0; k < m; k++) custo[F + k] = MULTA;
    linhas.forEach((a, k) => {
      const t = nova(), b = -a.reduce((q, v, i) => q + v * p[i], 0), z = b > 0 ? 1 : -1; // falta >= b, com o lado direito sempre positivo
      for (let i = 0; i < n; i++) { t[i] = z * a[i]; t[n + i] = -z * a[i]; }
      t[F + k] = z; t[G + k] = -z; t[B] = z * b; T.push(t); base.push(b > 0 ? F + k : G + k);
    });
    for (let i = 0; i < n; i++) for (const d of [0, 1]) { const t = nova(), j = d * n + i; t[j] = 1; t[L + j] = 1; t[B] = d ? p[i] - lo[i] : hi[i] - p[i]; T.push(t); base.push(L + j); }
    const t = nova(), resta = total - s(p), z = resta < 0 ? -1 : 1; for (let i = 0; i < n; i++) { t[i] = z; t[n + i] = -z; } t[A] = 1; t[B] = z * resta; T.push(t); base.push(A);
    const pivo = (r, c, objs) => {
      const lr = T[r], v = lr[c]; for (let j = 0; j <= B; j++) lr[j] /= v;
      for (const l of [...T, ...objs]) if (l !== lr && l[c]) { const f = l[c]; for (let j = 0; j <= B; j++) if (lr[j]) l[j] -= f * lr[j]; l[c] = 0; }
      base[r] = c;
    };
    const anda = (obj, objs, fim) => {
      for (let it = 0; it < 2000; it++) {
        let c = -1, menor = -EPS; for (let j = 0; j < fim; j++) if (obj[j] < menor) { c = j; if (it > 300) break; menor = obj[j]; } // depois de muitas voltas, a primeira que serve, para não girar em falso
        if (c < 0) return;
        let r = -1, q = Infinity; T.forEach((l, k) => { if (l[c] > EPS) { const v = l[B] / l[c]; if (v < q - 1e-12 || v < q + 1e-12 && r >= 0 && base[k] < base[r]) { q = v; r = k; } } });
        if (r < 0) return; pivo(r, c, objs);
      }
    };
    // Os custos das variáveis que começam na base saem da linha do objetivo.
    T.forEach((l, r) => { const c = base[r]; if (custo[c]) { const f = custo[c]; for (let j = 0; j <= B; j++) custo[j] -= f * l[j]; } });
    for (let j = 0; j <= B; j++) fase1[j] = j === A ? 0 : -t[j];
    anda(fase1, [fase1, custo], A);
    const ra = base.indexOf(A); if (ra >= 0) { if (T[ra][B] > 1e-6) return null; for (let j = 0; j < A; j++) if (Math.abs(T[ra][j]) > 1e-7) { pivo(ra, j, [fase1, custo]); break; } }
    anda(custo, [custo], A);
    const v = new Float64Array(B); base.forEach((c, r) => v[c] = T[r][B]);
    return { x: p.map((q, i) => Math.min(hi[i], Math.max(lo[i], q + v[i] - v[n + i]))), faltas: linhas.map((_, k) => v[F + k]), falta: linhas.reduce((q, _, k) => q + v[F + k], 0) };
  }
  return { resolve };
})();
if (typeof module !== "undefined") module.exports = Linear;

const Solver = (() => {
  const PONTOS = 10, casa = v => +v.toFixed(v < 1 ? 2 : 1), sup = a => ALIM[a]["Grupo alimentar"] === "Suplementos";
  let st = null; // aberto: { id, lim: { alimento: { min, max } } só o que o formulador mudou, novos: [alimentos incluídos pelo quadro], quadro: aberto }
  const aberto = () => !!st && st.id === D.id;
  const alvos = () => NUTS.filter(n => D.nuts.includes(n.col) && refNut(n) > 0);
  const nomeNut = n => n.nome, lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "";
  const nomeDe = a => Manejo.nomeItem({ alimento: a });

  /* ---------- a conta ---------- */
  // Os itens da dieta, com a proporção de agora fechada em 100%, e os incluídos pelo quadro, que partem de zero.
  function monta(novos) {
    const its = D.itens.filter(i => ALIM[i.alimento]), fora = soma(D.itens.filter(i => !ALIM[i.alimento])), total = Math.max(0, 100 - fora), s = soma(its);
    const l = its.map(i => ({ alimento: i.alimento, item: i, x0: s > 0 ? (+i.inc || 0) * total / s : 0 })).concat(novos.map(a => ({ alimento: a, novo: true, x0: 0 })));
    l.forEach(v => {
      const u = st?.lim[v.alimento] || {}, x = v.x0;
      v.lo = u.min ?? (v.novo || !(x > 0) ? 0 : sup(v.alimento) ? x : Math.min(x, Math.max(casa(x - PONTOS), Math.min(1, x / 2))));
      v.hi = u.max ?? (v.novo && sup(v.alimento) ? PONTOS / 2 : Math.min(100, Math.max(x, casa(x + PONTOS)))); // suplemento novo, até 5%
      if (v.lo > v.hi) if (u.min != null) v.hi = v.lo; else v.lo = v.hi;
    });
    return { l, total, soma: s, desvio: Math.abs(s - total) > .05 };
  }
  // Numerador e denominador do teor: nutriente por matéria seca, cálcio por fósforo ou energia por proteína.
  function partes(n, a) {
    const v = c => +a[c] || 0, em = v(Motor.COLUNA_EM[D.modelo]) / 100;
    return n.col === "Relação Ca/P" ? [v("Ca (%MN)"), v("P (%MN)")] : n.col === "EM/PB" ? [em, v("PB (%MN)") / 100] : [v(n.col), v("MS (%)") / 100];
  }
  // O que entra em quantidade fixa (enriquecimento) pesa mais ou menos conforme a energia da dieta, e por isso entra em cada item, pela energia dele.
  function coeficientes(m, ns) {
    const kcal = energia(), r = calcula(), fx = (r?.fixos || []).map(f => ({ a: f.a, g: f.comidoG }));
    return ns.map(n => {
      const f = fx.reduce((s, x) => { const p = partes(n, x.a); return [s[0] + p[0] * x.g, s[1] + p[1] * x.g]; }, [0, 0]);
      return m.l.map(v => { const a = ALIM[v.alimento], p = partes(n, a), em = (+a[Motor.COLUNA_EM[D.modelo]] || 0) / 100 / kcal; return [p[0] + f[0] * em, p[1] + f[1] * em]; });
    });
  }
  const teor = (c, x) => { const s = k => c.reduce((t, p, i) => t + p[k] * x[i], 0), d = s(1); return d > 0 ? s(0) / d : 0; };
  function linear(m, cs, ts, cheio) {
    const linhas = cs.map((c, k) => { const e = ts[k] * (c.reduce((s, p, i) => s + p[1] * Math.max(m.l[i].x0, .01), 0) || 1); return c.map(p => (p[0] - ts[k] * p[1]) / e * (1 - 1e-9)); });
    return Linear.resolve({ x0: m.l.map(v => v.x0), lo: m.l.map(v => cheio ? 0 : v.lo), hi: m.l.map(v => cheio ? 100 : v.hi), total: m.total, linhas });
  }
  // Uma casa, ou duas abaixo de 1%. O que não mudou fica como estava, o suplemento sobe, e a diferença vai para o maior item que mudou e tem espaço.
  function arredonda(m, x) {
    const muda = x.map((v, i) => Math.abs(v - m.l[i].x0) >= .005), y = x.map((v, i) => {
      if (!muda[i]) return m.l[i].x0; const p = v < 1 ? .01 : .1, z = sup(m.l[i].alimento) ? Motor.arredondaCima(+v.toFixed(6), p) : +(Math.round(v / p) * p).toFixed(2); return Math.min(m.l[i].hi, Math.max(m.l[i].lo, z));
    });
    const d = m.total - y.reduce((s, v) => s + v, 0); if (Math.abs(d) < 1e-6) return y;
    const cabe = k => y[k] + d >= m.l[k].lo - 1e-9 && y[k] + d <= m.l[k].hi + 1e-9 && y[k] + d > 0, ord = y.map((_, k) => k).filter(cabe).sort((a, b) => sup(m.l[a].alimento) - sup(m.l[b].alimento) || muda[b] - muda[a] || y[b] - y[a]);
    if (!ord.length) return x; y[ord[0]] += d; return y;
  }
  // A dieta com essas proporções, sem mudar a que está aberta.
  function dietaCom(m, x) {
    const itens = D.itens.map(i => ({ ...i }));
    m.l.forEach((v, k) => { const inc = +x[k].toFixed(4); if (v.novo) { if (inc > 0) itens.push(Manejo.comPadroes({ alimento: v.alimento, inc, come: 100 })); } else itens[D.itens.indexOf(v.item)].inc = inc; });
    return { ...D, itens };
  }
  // O resultado de verdade, com o que é pesado: { real, baixos }.
  const confere = (m, x, ns) => comDieta(dietaCom(m, x), () => { const r = calcula(); if (!r) return null; const real = Real.de(r).real; return { real, v: ns.map(n => real.nutriente(n.col)), baixos: ns.filter(n => estaBaixo(r, n)) }; });
  const mudanca = (m, x) => m.l.reduce((s, v, i) => s + Math.abs(x[i] - v.x0), 0);
  // { ok, x, c: confere, m, motivo: "limites" | "falta" | "preparo" }
  function acha(novos) {
    const m = monta(novos), ns = alvos(), refs = ns.map(refNut), cs = coeficientes(m, ns), agora = confere(m, m.l.map(v => v.x0), ns);
    // O nutriente que já está bom, mesmo que o planejado fique um pouco abaixo, não precisa subir.
    const ts = refs.map((ref, k) => agora && !agora.baixos.includes(ns[k]) ? Math.min(ref, teor(cs[k], m.l.map(v => v.x0))) : ref);
    const fim = { m, ns, refs, cs, ts: ts.slice(), agora }; let melhor = null;
    for (let volta = 0; volta < 14; volta++) {
      const s = linear(m, cs, ts); if (!s) return { ...fim, ok: false, motivo: "limites" };
      const falta = s.falta > 1e-6; if (falta && volta) break;
      const x = arredonda(m, s.x), c = confere(m, x, ns); if (!c) return { ...fim, ok: false, motivo: "limites" };
      if (falta) return { ...fim, ok: false, motivo: "falta", x, c, falta: s.falta };
      if (!c.baixos.length) return { ...fim, ok: true, x, c };
      const pior = c.baixos.reduce((t, n) => t + 1 - c.v[ns.indexOf(n)] / refNut(n), 0);
      if (!melhor || pior < melhor.pior) melhor = { x, c, pior };
      c.baixos.forEach(n => { const k = ns.indexOf(n); ts[k] = Math.max(ts[k], refs[k] * .995) * Math.min(1.1, Math.max(1.002, refs[k] / c.v[k])); });
    }
    return { ...fim, ok: false, motivo: "preparo", x: melhor.x, c: melhor.c, falta: melhor.pior };
  }

  /* ---------- o que impede ---------- */
  const val = (n, v) => nf(v, casas(v)) + (n.un === "%" ? "% da MS" : n.un);
  function impede(a) {
    const { m, ns, cs, ts, refs } = a, s = k => m.l.reduce((t, v) => t + v[k], 0), t = nf(m.total, 1);
    if (a.motivo === "limites") return [s("lo") > m.total ? `Os mínimos somam ${nf(s("lo"), 1)}%, mais do que os ${t}% da dieta. Diminua algum mínimo.` : `Os máximos somam ${nf(s("hi"), 1)}%, menos do que os ${t}% da dieta. Aumente algum máximo.`];
    if (a.motivo === "preparo") return [`A formulação fecha, mas o arredondamento do preparo deixa ${lista(a.c.baixos.map(nomeNut))} abaixo. Pesar mais fino ou servir menos vezes na semana pode resolver.`];
    const so = [], podem = [];
    ns.forEach((n, k) => {
      const um = x => linear(m, [cs[k]], [x]); if (um(ts[k]).falta <= 1e-6) return podem.push(k);
      let de = 0, ate = ts[k]; for (let i = 0; i < 24; i++) { const v = (de + ate) / 2; if (um(v).falta <= 1e-6) de = v; else ate = v; }
      const x = um(de).x, ts1 = m.l.map((v, i) => cs[k][i][1] > 0 ? cs[k][i][0] / cs[k][i][1] : 0), ricos = m.l.map((_, i) => i).filter(i => ts1[i] >= refs[k]).sort((p, q) => ts1[q] - ts1[p]);
      const teto = ricos.find(i => x[i] > m.l[i].hi - .01 && m.l[i].hi < 100), chao = m.l.map((_, i) => i).filter(i => ts1[i] < refs[k] && x[i] < m.l[i].lo + .01 && m.l[i].lo > 0).sort((p, q) => m.l[q].lo - m.l[p].lo)[0];
      so.push(`${nomeNut(n)} chega no máximo a ${val(n, de)}, e o recomendado é ${val(n, refs[k])}. ` + (!ricos.length ? "Nenhum alimento da dieta tem teor suficiente: é preciso incluir outro." : teto != null ? `Aumentar o máximo de ${nomeDe(m.l[teto].alimento)} ajuda.` : chao != null ? `Diminuir o mínimo de ${nomeDe(m.l[chao].alimento)} ajuda.` : ""));
    });
    // Cada um cabe, mas não ao mesmo tempo: tira um por vez até sobrar só o conflito.
    const cabe = l => linear(m, l.map(k => cs[k]), l.map(k => ts[k])).falta <= 1e-6; let l = podem;
    if (l.length > 1 && !cabe(l)) { for (const k of podem) { const r = l.filter(x => x !== k); if (!cabe(r)) l = r; } so.push(`${lista(l.map(k => nomeNut(ns[k])))} não fecham juntos com estes mínimos e máximos.`); }
    return so;
  }

  /* ---------- alimentos sugeridos ---------- */
  // Primeiro, só alimentos que dietas em uso parecidas já têm: a mesma recomendação ou, com menos de 3, o mesmo jeito de digerir e a mesma classe.
  // Se nenhum deles resolve, os das outras dietas com o mesmo jeito de digerir (menos no Geral, que junta animais muito diferentes) e os suplementos minerais
  // de qualquer dieta: sem os sais, que dependem da espécie, e sem os proteicos.
  // Alimento de origem animal, nunca para ruminante e só para quem já tem um do mesmo tipo na dieta (insetos, carnes e presas, peixes, ovos e leite, rações de carnívoros):
  // uma dieta parecida pode ser a de um onívoro. { alimento: em quantas }
  const TIPO = { Carnes: "carne", Presa: "carne", Pescado: "peixe", "Derivados OA": "ovo" };
  const tipoAnimal = a => /larva|mosca|barata|grilo|ten[eé]brio|inseto|gafanhoto/i.test(a) ? "inseto" : /c[ãa]es\b|gatos?\b|felin|canin|carn[ií]v/i.test(a) ? "carnívoro" : TIPO[ALIM[a]["Grupo alimentar"]] || (/pelefood|farinha de (carne|peixe|sangue|v[ií]sceras|penas)/i.test(a) ? "carne" : "");
  function usados(outras) {
    const classe = r => (r || "").split(/[ ,]/)[0], t = olhaSalvas().filter(d => !d.fora && d.id !== D.id), mesmas = t.filter(d => d.recom === D.recom), parecidas = t.filter(d => d.modelo === D.modelo && classe(d.recom) === classe(D.recom));
    const come = new Set(["", ...(D.modelo === "EM Ruminante" ? [] : D.itens.filter(i => i.inc > 0 && ALIM[i.alimento]).map(i => tipoAnimal(i.alimento)))]);
    const n = {}, conta = (l, f = () => true) => l.forEach(d => new Set(d.itens.filter(i => i.inc > 0 && ALIM[i.alimento] && come.has(tipoAnimal(i.alimento)) && f(i.alimento)).map(i => i.alimento)).forEach(a => n[a] = (n[a] || 0) + 1));
    if (!outras) conta(mesmas.length >= 3 ? mesmas : [...new Set([...mesmas, ...parecidas])]);
    else { conta(t, a => sup(a) && !(+ALIM[a]["PB (%MN)"] >= 10) && !/\bsal\b|bovin|equin|ovin/i.test(a)); if (D.modelo !== "Atwater") conta(t.filter(d => d.modelo === D.modelo), a => !sup(a)); }
    return n;
  }
  // Até 5, no máximo 2 por categoria, começando pelo que menos muda a dieta. Se nenhum resolve sozinho, os 3 que chegam mais perto.
  function sugestoes(a) {
    const s = procura(a, usados()); if (a.ok || s.resolve) return s;
    const o = procura(a, usados(true)); return o.resolve || !s.l.length ? { ...o, outras: true } : s;
  }
  function procura(a, us) {
    const tem = new Set([...D.itens.map(i => i.alimento), ...st.novos]), atual = a.ok ? mudanca(a.m, a.x) : Infinity;
    const l = Object.keys(us).filter(x => ALIM[x] && !tem.has(x)).map(x => {
      const m = monta([...st.novos, x]), s = linear(m, coeficientes(m, a.ns), a.ts), k = m.l.length - 1; if (!s || s.x[k] < .005) return null;
      return { alimento: x, falta: s.falta > 1e-6 ? s.falta : 0, muda: mudanca(m, s.x) };
    }).filter(Boolean).sort((p, q) => p.falta - q.falta || p.muda - q.muda);
    const pega = (l, n) => { const c = {}, r = []; for (const o of l) { const g = ALIM[o.alimento]["Grupo alimentar"]; if ((c[g] || 0) >= 2) continue; const b = acha([...st.novos, o.alimento]), inc = b.x?.at(-1) || 0; if (!(inc > 0) || !n.vale(b)) continue; c[g] = (c[g] || 0) + 1; r.push({ alimento: o.alimento, inc, n: us[o.alimento], b }); if (r.length >= n.max) break; } return r; };
    const bons = pega(l.filter(o => !o.falta && o.muda < atual - .1).slice(0, 25), { max: 5, vale: b => b.ok });
    if (bons.length || a.ok) return { resolve: true, l: bons };
    return { resolve: false, l: pega(l.filter(o => o.falta && (a.falta == null || o.falta < a.falta - .001)).slice(0, 10), { max: 3, vale: b => b.c && b.c.baixos.length <= (a.c?.baixos.length ?? 99) }) };
  }

  /* ---------- tela ---------- */
  let feito = {}; // a tela é refeita a cada clique; a conta, só quando algo muda
  function resultado() {
    const k = JSON.stringify([D, st, Proporcao.atual()]); if (feito.k === k && feito.banco === DB && feito.salvas === olhaSalvas()) return feito.a;
    const a = acha(st.novos); a.impede = a.ok ? [] : impede(a); if (!a.ok || st.quadro) a.sug = sugestoes(a);
    feito = { k, banco: DB, salvas: olhaSalvas(), a }; return a;
  }
  const abre = () => { st = { id: D.id, lim: {}, novos: [], quadro: false }; desenha(); $(".solver")?.scrollIntoView({ block: "nearest" }); };
  const fecha = () => { st = null; desenha(); };
  // O botão ao lado do total: aparece quando algum nutriente selecionado está abaixo do recomendado.
  const botao = r => r && !aberto() && alvos().some(n => estaBaixo(r, n)) ? el("button", { cls: "btn", type: "button", "data-f": "solver", title: "Procura as proporções que atendem os nutrientes selecionados, mudando o mínimo possível", onclick: abre }, "Sugerir proporções") : null;
  // As três células ao lado de cada alimento: mínimo, máximo e sugerido.
  function celulas(alimento) {
    const a = resultado(), k = a.m.l.findIndex(v => v.alimento === alimento); if (k < 0) return null;
    const v = a.m.l[k], x = a.x?.[k], n = nomeDe(alimento);
    const poe = (q, t) => { const o = st.lim[alimento] ||= {}; if (!t.trim()) delete o[q]; else { o[q] = Math.min(100, Math.max(0, lerNum(t))); if (q === "min" && o.min > v.hi) o.max = o.min; if (q === "max" && o.max < v.lo) o.min = o.max; } desenha(); };
    const cx = (q, rot, val) => el("input", { cls: "lim " + q, "aria-label": `${rot} de ${n}, em %`, "data-f": q + alimento, inputmode: "decimal", autocomplete: "off", value: pctTela(val), onfocus: e => e.target.select(), onchange: e => { const t = e.target.value; setTimeout(() => aberto() && poe(q, t), 0); } });
    const dif = x == null ? 0 : x - v.x0, igual = Math.abs(dif) < .005;
    return [cx("min", "Mínimo", v.lo), cx("max", "Máximo", v.hi), el("div", { cls: "sug" + (x == null || igual ? "" : dif > 0 ? " sobe" : " desce") }, x == null ? "–" : igual ? pctTela(x) : `${dif > 0 ? "▲" : "▼"} ${pctTela(x)}`)];
  }
  const daCategoria = as => { const a = resultado(); return a.x ? el("div", { cls: "sug tot" }, pctTela(a.m.l.reduce((s, v, k) => s + (as.includes(v.alimento) ? a.x[k] : 0), 0))) : null; };
  const titulos = () => el("div", { cls: "lin muted titulos" }, el("span", {}, "% em MN"), el("span", { cls: "min" }, "Mínimo"), el("span", { cls: "max" }, "Máximo"), el("span", { cls: "sug" }, "Sugerido"));
  // Os alimentos incluídos pelo quadro, que ainda não estão na dieta.
  const novos = () => st.novos.map(x => { const c = CAT[ALIM[x]["Grupo alimentar"]]; return el("div", { cls: "cat", style: "--cor:" + (c?.cor || "#888") }, el("div", { cls: "lin" }, el("div", { cls: "nome" }, c?.nome || "", el("small", { cls: "um" }, nomeDe(x), " ", el("span", { cls: "novoS" }, "a incluir"))), el("button", { cls: "btn pct", type: "button", "data-f": "tiraNovo" + x, onclick: () => { st.novos = st.novos.filter(y => y !== x); delete st.lim[x]; desenha(); } }, "Não incluir"), celulas(x))); });
  function aceita() {
    const a = resultado(), antes = structuredClone(D); if (!a.x) return;
    const d = dietaCom(a.m, a.x); st = null; mudou(() => { D = d; });
    toast("Proporções novas na dieta. Falta salvar.", () => { if (D.id === antes.id) mudou(() => { D = antes; }); });
  }
  function quadro(a) {
    if (!a.sug) return el("button", { cls: "lnk", type: "button", "data-f": "solQuadro", onclick: () => { st.quadro = true; desenha(); } }, "Ver alimentos que também resolvem");
    const { l, resolve } = a.sug;
    if (!l.length) return el("p", { cls: "muted" }, a.ok ? "Nenhum outro alimento das dietas parecidas resolve mudando menos a dieta." : "Nenhum alimento das outras dietas resolve com estes mínimos e máximos.");
    return el("div", { cls: "solSug" }, el("h3", {}, resolve ? a.ok ? "Ou incluir um destes, mudando menos a dieta" : "Incluir um destes resolve" : "Nenhum resolve sozinho. Os que mais aproximam"),
      l.map((o, k) => el("button", { cls: "op", type: "button", "data-f": "solInc" + k, onclick: () => { st.novos.push(o.alimento); st.quadro = false; desenha(); } }, el("b", {}, `+ ${nomeDe(o.alimento)}, ${pctTela(o.inc)}`),
        el("small", {}, [CAT[ALIM[o.alimento]["Grupo alimentar"]]?.nome, a.sug.outras ? `em ${o.n} ${o.n > 1 ? "dietas" : "dieta"} de outros animais` : `em ${o.n} ${o.n > 1 ? "dietas parecidas" : "dieta parecida"}`, !resolve && o.b.c.baixos.length && "ainda faltaria " + lista(o.b.c.baixos.map(nomeNut))].filter(Boolean).join(" · ")))));
  }
  // O antes e o depois, com o que é pesado de verdade.
  function painel() {
    const a = resultado(), { ns, agora, c } = a, t = (n, v) => nf(v, casas(v)) + (n.un === "%" ? "%" : ""), pd = r => Manejo.media(r.porAnimal), en = r => nf(r.energia * 100) + "%", nada = a.ok && !a.m.desvio && mudanca(a.m, a.x) < .005;
    const linha = (nome, ref, x, y, b0, b1) => el("tr", {}, el("th", { scope: "row" }, nome), el("td", {}, ref), el("td", { cls: b0 ? "baixo" : "" }, x), el("td", { cls: b1 ? "baixo" : "dep" }, y));
    return el("div", { cls: "solver" },
      el("div", { cls: "topo" }, el("h3", {}, nada ? "Os nutrientes selecionados já estão atendidos" : a.ok ? "Estas proporções atendem os nutrientes selecionados" : "Não há solução com estes mínimos e máximos"), el("button", { cls: "btn", type: "button", "data-f": "solFecha", onclick: fecha }, "Fechar")),
      a.m.desvio ? el("p", { cls: "muted" }, `A dieta soma ${nf(a.m.soma, 1)}%. A conta parte dela já ajustada para ${nf(a.m.total, 1)}%.`) : null,
      a.impede.length ? el("ul", { cls: "impede" }, a.impede.map(x => el("li", {}, x))) : null,
      nada ? null : quadro(a),
      c && !nada ? [a.ok ? null : el("h3", {}, "O mais perto que chega"), el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Por dia, no que é pesado"), el("th", {}, "Recom."), el("th", {}, "Antes"), el("th", {}, "Depois"))),
        el("tbody", {}, ns.map((n, k) => linha([n.nome, n.un && n.un !== "%" ? el("small", {}, " " + n.un.trim()) : null], t(n, a.refs[k]), t(n, agora.v[k]), t(n, c.v[k]), agora.baixos.includes(n), c.baixos.includes(n))),
          linha("Energia atendida", "100%", en(agora.real), en(c.real)), linha("Total por animal", "–", pd(agora.real), pd(c.real)))),
        el("div", { cls: "solFim" }, el("span", { cls: "muted" }, "Nada muda na dieta até você aceitar."), el("button", { cls: "btn" + (a.ok ? " pri" : ""), type: "button", "data-f": "solAceita", onclick: aceita }, a.ok ? "Usar estas proporções" : "Usar mesmo assim"))] : null);
  }
  return { aberto, zera: () => { st = null; }, botao, celulas, daCategoria, titulos, novos, painel, acha, monta, impede, _abre: abre, _st: () => st, _res: resultado };
})();
