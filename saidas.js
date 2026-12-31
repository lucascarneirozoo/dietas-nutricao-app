"use strict";
// Saídas do Estoque: a parte do Painel que soma o que saiu do Estoque em um mês, de 7 em 7 dias (1 a 7, 8 a 14, 15 a 21, 22 a 28 e o resto), por item e com o código, e gera o Excel que é lançado no sistema da instituição.
// Só lê. Os lançamentos são os .csv dos celulares, na pasta "Controle Estoque/Lancamentos app" (nuvem.js), e o cadastro é o produtos.js do app de Estoque, que fica no mesmo endereço.
// As regras são as da planilha do Estoque: vale o dia do movimento ("Hora de conclusão"), e não o do lançamento; o que foi desfeito não conta; o mesmo Id conta uma vez só.
// De 1 a 21 de dezembro de 2026 as saídas foram lançadas à mão na aba SAÍDAS da planilha: só nesse mês ela também é lida.
const Saidas = (() => {
  const INICIO = "2026-12", DA_PLANILHA = "2026-12", TOLERA = 5; // até o dia 5, abre no mês que acabou de terminar
  // Nestas unidades o sistema conta embalagens: "Unidade 0,8 und" é 1, e não 0,8.
  const CONTADAS = ["un", "und", "pct", "fd", "sc", "rl", "pt"], UNIDADE = { und: "un", lt: "L", rl: "rolo", sc: "saco", pct: "pacote", pt: "pacote", fd: "pacote" };
  const alfabeto = new Intl.Collator("pt", { numeric: true }).compare, iso = t => t.toLocaleDateString("sv"), arred = v => Math.round(v * 1000) / 1000;
  const mesMais = (m, n) => iso(new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).slice(0, 7), nomeMes = m => new Date(m + "-01T12:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" }), dois = n => String(n).padStart(2, "0");

  /* ---------- contas ---------- */
  function periodos(mes) {
    const fim = new Date(+mes.slice(0, 4), +mes.slice(5), 0).getDate(), l = [[1, 7], [8, 14], [15, 21], [22, 28]]; if (fim > 28) l.push([29, fim]);
    return l.map(([a, b]) => ({ a, b, t: (a === b ? dois(a) : `${dois(a)} a ${dois(b)}`) + "/" + mes.slice(5) }));
  }
  // Os .csv dos celulares: separados por ";" e sem aspas.
  function leCsv(texto) {
    return String(texto).replace(/^\ufeff/, "").split(/\r?\n/).slice(1).map(l => l.split(";").map(c => c.trim())).filter(c => c.length >= 10 && c[0]).map(c => ({ id: c[0], feito: c[1], dia: (c[2] || c[1]).slice(0, 10), n: c[5], emb: c[6], q: parseFloat(c[7].replace(",", ".")), mov: c[9] }));
  }
  // A aba SAÍDAS da planilha: Data, Bancada, Produto, Contar em, Quantidade, a partir da linha 7.
  const lePlanilha = linhas => linhas.filter(l => typeof l[0] === "number" && l[2] && typeof l[4] === "number").map(l => ({ dia: new Date(Date.UTC(1899, 11, 30) + Math.floor(l[0]) * 864e5).toISOString().slice(0, 10), n: String(l[2]).trim(), emb: String(l[3] || ""), q: l[4], planilha: true }));
  const embalagem = p => p.g ? p.su : p.e ? `${p.t} ${nf(p.e, 3)} ${UNIDADE[p.su] || p.su}` : p.t;
  // Quanto do sistema há em 1 do que a equipe lança. semPeso: o cadastro não diz quantos kg tem a embalagem, e o item segue em embalagens.
  function unidade(p, emb) {
    if (!p) return { un: emb, f: 1 };
    if (p.g || CONTADAS.includes(p.su)) return { un: UNIDADE[p.su] || p.su, f: 1 };
    return p.e ? { un: UNIDADE[p.su] || p.su, f: p.e } : { un: p.t.toLowerCase(), f: 1, semPeso: true };
  }
  // Devolve { per, linhas: [{ c, n, un, emb, v: [por período, na unidade do sistema], e: [em embalagens], sem, semPeso }], lanc: [cada saída], ate: a hora do último lançamento }.
  function monta(mes, regs, manuais, produtos) {
    const desfeitos = new Set(regs.filter(r => r.mov.startsWith("Desfeito")).map(r => r.id)), vistos = new Set(), cad = new Map(produtos.map(p => [limpa(p.n), p])), itens = new Map(), per = periodos(mes);
    const app = regs.filter(r => r.mov.startsWith("Saída") && !desfeitos.has(r.id) && !vistos.has(r.id) && vistos.add(r.id));
    const lanc = [...manuais, ...app].filter(r => r.dia.startsWith(mes + "-") && r.q > 0).map(r => ({ ...r, p: cad.get(limpa(r.n)) })).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : alfabeto(a.n, b.n));
    lanc.forEach(r => {
      const k = limpa(r.n); if (!itens.has(k)) itens.set(k, { c: r.p?.c || "", n: r.p?.n || r.n, emb: r.p ? embalagem(r.p) : r.emb, ...unidade(r.p, r.emb), sem: !r.p, v: per.map(() => 0), e: per.map(() => 0) });
      const x = itens.get(k), i = Math.min(Math.floor((+r.dia.slice(8) - 1) / 7), per.length - 1); x.e[i] += r.q; x.v[i] += r.q * x.f;
    });
    const linhas = [...itens.values()].map(x => ({ ...x, v: x.v.map(arred), e: x.e.map(arred) })).sort((a, b) => alfabeto(a.n, b.n));
    return { per, linhas, lanc, ate: regs.map(r => r.feito).sort().at(-1) || "" };
  }
  const total = l => arred(l.reduce((s, v) => s + v, 0)), hora = t => `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}, ${t.slice(11, 13)}h${t.slice(14, 16)}`;
  function excel(mes, r, falta) {
    const nota = (r.ate ? `Lançamentos recebidos até ${hora(r.ate)}.` : "") + (falta ? " ATENÇÃO: faltam as saídas de 1 a 21, lançadas na planilha." : ""), nums = r.per.map(() => "num");
    const quadro = (nome, titulo, sub, campo, un) => ({ nome, titulo, sub: `${sub} ${nota}`, cab: ["Código", "Item", "Unidade", ...r.per.map(p => p.t), "Total do mês"], larg: [11, 42, 17, ...r.per.map(() => 12), 13], tipos: ["texto", "texto", "texto", ...nums, "total"], linhas: r.linhas.map(x => [x.c, x.n, x[un], ...x[campo].map(v => v || null), null]) });
    return Planilha.cria([
      quadro("Saídas por semana", `Saídas do estoque por semana: ${nomeMes(mes)}`, "Na unidade do sistema (kg, un).", "v", "un"),
      quadro("Em embalagens", `As mesmas saídas, em embalagens: ${nomeMes(mes)}`, "Como a equipe lança: sacos, fardos, caixas; carnes e granel em kg.", "e", "emb"),
      { nome: "Lançamentos", titulo: `Lançamentos que formam o relatório: ${nomeMes(mes)}`, sub: `Uma linha por saída, para conferir. ${nota}`, retrato: true, cab: ["Data", "Código", "Item", "Quantidade", "Contado em", "Origem"], larg: [12, 11, 42, 12, 18, 12], tipos: ["data", "texto", "texto", "num", "texto", "texto"], linhas: r.lanc.map(x => [x.dia, x.p?.c || "", x.p?.n || x.n, x.q, x.p ? embalagem(x.p) : x.emb, x.planilha ? "Planilha" : "App"]) }
    ]);
  }

  /* ---------- tela ---------- */
  let mes = null, feito = null, indo = 0, erro = ""; // feito: { mes, r, falta }
  const mesPadrao = () => { const h = iso(new Date()), m = h.slice(0, 7); return +h.slice(8) <= TOLERA && m > INICIO ? mesMais(m, -1) : m; };
  const meses = () => { const l = []; for (let m = iso(new Date()).slice(0, 7); m >= INICIO && l.length < 24; m = mesMais(m, -1)) l.push(m); return l.length ? l : [INICIO]; };
  async function cadastro() {
    const t = await (await fetch("../estoque-nutricao-app/produtos.js", { cache: "no-cache" })).text();
    return JSON.parse(/window\.PRODUTOS\s*=\s*(\[[\s\S]*\])/.exec(t)[1]);
  }
  async function busca(refaz) {
    const eu = ++indo, m = mes; erro = ""; feito = null; refaz();
    try {
      const [prods, l] = await Promise.all([cadastro(), Nuvem.saidas(m, m === DA_PLANILHA)]);
      let manuais = []; if (l.planilha) try { manuais = lePlanilha(await Leitor.aba(l.planilha, "SAÍDAS")); } catch (e) { console.warn("planilha do Estoque", e); }
      if (eu !== indo) return; // trocou de mês enquanto buscava
      feito = { mes: m, r: monta(m, l.textos.flatMap(leCsv), manuais, prods), falta: m === DA_PLANILHA && !manuais.length };
    } catch (e) {
      if (eu !== indo) return; console.warn("saídas do Estoque", e);
      erro = !navigator.onLine ? "Sem internet. Este relatório precisa dela." : e.semConta ? "Entre com a conta Microsoft para buscar as saídas." : [400, 403, 404].includes(e.status) ? `A conta ${Nuvem.email() || "deste computador"} não abre a pasta do Estoque no OneDrive. Abra uma vez o convite "Controle Estoque", que chega por e-mail, e tente de novo. Se não chegou, peça ao responsável técnico. (código ${e.status})` : "Não consegui buscar as saídas. Tente de novo.";
    }
    refaz();
  }
  function baixar() {
    const a = el("a", { href: URL.createObjectURL(excel(feito.mes, feito.r, feito.falta)), download: `Saidas do estoque ${feito.mes}.xlsx` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }
  // refaz: desenha a tela de novo, se ela ainda é a que está aberta.
  function tela(refaz) {
    if (!mes) { mes = mesPadrao(); setTimeout(() => busca(refaz)); }
    const escolha = el("label", { cls: "sMes" }, "Mês", el("select", { cls: "sel", onchange: e => { mes = e.target.value; busca(refaz); } }, meses().map(m => el("option", { value: m, selected: m === mes }, nomeMes(m)))));
    const topo = (texto, ...bot) => el("div", { cls: "pAcao" }, el("p", { cls: "muted" }, texto), escolha, bot);
    if (erro) return [topo("O que saiu do Estoque, de 7 em 7 dias."), el("p", { cls: "sAviso", role: "alert" }, erro), el("button", { cls: "btn", onclick: () => busca(refaz) }, "Tentar de novo")];
    if (!feito) return [topo("O que saiu do Estoque, de 7 em 7 dias."), el("p", { role: "status" }, "Buscando as saídas no OneDrive…")];
    const { r, falta } = feito, sem = r.linhas.filter(x => x.sem), semPeso = r.linhas.filter(x => x.semPeso), num = v => v ? nf(v, 3) : "–";
    const avisos = [falta && "Não consegui ler a planilha do Estoque: faltam as saídas de 1 a 21 de dezembro, que foram lançadas nela.", sem.length && `Sem código, porque o nome não está no cadastro do Estoque: ${sem.map(x => x.n).join(", ")}.`, semPeso.length && `Em embalagens, porque o cadastro não diz o peso: ${semPeso.map(x => x.n).join(", ")}.`].filter(Boolean);
    return [topo(r.linhas.length ? `${r.linhas.length} ${r.linhas.length > 1 ? "itens" : "item"}. Recebido dos celulares até ${hora(r.ate)}.` : "O que saiu do Estoque, de 7 em 7 dias.", el("button", { cls: "btn", onclick: () => busca(refaz) }, comIcone("atualizar", "Buscar de novo")), r.linhas.length ? el("button", { cls: "btn pri", onclick: baixar }, "Baixar em Excel") : null),
      avisos.map(t => el("p", { cls: "sAviso", role: "alert" }, t)),
      r.linhas.length ? el("div", { cls: "sRola", tabindex: "0", role: "region", "aria-label": "Saídas por semana" }, el("table", { cls: "sTab" }, el("thead", {}, el("tr", {}, ["Código", "Item", "Unidade", ...r.per.map(p => p.t), "Total"].map(t => el("th", { scope: "col" }, t)))),
        el("tbody", {}, r.linhas.map(x => el("tr", {}, el("td", {}, x.c || "–"), el("th", { scope: "row" }, x.n), el("td", {}, x.un), x.v.map(v => el("td", {}, num(v))), el("td", {}, num(total(x.v)))))))) : el("p", {}, `Nenhuma saída em ${nomeMes(mes)}.`)];
  }
  return { tela, abre: () => { indo++; mes = feito = null; erro = ""; }, monta, leCsv, lePlanilha, periodos, excel };
})();
