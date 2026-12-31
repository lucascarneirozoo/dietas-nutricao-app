"use strict";
// A conferência da entrega: o motorista marca, no Preparo, o que deixou em cada ponto de distribuição, e o Painel mostra a hora e o que falta. Usado pelas duas páginas.
// O que há para entregar em um dia: as dietas, uma por ponto e turno, e o total do dia do que o motorista leva sem passar pela cozinha (volumosos, ração e frutas "Direto pelo tratador").
// Na pasta das dietas, que a conta do tablet só lê, "Levar.json": { versao: 1, busca: [pontos que buscam na cozinha], siglas: { ponto: abreviatura na etiqueta }, dias: { "2026-12-29": [{ s: ponto, l: [{ n: item, q: quanto }] }] }, pasta: { drive, id, url } }. Quem escreve é a formulação, no computador (nuvem.js), com as contas do Painel.
// Na pasta "Entregas", onde essa conta grava, um arquivo por dia e por aparelho, dentro da pasta do mês: "2026-12/2026-12-29 ab12cd.json", com { versao: 1, dia, m: { chave: { h: "09:40", t: quando, nao: 1 se foi desmarcada, p: 1 se veio do Painel } } }.
// Cada aparelho só escreve o seu arquivo, então um não apaga a marca do outro. De cada entrega vale a marca mais nova.
// No aparelho, em "entregas": { ap: o nome deste aparelho, meus: { dia: { m, pend: [chaves por enviar] } }, la: { dia, arqs: { id: { tag, m } } } }; em "levar", o arquivo da pasta e a sua versão.
const Entregas = (() => {
  const PASTA = "Entregas", ARQ_LEVAR = "Levar.json", SEM = "Sem ponto de distribuição", LEVAR = 2, TURNOS = ["Manhã", "Tarde", "Volumosos, rações e frutas do dia"];
  const PADRAO_BUSCA = ["Safari", "Herpeto"]; // no começo, como os pontos de PADRAO_SETORES (ajustes.js)
  const alfabeto = new Intl.Collator("pt", { numeric: true }).compare, iso = t => t.toLocaleDateString("sv"), hoje = () => iso(new Date());
  const turno = o => (o.prep || "") >= "12:00" ? 1 : 0; // pela hora de preparo; sem hora, vai de manhã (Lucas)
  const chave = (k, s, x) => [k, limpa(s || SEM), x].join("|");
  let falha = "", avisa = () => {}, pede = () => {};

  /* ---------- a lista do motorista ---------- */
  const levar = () => guarda.ler("levar", null)?.x || null, busca = () => levar()?.busca || PADRAO_BUSCA, buscam = (s, l = busca()) => l.some(x => limpa(x) === limpa(s));
  const sigla = s => Object.entries(levar()?.siglas || {}).find(([x]) => limpa(x) === limpa(s))?.[1] || ""; // sem a lista ainda, nada
  // fichas: as dietas na bancada; dia: "2026-12-29"; d: o dia da semana. Devolve [{ t: turno, pontos: [{ s, l: [{ chave, nome, onde }] }] }], sem as partes vazias.
  function lista(fichas, dia, d) {
    const t = TURNOS.map(() => new Map()), poe = (k, s, x) => { s ||= SEM; if (buscam(s)) return; const c = limpa(s); if (!t[k].has(c)) t[k].set(c, { s, l: [] }); t[k].get(c).l.push(x); };
    fichas.forEach(f => {
      const turnos = new Set(f.refeicoes.filter(o => o.itens.some(i => i.dias.includes(d))).map(turno)), pontos = f.recintos ? Ficha.porSetor(f).map(p => ({ s: p.s, onde: p.recs.map(x => x.r).join(", ") })) : [{ s: (f.setor || "").trim(), onde: f.recinto || "" }];
      turnos.forEach(k => pontos.forEach(p => poe(k, p.s, { chave: chave(k, p.s, f.id), nome: Ficha.titulo(f).t, onde: p.onde })));
    });
    (levar()?.dias?.[dia] || []).forEach(p => p.l.forEach(i => poe(LEVAR, p.s, { chave: chave(LEVAR, p.s, i.n), nome: i.n, onde: i.q, levar: 1 })));
    return t.map((m, k) => ({ t: TURNOS[k], pontos: [...m.values()].sort((a, b) => alfabeto(a.s, b.s)).map(p => ({ s: p.s, l: k === LEVAR ? p.l : p.l.sort((a, b) => alfabeto(a.nome, b.nome)) })) })).filter(x => x.pontos.length);
  }
  const todas = l => l.flatMap(x => x.pontos.flatMap(p => p.l));
  const temLevar = dia => !!levar()?.dias?.[dia];

  /* ---------- as marcas ---------- */
  const ler = () => { const e = guarda.ler("entregas", {}); return e.meus ? e : { ap: Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 5), meus: {}, la: null }; };
  // Guarda só o que ainda não foi enviado e o dia de hoje.
  const guardaE = e => { const h = hoje(); Object.keys(e.meus).forEach(d => { if (d < h && !e.meus[d].pend.length) delete e.meus[d]; }); return guarda.por("entregas", e); };
  function marca(chaves, sim, doPainel) {
    const e = ler(), d = hoje(), x = e.meus[d] ||= { m: {}, pend: [] }, t = Date.now(), h = new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    chaves.forEach(c => { x.m[c] = { h, t, ...(!sim && { nao: 1 }), ...(doPainel && { p: 1 }) }; }); x.pend = [...new Set([...x.pend, ...chaves])];
    if (!guardaE(e)) return false; pede(); return true;
  }
  // As marcas de hoje, de todos os aparelhos: { chave: { h, p } }.
  function marcas() {
    const e = ler(), d = hoje(), r = {};
    [e.meus[d]?.m, ...(e.la?.dia === d ? Object.values(e.la.arqs).map(x => x.m) : [])].forEach(m => Object.entries(m || {}).forEach(([c, x]) => { if (!r[c] || x.t > r[c].t) r[c] = x; }));
    return Object.fromEntries(Object.entries(r).filter(([, x]) => !x.nao));
  }
  const faltam = () => Object.values(ler().meus).reduce((n, x) => n + x.pend.length, 0);

  /* ---------- troca com a pasta (nuvem.js) ---------- */
  const porEnviar = () => { const e = ler(); return Object.entries(e.meus).filter(([, x]) => x.pend.length).map(([dia, x]) => ({ dia, m: x.m, nome: `${dia} ${e.ap}.json`, corpo: JSON.stringify({ versao: 1, dia, m: x.m }, null, 1) })); };
  // O que foi mudado enquanto o arquivo ia continua por enviar.
  function enviado({ dia, m }) { const e = ler(), x = e.meus[dia]; if (!x) return; x.pend = x.pend.filter(c => x.m[c]?.t !== m[c]?.t); guardaE(e); }
  const meu = nome => nome.includes(` ${ler().ap}.`), conhecidos = dia => { const { la } = ler(); return la?.dia === dia ? la.arqs : {}; };
  const vale = x => !!x?.m && typeof x.m === "object" && Object.values(x.m).every(y => y && typeof y.t === "number" && typeof y.h === "string");
  function recebe(dia, arqs) { const e = ler(), antes = JSON.stringify(e.la); e.la = { dia, arqs }; if (JSON.stringify(e.la) !== antes) { guardaE(e); avisa(); } }
  function recebeLevar(x, tag) { if (!x || typeof x.dias !== "object" || !Array.isArray(x.busca)) throw new Error("formato"); guarda.por("levar", { x, tag }); avisa(); }
  // por: "" (tudo certo), "acesso" (esta conta não grava na pasta Entregas, ou a pasta não foi criada) ou "rede".
  function situa(por) { if (falha !== por) { falha = por; avisa(); } }
  // O que dizer sobre o envio, ou nada.
  function recado() {
    const n = faltam(), q = n === 1 ? "falta enviar 1 marca" : `falta enviar ${n} marcas`; if (!n) return "";
    if (!navigator.onLine) return "Sem internet: " + q;
    return falha === "acesso" ? `As marcas estão só neste aparelho: a conta não consegue gravar na pasta ${PASTA}. Avise o responsável pelas dietas` : falha ? "Não consegui enviar: " + q : "";
  }
  return { PASTA, ARQ_LEVAR, SEM, LEVAR, TURNOS, PADRAO_BUSCA, iso, hoje, turno, chave, busca, buscam, sigla, lista, todas, temLevar, marca, marcas, faltam, porEnviar, enviado, meu, conhecidos, vale, recebe, recebeLevar, tagLevar: () => guarda.ler("levar", null)?.tag, pasta: () => levar()?.pasta || null, situa, recado, liga(o) { avisa = o.avisa; pede = o.pede; } };
})();
