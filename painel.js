"use strict";
// Painel: o que as dietas em uso representam em um dia. "Em uso" aqui é a dieta que já está na bancada: em uso e liberada. Só lê, a não ser a proporção de frutas, legumes e folhas, que vale também para as dietas (proporcao.js), e Conferir, onde uma mudança salva pode ser liberada.
//   Visão geral: o setor em números, também para mostrar a quem não é da Nutrição. Bancadas: vasilhas, quilos e pesagens previstas (itens × vasilhas), por bancada e por horário. Entregas: o que cada setor recebe. Volumosos: quanto levar para alguns dias.
//   Tratador: o que ele oferece direto no recinto, por setor, com a parte de cada animal e o que mudou nos últimos dias.
//   Carnes e presas (carnes.js): o que retirar do congelador e do Biotério para outro dia. Hortifrúti: a lista de cada pedido. Preços (precos.js): o preço de cada entrega de hortifrúti e capins. Saídas semanais (saidas.js): o que saiu do Estoque no mês, por semana, com o Excel. Alimento: onde ele entra e quanto sai. Conferir: o que falta preencher ou liberar.
//   Para os módulos (modulos.js): o resumo das dietas que os outros módulos recebem.
// Vale a ficha que está na bancada, com o desconto dos internados. O que o tratador oferece não está nela: é calculado da dieta como foi liberada (ref, do historico.js).
// Na pasta de dados, em "Painel.json", para valer em qualquer computador: { versao: 1, entregas: { "2026-12-25": { peso: { item: g }, ok (ficha impressa), nao (não teve entrega), em } }, perda: { item: % }, caixa: { item: kg }, em: { "perda:item": quando mudou }, mistura: { fruta: % }, misturas: { Legumes: { item: % }, Verduras: { item: % } }, data, agenda: { l: [{ desde: "" ou "2026-12-28", dias: [0, 2, 4] }], em }, feira: { l: [{ desde, dias: [0, 3], antes: 1, uso: 1 }], em } }.
// agenda são os dias de entrega dos volumosos nesta instituição (segunda é 0), cada lista valendo a partir da sua data, para o que já passou continuar com os dias daquela época. feira é o mesmo para o hortifrúti: os dias em que chega, quantos dias antes é o pedido e se o uso começa no dia da entrega (0) ou no seguinte (1). Sem elas, valem os de AGENDA0.
// Só neste computador, em "painel": { dias, folga (%), outros }.
const Painel = (() => {
  const DIAS = Ficha.NOMEDIA, hoje = () => (new Date().getDay() + 6) % 7, soma = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), kg = g => nf(g / 1000, g < 10000 ? 1 : 0) + " kg";
  const alfabeto = new Intl.Collator("pt", { numeric: true }).compare, plural = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`, vas = n => plural(n, "vasilha", "vasilhas");
  const grupo = (l, k) => { const m = new Map(); l.forEach(x => { const c = k(x); if (!m.has(c)) m.set(c, []); m.get(c).push(x); }); return [...m]; };
  const ler = () => ({ dias: 3, folga: 0, ...guarda.ler("painel", {}) }), poe = o => guarda.por("painel", { ...ler(), ...o });

  /* ---------- pasta de dados ---------- */
  const ARQUIVO = "Painel.json", pasta = () => ({ entregas: {}, perda: {}, caixa: {}, em: {}, ...guarda.ler("painelPasta", {}) });
  const conteudo = () => { const { entregas, perda, caixa, em, mistura, misturas, data, agenda, feira } = pasta(); return JSON.stringify({ versao: 1, entregas, perda, caixa, em, mistura, misturas, data, agenda, feira }, null, 1); };
  function grava(o) { if (!guarda.por("painelPasta", { ...pasta(), ...o, pend: true })) return toast("Não consegui guardar neste navegador."); Nuvem.sincronizar(); }
  // De cada entrega, de cada perda e de cada peso de caixa vale a anotação mais nova: duas pessoas podem preencher itens diferentes ao mesmo tempo. Da divisão das frutas, dos legumes e das folhas, a versão alterada por último.
  const maisNova = (c, la) => (c?.em || "") > (la?.em || "") ? c : la;
  function junta(la, tag) {
    const obj = x => x && typeof x === "object" && !Array.isArray(x); if (!obj(la?.entregas) || !Object.values(la.entregas).every(obj) || !obj(la.perda) || [la.mistura, la.misturas, ...Object.values(obj(la.misturas) ? la.misturas : {}), la.caixa, la.em].some(x => x != null && !obj(x)) || ["agenda", "feira"].some(k => la[k] != null && !valeAgenda(la[k], k))) throw new Error("formato");
    const c = pasta(), entregas = { ...la.entregas }; Object.entries(c.entregas).forEach(([d, x]) => { if (!entregas[d] || (x.em || "") > (entregas[d].em || "")) entregas[d] = x; });
    const de = (c.data || "") > (la.data || "") ? c : la, n = { entregas: ultimas(entregas), perda: {}, caixa: {}, em: {}, mistura: de.mistura, misturas: de.misturas, data: de.data, agenda: maisNova(c.agenda, la.agenda), feira: maisNova(c.feira, la.feira), tag };
    ["perda", "caixa"].forEach(k => [...new Set([c, la].flatMap(o => [...Object.keys(o[k] || {}), ...Object.keys(o.em || {}).filter(x => x.startsWith(k + ":")).map(x => x.slice(k.length + 1))]))].sort().forEach(i => {
      const q = `${k}:${i}`, a = c.em[q] || "", b = la.em?.[q] || "", v = a === b ? de : a > b ? c : la; if (v[k]?.[i]) n[k][i] = v[k][i]; if (a || b) n.em[q] = a > b ? a : b;
    }));
    const ord = o => Object.entries(o || {}).sort((a, b) => a[0] < b[0] ? -1 : 1), junto = o => JSON.stringify([ultimas(o.entregas), ord(o.perda), ord(o.caixa), ord(o.em), o.mistura, o.misturas, o.agenda?.em, o.feira?.em]); guarda.exige("painelPasta", { ...n, pend: junto(n) !== junto(la) });
    refaz(); alerta(); Proporcao.mudou(); const d = $("#dlg"); if (d.open && $("#dlg .pCorpo") && !/INPUT|SELECT/.test(document.activeElement?.tagName)) tela();
  }
  function enviado(texto, tag) { guarda.exige("painelPasta", { ...pasta(), tag, pend: conteudo() !== texto }); }
  const ultimas = e => Object.fromEntries(Object.entries(e).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 160)); // um ano de entregas
  const poeItem = (k, item, v) => { const c = pasta(), l = { ...c[k] }; if (v) l[item] = v; else delete l[item]; grava({ [k]: l, em: { ...c.em, [`${k}:${item}`]: new Date().toISOString() } }); };

  // Os pedidos do hortifrúti que vêm: um para cada dia de entrega, em ordem de segunda a domingo. No começo valem os do Lucas: o de domingo chega na segunda e vale de terça a quinta; o de quarta chega na quinta e vale de sexta a segunda.
  // Cada entrega é usada até a próxima chegar. Devolve [{ t: "Domingo", s: explicação, d: dias da semana em que a cozinha usa, pede: data do pedido, chega: data da entrega, id }].
  function pedidosFeira(hj = new Date()) {
    const h = mais(hj, 0), chega = (x, k = 0) => { while (k++ < 30 && !ehEntrega(x, "feira")) x = mais(x, 1); return x; }, l = [];
    for (let c = chega(h), k = 0; k < 30; k++) {
      const r = regraEm(iso(c), "feira"), pede = mais(c, -r.antes), prox = chega(mais(c, 1)); if (pede >= mais(h, 7) && l.length) break;
      if (pede >= h) { const de = mais(c, r.uso), n = Math.max(1, Math.round((mais(prox, regraEm(iso(prox), "feira").uso) - de) / 864e5)), ds = Array.from({ length: n }, (_, x) => mais(de, x)); const T = DIAS[semanaDe(pede)]; l.push({ t: T[0].toUpperCase() + T.slice(1), s: `chega ${no(semanaDe(c))}, para usar ${periodo(ds)}`, d: ds.map(semanaDe), pede, chega: c, id: iso(pede) + (l.some(x => x.pede - pede === 0) ? "b" : "") }); } // na troca de regra, dois pedidos podem cair no mesmo dia
      c = prox;
    }
    return l.sort((a, b) => semanaDe(a.chega) - semanaDe(b.chega));
  }
  const no = d => (d > 4 ? "no " : "na ") + DIAS[d];
  const periodo = ds => { const n = ds.map(x => DIAS[semanaDe(x)]); return (n.length > 2 ? `de ${n[0]} a ${n.at(-1)}` : n.length > 1 ? n.join(" e ") : no(semanaDe(ds[0]))) + (n.length > 7 ? `, ${dm(ds.at(-1))}` : ""); };

  /* ---------- dados ---------- */
  const setorDe = (f, x) => { const s = (x.setor || f.setor || "").trim(); return Ajustes.oficial(s) || s || "Sem ponto de distribuição"; };
  // Cada refeição em cada recinto: { id, f, o, s: setor, r: recinto, n: vasilhas, a: animais, itens: [{ nome, g: total de todas as vasilhas, dias, ant, un }] }.
  const linhas = (f, id) => (f.recintos ? Ficha.grupos(f) : [null]).flatMap(g => f.refeicoes.flatMap(o => {
    const itens = o.itens.map(i => g ? Ficha.serve(i, i, o, g) : i);
    return (g ? g.recs : [{ r: f.recinto }]).map(x => { const n = g && o.porAnimal ? g.n || x.n : o.vasilhas; return { id, f, o, s: setorDe(f, x), r: x.r || "", n, a: +(g ? x.n : f.animais) || 1, itens: itens.map(i => ({ nome: i.nome, g: i.g * n, dias: i.dias, ant: !!i.ant, un: i.un, forma: i.forma, ...(i.pr && { pr: Ficha.presa(i) }) })) }; });
  }));
  // Só os itens que o tratador oferece, na dieta como foi liberada. naFicha: os volumosos que ainda estão na ficha da cozinha não contam duas vezes.
  function doTratador(d, f) {
    const naFicha = new Set(d.ficha.refeicoes.flatMap(o => o.itens.map(i => i.nome))), sai = i => i.tratador || Manejo.volumoso(i.alimento) && !naFicha.has(i.alimento);
    const n = arruma({ ...structuredClone(d), ...structuredClone(d.ref || {}) }); if (!n.recintos && f.animais) n.animais = f.animais; if (![...n.itens, ...n.refeicoes.flatMap(o => o.diretos || [])].some(sai)) return [];
    [n.itens, ...n.refeicoes.map(o => o.diretos || [])].forEach(l => l.forEach(i => { i.tratador = !sai(i); }));
    const x = comDieta(n, () => { const r = calcula(); return r && Ficha.monta(r); }); if (!x) return [];
    const varios = x.recintos && f.recintos; return linhas({ ...x, nome: f.nome, setor: f.setor, ...(varios ? { recintos: f.recintos } : { recinto: f.recinto }) }, d.id);
  }
  /* ---------- a oferta do tratador ---------- */
  // De cada recinto (na dieta individual, de cada animal), o que ele oferece por dia: [{ id, f, s, r, a: animais, itens: [{ nome, un, ps: [{ g: total do recinto no dia, ds: dias }] }] }].
  const porDias = dia => [...new Set(dia.filter(g => g))].map(g => ({ g, ds: dia.flatMap((x, k) => x === g ? [k] : []) })); // as quantidades diferentes da semana, cada uma com os seus dias
  const oferta = trat => grupo(trat, x => [x.id, x.s, x.r].join("|")).map(([, v]) => ({ id: v[0].id, f: v[0].f, s: v[0].s, r: v[0].r, a: v[0].a, itens: grupo(v.flatMap(x => x.itens), i => i.nome).map(([nome, l]) => {
    const dia = DIAS.map((_, k) => +soma(l.filter(i => i.dias.includes(k)), i => i.g).toFixed(1)); return { nome, un: l[0].un, ps: porDias(dia) };
  }) }));
  // Outros volumosos: em unidades só quando dá inteiro ou meio; "0,3 feixe" não ajuda ninguém, e aí vale o peso.
  // O feno sai sempre na tabela dele. Se a dieta já está na unidade de Configurações, vale a conta dela: 3 placas são 3 placas.
  function emTabela(i, g) {
    const o = Medidas.outra(i.nome); if (!o) return ""; const f = emFeno(i.nome, g), n = g / i.un; if (!f) return pesoT(g);
    return f.g > g + .5 && [o.g, Medidas.pesoPadrao(i.nome)].includes(i.un) && Math.abs(n * 4 - Math.round(n * 4)) < .01 ? `${Ficha.conta(n, Medidas.nome(i.nome, i.un), true)} (${pesoT(g)})` : `${f.t} (${pesoT(f.g)})`;
  }
  // Ração em sacos (Lucas): inteiros e ¼, ⅓, ½, ⅔ ou ¾, a menor quantidade que não fica abaixo de g. Se passaria mais de 10%, vale o peso: um saco inteiro no lugar de 1 kg seria ração demais.
  const PARTES = [[0, ""], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [2 / 3, "⅔"], [3 / 4, "¾"], [1, ""]];
  function emSaco(nome, g) {
    const S = saco(nome); if (!S) return null; const n = Math.floor(g / S), [f, t] = PARTES.find(([f]) => (n + f) * S >= g - .5), q = n + f, p = q * S; if (!(g > 0) || p > g * 1.1) return null;
    return { g: p, t: !t ? Ficha.conta(q, "saco") : n ? `${n}\u00a0${t} ${n > 1 ? "sacos" : "saco"}` : t === "½" ? "½ saco" : `${t} de saco` };
  }
  // Capim, guandu e hibisco (Lucas): vale o peso do feixe registrado na parte Volumosos, o da última entrega em que ele foi informado, até o dia de hoje. Devolve { g, d: a data da entrega }, ou nada se nunca foi registrado: aí vale o de Configurações. Quem precisa do peso usa Medidas.pesoPadrao, que consulta esta função.
  const lePasta = leitura("painelPasta", {});
  const refaz = () => { dados = null; delete conf.m; Medidas.segue(); }; // o peso do feixe mudou: as contas são refeitas
  function pesoFeixe(nome) {
    if (!Medidas.ehFeixe(nome)) return null; const e = lePasta().entregas || {}, hoje = new Date().toLocaleDateString("sv");
    const d = Object.keys(e).filter(d => d <= hoje && !e[d].nao && e[d].peso?.[nome] > 0).sort().at(-1); return d ? { g: e[d].peso[nome], d } : null;
  }
  // O que oferecer, de meio em meio feixe, para cima. Se passaria mais de 10%, vale o peso, como na ração em sacos, com o número de feixes mais próximo ao lado. Menos de ¼ de feixe fica só no peso.
  function emFeixe(nome, g) {
    const F = Medidas.ehFeixe(nome) && Medidas.pesoPadrao(nome); if (!F || !(g > 0)) return ""; const q = Math.ceil(+(g / F * 2).toFixed(3)) / 2, perto = Math.round(g / F * 2) / 2, t = n => Ficha.conta(n, "feixe");
    return q * F <= g * 1.1 ? `${t(q)} (${pesoT(q * F)})` : perto ? `${pesoT(g)} (cerca de ${t(perto)})` : pesoT(g);
  }
  const pesoT = g => g < 1000 ? nf(g, g < 10 ? 1 : 0) + " g" : nf(g / 1000, 2) + " kg", comSaco = (i, g) => (s => s && `${s.t} (${pesoT(s.g)})`)(emSaco(i.nome, g)), quantoT = (i, g) => emTabela(i, g) || emFeixe(i.nome, g) || comSaco(i, g) || (i.un && +(g / i.un * 2).toFixed(2) % 1 === 0 ? `${Ficha.conta(+(g / i.un).toFixed(2), Medidas.nome(i.nome, i.un))} (${pesoT(g)})` : pesoT(g));
  const emDias = (i, f) => i.ps.map(p => `${f(p.g)}${p.ds.length === 7 ? " por dia" : ", " + Manejo.rotDias(p.ds)}`).join("; "), ofertaT = i => emDias(i, g => quantoT(i, g)), naDietaT = (i, a) => emDias(i, g => pesoT(g / a));
  // O que muda para o tratador, da dieta liberada d (com ref e ficha) para a dieta n, que tem a ficha f: [{ r: recinto, se for mais de um, nome, a e b: o que oferecer no recinto, antes e agora, da e db: a parte de cada animal na dieta, novo: o recinto ou animal acabou de entrar na dieta }]. Vazio, a ou b: não oferecia ou não oferece mais. Iguais, a e b: a dieta mudou, mas a unidade oferecida é a mesma.
  // Com outro número de animais, o arredondamento do total muda um pouco a parte de cada um: menos de 3% não conta.
  function mudouOferta(d, n, f) {
    if (!d.ref || !d.ficha) return [];
    const A = oferta(doTratador(d, d.ficha)), B = oferta(doTratador({ ...n, ref: null, ficha: f }, f)), so = x => !x.f.recintos, uma = A.length === 1 && so(A[0]) ? A[0] : null; // a dieta de um recinto que passou a ter lista
    const par = B.map(y => [uma || A.find(x => limpa(x.r) === limpa(y.r)), y]); if (!B.length && A.length) par.push(...A.map(x => [x, { ...x, itens: [] }]));
    return par.flatMap(([x, y]) => [...new Set([...(x?.itens || []), ...y.itens].map(i => i.nome))].flatMap(nome => {
      const i = x?.itens.find(z => z.nome === nome), j = y.itens.find(z => z.nome === nome), da = i ? naDietaT(i, x.a) : "", db = j ? naDietaT(j, y.a) : "", a = i ? ofertaT(i) : "", b = j ? ofertaT(j) : "";
      const perto = i && j && x.a !== y.a && i.un === j.un && i.ps.length === j.ps.length && i.ps.every((p, k) => String(p.ds) === String(j.ps[k].ds) && Math.abs(p.g / x.a / (j.ps[k].g / y.a) - 1) < .03);
      return da === db || perto ? [] : [{ ...(y.f.recintos && { r: y.r }), nome, a, b, da, db, ...(!x && A.length && { novo: 1 }) }];
    }));
  }
  // As fichas que estão nas bancadas, como as fichas de preparo as leem da pasta: [{ d: dieta, f }], com o desconto dos internados, e as dos internados, sem d.
  function naBancada() {
    const vet = guarda.ler("internados", {});
    return [...salvas().flatMap(d => { if (d.fora || !d.ficha) return []; const s = vet.subs?.[d.id], f = s && s.b === Ficha.versao(d.ficha) ? s.ficha : d.ficha; return f ? [{ d, f }] : []; }), ...(vet.fichas || []).map(f => ({ f }))];
  }
  function reune() {
    const l = [], trat = [], semConta = [], usadas = naBancada();
    for (const { d, f } of usadas) {
      l.push(...linhas(f, d ? d.id : "vet" + f.de)); if (d) try { trat.push(...doTratador(d, f)); } catch (e) { console.warn("painel", d.nome, e); semConta.push(d.nome); }
    }
    return { l, trat, usadas, semConta };
  }
  const serveEm = (x, d) => x.itens.filter(i => i.dias.includes(d));
  // O que a cozinha faz no dia: o que é servido nele, menos o que veio da véspera, e o que adianta para o dia seguinte.
  const fazEm = (x, d) => x.itens.filter(i => i.dias.includes(i.ant ? (d + 1) % 7 : d));
  // A vasilha conta no dia em que fica pronta: na véspera, se todos os itens dela são da véspera.
  const prontaNaVespera = (x, d) => { const l = serveEm(x, d); return l.length > 0 && l.every(i => i.ant); };
  const MEDIAS = { "Frutas variadas": "Frutas", "Legumes variados": "Legumes", "Folhas variadas": "Verduras" }, cat = n => ALIM[n]?.["Grupo alimentar"] || MEDIAS[n] || "";

  function porBancada(l, d) {
    return grupo(l.filter(x => fazEm(x, d).length || serveEm(x, d).length), x => x.f.bancada || "Sem bancada").sort((a, b) => alfabeto(a[0], b[0])).map(([b, v]) => {
      const hora = {}, m = (d + 1) % 7; let adianta = 0;
      v.forEach(x => { if (serveEm(x, d).length && !prontaNaVespera(x, d)) { const h = x.o.prep ? x.o.prep.slice(0, 2) + "h" : "Sem hora"; hora[h] = (hora[h] || 0) + x.n; } if (prontaNaVespera(x, m)) adianta += x.n; });
      const feitos = v.map(x => [x, fazEm(x, d)]).filter(x => x[1].length);
      return { b, hora, adianta, vas: soma(Object.values(hora)) + adianta, g: soma(feitos, x => soma(x[1], i => i.g)), racao: soma(feitos, x => soma(x[1].filter(i => cat(i.nome) === "Ração"), i => i.g)), itens: soma(feitos, x => x[1].length * x[0].n), dietas: new Set(feitos.map(x => x[0].id)).size };
    });
  }
  const TURNOS = [["Manhã", x => !x.o.prep || x.o.prep < "12:00"], ["Tarde", x => x.o.prep >= "12:00"]]; // sem hora de preparo vai de manhã (Lucas)
  function porSetor(l, d) {
    return grupo(l.filter(x => serveEm(x, d).length), x => x.s).sort((a, b) => alfabeto(a[0], b[0])).map(([s, v]) => ({ s, n: soma(v, x => x.n),
      turnos: TURNOS.map(([t, f]) => ({ t, l: v.filter(f).sort((a, b) => (a.o.prep || "").localeCompare(b.o.prep || "") || alfabeto(a.f.nome, b.f.nome) || alfabeto(a.r, b.r)) })).filter(x => x.l.length) }));
  }
  // Feixes, fardos e caixas de um item em um dia: os kg da dieta divididos pelo peso da unidade, e nunca menos unidades do que a dieta pede, porque é esse número que o tratador oferece.
  // O feixe varia de 8 a 10 kg. Sem o peso da entrega vale o último registrado (Medidas.pesoPadrao) e, sem nenhum, o de Configurações, que o Lucas deixou no mais leve (8 kg).
  // Ração vai em sacos. Peso do saco, em kg, copiado do cadastro do app Estoque em 25/12/2026, pelo código do produto; quando os dois apps conversarem, vem de lá.
  const SACOS = { "001559": 30, "001553": 20, "001508": 40, "006831": 22.67, "015424": 22.67, "001545": 6, "001326": 10, "0013799": 20, "001297": 15, "001307": 15, "0135112": 12, "001296": 15, "001305": 20, "001306": 10.1, "001300": 7.5, "005363": 5, "001329": 15, "001330": 11.33, "001338": 5, "001332": 12, "001333": 10, "001322": 12, "015217": 20, "001295": 25, "013182": 5, "001323": 12, "001316": 12, "001290": 20, "001560": 30, "001552": 10.1 }, saco = nome => (SACOS[Marcas.produto(nome)] || 0) * 1000;
  // Como o feno é oferecido no setor (Lucas): fardo inteiro, ½ ou ¼, e uma ou duas placas, com os pesos de Configurações (medidas.js).
  // A menor oferta nessas unidades que não fica abaixo de g, porque na dúvida é para mais. Menos de meia placa não tem unidade: fica em gramas, e a função não devolve nada.
  function emFeno(nome, g) {
    const o = Medidas.outra(nome), F = Medidas.pesoPadrao(nome); if (!o || !F || g < o.g / 2) return null; let m = null; const f1 = Medidas.nome(nome, F);
    for (let q = Math.floor(g / F) * 4; q <= Math.floor(g / F) * 4 + 4; q++) for (let p = 0; p < 3; p++) { const t = q * F / 4 + p * o.g; if (t >= g - .5 && (!m || t < m.g)) m = { g: t, q, p }; }
    const n = m.q / 4, f = !m.q ? "" : n === .25 || n === .75 ? Ficha.conta(n, "de " + f1, true) : Ficha.conta(n, f1, true);
    return { g: m.g, t: [f, m.p ? Ficha.conta(m.p, o.n) : ""].filter(Boolean).join(" e ") };
  }
  const unidade = (nome, v, peso) => saco(nome) || (Manejo.volumoso(nome) ? peso?.[nome] || Medidas.pesoPadrao(nome) || v.find(i => i.un > 0)?.un || 0 : 0);
  const contaUn = i => i.un > 0 && !Medidas.ehOutra(i.nome, i.un); // as placas entram pelo peso, porque o que vai ao setor é o fardo
  const emUn = (i, un) => !un ? 0 : contaUn(i) ? Math.max(i.g / un, i.g / i.un) : i.g / un, teto = x => Math.ceil(+x.toFixed(6));
  const porItem = l => grupo(l.flatMap(x => x.itens.map(i => ({ ...i, dieta: x.f.nome }))), i => i.nome);
  const linhaDe = (nome, v, un) => ({ nome, un, dia: soma(v, i => i.g * i.dias.length) / 7, qd: soma(v, i => contaUn(i) ? i.g / i.un * i.dias.length : 0) / 7, emKg: v.some(i => !contaUn(i)), dietas: [...new Set(v.map(i => i.dieta))].sort(alfabeto) });
  // Quanto levar de uma vez para n dias: a sequência de n dias que mais gasta, porque alguns itens não vão todos os dias. O arredondamento é um só, no total do setor.
  function levar(l, n, folga) {
    return porItem(l).map(([nome, v]) => {
      const un = unidade(nome, v), pior = f => { const dia = DIAS.map((_, d) => soma(v.filter(i => i.dias.includes(d)), f)); return Math.max(...dia.map((_, d) => soma(Array.from({ length: n }, (_, k) => dia[(d + k) % 7])))) * (1 + folga / 100); };
      return { ...linhaDe(nome, v, un), g: pior(i => i.g), q: teto(pior(i => emUn(i, un))) };
    }).sort((a, b) => b.dia - a.dia);
  }
  // Quanto levar em cada dia de uma entrega. Cada dia completa o que falta até ali: 7,5 feixes por dia viram 8 e 7. Nunca falta, e no fim sobra menos de uma unidade.
  function porDia(l, dias, peso) {
    return porItem(l).map(([nome, v]) => {
      const un = unidade(nome, v, peso); let ate = 0, foi = 0;
      const qs = dias.map(d => { ate += soma(v.filter(i => i.dias.includes(d)), i => un ? emUn(i, un) : i.g / 1000); const q = teto(ate) - foi; foi += q; return q; });
      return { ...linhaDe(nome, v, un), qs, q: foi, g: foi * 1000 };
    }).filter(x => x.q).sort((a, b) => b.dia - a.dia);
  }
  // As entregas de volumosos: cada instituição escolhe os dias da semana, na aba Volumosos. No começo valem segunda, quarta e sexta (Lucas).
  // O que chega vai aos setores no mesmo dia e nos seguintes, até a véspera da próxima. A que não veio deixa a anterior valendo por mais tempo.
  // qual: "agenda", a dos volumosos, ou "feira", a do hortifrúti.
  const AGENDA0 = { agenda: { l: [{ desde: "", dias: [0, 2, 4] }] }, feira: { l: [{ desde: "", dias: [0, 3], antes: 1, uso: 1 }] } }, agenda = (qual = "agenda") => pasta()[qual] || AGENDA0[qual], diaOk = d => Number.isInteger(d) && d >= 0 && d < 7;
  const valeAgenda = (a, qual) => Array.isArray(a.l) && a.l.length > 0 && a.l[0].desde === "" && a.l.every(x => typeof x?.desde === "string" && Array.isArray(x.dias) && x.dias.length > 0 && x.dias.every(diaOk) && (qual !== "feira" || diaOk(x.antes) && [0, 1].includes(x.uso)));
  const semanaDe = t => (t.getDay() + 6) % 7, iso = t => t.toLocaleDateString("sv"), mais = (t, n) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + n), dm = t => t.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const regraEm = (id, qual) => agenda(qual).l.filter(x => x.desde <= id).at(-1), ehEntrega = (t, qual) => regraEm(iso(t), qual).dias.includes(semanaDe(t));
  // Os dias novos valem a partir da data desde; o que estava marcado dali em diante sai.
  const semData = ({ desde, ...r }) => JSON.stringify(r);
  function poeAgenda(regra, desde, qual = "agenda") {
    const l = agenda(qual).l.filter(x => !x.desde || x.desde < desde), r = { desde, ...regra }; if (semData(l.at(-1)) !== semData(r)) l.push(r);
    grava({ [qual]: { l, em: new Date().toISOString() } }); refaz(); alerta();
  }
  function entregas(t = new Date()) {
    const e = pasta().entregas, busca = (x, passo) => { for (let k = 0; k < 30 && !(ehEntrega(x) && !e[iso(x)]?.nao); k++) x = mais(x, passo); return x; };
    const l = [busca(mais(t, 0), -1)]; for (let k = 0; k < 3; k++) l.push(busca(mais(k ? l[k] : t, 1), 1));
    return l.slice(0, 3).map((x, k) => ({ t: x, id: iso(x), dias: Array.from({ length: Math.round((l[k + 1] - x) / 864e5) }, (_, n) => mais(x, n)) }));
  }
  function anota(id, o) { const { entregas } = pasta(); grava({ entregas: ultimas({ ...entregas, [id]: { ...entregas[id], ...o, em: new Date().toISOString() } }) }); refaz(); alerta(); }
  // Depois das 16h do dia de entrega, um lembrete no cabeçalho até a pessoa informar o peso, imprimir a ficha ou dizer que não teve entrega.
  // É discreto e não cobre nada (Lucas): na tela estreita, só um ponto no botão Painel. O mesmo ponto marca a aba Volumosos.
  function alerta() {
    const t = new Date(), e = pasta().entregas[iso(t)] || {}, ver = !!DB && ehEntrega(t) && t.getHours() >= 16 && !e.peso && !e.ok && !e.nao && salvas().some(d => !d.fora && d.ficha);
    document.body.classList.toggle("pEntrega", ver); const b = $("#bEntrega");
    if (ver && !b) Nuvem.sincronizar(); // o peso pode já ter sido informado em outro computador
    if (!ver) b?.remove(); else if (!b) $("header .tit").after(el("button", { id: "bEntrega", onclick: () => { mostra(); aba = "volumosos"; tela(); $("#dlg .pPesos input")?.focus(); } }, "Informar o peso do feixe de hoje"));
  }
  setInterval(alerta, 30000); addEventListener("visibilitychange", alerta); setTimeout(alerta, 1500);
  const conta = x => x.un ? Ficha.conta(x.q, saco(x.nome) ? "saco" : Medidas.nome(x.nome, x.un)) : `${nf(Math.ceil(+(x.g / 1000).toFixed(6)))} kg`;
  // O que vem na compra de hortifrúti: frutas, legumes, folhas e milho verde, menos o que sai do Estoque. Cru e cozido são a mesma compra.
  const SECOS = /^(grao de bico|ervilha|feijao (branco|preto)|lentilha|soja|amendoim|amendoa|farinha|tofu)|em conserva|, (seco|seca|desidratada|tostada)/; // grãos e secos não vêm no pedido de hortifrúti
  const deFeira = n => (["Frutas", "Legumes", "Verduras"].includes(cat(n)) || /^milho verde/.test(limpa(n))) && Marcas.produto(n) === n && !SECOS.test(limpa(n));
  const VAR = { Frutas: "Frutas variadas", Legumes: "Legumes variados", Verduras: "Folhas variadas" };
  const naCompra = n => /^Mix (Frutas|Legumes|Folhas)/.test(n) && VAR[cat(n)] || nomeServido(n);
  function feira({ l, trat }, dias) {
    const m = new Map(), poeN = (i, vezes) => { if (!vezes || !deFeira(i.nome)) return; const n = naCompra(i.nome), x = m.get(n) || { n, c: /^milho/i.test(n) ? "Legumes" : cat(i.nome), g: 0 }; x.g += i.g * vezes; m.set(n, x); };
    l.forEach(x => x.itens.forEach(i => poeN(i, dias.filter(d => i.dias.includes(i.ant ? (d + 1) % 7 : d)).length))); trat.forEach(x => x.itens.forEach(i => poeN(i, dias.filter(d => i.dias.includes(d)).length)));
    return [...m.values()].sort((a, b) => b.g - a.g);
  }
  // Frutas, legumes e folhas variados são médias; na compra cada uma vira os alimentos que a compõem, com a parte de cada um, em %. É a mesma proporção das dietas (proporcao.js).
  const divideTodas = l => { const p = Proporcao.atual(); return Object.keys(VAR).reduce((r, c) => divide(r, c, p[c]), l); };
  function poeProporcao({ Frutas: mistura, ...misturas }) { return guarda.por("painelPasta", { ...pasta(), mistura, misturas, data: new Date().toISOString(), pend: true }); }
  function divide(l, c, mix) {
    const v = l.find(x => x.n === VAR[c]), t = soma(Object.values(mix)); if (!v || !t) return l;
    const r = l.filter(x => x !== v).map(x => ({ ...x }));
    Object.entries(mix).forEach(([n, p]) => { if (!p) return; let x = r.find(y => y.n === n); if (!x) r.push(x = { n, c, g: 0 }); x.g += x.mix = v.g * p / t; x.de = VAR[c].toLowerCase(); });
    return r.sort((a, b) => b.g - a.g);
  }
  // Leva as partes a somar 100, na mesma proporção e em números inteiros.
  function cem(mix) {
    const t = soma(Object.values(mix)), l = Object.entries(mix).map(([n, p]) => { const x = t ? p * 100 / t : 100 / Object.keys(mix).length; return { n, p: Math.floor(x + 1e-9), r: x % 1 }; });
    let falta = 100 - soma(l, x => x.p); [...l].sort((a, b) => b.r - a.r).forEach(x => { if (falta-- > 0) x.p++; }); return Object.fromEntries(l.map(x => [x.n, x.p]));
  }
  // Para cima: de quilo em quilo ou, abaixo de 1 kg, de 100 em 100 g.
  const falta = (g, perda, tem) => Math.max(0, +(g / 1000 / (1 - Math.min(90, Math.max(0, perda || 0)) / 100) - (tem || 0)).toFixed(4));
  const pede = (g, perda, tem) => { const v = falta(g, perda, tem); return v < 1 ? Math.ceil(+(v * 10).toFixed(3)) / 10 : Math.ceil(v); };
  // Em caixas fechadas, sempre para cima. Sem o peso da caixa não há conta.
  const caixas = (g, perda, tem, cx) => cx ? teto(falta(g, perda, tem) / cx) : 0;

  /* ---------- tela ---------- */
  let aba = "geral", dia = 0, total = false, dados = null, pedido = null, busca = "", aberto = null, tem = {}, entrega = 0, noPedido = false, novaAg = null;
  let teste = null, passo = null; // a proporção que está sendo mudada e ainda não foi aplicada; passo: { t: recado }, { conferindo } ou { a: o que muda nas dietas }
  const TITULO = "Painel das dietas em uso";
  const ABAS = [["geral", "Visão geral", telaGeral], ["bancadas", "Bancadas", telaBancadas], ["entregas", "Entregas", telaEntregas], ["carnes", "Carnes e presas", telaCarnes], ["volumosos", "Volumosos", telaVolumosos], ["tratador", "Tratador", telaTratador], ["feira", "Hortifrúti", telaFeira], ["precos", "Preços", telaPrecos], ["saidas", "Saídas semanais", telaSaidas], ["alimento", "Alimento", telaAlimento], ["modulos", "Para os módulos", () => Modulos.tela()], ["conferir", "Conferir", telaConferir]];
  // No menu do lado, as partes ficam juntas por assunto. A que vier depois entra em um destes grupos.
  const MENU = [["", ["geral"]], ["Cozinha", ["bancadas", "entregas", "carnes"]], ["Tratador e compras", ["volumosos", "tratador", "feira", "precos"]], ["Estoque", ["saidas"]], ["Consultar", ["alimento", "conferir", "modulos"]]];
  const abas = () => ABAS.filter(x => x[0] !== "precos" || Precos.ve());
  const escolhe = (rot, ops, atual, vai) => el("div", { cls: "pSel", role: "group", "aria-label": rot }, ops.map((t, k) => el("button", { "aria-pressed": String(k === atual), onclick: () => vai(k) }, t)));
  const numero = (v, t) => el("div", {}, el("b", {}, v), t), campo = (rot, v, max, vai) => el("label", {}, rot[0], el("input", { cls: "sel", inputmode: "numeric", value: v, onchange: e => vai(Math.min(max, Math.max(0, Math.round(lerNum(e.target.value))))) }), rot[1]);
  const semana = () => escolhe("Dia da semana", DIAS.map(d => d[0].toUpperCase() + d.slice(1)), dia, k => { dia = k; tela(); });
  function mostra(qual) { aba = abas().some(x => x[0] === qual) ? qual : abas()[0][0]; Carnes.abre(); Precos.abre(); Saidas.abre(); Modulos.abre(); noPedido = false; novaAg = null; dia = hoje(); total = false; pedido = null; busca = ""; aberto = null; tem = {}; entrega = 0; conf = {}; dados = reune(); tela(); Nuvem.sincronizar(); } // traz o que outra pessoa preencheu
  function tela() {
    dados ||= reune(); // depois de liberar uma dieta, a conta é refeita
    const d = $("#dlg"), y = d.open ? d.scrollTop : 0, nova = d.dataset.aba !== aba;
    const esperam = Acesso.aprova() ? Liberacao.pedidos().length + Alimentos.esperando().length : 0;
    const botao = ([k, t]) => el("button", { "aria-pressed": String(k === aba), "data-aba": k, onclick: () => { aba = k; noPedido = false; novaAg = null; tela(); if (k === "entregas") Nuvem.entregas(); } }, icone(k, "20"), el("span", {}, t), k === "conferir" && esperam ? el("i", { cls: "nPed" }, String(esperam)) : null);
    const barra = el("nav", { cls: "pAbas", "aria-label": "Partes do painel" }, MENU.map(([g, l]) => [g && el("small", {}, g), abas().filter(x => l.includes(x[0])).map(botao)]));
    janela(TITULO, null, el("div", { cls: "corpo pCorpo" }, barra, el("div", { cls: "pTela" }, aba === "geral" ? [Populacao.aviso(), Atribuir.aviso()] : null, dados.usadas.length || aba === "saidas" ? ABAS.find(x => x[0] === aba)[2]() : el("p", { cls: "muted" }, "Nenhuma dieta em uso foi liberada para as bancadas ainda."))));
    d.dataset.aba = aba; if (!d.classList.contains("painel")) { d.classList.add("painel"); const fecha = () => { if (d.open) return; d.removeEventListener("close", fecha); d.classList.remove("painel"); delete d.dataset.aba; }; d.addEventListener("close", fecha); }
    // o nome da parte no alto: no celular o menu rola de lado e a parte escolhida pode ficar escondida
    d.querySelector(".cab h2").textContent = "Painel · " + ABAS.find(x => x[0] === aba)[1];
    const menu = d.querySelector(".pAbas"), ali = menu.querySelector("[aria-pressed=true]"); if (ali && menu.scrollWidth > menu.clientWidth) menu.scrollLeft = ali.offsetLeft - menu.offsetLeft - 12;
    d.scrollTop = nova ? 0 : y;
  }

  // O que saiu do Estoque no mês, de 7 em 7 dias (saidas.js). Não depende das dietas.
  function telaSaidas() { return Saidas.tela(() => { if ($("#dlg").open && $("#dlg .pCorpo") && aba === "saidas") tela(); }); }

  /* Visão geral. As quantidades são as previstas nas dietas, não o que foi consumido. */
  // Espécies pelo nome científico: "Leão (Panthera leo)", ou várias na mesma dieta, com vírgula. Subespécie conta com a espécie; sem nome científico, só conta se nenhuma outra tem o mesmo nome.
  function contaEspecies(textos) {
    const cient = new Set(), sem = new Set(), nomes = new Set();
    textos.flatMap(t => t.split(/,(?![^(]*\))/)).map(t => t.trim()).filter(Boolean).forEach(t => {
      const m = /^(.*?)\s*\(([A-Z][a-z]+) ([a-z]+)/.exec(t); if (!m) return sem.add(limpa(t)); cient.add(limpa(`${m[2]} ${m[3]}`)); nomes.add(limpa(m[1])); nomes.add(limpa(m[2]));
    });
    return cient.size + [...sem].filter(n => !nomes.has(n)).length;
  }
  const GRUPOS = [["Rações", ["Ração"]], ["Folhas e verduras", ["Verduras"]], ["Legumes", ["Legumes"]], ["Frutas", ["Frutas"]], ["Carnes, presas e peixes", ["Carnes", "Presa", "Pescado"]]], OUTROS = "Ovos, sementes, suplementos e outros";
  const grupoDe = n => { const c = cat(n); return GRUPOS.find(g => g[1].includes(c))?.[0] || (!c && Medidas.escala(n) ? "Carnes, presas e peixes" : OUTROS); };
  // Um dia da semana: quilos que a cozinha prepara, quilos que o tratador oferece (volumosos e outros) e vasilhas.
  function resumoDia({ l, trat }, d) {
    const [vol, resto] = separa(trat), noDia = v => soma(v, x => soma(serveEm(x, d), i => i.g)), b = porBancada(l, d), r = { b, coz: soma(b, x => x.g), vol: noDia(vol), resto: noDia(resto), vas: soma(b, x => x.vas), itens: soma(b, x => x.itens) };
    return { ...r, g: r.coz + r.vol + r.resto };
  }
  const PARTESG = [["coz", "Preparado na cozinha"], ["vol", "Volumosos (capins, fenos e ramos)"], ["resto", "Outros itens oferecidos pelo tratador"]];
  // Barras deitadas: [{ t: nome, v: valor, x: o que vai escrito, s: complemento }].
  const barras = (l, cls = "") => { const m = Math.max(1, ...l.map(x => x.v)); return el("div", { cls: "gBar " + cls }, l.flatMap(x => [el("span", {}, x.t, x.s ? el("small", {}, x.s) : null), el("i", { title: `${x.t}: ${x.x}` }, el("i", { style: `width:${x.v / m * 100}%` })), el("b", {}, x.x)])); };
  // Alimentos diferentes: cru e cozido são o mesmo, como na compra, e os variados contam pelos alimentos que os compõem.
  // total: a semana inteira, no botão depois de Domingo. As contas somam os dias de ds, que é um só ou os sete.
  function telaGeral() {
    const { usadas, l, trat } = dados, sem = DIAS.map((_, d) => resumoDia(dados, d)), ds = total ? DIAS.map((_, d) => d) : [dia], bs = ds.flatMap(d => sem[d].b), h = Object.fromEntries(["g", "coz", "vol", "resto", "vas", "itens"].map(k => [k, soma(ds, d => sem[d][k])])), media = g => total ? `, ${kg(g / 7)} por dia em média` : "", [vol] = separa(), quadro = (t, s, ...f) => el("section", { cls: "gQ" + (/^(Para onde|Cuidados)/.test(t) ? " gLarga" : "") }, el("h3", {}, t), s ? el("p", { cls: "muted" }, s) : null, ...f), lis = f => usadas.filter(x => x.f.refeicoes.some(f)).length;
    const noDia = v => ds.flatMap(d => v.map(x => ({ ...x, itens: serveEm(x, d) }))).filter(x => x.itens.length), pesoFeixe = pasta().entregas[entregas()[0]?.id]?.peso;
    const volumosos = porItem(noDia(vol)).map(([nome, v]) => { const g = soma(v, i => i.g), un = unidade(nome, v, pesoFeixe), q = teto(soma(v, i => emUn(i, un))); return { t: nome, v: g, x: kg(g), s: un ? "cerca de " + Ficha.conta(q, Medidas.nome(nome, un)) : "" }; }).sort((a, b) => b.v - a.v);
    const cozinha = grupo(ds.flatMap(d => l.flatMap(x => fazEm(x, d))), i => grupoDe(i.nome)).map(([t, v]) => ({ t, v: soma(v, i => i.g) })).map(x => ({ ...x, x: kg(x.v) })).sort((a, b) => (a.t === OUTROS) - (b.t === OUTROS) || b.v - a.v);
    const kgVol = new Map(grupo(noDia(vol), x => x.s).map(([s, v]) => [s, soma(v, x => soma(x.itens, i => i.g))])), nVas = new Map(grupo(ds.flatMap(d => porSetor(l, d)), x => x.s).map(([s, v]) => [s, soma(v, x => x.n)])), pontos = [...new Set([...nVas.keys(), ...kgVol.keys()])];
    const hora = {}; bs.forEach(x => Object.entries(x.hora).forEach(([k, n]) => { hora[k] = (hora[k] || 0) + n; })); const horas = Object.keys(hora).sort((a, b) => a.localeCompare(b)), pico = Math.max(1, ...Object.values(hora)), adianta = soma(bs, x => x.adianta);
    const animais = soma(usadas, x => +x.f.animais || 0), especies = contaEspecies(usadas.map(x => x.d ? Especies.de(x.d) : "")), servidos = Proporcao.atual(), alimentos = new Set([...l, ...trat].flatMap(x => x.itens.flatMap(i => MEDIAS[i.nome] ? Object.keys(servidos[MEDIAS[i.nome]]) : ["Frutas", "Legumes", "Verduras"].includes(cat(i.nome)) ? nomeServido(i.nome) : i.nome))).size, internados = soma(usadas.filter(x => !x.d), x => +x.f.animais || 1);
    const maior = Math.max(1, ...sem.map(x => x.g)), semanaG = soma(sem, x => x.g), partes = PARTESG.filter(([k]) => sem.some(x => x[k]));
    const cuida = [[lis(o => o.itens.some(i => i.dias.length < 7)), "dietas mudam conforme o dia da semana"], [lis(o => o.itens.some(i => i.ant)), "dietas têm itens preparados na véspera"], [lis(o => o.tipo), "dietas incluem enriquecimento ou condicionamento"], [internados, internados === 1 ? "animal internado, com dieta própria e prioridade no preparo" : "animais internados, com dieta própria e prioridade no preparo"]].filter(x => x[0]);
    return [escolhe("Dia ou semana", [...DIAS.map(d => d[0].toUpperCase() + d.slice(1)), "Semana"], total ? 7 : dia, k => { total = k === 7; if (!total) dia = k; tela(); }), dados.semConta.length ? el("div", { cls: "aviso" }, `Não consegui calcular: ${dados.semConta.join(", ")}. O total de volumosos está incompleto.`) : null,
      el("div", { cls: "gTopo" }, el("p", {}, el("b", {}, kg(h.g)), ` de alimento ${total ? "na semana" : (dia > 4 ? "no " : "na ") + DIAS[dia]}`), el("p", {}, `para ${plural(animais, "animal", "animais")} de ${plural(especies, "espécie", "espécies")}`),
        el("div", { cls: "gPartes" }, partes.filter(([k]) => h[k]).map(([k]) => el("i", { cls: k, style: `flex:${h[k]} 0 0` }))), el("div", { cls: "gLeg" }, partes.map(([k, t]) => el("div", {}, el("i", { cls: k }), el("b", {}, kg(h[k])), el("span", {}, t))))),
      el("div", { cls: "gNum" }, [[usadas.length, "dietas em uso"], [h.vas, "vasilhas preparadas"], [h.itens, ["pesagens previstas", el("small", {}, "cada item em cada vasilha")]], [alimentos, "alimentos diferentes"]].map(([n, t]) => numero(nf(n), t))),
      el("div", { cls: "gGrade" },
        quadro(total ? "Volumosos usados na semana" : "Volumosos usados por dia", `${kg(h.vol)} no total${media(h.vol)}. O tratador oferece direto no recinto.`, volumosos.length ? barras(volumosos, "vol") : el("p", {}, "Nenhum volumoso neste dia.")),
        quadro("O que a cozinha prepara", `${kg(h.coz)} no total${media(h.coz)}, já com o que é adiantado para o dia seguinte.`, barras(cozinha)),
        quadro("Alimento em cada dia da semana", `Na semana: ${nf(semanaG / 1e6, 1)} toneladas e ${vas(soma(sem, x => x.vas))}. Neste ritmo, cerca de ${nf(semanaG / 7 * 365 / 1e6)} toneladas por ano.`,
          el("div", { cls: "gCol" }, sem.map((x, k) => el("button", { cls: !total && k === dia ? "hoje" : "", "aria-label": `${DIAS[k]}: ${kg(x.g)}`, title: partes.map(([p, t]) => `${t}: ${kg(x[p])}`).join("\n"), onclick: () => { dia = k; total = false; tela(); } }, el("b", {}, nf(x.g / 1000)), el("div", { style: `height:${x.g / maior * 150}px` }, [...partes].reverse().filter(([p]) => x[p]).map(([p]) => el("i", { cls: p, style: `flex:${x[p]} 0 0` }))), el("small", {}, DIAS[k].slice(0, 3))))),
          el("div", { cls: "gLeg gLegP" }, partes.map(([k, t]) => el("div", {}, el("i", { cls: k }), el("span", {}, t))), el("div", {}, el("span", {}, "Valores em kg")))),
        quadro("Vasilhas por horário de preparo", adianta ? `Além destas, ${vas(adianta)} adiantadas ${total ? "na véspera" : "para " + DIAS[(dia + 1) % 7]}.`.replace("1 vasilha adiantadas", "1 vasilha adiantada") : "", el("div", { cls: "gCol" }, horas.map(k => el("div", { title: `${k}: ${vas(hora[k])}` }, el("b", {}, nf(hora[k])), el("div", { style: `height:${hora[k] / pico * 150}px` }, el("i", { cls: "coz", style: "flex:1" })), el("small", {}, k))))),
        quadro("Para onde vai", `Vasilhas entregues em cada ponto de distribuição e, quando há, o volumoso ${total ? "da semana" : "do dia"}.`, barras(pontos.map(s => ({ t: s, v: nVas.get(s) || 0, x: vas(nVas.get(s) || 0), s: kgVol.get(s) ? `e ${kg(kgVol.get(s))} de volumoso` : "" })).sort((a, b) => b.v - a.v))),
        cuida.length ? quadro("Cuidados do dia a dia", "", el("div", { cls: "gCuida" }, cuida.map(([n, t]) => el("p", {}, el("b", {}, nf(n)), el("span", {}, t))))) : null),
      el("p", { cls: "muted" }, "Quantidades previstas nas dietas em uso, já liberadas para as bancadas. Não é a medição do que os animais consumiram.")];
  }

  // O que separar para cada bloco no dia escolhido. Só aparece depois que as dietas têm bloco.
  function blocosDoDia() {
    const fs = dados.usadas.map(({ d, f }) => ({ ...f, id: d ? d.id : "vet" + f.de })); if (!Blocos.tem(fs)) return null;
    const abre = (n, s, t) => el("details", { cls: "pAlim" }, el("summary", {}, el("b", {}, n), el("small", {}, s)), t);
    return [el("h3", {}, "O que separar para cada bloco"), el("p", { cls: "muted" }, "Total do bloco no dia, sem casca nem perda da limpeza. As rações ficam no último bloco, para adiantar. A Veterinária e as dietas sem bloco não entram, a não ser nas rações."),
      grupo(fs, f => f.bancada).sort((a, b) => alfabeto(a[0], b[0])).map(([b, l]) => { const x = Blocos.doDia(l, dia, fs), t = grupo(Blocos.trechos(x.lista, dia).filter(y => y.bloco), y => y.t); return t.length ? [el("h4", { cls: "pH" }, b), t.map(([n, v]) => { const l = v.flatMap(y => y.l); return abre(n, plural(l.length, "dieta", "dietas"), Blocos.tabela(l, dia)); }), x.gel.length ? abre(`Geladeira para ${DIAS[(dia + 1) % 7]}`, plural(x.gel.length, "caixa", "caixas"), x.gel.map(f => [el("h5", { cls: "pCx" }, f.nome), Blocos.tabelaGeladeira(f)])) : null, x.racoes.length ? abre(`Rações para ${DIAS[(dia + 1) % 7]}`, plural(x.racoes.length, "ração", "rações"), x.racoes.map(f => [el("p", {}, el("span", {}, f.nome), el("b", {}, Blocos.inteiro(f.total)))])) : null] : null; })];
  }

  function telaBancadas() {
    const l = porBancada(dados.l, dia), horas = [...new Set(l.flatMap(x => Object.keys(x.hora)))].sort((a, b) => a.localeCompare(b)), maior = Math.max(1, ...l.flatMap(x => [...Object.values(x.hora), x.adianta]));
    const cel = (x, n) => el("div", { cls: "pCel" + (n && n === Math.max(...Object.values(x.hora)) ? " pico" : "") }, n ? [el("i", { style: `width:${n / maior * 100}%` }), el("span", {}, nf(n))] : null);
    return [semana(), el("div", { cls: "pAcao" }, el("p", { cls: "muted" }, "Fichas e etiquetas das vasilhas, para uma bancada ou para todas."), el("button", { cls: "btn pri", onclick: Impressao.abre }, "Imprimir fichas"), el("button", { cls: "btn pri", onclick: Etiquetas.abre }, "Imprimir etiquetas")),
      el("div", { cls: "pNum" }, numero(nf(soma(l, x => x.vas)), "vasilhas preparadas"), numero(kg(soma(l, x => x.g)), "de alimento na cozinha"), numero(nf(dados.usadas.length), "dietas em uso"), numero(nf(soma(dados.usadas, x => x.f.animais)), "animais")),
      el("h3", {}, "O trabalho de cada bancada"),
      el("div", { cls: "pTab", style: `--n:${l.length}` }, el("div"), l.map(x => el("b", {}, x.b)),
        [["Vasilhas", x => nf(x.vas)], ["Alimento", x => kg(x.g)], ["Ração, dentro do total", x => kg(x.racao), 1], ["Pesagens previstas", x => nf(x.itens)], ["Dietas", x => nf(x.dietas)]].flatMap(([t, f, sub]) => [el("div", { cls: "pRot" }, t), l.map(x => el("div", { cls: sub ? "pRot" : "pVal" }, f(x)))]),
        el("div", { cls: "pSec" }, "Vasilhas por horário de preparo"), horas.flatMap(h => [el("div", { cls: "pRot" }, h), l.map(x => cel(x, x.hora[h]))]),
        el("div", { cls: "pRot" }, "Adiantar para " + DIAS[(dia + 1) % 7]), l.map(x => el("div", { cls: "pCel am" }, x.adianta ? [el("i", { style: `width:${x.adianta / maior * 100}%` }), el("span", {}, nf(x.adianta))] : null))),
      el("p", { cls: "muted" }, "Alimento: só o que a bancada pesa, com a ração adiantada para o dia seguinte. Capim, feno e outros itens do tratador ficam em Volumosos. Pesagens previstas: uma para cada item da dieta em cada vasilha, contando os servidos por unidade. Frutas, legumes e folhas variados contam como um item cada."),
      blocosDoDia()];
  }

  // Os recintos e as horas de preparo de uma dieta no turno, sem repetir.
  const detalhe = w => { const u = f => [...new Set(w.map(f).filter(Boolean))].join(", "), x = w[0], r = u(y => y.r); return [r && (/^recinto/i.test(x.r) || x.f.recintos?.some(y => y.onde != null) ? r : (r.includes(", ") ? "recintos " : "recinto ") + r), u(y => y.o.prep), w.every(y => prontaNaVespera(y, dia)) && "pronta da véspera"].filter(Boolean).join(" · "); };
  // As marcas são do dia de hoje: nos outros dias da semana a tela só mostra o que vai a cada ponto. A chave é a mesma da lista do motorista (entregas.js): uma marca por dieta, ponto e turno.
  function telaEntregas() {
    const l = porSetor(dados.l, dia), hj = dia === hoje(), sim = hj ? Entregas.marcas() : {}, data = iso(mais(new Date(), (dia - hoje() + 7) % 7)), lev = levarDias(dados.trat).dias[data] || [], bus = Ajustes.busca();
    const pts = [...new Map([...l, ...lev].map(x => [limpa(x.s), x.s])).values()].sort(alfabeto).map(s => {
      const x = l.find(y => limpa(y.s) === limpa(s)), v = lev.find(y => limpa(y.s) === limpa(s)), partes = (x?.turnos || []).map(t => ({ t: t.t, n: soma(t.l, y => y.n), l: grupo(t.l, y => y.id).map(([id, w]) => ({ c: Entregas.chave(Entregas.turno(w[0].o), s, id), nome: w[0].f.nome, de: detalhe(w), n: nf(soma(w, y => y.n)) })) }));
      if (v) partes.push({ t: "Total do dia", l: v.l.map(i => ({ c: Entregas.chave(Entregas.LEVAR, s, i.n), nome: i.n, de: "", n: i.q })) });
      return { s, n: x?.n || 0, partes, cs: partes.flatMap(p => p.l.map(i => i.c)), busca: Entregas.buscam(s, bus) };
    });
    const conf = pts.filter(p => !p.busca), feitas = p => p.cs.filter(c => sim[c]).length, total = soma(conf, p => p.cs.length), fez = soma(conf, feitas), marca = (cs, v) => { if (!Entregas.marca(cs, v, true)) toast("Não consegui guardar neste navegador."); tela(); };
    const linha = (i, p) => { const f = sim[i.c], c = [el("span", {}, i.nome, el("small", {}, " " + i.de)), el("b", {}, i.n), hj && !p.busca ? el("em", { cls: f ? "" : "falta" }, f ? f.h + (f.p ? " pelo Painel" : "") : "Falta entregar") : null];
      return hj && !p.busca ? el("label", { cls: "chk pItem" + (f ? " ok" : "") }, el("input", { type: "checkbox", checked: !!f, onchange: v => marca([i.c], v.target.checked) }), c) : el("div", { cls: "chk pItem" }, c); };
    return [semana(), el("div", { cls: "pAcao" }, el("p", { cls: "muted" }, "Manhã e tarde pela hora de preparo. Toque no ponto de distribuição para ver o que vai."), el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaEntregas(l)]) }, "Imprimir")),
      hj && total ? el("p", { cls: "pConf", role: "status" }, el("b", {}, fez < total ? `Hoje: ${fez} de ${total} entregues` : "Hoje: tudo entregue"), " Marcado pelo motorista, no Preparo. ", Entregas.recado()) : null,
      pts.map(p => { const ab = aberto === p.s, n = feitas(p), ok = hj && !p.busca && n === p.cs.length;
        return el("div", { cls: "pSet" + (ok ? " ok" : "") }, el("div", { cls: "pLin" }, el("button", { cls: "pNome", "aria-expanded": String(ab), onclick: () => { aberto = ab ? null : p.s; tela(); } }, el("b", {}, p.s), el("small", {}, p.partes.map(t => t.n ? `${t.t}: ${t.n}` : "Volumosos, rações e frutas").join(" · "))),
          el("span", {}, p.n ? vas(p.n) : ""), p.busca ? el("small", { cls: "muted" }, "Busca na cozinha") : !hj ? null : ok ? el("b", { cls: "pOk" }, "✓ Entregue") : el("b", {}, `${n} de ${p.cs.length}`)),
          ab && hj && !p.busca && !ok ? el("p", { cls: "pTudo" }, el("button", { cls: "btn", onclick: () => marca(p.cs.filter(c => !sim[c]), true) }, n ? "Marcar o que falta" : "Marcar tudo como entregue")) : null,
          ab ? p.partes.map(t => [el("h4", {}, t.n ? `${t.t}: ${vas(t.n)}` : t.t), t.l.map(i => linha(i, p))]) : null); })];
  }
  // O que o motorista leva por dia a cada ponto, fora das vasilhas: { dias: { "2026-12-29": [{ s, l: [{ n, q }] }] } }, de hoje até o fim da próxima entrega de volumosos.
  // Volumosos: os mesmos números da parte Volumosos. O resto do que é "Direto pelo tratador" (ração, frutas) é o total daquele dia, em sacos ou em kg, para cima.
  function levarDias(trat) {
    const [vol, resto] = separa(trat), dias = {}, hj = iso(new Date());
    const doDia = (nome, g) => (s => s ? `${s.t} (${pesoT(s.g)})` : g < 1000 ? pesoT(Math.ceil(g)) : nf(teto(g / 100) / 10, 1) + " kg")(emSaco(nome, g));
    entregas().forEach(E => {
      const ds = E.dias.map(semanaDe), peso = pasta().entregas[E.id]?.peso, vs = setoresDe(vol, l => porDia(l, ds, peso)), rs = setoresDe(resto, porItem);
      E.dias.forEach((t, k) => {
        if (iso(t) < hj) return; const m = new Map(), poeN = (s, i) => { if (!m.has(s)) m.set(s, []); m.get(s).push(i); };
        vs.forEach(x => x.l.forEach(i => { if (i.qs[k]) poeN(x.s, { n: i.nome, q: conta({ ...i, q: i.qs[k], g: i.qs[k] * 1000 }) }); }));
        rs.forEach(x => x.l.forEach(([nome, v]) => { const g = soma(v.filter(i => i.dias.includes(ds[k])), i => i.g); if (g > 0) poeN(x.s, { n: deFeira(nome) ? naCompra(nome) : nome, q: doDia(nome, g) }); }));
        dias[iso(t)] = [...m].map(([s, l]) => ({ s, l })).sort((a, b) => alfabeto(a.s, b.s));
      });
    });
    return { dias };
  }
  // Para o Levar.json. A conta só é refeita quando muda o dia, uma dieta ou uma configuração. Sem o Banco não há como calcular.
  let levou = null, junto = null;
  function reunido() {
    if (!DB) return null; const k = JSON.stringify([iso(new Date()), salvas().map(d => [d.id, d.data, d.od?.tag, d.fora]), ...["painelPasta", "config", "medidas", "marcas", "internados"].map(x => guarda.ler(x, 0))]);
    if (junto?.k !== k) junto = { k, r: reune() }; return junto.r;
  }
  function levar() {
    const r = reunido(); if (!r) return null; if (levou?.r !== r) levou = { r, x: { busca: Ajustes.busca(), ...levarDias(r.trat) } }; return levou.x;
  }
  const naTela = () => $("#dlg").open && $("#dlg .pCorpo") && aba === "entregas";
  setInterval(() => { if (naTela() && document.visibilityState === "visible") Nuvem.entregas(); }, 3e5);

  const separa = (trat = dados.trat) => { const v = i => Manejo.volumoso(i.nome), so = f => trat.map(x => ({ ...x, itens: x.itens.filter(f) })).filter(x => x.itens.length); return [so(v), so(i => !v(i))]; };
  const setoresDe = (l, f) => grupo(l, x => x.s).sort((a, b) => alfabeto(a[0], b[0])).map(([s, v]) => ({ s, l: f(v) })).filter(x => x.l.length);
  // O total é a soma do que vai em cada setor, já arredondado.
  function totais(ss) { return grupo(ss.flatMap(x => x.l), x => x.nome).map(([nome, v]) => ({ ...v[0], nome, dia: soma(v, x => x.dia), qd: soma(v, x => x.qd), emKg: v.some(x => x.emKg), q: soma(v, x => x.q), qs: v[0].qs?.map((_, k) => soma(v, x => x.qs[k])), g: soma(v, x => x.un ? x.g : teto(x.g / 1000) * 1000) })).sort((a, b) => b.dia - a.dia); }
  const pesoF = g => nf(g / 1000, 2) + " kg", naDieta = x => `${kg(x.dia)} por dia${saco(x.nome) ? `, saco de ${pesoF(x.un)}` : x.un && !x.emKg ? `, ${nf(x.qd, 1)} na dieta` : ""}`, linhaLeva = x => el("p", {}, el("span", {}, x.nome, el("small", {}, naDieta(x))), el("b", {}, conta(x)));
  const dataDe = t => `${DIAS[semanaDe(t)]}, ${dm(t)}`, listaE = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l[0];
  // O pedido de capim da semana (pedido.js) usa as contas desta parte. O de hortifrúti (pedido-feira.js) usa daqui as datas e a volta.
  const PED = { DIAS, no, ehEntrega, semanaDe, iso, mais, dm, pasta, anota, porDia, setoresDe, totais, volumosos: () => separa()[0], tela: () => tela(), volta: () => { noPedido = false; tela(); } };
  // Os dias de entrega: uma linha para todos e, para o responsável técnico e o líder, o quadro que muda. novaAg: { qual, r: a regra que está sendo escolhida e ainda não foi salva, hoje: vale já }.
  const nosDias = l => l.length === 7 ? "todos os dias" : listaE(l.map((d, k) => k ? DIAS[d] : no(d))), maiuscula = t => t[0].toUpperCase() + t.slice(1);
  function linhaAgenda(qual) {
    const hj = iso(new Date()), vem = agenda(qual).l.find(x => x.desde > hj);
    return el("p", { cls: "muted" }, `Entrega ${nosDias(regraEm(hj, qual).dias)}. `, vem ? `A partir de ${dm(new Date(vem.desde + "T12:00"))}, ${nosDias(vem.dias)}. ` : "",
      ["rt", "lider"].includes(Acesso.atual()) && !novaAg ? el("button", { cls: "lnk", onclick: () => { const { desde, ...r } = agenda(qual).l.at(-1); novaAg = { qual, r: structuredClone(r), hoje: false }; tela(); } }, "Mudar os dias") : null);
  }
  function quadroAgenda() {
    const { qual, r, hoje: ja } = novaAg, deFeira = qual === "feira", hj = new Date(), seg = mais(hj, 7 - semanaDe(hj)), poeR = o => { Object.assign(r, o); tela(); }, mudou = semData(r) !== semData(agenda(qual).l.at(-1));
    // Quantos dias cada entrega dura, até a próxima, a partir do dia d da semana seguinte, só para ter datas.
    const dura = k => { const d = r.dias[k], n = (r.dias[(k + 1) % r.dias.length] - d + 6) % 7 + 1; return Array.from({ length: n }, (_, x) => mais(seg, d + (r.uso || 0) + x)); };
    const diz = k => { const l = dura(k), n = l.map(x => DIAS[semanaDe(x)]); return deFeira ? `: pedido ${no(semanaDe(mais(seg, r.dias[k] - r.antes)))}, para usar ${periodo(l)}` : n.length === 7 ? ": dura a semana toda" : n.length === 1 ? ": dura só esse dia" : `: dura ${n.length} dias, ${listaE(n)}`; };
    const opcoes = (t, ops, atual, vai) => [el("h4", {}, t), el("div", { cls: "chips", role: "group", "aria-label": t }, ops.map(([v, x]) => el("button", { "aria-pressed": String(v === atual), onclick: () => vai(v) }, x)))];
    const salva = () => { const antes = agenda(qual); poeAgenda(r, iso(ja ? hj : seg), qual); novaAg = null; entrega = 0; tela(); toast("Dias de entrega salvos.", () => { grava({ [qual]: { ...antes, em: new Date().toISOString() } }); refaz(); alerta(); if ($("#dlg").open) tela(); }); };
    return el("div", { cls: "pMix pAg" }, el("h4", {}, deFeira ? "Em que dias o hortifrúti chega?" : "Em que dias os volumosos chegam?"),
      el("div", { cls: "chips", role: "group", "aria-label": "Dias de entrega" }, DIAS.map((t, d) => el("button", { "aria-pressed": String(r.dias.includes(d)), onclick: () => poeR({ dias: r.dias.includes(d) ? r.dias.filter(x => x !== d) : [...r.dias, d].sort() }) }, maiuscula(t)))),
      deFeira ? [opcoes("Quando o pedido é feito?", [[0, "No dia da entrega"], [1, "1 dia antes"], [2, "2 dias antes"], [3, "3 dias antes"]], r.antes, v => poeR({ antes: v })), opcoes("Quando a cozinha começa a usar?", [[0, "No dia da entrega"], [1, "No dia seguinte"]], r.uso, v => poeR({ uso: v }))] : null,
      r.dias.length ? el("ul", {}, r.dias.map((d, k) => el("li", {}, el("b", {}, maiuscula(DIAS[d])), diz(k)))) : el("p", { cls: "pAlerta" }, "Escolha pelo menos um dia."),
      mudou ? [opcoes("A partir de quando?", [[false, `Segunda, ${dm(seg)}`], [true, `Hoje, ${dm(hj)}`]], ja, v => { novaAg.hoje = v; tela(); }),
        el("p", { cls: "muted" }, deFeira ? "Confira se o que já foi pedido dura até a primeira entrega nova." : "As entregas já registradas não mudam. Se o pedido da próxima semana já foi enviado, avise quem fornece.")] : null,
      el("div", { cls: "botoes" }, el("button", { cls: "btn pri", disabled: !r.dias.length || !mudou, onclick: salva }, "Salvar"), el("button", { cls: "btn", onclick: () => { novaAg = null; tela(); } }, "Cancelar")));
  }
  function telaVolumosos() {
    if (noPedido) return Pedido.tela(PED);
    const { dias, folga, outros } = ler(), [vol, resto] = separa(), es = entregas(), E = es[entrega], peso = E && pasta().entregas[E.id]?.peso, ds = E?.dias.map(semanaDe), f = E ? l => porDia(l, ds, peso) : l => levar(l, dias, folga), ss = setoresDe(vol, f), rs = setoresDe(resto, f);
    const feixes = [...new Set(vol.flatMap(x => x.itens.map(i => i.nome)))].filter(n => Medidas.pesoPadrao(n) && Medidas.ehFeixe(n)).sort(alfabeto), padrao = [...new Set(feixes.filter(n => !peso?.[n]).map(n => pesoF(Medidas.pesoPadrao(n))))];
    const imprime = () => { Ficha.imprime([E ? folhaEntrega(E, ss, outros ? rs : [], feixes, peso) : folhaVolumosos(ss, outros ? rs : [], dias, folga)]); if (E && !entrega) anota(E.id, { ok: 1 }); };
    const poePeso = (n, v) => { const g = Math.round(lerNum(v) * 1000), p = { ...peso }; if (g && (g < 3000 || g > 25000)) toast("Confira o peso: um feixe costuma ter de 8 a 10 kg."); else { if (g) p[n] = g; else delete p[n]; anota(E.id, { peso: Object.keys(p).length ? p : null }); Precos.pesou(E.id, p); } tela(); };
    const quadro = (t, l) => el("section", { cls: "pVol", style: `--n:${ds.length}` }, el("h4", { cls: "pH" }, t), E.dias.map(d => el("small", {}, DIAS[semanaDe(d)].slice(0, 3))), el("small", {}, "Total"), l.flatMap(x => [el("span", {}, x.nome, el("small", {}, " " + naDieta(x))), x.qs.map(q => el("i", {}, q ? nf(q) : "")), el("b", {}, conta(x))]));
    return [el("div", { cls: "pAcao" }, linhaAgenda("agenda"), el("button", { cls: "btn", onclick: () => { noPedido = true; Pedido.abre(); tela(); } }, "Pedido de capim")), novaAg ? quadroAgenda() : null,
      escolhe("Entrega", [...es.map(x => dataDe(x.t)[0].toUpperCase() + dataDe(x.t).slice(1)), "Outro período"], entrega, k => { entrega = k; tela(); }),
      el("div", { cls: "pAcao" }, E ? el("p", {}, "Esta entrega vai aos pontos de distribuição em ", el("b", {}, listaE(E.dias.map(d => DIAS[semanaDe(d)]))), ".") : el("div", { cls: "pCampos" }, campo(["Levar para", "dias"], dias, 31, v => { poe({ dias: Math.max(1, v) }); tela(); }), campo(["Folga de", "%"], folga, 100, v => { poe({ folga: v }); tela(); })), el("button", { cls: "btn" + (E ? " pri" : ""), onclick: imprime }, E ? "Imprimir ficha de entrega" : "Imprimir")),
      E && !entrega && feixes.length ? el("div", { cls: "pMix pPesos" }, el("h4", {}, "Peso médio do feixe nesta entrega"), el("div", {}, feixes.map(n => el("label", {}, n, el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${n}: peso médio do feixe, em kg`, placeholder: nf(Medidas.pesoPadrao(n) / 1000, 1), value: peso?.[n] ? nf(peso[n] / 1000, 2) : "", onchange: e => poePeso(n, e.target.value) }), "kg"))), peso ? el("p", { cls: "pFeitas", role: "status" }, `✓ Entrega de ${dataDe(E.t)}, registrada. Para corrigir, mude o peso acima.`) : null, el("p", { cls: "muted" }, feixes.every(n => peso?.[n]) ? null : `Em branco, a conta usa o último peso registrado: ${padrao.join(" ou ")}. `, !peso && E.id === iso(new Date()) ? [el("button", { cls: "lnk", onclick: () => { const id = E.id; anota(id, { nao: 1 }); tela(); toast("A entrega anterior vale até a próxima.", () => { anota(id, { nao: 0 }); if ($("#dlg").open) tela(); }); } }, "Não teve entrega hoje")] : null)) : null,
      dados.semConta.length ? el("div", { cls: "aviso" }, `Não consegui calcular: ${dados.semConta.join(", ")}.`) : null,
      !ss.length ? el("p", { cls: "muted" }, "Nenhuma dieta em uso tem volumoso.") : E ? [quadro("Total para separar", totais(ss)), ss.map(x => quadro(x.s, x.l))] : [el("h3", {}, "Total para separar"), el("div", { cls: "pCols" }, totais(ss).map(linhaLeva)), el("h3", {}, "Por ponto de distribuição"), el("div", { cls: "pCart" }, ss.map(x => el("section", {}, el("h4", {}, x.s), x.l.map(linhaLeva))))],
      ss.length ? el("p", { cls: "muted" }, "Nunca vão menos feixes do que a dieta pede. Se o feixe vier pesado, a sobra fica no ponto de distribuição.") : null,
      rs.length ? [el("h3", {}, "Outros itens marcados “Direto pelo tratador”"), el("p", { cls: "muted" }, "Não são volumosos, mas também estão fora da ficha da cozinha."),
        el("div", { cls: "pCart" }, rs.map(x => el("section", {}, el("h4", {}, x.s), x.l.map(y => el("p", {}, el("span", {}, y.nome, el("small", {}, `${naDieta(y)} · ${y.dietas.join(", ")}`)), el("b", {}, conta(y), y.qs?.length > 1 && y.un ? el("small", {}, `${listaE(y.qs.map(q => nf(q)))} por dia`) : null)))))),
        el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: !!outros, onchange: e => { poe({ outros: e.target.checked }); tela(); } }), "Incluir estes itens na folha impressa")] : null];
  }

  /* O que cada tratador oferece, por animal. A mudança fica em destaque por uma semana, porque ela não passa pela ficha da cozinha e ninguém avisa o tratador (Lucas). */
  const RECENTE = 7, onde = x => !x.r ? "" : /^recinto/i.test(x.r) || x.f.recintos?.some(y => y.onde != null) ? x.r : "Recinto " + x.r;
  function mudancasT(usadas = dados.usadas) {
    const desde = new Date(Date.now() - RECENTE * 864e5).toISOString(), l = [];
    for (const { d, f } of usadas) {
      const m = new Map(); (d?.historico || []).filter(h => h.trat && h.em > desde).forEach(h => h.trat.filter(t => t.a !== t.b).forEach(t => { const k = [t.r || "", t.nome].join("|"), x = m.get(k); m.set(k, { ...t, a: x ? x.a : t.a, em: h.em }); }));
      m.forEach(t => { if (t.a !== t.b) l.push({ ...t, id: d.id, dieta: f.nome, f, s: setorDe(f, f.recintos?.find(x => limpa(x.r || "") === limpa(t.r || "")) || {}) }); });
    }
    return l.sort((a, b) => b.em.localeCompare(a.em) || alfabeto(a.dieta, b.dieta));
  }
  const deParaT = t => t.a && t.b ? [`${t.a} para `, el("b", {}, t.b)] : t.b ? [t.novo ? "entrou nesta dieta, " : "entrou, ", el("b", {}, t.b)] : [el("b", {}, "não oferecer mais"), ` (era ${t.a})`];
  const notaT = t => `${t.a ? "Mudou" : t.novo ? "Entrou nesta dieta" : "Entrou"} em ${dm(new Date(t.em))}${t.a ? `. Antes: ${t.a}` : ""}`;
  const celT = (i, f) => i.ps.map(p => el("div", {}, f(p.g), p.ds.length < 7 ? el("small", {}, " " + Manejo.rotDias(p.ds)) : null));
  function telaTratador() {
    const ss = grupo(oferta(dados.trat), x => x.s).sort((a, b) => alfabeto(a[0], b[0])).map(([s, l]) => ({ s, l: l.sort((a, b) => alfabeto(a.f.nome, b.f.nome) || alfabeto(a.r, b.r)) })), ms = mudancasT();
    const dela = (x, i) => ms.find(t => t.id === x.id && t.nome === i.nome && limpa(t.r || "") === limpa(x.f.recintos ? x.r : ""));
    return [el("div", { cls: "pAcao" }, el("p", { cls: "muted" }, "O que o tratador oferece direto no recinto, fora da ficha da cozinha. Toque no ponto de distribuição para ver cada recinto. O feno vai em fardos e placas, arredondado para cima."), ss.length ? el("button", { cls: "btn", onclick: () => Ficha.imprime(ss.map(folhaTratador)) }, "Imprimir todos") : null),
      ms.length ? el("div", { cls: "pAt pAvisa" }, el("b", {}, "Mudou nos últimos 7 dias: avise o tratador"), ms.map(t => el("p", {}, el("b", {}, t.s), ` · ${t.dieta}${t.r ? ", " + t.r : ""}: ${t.nome}, `, deParaT(t), el("small", {}, ` (${dm(new Date(t.em))})`)))) : null,
      dados.semConta.length ? el("div", { cls: "aviso" }, `Não consegui calcular: ${dados.semConta.join(", ")}.`) : null,
      ss.map(x => { const ab = aberto === x.s, n = ms.filter(t => t.s === x.s).length;
        return el("div", { cls: "pSet" }, el("div", { cls: "pLin pLinT" }, el("button", { cls: "pNome", "aria-expanded": String(ab), onclick: () => { aberto = ab ? null : x.s; tela(); } }, el("b", {}, x.s), el("small", {}, plural(new Set(x.l.map(y => y.id)).size, "dieta", "dietas"), n ? el("em", {}, ` · ${plural(n, "mudança", "mudanças")}`) : null)), ab ? el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaTratador(x)]) }, "Imprimir este ponto") : null),
          ab ? el("div", { cls: "pTrat" }, ["Item", "Oferecer, por dia", "Na dieta, por animal"].map(t => el("small", {}, t)), x.l.flatMap(y => [el("h4", {}, y.f.nome, el("small", {}, " " + [onde(y), plural(y.a, "animal", "animais")].filter(Boolean).join(" · "))), ...y.itens.flatMap(i => { const t = dela(y, i); return [el("span", {}, i.nome, t ? el("em", {}, notaT(t)) : null), el("div", {}, celT(i, g => el("b", {}, quantoT(i, g)))), el("div", {}, celT(i, g => pesoT(g / y.a)))]; })])) : null); }),
      ss.length ? null : el("p", { cls: "muted" }, "Nenhuma dieta em uso tem item direto pelo tratador.")];
  }

  const CATF = [["Frutas", "Frutas"], ["Legumes", "Legumes"], ["Verduras", "Folhas e verduras"]];
  // Os alimentos que podem entrar como extra no pedido (pedido-feira.js), com o nome da compra e a categoria.
  const catFeira = () => new Map(Object.keys(ALIM).filter(deFeira).map(n => [naCompra(n), /^milho/i.test(n) ? "Legumes" : cat(n)]).filter(([n]) => !Object.values(VAR).includes(n)));
  const nomesFeira = () => [...catFeira().keys()].sort(alfabeto);
  function telaFeira() {
    const ps = pedidosFeira(), p = ps.find(x => x.id === pedido) || ps.reduce((a, b) => b.id < a.id ? b : a), todas = feira(dados, p.d), l = divideTodas(todas), { perda, caixa } = pasta(), q = x => pede(x.g, perda[x.n], tem[x.n]), cx = x => caixas(x.g, perda[x.n], tem[x.n], caixa[x.n]), pedir = CATF.map(([c, t]) => ({ t, l: l.filter(x => x.c === c) })).filter(x => x.l.length);
    const texto = () => `Hortifrúti, pedido de ${p.t.toLowerCase()}\n` + pedir.map(c => `\n${c.t}\n` + c.l.filter(q).map(x => `${x.n}: ${nf(q(x), 1)} kg${cx(x) ? ` ou ${plural(cx(x), "caixa", "caixas")} de ${nf(caixa[x.n], 1)} kg` : ""}`).join("\n")).join("\n");
    const copia = async e => { try { await navigator.clipboard.writeText(texto()); e.target.textContent = "Copiado"; } catch { e.target.textContent = "Não consegui copiar"; } };
    const cp = (x, k, v, vai, vazio = "0") => el("input", { cls: "sel", inputmode: "decimal", "aria-label": `${x.n}: ${k}`, value: v ? nf(v, 1) : "", placeholder: vazio, onchange: e => { vai(Math.max(0, lerNum(e.target.value))); setTimeout(refaz); } });
    // O campo seguinte continua escolhido depois de a conta ser refeita.
    const escolha = escolhe("Pedido", ps.map(x => "Pedido de " + x.t.toLowerCase()), ps.indexOf(p), k => { pedido = ps[k].id; tem = {}; tela(); });
    if (noPedido) return PedidoFeira.tela({ ...PED, CATF, caixas, caixaDe: n => caixa[n] || 0, poeCaixa: (n, v) => poeItem("caixa", n, v), nomes: nomesFeira, catDe: n => catFeira().get(n) || "" }, p, l.map(x => ({ ...x, falta: falta(x.g, perda[x.n], tem[x.n]), q: q(x), cx: caixa[x.n] || 0 })), escolha);
    const refaz = () => { const a = document.activeElement?.closest?.(".pFeira") && document.activeElement.getAttribute("aria-label"); if (aba !== "feira" || !$("#dlg").open) return; tela(); if (a) { const c = $(`#dlg .pFeira [aria-label="${CSS.escape(a)}"]`); c?.focus({ preventScroll: true }); c?.select(); } };
    return [linhaAgenda("feira"), novaAg ? quadroAgenda() : null, escolha, el("div", { cls: "pAcao" }, el("p", {}, `O pedido de ${p.t.toLowerCase()} ${p.s}. `, el("b", {}, `Total: ${nf(soma(l, q))} kg.`)), el("button", { cls: "btn pri", onclick: () => { noPedido = true; tela(); } }, "Pedido de hortifrúti"), el("button", { cls: "btn", onclick: copia }, "Copiar lista"), el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaFeira(p, pedir, q, cx, caixa)]) }, "Imprimir")),
      CATF.map(([c]) => telaMistura(c, todas.find(x => x.n === VAR[c]))), telaProporcao(), el("div", { cls: "pFeira" }, ["Item", "Vai usar", "Perda %", "Já tenho kg", "Caixa kg", "Pedir em kg", "Pedir em caixas"].map(t => el("small", {}, t)), pedir.flatMap(c => [el("h4", {}, c.t), ...c.l.flatMap(x => [el("span", {}, x.n, x.mix ? el("small", {}, ` ${kg(x.mix)} de ${x.de}`) : null), el("span", { cls: "g1" }, kg(x.g)), cp(x, "perda, em %", perda[x.n], v => poeItem("perda", x.n, Math.min(90, v))), cp(x, "já tenho, em kg", tem[x.n], v => { tem[x.n] = v; }), cp(x, "peso da caixa, em kg", caixa[x.n], v => poeItem("caixa", x.n, v), "–"), el("b", {}, nf(q(x), 1) + " kg"), el("b", {}, cx(x) ? plural(cx(x), "caixa", "caixas") : "–", cx(x) ? el("small", {}, nf(cx(x) * caixa[x.n], 1) + " kg") : null)])])),
      el("p", { cls: "muted" }, "Perda é casca, talo e miolo. A perda e o peso da caixa ficam guardados no sistema para os próximos pedidos e podem ser corrigidos a qualquer momento. A proporção dos variados vale também para as dietas.")];
  }
  const OUTRO = { Frutas: ["+ Outra fruta", "Incluir outra fruta"], Legumes: ["+ Outro legume", "Incluir outro legume"], Verduras: ["+ Outra folha", "Incluir outra folha"] };
  function telaMistura(c, v) {
    if (!v) return null; const mix = (teste || Proporcao.atual())[c], t = soma(Object.values(mix)), muda = m => { if (!Acesso.aprova()) { toast("Só o responsável técnico muda a proporção, porque ela muda as dietas."); return tela(); } const n = { ...(teste || Proporcao.atual()), [c]: m }; teste = Proporcao.igual(n, Proporcao.atual()) && soma(Object.values(m)) === 100 ? null : n; passo = null; tela(); }, sem = n => Object.fromEntries(Object.entries(mix).filter(x => x[0] !== n));
    const outras = [...new Set(Object.keys(ALIM).filter(n => cat(n) === c && deFeira(n)).map(naCompra))].filter(n => n !== VAR[c] && !(n in mix)).sort(alfabeto), k = Object.keys(mix).length;
    return el("div", { cls: "pMix" }, el("h4", {}, `${VAR[c]}: ${kg(v.g)}, ${c === "Legumes" ? "divididos" : "divididas"} em`),
      el("div", {}, Object.entries(mix).map(([n, p]) => el("span", {}, el("label", {}, n, el("input", { cls: "sel", inputmode: "numeric", value: p, "aria-label": `${n}: parte de ${VAR[c].toLowerCase()}, em %`, onchange: e => muda({ ...mix, [n]: Math.min(100, Math.max(0, Math.round(lerNum(e.target.value) || 0))) }) }), "%"), k > 1 ? el("button", { cls: "x", "aria-label": `Tirar ${n}`, title: `Tirar ${n}`, onclick: () => muda(cem(sem(n))) }, "×") : null)),
        el("select", { cls: "sel", "aria-label": OUTRO[c][1], onchange: e => { if (e.target.value) muda(cem({ ...mix, [e.target.value]: k ? (t || 100) / k : 100 })); } }, el("option", { value: "" }, OUTRO[c][0]), outras.map(n => el("option", { value: n }, n)))),
      k && t !== 100 ? el("p", { cls: "pAlerta" }, `As partes somam ${t}%. `, el("button", { cls: "btn", onclick: () => muda(cem(mix)) }, "Ajustar para 100%")) : null);
  }
  // Uma confirmação só, com o que muda, vale para o pedido e para todas as dietas.
  function telaProporcao() {
    const diz = (...f) => el("div", { cls: "pMuda", role: "status" }, ...f); if (!teste) return passo?.t ? diz(el("p", {}, passo.t)) : null;
    const some = () => { teste = passo = null; tela(); }, certa = Proporcao.TIPOS.every(c => soma(Object.values(teste[c])) === 100), a = passo?.a, volta = t => { passo = { t }; tela(); };
    const confere = async () => {
      passo = { conferindo: 1 }; tela(); const qual = teste, ok = await Nuvem.emDia(); if (teste !== qual || !passo?.conferindo) return;
      if (!ok) return volta("Não consegui trocar as dietas com o OneDrive. Confira a internet e tente de novo."); passo = { a: Proporcao.analisa(teste) }; if (aba === "feira" && $("#dlg").open) tela();
    };
    if (passo?.conferindo) return diz(el("p", {}, "Conferindo as dietas…"));
    if (!a) return diz(el("p", {}, passo?.t ? [el("b", {}, passo.t), " "] : null, el("b", {}, "Proporção nova, ainda não aplicada."), certa ? " O pedido e as dietas mudam juntos quando você confirmar." : " As partes de cada grupo precisam somar 100%."),
      el("div", { cls: "resp" }, el("button", { cls: "btn", onclick: some }, "Desfazer"), el("button", { cls: "btn pri", disabled: !certa, onclick: confere }, "Conferir e aplicar")));
    const n = a.muda.length, pend = a.muda.filter(x => x.pend), ds = k => plural(k, "dieta", "dietas"), ver = (t, l) => l.length ? el("details", {}, el("summary", {}, t), l.map(x => el("p", {}, el("b", {}, x.nome), x.l ? ": " + x.l.join(", ") : ""))) : null;
    const aplica = () => {
      const r = Proporcao.aplica(a); if (r === null) return confere(); if (!r) return volta("Não coube na memória deste navegador. Nada mudou.");
      teste = null; dados = reune(); volta(`Proporção aplicada no pedido${n ? ` e em ${ds(n)} da bancada` : ""}.${a.presas.length ? ` Falta você liberar: ${a.presas.map(x => x.nome).join(", ")}.` : ""}`);
    };
    return el("div", { cls: "pMuda", role: "alert" }, el("p", {}, el("b", {}, n ? `Aplicar no pedido e em ${ds(n)}?` : "Aplicar no pedido?")),
      el("p", {}, n ? `${n > 1 ? "As fichas da bancada são recalculadas e já ficam liberadas" : "A ficha da bancada é recalculada e já fica liberada"}. Os alimentos e as porcentagens de cada dieta não mudam.` : "Nenhuma ficha da bancada muda de quantidade."),
      ver(`${ds(pend.length)} ${pend.length > 1 ? "têm" : "tem"} outra mudança salva: só a proporção vai para a bancada`, pend),
      ver(`${ds(a.nunca.length)} ainda não ${a.nunca.length > 1 ? "liberadas" : "liberada"}: muda só o cálculo`, a.nunca),
      ver(`Em ${ds(a.baixos.length)}, algum nutriente passa a ficar abaixo da recomendação`, a.baixos),
      ver(`${ds(a.presas.length)} não ${a.presas.length > 1 ? "mudam" : "muda"} aqui: o Banco ou as medidas também mudaram, e é preciso liberar`, a.presas),
      n ? el("p", { cls: "muted" }, "Ficha que a cozinha já marcou como pronta hoje não precisa ser refeita: a mudança vale para ela a partir de amanhã. O que já foi adiantado para amanhã é aproveitado.") : null,
      el("div", { cls: "resp" }, el("button", { cls: "btn", onclick: () => { passo = null; tela(); } }, "Cancelar"), el("button", { cls: "btn pri", onclick: aplica }, n ? "Aplicar e liberar" : "Aplicar")));
  }

  function telaCarnes() { return Carnes.tela({ ...PED, soma, cat, fazEm, folha, tabela, sub, quadrinho, gramas: gr }, [...dados.l, ...dados.trat], escolhe); }

  // Hortifrúti: o que as dietas usam na semana, com os variados divididos, como na compra. Capins: os do pedido (pedido.js), também das dietas que ainda não foram liberadas, e em "Outro item" os demais que vêm em feixe.
  function telaPrecos() {
    const capins = [...new Set(olhaSalvas().filter(d => !d.fora).flatMap(d => d.itens.map(i => i.alimento)))].filter(Pedido.daFazenda), e = pasta().entregas;
    const ultima = q => { let t = mais(new Date(), 0); for (let k = 0; k < 30 && !(q === "feira" ? ehEntrega(t, "feira") : ehEntrega(t) && !e[iso(t)]?.nao); k++) t = mais(t, -1); return iso(t); };
    return Precos.tela({ dia: dataDe, dm, escolhe, tela, ultimaEntrega: ultima, poeCaixa: (n, v) => poeItem("caixa", n, v),
      itens: q => q === "feira" ? divideTodas(feira(dados, DIAS.map((_, d) => d))).map(x => ({ n: x.n, c: x.c })) : capins.map(n => ({ n, c: "" })),
      grupos: q => q === "feira" ? [...CATF, ["", "Outros"]] : [["", ""]], grupoDe: (q, n) => q === "feira" ? catFeira().get(n) || "" : "",
      // A nota sai no dia da entrega ou um pouco antes: vale o primeiro dia de entrega a partir dela, até 3 dias depois, se já passou.
      chegou: d => { const h = mais(new Date(), 0); for (let k = 0, t = new Date(d + "T00:00"); k < 4 && t <= h; k++, t = mais(t, 1)) if (ehEntrega(t, "feira")) return iso(t); return d; },
      outros: q => q === "feira" ? [...nomesFeira(), ...new Set(Object.keys(ALIM).filter(n => /^Ovo de .*inteiro$/.test(n)).map(nomeServido))].sort(alfabeto) : Object.keys(ALIM).filter(n => Medidas.ehFeixe(n)).sort(alfabeto),
      peso: (q, n, id) => q === "feira" ? (pasta().caixa[n] || 0) * 1000 : e[id]?.peso?.[n] || Medidas.pesoPadrao(n) });
  }

  function telaAlimento() {
    const achados = el("div"), todos = grupo([...dados.l, ...dados.trat].flatMap(x => x.itens.map(i => ({ ...i, x }))), i => i.nome).map(([nome, v]) => ({ nome, dia: soma(v, i => i.g * i.dias.length) / 7, dietas: grupo(v, i => i.x.f.nome).map(([n, w]) => ({ n, g: soma(w, i => i.g * i.dias.length) / 7, b: w[0].x.f.bancada, s: [...new Set(w.map(i => i.x.s))].join(", ") })).sort((a, b) => b.g - a.g) })).sort((a, b) => b.dia - a.dia);
    const mostra = () => { const q = limpa(busca.trim()), l = todos.filter(x => limpa(x.nome).includes(q)); achados.replaceChildren(...(l.length ? l.slice(0, q ? 8 : 12) : []).map(x => el("details", { cls: "pAlim" }, el("summary", {}, el("b", {}, x.nome), el("span", {}, `${kg(x.dia)} por dia · ${plural(x.dietas.length, "dieta", "dietas")}`)), x.dietas.map(y => el("p", {}, el("span", {}, y.n, el("small", {}, ` ${[y.b && "Bancada " + y.b, y.s].filter(Boolean).join(" · ")}`)), el("b", {}, y.g < 1000 ? nf(y.g) + " g" : kg(y.g)))))), l.length ? "" : el("p", { cls: "muted" }, "Nenhuma dieta em uso usa esse alimento.")); };
    mostra(); return [el("input", { type: "search", "data-f": "pBusca", placeholder: "Nome do alimento que faltou ou mudou", "aria-label": "Procurar alimento", autocomplete: "off", value: busca, oninput: e => { busca = e.target.value; mostra(); } }), achados];
  }

  /* Conferir. A mudança salva e ainda não liberada abre ali mesmo, com o que muda na bancada e o botão de liberar: uma dieta por vez, para nenhuma passar sem ser vista (Lucas). */
  let conf = {}; // m: o que já foi conferido, por versão da dieta; ab: a lista aberta; id: a dieta aberta; desde: quando ela apareceu; feitas: quantas foram liberadas desde que o painel abriu
  function casosDe() {
    const m = conf.m ||= new Map(), pr = JSON.stringify(Proporcao.atual()), mudou = d => { const k = [d.id, d.data, d.ficha.liberada, pr].join("|"); if (!m.has(k)) m.set(k, Liberacao.mudou(d)); return m.get(k); }, ds = salvas().filter(d => !d.fora && d.ficha);
    return [["Ponto de distribuição em branco ou fora da lista", d => Recintos.semSetor(d) || Recintos.foraDaLista(d)], ["Sem hora de preparo", d => d.ficha.refeicoes.some(o => !o.prep)], ["Sem recinto", d => Recintos.falta(d)], [MUDOU, mudou]].map(([t, f]) => ({ t, l: ds.filter(f).sort((a, b) => alfabeto(a.nome, b.nome)) }));
  }
  const MUDOU = "Mudança salva e ainda não liberada", gr = g => !g ? "–" : g < 1000 ? nf(g, g < 100 ? 2 : 0) + " g" : nf(g / 1000, 2) + " kg";
  function abrir(d) { if (!Acesso.formula()) return toast("O seu perfil não abre as dietas."); if (sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?")) return; $("#dlg").close(); abre(salvas().find(x => x.id === d.id)); scrollTo(0, 0); }
  function telaConferir() {
    const onde = d => el("small", {}, [d.ficha.bancada && "Bancada " + d.ficha.bancada, d.setor].filter(Boolean).join(" · "));
    const pd = Liberacao.pedidos().sort((a, b) => a.pedido.em < b.pedido.em ? -1 : 1), vePedido = d => { if (casosDe().find(x => x.t === MUDOU).l.some(x => x.id === d.id)) { conf.ab = MUDOU; mostraMuda(d.id); } else abrir(d); };
    const espera = pd.length ? el("div", { cls: "pPedidos" }, el("h4", {}, "Esperando aprovação"), pd.map(d => el("button", { cls: "op", onclick: () => vePedido(d) }, d.nome, el("small", {}, Liberacao.pediu(d))))) : null;
    const al = Alimentos.esperando(), esperaAl = al.length ? el("div", { cls: "pPedidos" }, el("h4", {}, "Alimentos novos esperando aprovação"), al.map(a => el("button", { cls: "op", onclick: () => Acesso.aprova() ? Alimentos.doPainel(a.id, tela) : Acesso.formula() ? Alimentos.tela() : toast("Só o responsável técnico aprova.") }, a.pede.nome, el("small", {}, Alimentos.quem(a.pede))))) : null;
    return [espera, esperaAl].concat(casosDe().map(({ t, l }) => el("details", { cls: "pAlim", open: conf.ab === t, ontoggle: e => { if (e.target.open) conf.ab = t; else if (conf.ab === t) conf.ab = null; } }, el("summary", {}, el("b", {}, t), el("span", { cls: l.length ? "pFalta" : "pCerto" }, l.length ? plural(l.length, "dieta", "dietas") : "✓ Tudo certo")),
      t === MUDOU && conf.feitas ? el("p", { cls: "pFeitas" }, `${plural(conf.feitas, "dieta liberada", "dietas liberadas")} agora.`) : null,
      l.map(d => t !== MUDOU ? el("button", { cls: "op", onclick: () => abrir(d) }, d.nome, onde(d)) : [el("button", { cls: "op pEspera", "data-id": d.id, "aria-expanded": String(conf.id === d.id), onclick: () => { conf.ab = t; mostraMuda(conf.id === d.id ? null : d.id); } }, d.nome, onde(d)), conf.id === d.id ? cartaMuda(d, l) : null]))));
  }
  function mostraMuda(id) { conf.id = id; conf.desde = Date.now(); tela(); if (id) $(`#dlg .pEspera[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "start" }); }
  function cartaMuda(d, l) {
    const r = Liberacao.resumo(d), pc = p => nf(Math.floor(p * 1000) / 10, 1) + "%", semRec = "Falta: recinto", pts = r.pontos.filter(t => t !== semRec), piores = r.baixos.filter(x => !(x.a <= x.p + .0005)), iguais = r.baixos.filter(x => !piores.includes(x)), so = !r.mudou.length && !r.trat.length && !r.gramas.length && r.obs[0] === r.obs[1];
    const vai = () => {
      if (Date.now() - conf.desde < 900) return; // o segundo toque de um toque duplo não libera a dieta seguinte sem ela ser vista
      const k = l.findIndex(x => x.id === d.id), prox = l[k + 1] || l[k - 1], erro = Liberacao.liberaGuardada(d); if (erro) { mostraMuda(d.id); return toast(erro); }
      conf.feitas = (conf.feitas || 0) + 1; dados = null; toast(`${d.nome}: liberada para a bancada ${salvas().find(x => x.id === d.id).ficha.bancada}.`); mostraMuda(prox?.id || null);
    };
    return el("div", { cls: "pCarta" },
      piores.length || pts.length ? el("div", { cls: "pAt" }, el("b", {}, "Atenção"), piores.map(x => el("div", {}, `${x.nome}: ${pc(x.p)} do recomendado${x.a == null ? "" : `, antes ${pc(x.a)}`}`)), pts.map(t => el("div", {}, t))) : null,
      r.pontos.length > pts.length ? el("p", { cls: "muted" }, "Sem recinto informado.") : null,
      iguais.length ? el("p", { cls: "muted" }, `Já abaixo do recomendado na bancada, sem piorar: ${iguais.map(x => `${x.nome} ${pc(x.p)}`).join(", ")}.`) : null,
      r.mudou.length ? [el("h4", {}, "O que mudou na dieta"), el("ul", {}, r.mudou.map(t => el("li", {}, t)))] : null,
      r.obs[0] !== r.obs[1] ? [el("h4", {}, "Observações"), el("div", { cls: "pObs" }, [["Na bancada", r.obs[0]], ["Como vai ficar", r.obs[1]]].map(([t, x]) => el("div", {}, el("small", {}, t), el("p", {}, x || "Nenhuma"))))] : null,
      r.gramas.length ? [el("h4", {}, "Quantidade na cozinha, em cada dia servido"), el("div", { cls: "pGr" }, ["Item", "Na bancada", "Como vai ficar"].map(t => el("small", {}, t)), r.gramas.map(x => [el("span", {}, x.nome), el("span", {}, gr(x.a)), el("b", {}, gr(x.b))]))] : null,
      r.trat.length ? [el("h4", {}, "Oferta do tratador"), el("div", { cls: "pGr pGrT" }, ["Item", "Hoje", "Como vai ficar"].map(t => el("small", {}, t)), r.trat.map(x => [el("span", {}, (x.r ? x.r + ": " : "") + x.nome), el("span", {}, x.a || "–", x.da ? el("small", {}, `${x.da} por animal na dieta`) : null), el("div", {}, el("b", {}, x.b || "–"), x.db ? el("small", {}, `${x.db} por animal na dieta`) : null)])), el("p", { cls: "muted" }, r.trat.some(x => x.a !== x.b) ? "Ao liberar, avise o tratador: a mudança fica em destaque na aba Tratador por 7 dias." : "Para o tratador nada muda: a quantidade em fardos e placas é a mesma.")] : null,
      so ? el("p", {}, "A cozinha vai pesar as mesmas quantidades. A ficha só foi recalculada com as medidas atuais.") : null,
      d.pedido ? el("p", {}, el("b", {}, Liberacao.pediu(d))) : null,
      r.impede ? el("p", { cls: "pAlerta" }, r.impede) : !Acesso.aprova() ? el("p", { cls: "muted" }, "Espera o responsável técnico liberar.") : Historico.campoMotivo(d.id),
      el("div", { cls: "botoes" }, r.impede || !Acesso.aprova() ? null : el("button", { cls: "btn pri", "data-f": "pLibera", onclick: vai }, "Liberar para a bancada " + r.f.bancada), Acesso.formula() ? el("button", { cls: "btn", onclick: () => abrir(d) }, "Abrir a dieta") : null));
  }

  /* ---------- papel ---------- */
  const quadrinho = () => el("span", { cls: "qd" }, el("i")), folha = (t, s, ...c) => el("section", { cls: "folha dia" }, el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("b", {}, t), el("strong", {}, s)), el("small", {}, "Impressa em " + new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))), ...c);
  const tabela = (cols, linhas, blocos) => el("table", { cls: "seq" }, el("colgroup", {}, cols.map(c => el("col", { style: `width:${c[1]}mm` }))), el("thead", {}, el("tr", {}, cols.map(c => el("th", {}, c[0])))), blocos || el("tbody", {}, linhas)), sub = (t, n) => el("tr", { cls: "sub" }, el("td", { colspan: n }, t));
  // Uma linha por dieta em cada recinto, com as vasilhas de cada turno, em três colunas para caber em poucas folhas.
  function folhaEntregas(l) {
    const nomes = TURNOS.map(t => t[0]).filter(t => l.some(x => x.turnos.some(y => y.t === t)));
    return folha("Entregas por ponto de distribuição", DIAS[dia], el("div", { cls: "pEnt", style: `--t:${nomes.length}` }, l.map(x => el("section", {}, el("h3", {}, `${x.s}: ${vas(x.n)}`), el("p", { cls: "cab" }, el("span"), nomes.map(t => el("b", {}, t))),
      grupo(x.turnos.flatMap(t => t.l.map(y => ({ ...y, t: t.t }))), y => y.id + "|" + y.r).sort((a, b) => alfabeto(a[1][0].f.nome, b[1][0].f.nome) || alfabeto(a[1][0].r, b[1][0].r)).map(([, v]) => el("p", {}, el("span", {}, v[0].f.nome, v[0].r ? el("small", {}, " " + v[0].r) : null), nomes.map(t => { const n = soma(v.filter(y => y.t === t), y => y.n); return el("b", {}, n ? [n, quadrinho()] : null); })))))));
  }
  // O volumoso é do recinto (Lucas): a folha soma todos os animais que dividem o espaço, também de espécies diferentes ou com dieta individual, e a unidade é calculada só no total. A ração e o resto continuam separados por dieta.
  const lugarT = x => (x.f.recintos?.find(y => y.r === x.r)?.onde || x.r).replace(/^recinto\s+/i, "");
  const porRecinto = l => grupo(l, x => limpa(lugarT(x)).replace(/\s+/g, "") || [x.id, x.r].join("|")).map(([, v]) => {
    const es = grupo(v, x => limpa(x.f.comum || x.f.nome)).map(([, w]) => ({ t: nomesT(w), a: soma(w, x => x.a) })).sort((a, b) => alfabeto(a.t, b.t));
    return { v, o: lugarT(v[0]), a: soma(v, x => x.a), nome: es.map(e => es.length > 1 ? `${e.t} (${nf(e.a)})` : e.t).join(", "), itens: somaItens(v) };
  }).sort((a, b) => alfabeto(a.o, b.o));
  // "Girafa - Mel" e "Girafa - Palito" saem como "Girafa: Mel e Palito".
  function nomesT(v) {
    const n = [...new Set(v.map(x => x.f.recintos?.find(y => y.r === x.r)?.onde ? `${x.f.nome} · ${x.r}` : x.f.nome))], e = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l.at(-1);
    for (const re of [/^(.+) · (.+)$/, /^(\S+)(?: -)? (.+)$/]) { const m = n.map(t => t.match(re)); if (n.length > 1 && m.every(x => x && x[1] === m[0][1])) return `${m[0][1]}: ${e(m.map(x => x[2]))}`; }
    return e(n);
  }
  // O peso do feixe pode mudar de uma dieta para outra: aí o total usa o de Configurações, de meia em meia unidade, para cima. O feixe tem a sua regra, em emFeixe.
  const somaItens = v => grupo(v.flatMap(x => x.itens.map(i => ({ ...i, x }))), i => Manejo.volumoso(i.nome) ? i.nome : [i.nome, i.x.id, i.x.r].join("|")).map(([, l]) => {
    const { nome, x } = l[0], igual = l.every(i => i.un === l[0].un), un = igual ? l[0].un : Medidas.outra(nome) ? 0 : Medidas.pesoPadrao(nome) || 0, dia = DIAS.map((_, k) => +soma(l.flatMap(i => i.ps.filter(p => p.ds.includes(k))), p => p.g).toFixed(1));
    return { nome, un, ps: porDias(dia), ...(!igual && un && { meio: un / 2 }), ...(v.length > 1 && !Manejo.volumoso(nome) && { de: nomesT([x]) }) };
  });
  const noTotal = (i, g) => quantoT(i, i.meio ? Math.ceil(+(g / i.meio).toFixed(6)) * i.meio : g);
  // Uma folha por setor, para deixar com o tratador. Em duas colunas e só com o que oferecer, sem o aviso do que mudou, que fica na tela, para caber em menos papel (Lucas); cada recinto fica inteiro na sua coluna.
  const folhaTratador = x => folha("Oferta do tratador, por dia", x.s, x.l.some(y => y.itens.some(i => Manejo.volumoso(i.nome))) ? el("p", { cls: "pEspalha" }, "Espalhe o volumoso pelos pontos de alimentação do recinto. Se o consumo for total, registre no reporte diário.") : null, el("div", { cls: "pDuas" }, porRecinto(x.l).map(y => el("table", { cls: "seq" }, el("tbody", {}, sub([y.o && (/^recinto/i.test(y.o) ? y.o : "Recinto " + y.o), y.nome, plural(y.a, "animal", "animais")].filter(Boolean).join(" · "), 2),
    y.itens.map(i => el("tr", {}, el("td", {}, i.nome, i.de ? el("small", {}, " " + i.de) : null), el("td", {}, celT(i, g => el("b", {}, noTotal(i, g)))))))))));
  const folhaVolumosos = (ss, rs, n, folga) => { const lin = x => el("tr", {}, el("td", { cls: "c" }, quadrinho()), el("td", {}, x.nome), el("td", {}, el("b", {}, conta(x))), el("td", {}, kg(x.g))), t = totais(ss);
    return folha("Volumosos para levar", `para ${n === 1 ? "1 dia" : n + " dias"}${folga ? `, com ${folga}% de folga` : ""}`, tabela([["Entregue", 24], ["Item", 130], ["Levar", 70], ["Peso", 57]], [sub("Total para separar", 4), ...t.map(lin), ...ss.flatMap(x => [sub(x.s, 4), ...x.l.map(lin)]), ...rs.flatMap(x => [sub(`${x.s}: outros itens do tratador`, 4), ...x.l.map(lin)])])); };
  // A ficha de uma entrega: o que vai a cada setor em cada dia, com um quadrinho para marcar.
  function folhaEntrega(E, ss, rs, feixes, peso) {
    const n = E.dias.length, larg = Math.min(38, 130 / n), cels = x => x.qs.map(q => el("td", {}, q ? el("span", { cls: "pQ" }, quadrinho(), el("b", {}, nf(q))) : null)), lin = x => el("tr", {}, el("td", {}, x.nome), ...cels(x), el("td", {}, el("b", {}, conta(x))));
    const pesos = grupo(feixes, f => peso?.[f] || Medidas.pesoPadrao(f)).map(([g, l]) => `${l.join(", ")}: feixe de ${pesoF(g)}`).join("; ");
    return folha("Entrega de volumosos", dataDe(E.t), el("p", { cls: "pPeso" }, pesos), tabela([["Item", 281 - n * larg - 45], ...E.dias.map(d => [`${DIAS[semanaDe(d)]} ${dm(d)}`, larg]), ["Total", 45]], null, [["Total para separar", totais(ss)], ...ss.map(x => [x.s, x.l]), ...rs.map(x => [`${x.s}: outros itens do tratador`, x.l])].map(([t, l]) => el("tbody", { cls: "pBloco" }, sub(t, n + 2), l.map(lin)))));
  }
  const folhaFeira = (p, cs, q, cx, caixa) => folha("Pedido de hortifrúti", `${p.t}: ${p.s}`, tabela([["Item", 105], ["Pedir em kg", 40], ["Pedir em caixas", 55], ["Chegou", 30], ["Observação", 51]], cs.flatMap(c => [sub(c.t, 5), ...c.l.filter(q).map(x => el("tr", {}, el("td", {}, el("b", {}, x.n)), el("td", {}, nf(q(x), 1) + " kg"), el("td", {}, cx(x) ? `${plural(cx(x), "caixa", "caixas")} de ${nf(caixa[x.n], 1)} kg` : ""), el("td", { cls: "c" }, quadrinho()), el("td")))])));

  // Imprimir, na aba Bancadas: as fichas, com as mesmas opções e o mesmo registro das fichas de preparo, e as etiquetas das vasilhas.
  // semEtq, na ficha: 1 se a dieta não leva etiqueta, ou os nomes das refeições que não levam. A marca é da dieta, e não da ficha: vale ao salvar, sem liberar de novo. A do internado segue a da dieta dele.
  // A ficha tem as refeições de quando foi liberada: se depois mudaram de lugar, a marca é procurada pela refeição correspondente.
  function semEtiquetas(d) {
    if (d.semEtiqueta) return 1; if (!d.refeicoes?.some(o => o.semEtiqueta)) return null;
    const v = (d.ref || d).refeicoes, { par } = Historico.pares(v, d.refeicoes);
    return comDieta({ ...d, refeicoes: v }, () => v.flatMap((o, k) => par[k] != null && d.refeicoes[par[k]].semEtiqueta ? [Manejo.rot(k) + (o.tipo ? "" : " refeição")] : []));
  }
  [Impressao, Etiquetas].forEach(x => x.liga({
    fichas: () => { const m = new Map(salvas().map(d => [d.id, semEtiquetas(d)]).filter(x => x[1])); return naBancada().map(({ d, f }) => { const s = m.get(d ? d.id : f.de); return { ...f, id: d ? d.id : "vet" + f.de, ...(s && { semEtq: s }) }; }); },
    bancadas: () => [...new Set([...BANCADAS, ...naBancada().map(x => x.f.bancada)])].filter(Boolean),
    situacao: () => { const e = Nuvem.estado(); return !Nuvem.conectado() || !navigator.onLine || e.erro ? "Sem ligação com o OneDrive agora: vão as fichas que estão neste computador." : e.t === "Salvo no OneDrive" ? "Fichas em dia com o OneDrive." : e.t; },
    atualiza: () => Nuvem.sincronizar(), volta: () => { dados = null; tela(); }
  }));
  // Aberto pela página inicial, antes de a pasta responder: refaz as contas quando ela responde.
  function atualiza() { const d = $("#dlg"); if (d.open && $("#dlg .pCorpo") && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) { dados = null; tela(); } }
  return { TITULO, reunido, quantoT, setorDe, mudancasT, levar, marcou: () => { if (naTela()) tela(); }, volta: () => tela(), atualiza, PED, poeProporcao, abre: mostra, reune, linhas, oferta, porRecinto, mudouOferta, pesoFeixe, emFeixe, emFeno, emSaco, ARQUIVO, conteudo, junta, enviado, pend: () => !!pasta().pend, tag: () => pasta().tag, porBancada, porSetor, resumoDia, contaEspecies, levar, porDia, entregas, poeAgenda, pedidosFeira, alerta, feira, divide, cem, pede, caixas };
})();
