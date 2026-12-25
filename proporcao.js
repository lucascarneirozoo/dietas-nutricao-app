"use strict";
// Proporção de frutas, legumes e folhas: o que a cozinha serve quando a dieta pede a média da categoria.
// É uma só para o sistema: a que está no Painel, no pedido de hortifrúti. Vale para o pedido e para a formulação, no lugar da linha "Mix" do Banco.
// Quando ela muda, uma única confirmação (Lucas, 25/12/2026) recalcula as fichas que estão na bancada. A composição das dietas não muda.
// Formato: { Frutas: { "Mamão": 25, … }, Legumes: { … }, Verduras: { … } }, em % e com o nome da compra. Guardada em Painel.json (mistura e misturas).
// Começa em partes iguais destes alimentos, aqui com o nome do Banco (Lucas, 25/12/2026).
const SERVIDOS = { Frutas: ["Mamão", "Banana", "Maçã, com casca", "Goiaba, crua"], Legumes: ["Cenoura", "Abóbora, crua", "Beterraba", "Batata doce"], Verduras: ["Acelga, folhas", "Catalonha", "Couve", "Almeirão"] };
const nomeServido = n => n.split(",")[0].trim();
const Proporcao = (() => {
  const TIPOS = Object.keys(SERVIDOS), DE = { Frutas: "das frutas", Legumes: "dos legumes", Verduras: "das folhas" };
  const usadas = m => Object.entries(m || {}).filter(x => x[1] > 0), total = m => usadas(m).reduce((s, x) => s + x[1], 0);
  const padrao = c => Object.fromEntries(SERVIDOS[c].map(n => [nomeServido(n), 100 / SERVIDOS[c].length]));
  const pasta = leitura("painelPasta", {}), guardada1 = c => c === "Frutas" ? pasta().mistura : pasta().misturas?.[c];
  const atual = () => Object.fromEntries(TIPOS.map(c => [c, usadas(guardada1(c)).length ? guardada1(c) : padrao(c)]));
  const partes = m => JSON.stringify(usadas(m).map(([n, p]) => [n, +(p / total(m)).toFixed(6)]).sort()), igual = (a, b) => TIPOS.every(c => partes(a[c]) === partes(b[c]));
  // O alimento do Banco para um nome da compra: o de SERVIDOS, o de nome igual ou a primeira forma que não seja cozida.
  const noBanco = (c, n) => SERVIDOS[c].find(x => nomeServido(x) === n) || (ALIM[n] ? n : Object.keys(ALIM).find(x => ALIM[x]["Grupo alimentar"] === c && nomeServido(x) === n && !/cozid|desidratad|tostad|, casca/.test(x))) || n;
  // "Mamão, Banana, Maçã e Goiaba, em partes iguais" ou "Mamão 40%, Banana 20%…".
  function texto(c, m = atual()[c]) {
    const l = usadas(m), juntos = l.length > 1 && l.every(x => x[1] === l[0][1]), t = l.map(([n, p]) => juntos || l.length === 1 ? n : `${n} ${nf(p / total(m) * 100)}%`);
    return (t.length > 1 ? t.slice(0, -1).join(", ") + " e " + t.at(-1) : t[0]) + (juntos ? ", em partes iguais" : "");
  }

  /* ---------- a média no lugar do Mix do Banco ---------- */
  let doBanco = {}; // as linhas Mix como vieram do Banco
  // O mesmo que pôr esses alimentos na dieta, cada um com a sua parte. Nutriente sem valor no Banco conta como zero, como em qualquer alimento.
  // Se faltar um deles no Banco, a categoria fica com o Mix do Banco, e o aviso de média acima de 20% continua valendo.
  function media(c, m) {
    const l = usadas(m), as = l.map(([n]) => ALIM[noBanco(c, n)]), nome = CAT[c].media; if (!l.length || !as.every(Boolean)) return doBanco[c];
    const ps = l.every(x => x[1] === l[0][1]) ? l.map(() => 1) : l.map(x => x[1]), t = ps.reduce((s, p) => s + p, 0), r = { ...doBanco[c], Alimento: nome, "Grupo alimentar": c, servidos: true }, num = v => typeof v === "number";
    new Set(as.flatMap(Object.keys)).forEach(k => { const v = as.map(a => a[k]); if (v.some(num)) r[k] = +(v.reduce((s, x, i) => s + (num(x) ? x * ps[i] : 0), 0) / t).toFixed(6); else if (num(r[k])) r[k] = null; });
    return r;
  }
  const poe = prop => TIPOS.forEach(c => { const m = prop ? media(c, prop[c]) : doBanco[c]; if (m) ALIM[CAT[c].media] = m; else delete ALIM[CAT[c].media]; });
  function doBancoNovo() { doBanco = Object.fromEntries(TIPOS.map(c => [c, ALIM[CAT[c].media]])); poe(atual()); } // logo depois de ler o Banco
  function mudou() { if (!DB) return; poe(atual()); guardada = { id: null }; pedeDesenho(); } // a proporção chegou da pasta ou de outra aba
  addEventListener("storage", e => { if (e.key === "dietas.painelPasta") mudou(); });
  // Faz a conta com outra proporção, sem mudar nada. Sem ela, com o Mix do Banco.
  let outra = null; const emUso = c => texto(c, (outra || atual())[c]);
  function com(prop, f) { poe(prop); outra = prop; try { return f(); } finally { outra = null; poe(atual()); } }

  /* ---------- o que muda nas dietas ---------- */
  const usa = (d, medias) => d.itens.some(i => i.inc > 0 && medias.includes(i.alimento)) || d.refeicoes.some(o => o.diretos?.some(i => i.g > 0 && medias.includes(i.alimento)));
  // A dieta como foi liberada, sem nada do que foi salvo depois.
  const liberada = d => d.ref ? arruma({ ...structuredClone(d.ref), id: d.id, racaoVista: true, volumosoVisto: true }) : arruma(d);
  const ficha = d => comDieta(d, () => { const r = calcula(); return r && { f: Ficha.monta(r), dia: r.pesado / (+D.animais || 1) }; });
  const nutrientes = d => comDieta(d, () => { const r = calcula(); return r ? NUTS.map(n => { const ref = refNut(n); return ref > 0 ? r.nutriente(n.col) / ref : 0; }) : []; });
  // Dos nutrientes, avisa só dos que estão selecionados em cada dieta: frutas, legumes e folhas variam nos micronutrientes, e a formulação não tem essa precisão (Lucas).
  // Só muda sozinha a ficha que, refeita com a proporção de antes (ou com o Mix do Banco, das liberadas até a versão 44), dá exatamente a que está na bancada:
  // aí a única diferença é a proporção. As outras têm também o Banco ou as medidas diferentes, e quem decide é o formulador, liberando.
  // Devolve { muda: [{ id, nome, refeicoes, mix, mudou, pend: tem outra mudança salva }], presas: [nome], nunca: [nome], baixos: [{ nome, l: ["selênio 54%"] }], lista }.
  function analisa(nova, velha = atual()) {
    const lista = olhaSalvas(), cs = TIPOS.filter(c => partes(nova[c]) !== partes(velha[c])), todas = cs.length ? cs : TIPOS, medias = todas.map(c => CAT[c].media);
    const l = lista.filter(d => !d.fora && (usa(d, medias) || d.ficha && d.ref && usa(d.ref, medias))).map(d => ({ d, s: arruma(d), b: d.ficha && liberada(d) }));
    const confere = x => { const y = ficha(x.b); if (y && Ficha.igual(y.f, x.d.ficha)) x.antes = y; };
    com(velha, () => l.forEach(x => { x.n0 = nutrientes(x.s); if (x.b) { confere(x); x.atual = ficha(x.s); } }));
    com(null, () => l.forEach(x => { if (x.b && !x.antes) { confere(x); if (x.antes) { x.atual = ficha(x.s); x.mix = true; } } }));
    com(nova, () => l.forEach(x => { x.n1 = nutrientes(x.s); if (x.b) x.depois = ficha(x.b); }));
    const por = (a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }), rot = x => ({ id: x.d.id, nome: x.d.nome }), obs = f => Ficha.observacoes(f).join("\n");
    // Muda a quantidade ou só a proporção escrita nas observações da ficha.
    const v = l.filter(x => { if (!x.b || !x.depois) return false; x.so = Ficha.igual(x.depois.f, x.d.ficha); return !x.so || obs({ ...x.d.ficha, mix: x.depois.f.mix }) !== obs(x.d.ficha); });
    return { lista, nova,
      muda: v.filter(x => x.antes || x.so).map(x => { const m = [Manejo.media((x.antes || x.depois).dia), Manejo.media(x.depois.dia)]; return { ...rot(x), refeicoes: x.depois.f.refeicoes, mix: x.depois.f.mix, pend: !Ficha.igual(x.atual.f, x.d.ficha), mudou: [...(x.mix ? TIPOS : todas).filter(c => usa(x.b, [CAT[c].media])).map(c => `Proporção ${DE[c]}: ${texto(c, nova[c])}`), ...(m[0] !== m[1] ? [`Total por dia, por animal: ${m[0]} para ${m[1]}`] : [])] }; }).sort(por),
      presas: v.filter(x => !x.antes && !x.so).map(rot).sort(por), nunca: l.filter(x => !x.d.ficha).map(rot).sort(por),
      baixos: l.map(x => ({ ...rot(x), l: NUTS.flatMap((n, k) => x.s.nuts.includes(n.col) && x.n0[k] >= .995 && x.n1[k] < .995 ? [`${sigla(n) === n.nome ? n.nome.toLowerCase() : n.nome[0].toLowerCase() + n.nome.slice(1)} ${nf(Math.min(99, x.n1[k] * 100))}%`] : []) })).filter(x => x.l.length).sort(por) };
  }
  // Troca na ficha da bancada só as refeições, guarda a proporção e envia. O que foi salvo na dieta e ainda não liberado continua esperando.
  // Devolve false se não coube no navegador, ou null se alguma dieta mudou depois da conferência.
  function aplica(a) {
    if (a.lista !== olhaSalvas()) return null;
    const antes = salvas(), por = new Map(a.muda.map(x => [x.id, x])), agora = Date.now(), em = new Date(agora).toISOString();
    const l = antes.map(d => {
      const x = por.get(d.id); if (!x) return d; const { rec, ...f } = d.ficha;
      return { ...d, elaborada: d.elaborada || d.data, ficha: { ...f, refeicoes: x.refeicoes, mix: x.mix, liberada: em }, historico: [...(d.historico || []), { id: agora.toString(36), em, por: Nuvem.quem(), mudou: x.mudou, direto: "proporcao" }], data: em, pend: true };
    });
    if (a.muda.length && !guarda.por("lista", l)) { guarda.por("lista", antes); return false; }
    if (!Painel.poeProporcao(a.nova)) { guarda.por("lista", antes); return false; }
    const s = por.has(D.id) && l.find(x => x.id === D.id); if (s) { D.ficha = structuredClone(s.ficha); guarda.por("rascunho", D); } // o que ainda não foi salvo na dieta aberta continua
    mudou(); Internados.refaz(); Nuvem.sincronizar(); return true;
  }
  return { TIPOS, atual, igual, total, texto, emUso, doBancoNovo, mudou, analisa, aplica };
})();
