"use strict";
// Fichas de preparo do dia, por bancada. Depois de escolhida a bancada, a única interação é passar para a próxima ficha:
// no botão grande do alto, ou por teclado e pedal (espaço, Enter, setas, Page Up e Page Down).
// Guardado no aparelho: "fichas" { lida, f: { id: { tag, ficha } } } "preparo" { bancada, hoje, amanha, id, fora, link, renovou } e "prontas" (mais abaixo).
const BANCADAS = ["Aves", "Carnes", "Primatas", "Herbívoros"];
let P = guarda.ler("preparo", {}), pag = 0, paginas = [], memoria = null;
const poe = o => { P = { ...P, ...o }; guarda.por("preparo", P); };
const cofre = () => memoria || window.EXEMPLO_FICHAS || guarda.ler("fichas", { f: {} });
// Uma por dieta, como vai para o papel, e as dos internados na Veterinária. A dieta que perdeu animais para a internação vem com a ficha já descontada (subs), se ela é da mesma versão.
const inteiras = () => {
  const { internados: { vet = {} } = {}, ...f } = cofre().f;
  return [...Object.entries(f).flatMap(([id, x]) => { if (!x.ficha) return []; const s = vet.subs?.[id], y = s && s.b === Ficha.versao(x.ficha) ? s.ficha : x.ficha; return y ? [{ ...y, id }] : []; }), ...(vet.fichas || []).map(x => ({ ...x, id: "vet" + x.de }))];
};
const todas = () => inteiras().flatMap(Ficha.separa); // na tela, a de vários recintos vira uma por número de animais
const dia = () => { const d = new Date(); if (P.amanha) d.setDate(d.getDate() + 1); return d; };
const bancadas = () => [...new Set([...BANCADAS, ...todas().map(f => f.bancada)])].filter(Boolean);
// Com blocos, as rações vão em um último bloco, e quem só tinha ração sai da sequência (resto), mas continua em "Prontas de ontem".
let resto = [];
const doDia = b => { const l = valendo(), x = Blocos.doDia(l.filter(f => f.bancada === b), nDia(dia()), l); if (b === P.bancada) resto = x.resto; return [...x.lista, ...x.gel, ...x.racoes]; };
/* Regra do Lucas: a mudança que chega depois de a dieta ser marcada como pronta vale a partir do dia seguinte. A ficha pronta fica como foi feita até o fim do dia, e "muda" avisa que há outra.
   Se só parte das fichas da dieta estava pronta, as outras seguem a nova, sem os recintos já feitos. No dia seguinte, o que foi adiantado continua valendo (Ficha.emenda). */
function valendo() {
  const d = nDia(dia()), das = am => Object.entries(S.f || {}).filter(([k]) => k.endsWith(" amanhã") === am).flatMap(([, x]) => Object.values(x)), dieta = f => f.dieta || f.id, por = l => { const m = new Map(); l.forEach(f => m.has(dieta(f)) ? m.get(dieta(f)).push(f) : m.set(dieta(f), [f])); return m; };
  const feitas = por(das(!!P.amanha)), antes = por(P.amanha ? das(false) : S.ontem || []), rec = f => f.recintos?.map(x => x.r) || [];
  return [...por(todas())].flatMap(([id, l]) => {
    const ja = feitas.get(id) || [], velhas = antes.get(id), certa = f => velhas ? Ficha.emenda(f, velhas.find(v => rec(v).some(r => rec(f).includes(r))) || velhas[0], d) : f;
    if (!ja.length) return l.map(certa);
    const igual = f => l.some(x => x.id === f.id && Ficha.versao(x) === Ficha.versao(f)), muda = !ja.every(igual), prontas = ja.map(f => igual(f) ? f : { ...f, muda: 1 }), ids = new Set(ja.map(f => f.id));
    if (!muda) return [...prontas, ...l.filter(f => !ids.has(f.id)).map(certa)];
    if (ja.some(f => !f.recintos || ja.filter(x => x.liberada === f.liberada && x.parte?.de === f.parte?.de).length >= (f.parte?.de || 1)) || !l[0].recintos) return prontas; // a dieta inteira estava pronta
    const feitos = new Set(ja.flatMap(rec));
    return [...prontas, ...l.flatMap(f => { const r = f.recintos.filter(x => !feitos.has(x.r)); let i = f.id; while (ids.has(i)) i += "+"; return r.length ? [certa({ ...f, id: i, recintos: r, animais: r.reduce((s, x) => s + x.n, 0) })] : []; })];
  });
}
const chama = f => { const { t, s } = Ficha.titulo(f); return [t, s, Ficha.onde(f)].filter(Boolean).join(" · "); };
let lista = [], pos = 0;

/* ---------- ficha ---------- */
const LINHAS = ["c1", "c2", "c3", "c4"]; // altura da linha, da folgada à apertada. A letra é a mesma em todas as fichas; só na c4 ela diminui um pouco.
const quanto = (i, o) => { const [n, u] = Ficha.partido(i); return el("span", { cls: "qt" + (u.length > 11 ? " longa" : "") }, o.vasilhas > 1 ? el("i", {}, o.vasilhas + " ×") : null, el("b", {}, n), el("small", { cls: i.pr ? "cod" : "" }, i.med ? `${u} de ${Ficha.pesa(i.un)}` : u), i.pr ? el("small", { cls: "pz" }, Ficha.uma(i)) : null); };
const forma = x => x.forma + (x.un && !x.med ? ", " + Ficha.uma(x) : "");
const vasos = (o, f) => o.vasilhas > 1 ? o.vasilhas : f.animais > 1 ? "1 (grupo)" : "1";
// Na mesma ordem do papel: recinto, animais e ponto de distribuição. As vasilhas são a primeira linha da tabela.
function ondeFica(f) {
  const d = (r, v) => el("span", {}, r + " ", el("b", {}, v || "–")), l = f.recintos; if (!l) return d("Recinto", f.recinto);
  if (l.length === 1) return [d("Recinto", l[0].onde ?? l[0].r), l[0].onde != null && !f.parte?.t ? d("Nome", l[0].r) : null];
  return d(Ficha.soNomes(f) ? "Bandejas" : "Recintos", l.length);
}
function cabeca(f) {
  const { t, s } = Ficha.cabeca(f), dado = (r, v) => el("span", {}, r + " ", el("b", {}, v || "–"));
  return el("div", { cls: "quem" }, el("h1", {}, t, s ? el("small", {}, s) : null), f.vet ? el("div", { cls: "tv" }, "VETERINÁRIA" + (horaHoje(f) ? ": preparar primeiro" : "")) : null,
    el("div", { cls: "dados" }, ondeFica(f), dado("Animais", f.animais), dado("Ponto", Ficha.setores(f.recintos ? f : { setor: f.setor }).join(", ")), f.parte?.de > 1 ? dado("Ficha", `${f.parte.k + 1} de ${f.parte.de}`) : null, dado("Liberada em", Ficha.data(f.liberada)), novo(f) ? el("span", { cls: "mudaRec" }, `${hojeMesmo(f.rec.em) ? "Mudou hoje" : "Mudou ontem"}: ${f.rec.mudou.join("; ")}`) : null));
}
// Um botão por refeição, para dizer que ela não foi achada. O nome da refeição só aparece quando há mais de uma.
function acha(f, feito) {
  if (P.amanha) return null;
  const um = feito.length === 1;
  return el("span", { cls: "acha" }, um ? null : el("b", {}, "Não achei:"), feito.map(x => { const s = situacao(f, [x]), n = um ? "Não achei" : Ficha.curto(x.o);
    return s === FEITA ? el("span", {}, (um ? "" : n + " ") + "preparada agora") : el("button", { "aria-pressed": String(s === FALTA), "aria-label": "Não achei: " + x.o.nome, onclick: () => faltou(f, [x.k], () => urgente(f)) }, n); }));
}
// Dieta liberada hoje: o que consta como feito ontem pode não ter sido, ou ter saído com outra quantidade.
const recente = f => hojeMesmo(Ficha.versao(f));
const hojeMesmo = iso => diaTxt(new Date(iso)) === diaTxt(new Date());
// A lista de recintos mudou hoje ou ontem: o que foi preparado na véspera pode ter saído com outro número de animais.
const novo = f => !!f.rec && Date.now() - new Date(f.rec.em) < 1728e5 && (hojeMesmo(f.rec.em) || diaTxt(new Date(new Date(f.rec.em).getTime() + 864e5)) === diaTxt(new Date()));
const ONTEM = () => P.amanha ? "Prontas da véspera" : "Prontas de ontem";
// A ração já pesada na véspera, no bloco das rações: aparece na tabela com o V, para a dieta não parecer sem ração.
const VESP = () => el("i", { cls: "vesp" }, "V");
// Tudo o que está pronto já aparece na tabela com o V: o rodapé não repete os nomes.
const soRacao = q => q.linhas.some(x => x.cels.some(c => c?.ve)) && q.feito.every(x => x.itens.every(i => i.rl));
const semRacao = q => { const l = q.linhas.some(x => x.cels.some(c => c?.ve)) ? q.feito.filter(x => x.itens.some(i => !i.rl)) : q.feito; return [Ficha.pronto(l), ...(l.length < q.feito.length ? [" e a ração com ", VESP()] : [])]; };
// As refeições em que há o que preparar: a que só tem a ração pronta já saiu com a vasilha dela.
const aFazer = q => q.cols.filter((_, k) => q.linhas.some(x => x.cels[k] && !x.cels[k].ve));
function rodape(f, q) {
  const nova = q.feito.length && recente(f), obs = Ficha.observacoes(f), n = obs.length;
  return [q.agora ? el("div", { cls: "feito urg" }, el("b", {}, "Só a porção de hoje. "), Ficha.trabalho(f, nDia(dia())).linhas.some(x => x.cels.some(c => c?.am)) ? pronta(f) ? "A de amanhã já foi preparada. " : "A de amanhã continua na lista, na vez dela. " : "", el("button", { onclick: () => { anota(f, sumiu(f), ACHEI); segue(); } }, "Achei, não precisa")) : null,
    q.feito.length ? el("div", { cls: "feito" }, soRacao(q) ? el("b", {}, `✓ Ração com `, VESP(), P.amanha ? " pronta da véspera" : " pronta de ontem", ", separar para expedição. ") : [el("b", {}, `✓ ${ONTEM()}, separar para expedição: `), ...semRacao(q)], acha(f, q.feito), f.outra ? " Feitas pela dieta anterior." : nova ? el("b", {}, f.rec ? f.rec.setor ? " O ponto de distribuição mudou hoje: confira." : f.individual ? " A lista de animais mudou hoje: confira." : f.recintos ? " Recintos mudaram hoje: confira." : " O número de animais mudou hoje: confira." : " Dieta liberada hoje: confira.") : null) : null,
    n ? el("div", { cls: "obs" + (n > 4 ? " col2" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, obs.map(l => el("p", {}, l)))) : null];
}
const AMANHA = () => P.amanha ? "p/ dia seguinte" : "para amanhã";
/* Um alimento por linha, uma refeição por coluna, na ordem do preparo. As vasilhas vêm antes dos alimentos, porque são a primeira coisa que o preparador separa; a oferta vem depois deles.
   A coluna feita inteira para o dia seguinte leva o aviso no alto e fica toda em amarelo; quando só um alimento é adiantado, o aviso fica nele.
   g: na dieta de vários recintos, o grupo da ficha, que é de um número de animais só. A porção é a dele e, no fim, vêm as caixas de cada ponto, com um quadrinho por recinto para marcar ao separar. Na dieta individual, o nome e o ponto já estão no alto. */
function tabela(f, q, ks, g) {
  const faz = aFazer(q), regras = g && Ficha.vasRegras(faz), amanha = q.cols.map((_, k) => { const l = q.linhas.map(x => x.cels[k]).filter(c => c && !c.ve); return l.length > 0 && l.every(c => c.am); });
  const cor = k => "q " + (q.cols[k].tipo || "") + (amanha[k] ? " am" : ""), pe = (c, r, v) => el("tr", { cls: c }, el("th", {}, r), ks.map(k => el("td", {}, v(q.cols[k]))));
  const vas = o => { if (!faz.includes(o)) return el("small", {}, "pronta"); if (!g) return vasos(o, f); const { total, um } = regras.find(x => x.os.includes(o)).conta(g); return [String(total), um > 1 && g.recs.length > 1 ? el("small", {}, ` ${um} por recinto`) : null]; };
  const porcao = (i, o) => g ? quanto(Ficha.serve(i, i, o, g), { vasilhas: 1 }) : quanto(i, o);
  return el("div", { cls: "fx" }, el("table", { cls: "tab" + (g ? " vr" : "") + (ks.length > 3 ? " muitas" : ""), style: `--nc:${ks.length}` },
    el("thead", {}, el("tr", {}, el("th", { cls: "al" }, g ? ["Porção para ", el("b", {}, g.n ? Ficha.rotGrupo(g) : "cada animal"), el("small", {}, "quantidade em cada vasilha")] : "Preparo"), ks.map(k => { const o = q.cols[k]; return el("th", { cls: "q " + (o.tipo || "") }, el("b", {}, o.prep || "–"), el("span", {}, o.nome), amanha[k] ? el("em", {}, AMANHA()) : null); })), pe("vas", "Vasilhas", vas)),
    el("tbody", {}, q.linhas.filter(x => ks.some(k => x.cels[k])).map(x => el("tr", {}, el("td", { cls: "al" }, el("b", {}, x.nome), " ", el("small", {}, forma(x))), ks.map(k => { const c = x.cels[k]; return el("td", { cls: cor(k) + (c?.am && !amanha[k] ? " am" : "") }, c ? [porcao(c.i, q.cols[k]), c.ve ? VESP() : null, c.am && !amanha[k] ? el("em", {}, AMANHA()) : null] : null); })))),
    el("tfoot", {}, q.cols.some(o => o.oferta) ? pe("pe", "Oferta", o => o.oferta || "–") : null,
      !g || f.individual || !faz.length ? null : Ficha.porSetor({ ...f, recintos: g.recs }).map(p => el("tr", { cls: "recs" }, el("th", {}, p.s ? [/^(setor|ponto)\b/i.test(p.s) ? null : el("span", { cls: "st" }, "Ponto "), p.s] : "Recintos", el("small", {}, Ficha.vasTexto(regras, { ...g, recs: p.recs }))), el("td", { colspan: ks.length }, el("div", {}, p.recs.map(x => botaoRec(f, x, !g.n)))))))), rodape(f, q));
}
// O quadrinho vale para a porção que estava na tela: se o número de animais do recinto mudar, ele volta a faltar.
const chaveSep = f => f.id + (f.agora ? " agora" : ""); // o que é preparado na hora tem marcas próprias
const separados = f => S.sep?.[qual()]?.[chaveSep(f)] || {}, marcaRec = (f, x) => `${x.n}|${f.liberada}`;
function botaoRec(f, x, conta) {
  const sim = separados(f)[x.r] === marcaRec(f, x), mudou = novo(f) && f.rec.mudou.some(t => t.startsWith(x.r + ":"));
  return el("button", { cls: "rec" + (mudou ? " mu" : ""), "aria-pressed": String(sim), "aria-label": `${x.r}, ${x.n > 1 ? x.n + " animais" : "1 animal"}: ${sim ? "separado" : "marcar como separado"}`, onclick: e => {
    const m = { ...separados(f) }; if (sim) delete m[x.r]; else m[x.r] = marcaRec(f, x); guardaS({ sep: { ...S.sep, [qual()]: { ...S.sep?.[qual()], [chaveSep(f)]: m } } }); e.currentTarget.replaceWith(botaoRec(f, x, conta)); acorda();
  } }, x.r + (conta && x.n > 1 ? ` (${x.n})` : "") + (x.obs ? "*" : ""));
}
// A linha mais folgada em que a ficha inteira cabe em uma tela. Só no celular as refeições podem se dividir em mais de uma.
function encaixa(f, q = Ficha.trabalho(f, nDia(dia()), true)) {
  $("#quem").replaceChildren(cabeca(f)); if (q.agora) $("#quem h1").after(el("div", { cls: "ja" }, "PREPARAR AGORA")); const m = $("#tela"), g = f.recintos && Ficha.grupos(f, aFazer(q))[0], n = q.cols.length, nc = innerWidth < 700 ? Math.max(1, Math.floor((innerWidth - 150) / 100)) : n, telas = [];
  for (let c = 0; c < Math.max(1, n); c += nc || 1) telas.push(q.cols.map((_, k) => k).slice(c, c + nc));
  pag = Math.min(pag, telas.length - 1); const fx = tabela(f, q, telas[pag], n ? g : null); m.replaceChildren(fx); m.scrollTop = 0;
  for (const g of LINHAS) { LINHAS.forEach(x => fx.classList.toggle(x, x === g)); if (m.scrollHeight <= m.clientHeight + 1) break; }
  return telas;
}

/* ---------- o que já foi feito ----------
   S, no aparelho em "prontas": { m: { lista: { id: liberada } }, f: { lista: { id: a ficha como foi feita } }, ontem: [as fichas feitas ontem], onde: { lista: id ou "fim" } }, uma lista por bancada, para hoje e para amanhã. Recomeça a cada dia; só "ontem" passa de um para o outro.
   Em m e em v, "liberada" é a versão da ficha: muda também quando a lista de recintos muda. sep: { lista: { id: { recinto: animais e liberada } } }, os recintos já separados.
   vb: { lista: [trechos] }, os blocos cuja tabela de itens já apareceu hoje.
   v: { lista: { id: { l: liberada, r: { refeição: ACHEI, FALTA ou FEITA }, q: recintos em que faltou (nada: todos) } } }, o que devia estar pronto da véspera. P.bloco: o bloco escolhido em Fazer bloco. P.agora: ficha com porção não achada, aberta para preparar na hora; a sequência espera por ela.
   Quem passa para a próxima termina a ficha da tela. Anterior e a Lista só mostram. P.fora: ficha aberta pela Lista, fora da ordem; ao terminar, volta para onde parou. */
let S = guarda.ler("prontas", {});
const qual = () => P.bancada + (P.amanha ? " amanhã" : ""), marcas = () => S.m?.[qual()] || {};
const pronta = f => f.racao ? marcas()[f.id] === f.liberada : !!marcas()[f.id];
const faltam = () => lista.filter(f => !pronta(f));
const guardaS = o => { S = { ...S, ...o }; guarda.por("prontas", S); };
function marca(f, sim) { const m = { ...marcas() }; if (sim) m[f.id] = Ficha.versao(f); else delete m[f.id]; if (f.racao) return marcaRacao(f, sim, m); const { muda, ...x } = f, g = { ...S.f?.[qual()] }; if (sim) g[f.id] ||= x; else delete g[f.id]; guardaS({ m: { ...S.m, [qual()]: m }, f: { ...S.f, [qual()]: g } }); }
// Feita a ração, a dieta que só tem ração fica guardada como foi feita, para amanhã. As outras são guardadas quando a ficha delas fica pronta.
function marcaRacao(f, sim, m) {
  const g = { ...S.f?.[qual()] }, usa = new Set(lista.filter(x => x.racao && x.id !== f.id && m[x.id]).flatMap(x => x.dietas)), so = valendo().filter(x => f.dietas.includes(x.id) && !lista.some(y => y.id === x.id));
  so.forEach(({ muda, ...x }) => { if (sim) g[x.id] ||= x; else if (!usa.has(x.id)) delete g[x.id]; }); guardaS({ m: { ...S.m, [qual()]: m }, f: { ...S.f, [qual()]: g } });
}
const paraEm = id => guardaS({ onde: { ...S.onde, [qual()]: id } });
const horaHoje = f => Ficha.horaDoDia(f, nDia(dia()));
// Depois da ficha f: a Veterinária que chegou no meio do dia; senão, a primeira da ordem que ainda falta. No bloco escolhido em Fazer bloco (P.bloco), primeiro ele até o fim, passando na frente só a Veterinária que chegou depois da escolha (as que já faltavam estão em P.vetJa); depois, a primeira que falta na lista.
const depois = f => { const r = lista.filter(x => x !== f && !pronta(x)), k = lista.indexOf(f), b = P.bloco && trechoDe(f)?.k === P.bloco && trechoDe(f).l.filter(x => r.includes(x)); return r.find(x => x.vet && horaHoje(x) && !(b?.length && P.vetJa?.includes(x.id))) || b && (b.find(x => lista.indexOf(x) > k) || b[0] || r[0]) || r.find(x => lista.indexOf(x) > k); };
// A ficha em que a sequência está. Nada: chegou ao fim da lista.
function parou() {
  const id = S.onde?.[qual()]; if (id === "fim") return null;
  const f = lista.find(x => x.id === id); return !f ? faltam()[0] : pronta(f) ? depois(f) : f;
}

const ACHEI = 1, FALTA = 2, FEITA = 3, feitas = f => Ficha.trabalho(f, nDia(dia())).feito;
const daFeita = f => f.ve || Ficha.versao(f); // o que foi achado ou não vale para a ficha com que foi feito
const achados = f => { const x = S.v?.[qual()]?.[f.id]; return x?.l === daFeita(f) ? x.r : {}; };
const emQuais = f => { const x = S.v?.[qual()]?.[f.id]; return x?.l === daFeita(f) && x.q || null; };
// q: os recintos em que faltou, na dieta de vários; vale para todas as refeições que faltaram.
function anota(f, ks, v, q = emQuais(f)) { const r = { ...achados(f) }; ks.forEach(k => { if (v) r[k] = v; else delete r[k]; }); guardaS({ v: { ...S.v, [qual()]: { ...S.v?.[qual()], [f.id]: { l: daFeita(f), r, ...(q && Object.values(r).some(x => x === FALTA || x === FEITA) && { q }) } } } }); }
// De várias refeições juntas: falta se alguma falta; achada só se todas foram.
const situacao = (f, l) => { const r = achados(f), s = l.map(x => r[x.k] || 0); return s.includes(FALTA) ? FALTA : s.includes(0) ? 0 : s.includes(FEITA) ? FEITA : ACHEI; };
const sumiu = f => P.amanha ? [] : feitas(f).filter(x => achados(f)[x.k] === FALTA).map(x => x.k);
// As que têm porção para preparar na hora: Veterinária primeiro, depois a hora da refeição.
const urgentes = () => { const h = f => sumiu(f).map(k => f.refeicoes[k].prep || "99").sort()[0]; return [...lista, ...resto].filter(f => sumiu(f).length).sort((a, b) => b.vet - a.vet || h(a).localeCompare(h(b))); };
const segue = () => { const u = urgentes()[0]; pag = 0; poe({ agora: u ? u.id : null }); desenha(); };

/* ---------- blocos ----------
   Antes da primeira ficha de cada bloco, aparece uma tela com o que separar para ele, uma vez por dia. Próxima começa o bloco. Depois, a tabela abre pelo botão na ficha ou pela Lista. */
const trechos = () => Blocos.tem(lista) ? Blocos.trechos(lista, nDia(dia())) : [], trechoDe = f => trechos().find(t => t.bloco && t.l.includes(f));
const blocoNovo = f => { if (!f || pronta(f) || P.fora || pag || urgentes().length) return null; const t = trechoDe(f); return t && !f.gel && !S.vb?.[qual()]?.includes(t.k) ? t : null; };
const nBloco = t => { const n = t.l.length, q = t.l.filter(pronta).length; return (t.l[0].gel ? n > 1 ? n + " caixas" : "1 caixa" : t.l[0].racao ? n > 1 ? n + " grupos" : "1 grupo" : quantas(n)) + (q ? `, ${q} ${t.l[0].racao && !t.l[0].gel ? q > 1 ? "prontos" : "pronto" : q > 1 ? "prontas" : "pronta"}` : ""); };
// A tabela do que separar usa a tela toda: a letra é a maior que cabe sem rolar, em uma, duas ou três colunas (Lucas, 26/12/2026: lida de longe, com as mãos ocupadas).
// feitios: os jeitos de montar a tabela, cada um uma função que preenche o nó. enche escolhe, depois que o nó está na tela, o que permite a maior letra; quando a diferença é pequena, o de menos colunas.
const LETRA = { menor: 13, maior: 42 };
const rola = (cls, feitios) => { const no = el("div", { cls: "blRola" + cls }); no.feitios = feitios; return no; };
function enche() {
  const no = document.querySelector("dialog[open] .blRola") || $("#tela .blRola"); if (!no?.feitios) return;
  const cx = no.closest("dialog") ? no : $("#tela"), letra = z => no.style.fontSize = z + "px", cabe = z => { letra(z); return cx.scrollHeight <= cx.clientHeight && no.scrollWidth <= no.clientWidth; };
  const maior = () => { let a = LETRA.menor, b = LETRA.maior; if (cabe(b)) return b; if (!cabe(a)) return 0; while (b - a > .5) { const z = (a + b) / 2; if (cabe(z)) a = z; else b = z; } return a; };
  if (innerWidth < 900) { no.feitios[0](no); let z = 18; do letra(z); while (no.scrollWidth > no.clientWidth && --z > 11); return; } // no celular, uma coluna, com rolagem para baixo
  let melhor = null;
  no.feitios.forEach(monta => { letra(22); monta(no); let refaz = monta.guarda?.(no), z = maior(); if (refaz && z < LETRA.maior) { letra(z || LETRA.menor); monta(no); const outra = monta.guarda(no), y = maior(); if (y >= z) { z = y; refaz = outra; } } if (!melhor || z > melhor.z * 1.04) melhor = { monta: refaz || monta, z }; });
  melhor.monta(no); letra(melhor.z || 16);
}
// As linhas r em até três colunas. O corte sai da altura real das linhas, medidas com a letra e a largura da coluna: um nome comprido quebra a linha.
const emColunas = (r, tab) => {
  const poe = cortes => no => no.replaceChildren(...[0, ...cortes].map((x, k) => tab(r.slice(x, cortes[k])))), larga = (no, n) => no.style.gridTemplateColumns = `repeat(${n},minmax(0,1fr))`;
  const feitio = n => {
    let cortes = []; const monta = no => {
      larga(no, n); poe([])(no); if (n < 2) return;
      const trs = [...no.querySelectorAll("tbody tr")].map(x => x.getBoundingClientRect().height); let p = 0; const alt = r.map(x => { const q = 1 + (x.faixa || 0) + (x.partes?.length || 0), s = trs.slice(p, p + q).reduce((a, b) => a + b, 0); p += q; return s; });
      // A menor altura em que as linhas, na ordem, cabem em n colunas.
      const corta = lim => { const c = []; let s = 0; for (let k = 0; k < alt.length; k++) { if (alt[k] > lim) return null; if (s + alt[k] > lim) { c.push(k); s = 0; } s += alt[k]; } return c.length < n ? c : null; };
      let a = 0, b = alt.reduce((x, y) => x + y, 0); while (b - a > 1) { const m = (a + b) / 2; if (corta(m)) b = m; else a = m; } cortes = corta(b); poe(cortes)(no);
    };
    monta.guarda = () => { const c = cortes; return no => { larga(no, n); poe(c)(no); }; }; return monta;
  };
  return rola(" colunas", [1, 2, 3].filter(n => n === 1 || r.length > n * 2).map(feitio));
};
const itensDo = t => {
  if (t.l[0].gel) {
    const tab = f => l => Blocos.tabelaGeladeira(f, l);
    return t.l.length < 2 ? emColunas(t.l[0].linhas, tab(t.l[0])) : rola(" blCaixas", [1, 2, 3].map(n => no => { no.style.columnCount = n; no.replaceChildren(...t.l.map(f => el("section", {}, el("h3", {}, f.nome), tab(f)(f.linhas)))); }));
  }
  if (t.l[0].racao) return emColunas(Blocos.totais(t.l), l => el("table", { cls: "blItens" }, el("thead", {}, el("tr", {}, ["Ração", "Quantidade"].map(x => el("th", {}, x)))), el("tbody", {}, l.map(([n, g]) => el("tr", {}, el("td", {}, el("b", {}, n)), el("td", { cls: "hoje" }, Blocos.inteiro(g)))))));
  const d = nDia(dia()); return emColunas(Blocos.itens(t.l, d), l => Blocos.tabela(t.l, d, l));
};
// Fazer bloco: a sequência passa para ele e segue até a última ficha dele.
function fazBloco(t) {
  const f = t.l.find(x => !pronta(x)) || t.l[0], v = S.vb?.[qual()] || []; novas = false; $("#dlg").close(); pag = 0; if (!v.includes(t.k)) guardaS({ vb: { ...S.vb, [qual()]: [...v, t.k] } });
  paraEm(f.id); poe({ id: f.id, bloco: t.k, vetJa: lista.filter(x => x.vet && !pronta(x)).map(x => x.id), fora: pronta(f), agora: null }); desenha();
}
function verItens(t, volta) {
  const d = $("#dlg"); d.className = "indice"; d.replaceChildren(el("div", { cls: "topo" }, volta ? botaoVoltar("Lista", volta) : null, el("h2", {}, t.t, el("small", {}, nBloco(t))), t.l.every(pronta) ? null : el("button", { cls: "btn pri", onclick: () => fazBloco(t) }, "Fazer bloco"), botaoFechar(() => d.close())), itensDo(t)); if (!d.open) d.showModal(); enche();
}

/* ---------- tela ---------- */
function desenha() {
  const n = nDia(dia()), b = P.bancada, m = $("#tela"), tem = todas().length > 0;
  if (b === MOTORISTA && tem) {
    lista = []; $("header").classList.remove("ficha"); $("header").classList.add("mot"); $("#quem").replaceChildren(); $("#bMenu").classList.remove("hidden");
    return telaMotorista(m);
  }
  $("header").classList.remove("mot"); lista = b ? doDia(b) : [];
  if (!lista.some(f => f.id === P.id)) { const p = parou(); pag = 0; poe({ id: p ? p.id : null, fora: false }); }
  pos = lista.findIndex(f => f.id === P.id); const f = lista[pos], falta = faltam().length, urg = urgentes(), ja = urg.find(x => x.id === P.agora);
  if (P.agora && !ja) poe({ agora: null });
  $("#onde").replaceChildren(b && tem ? b : "Fichas de preparo", ...(b && tem ? [el("span", {}, ` · ${P.amanha ? "amanhã, " : ""}${Ficha.NOMEDIA[n]}, ${dia().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`)] : []));
  $("#conta").textContent = lista.length ? falta ? `falta${falta > 1 ? "m" : ""} ${falta}` : urg.length ? "" : "tudo pronto" : ""; $("header").classList.toggle("ficha", !!(b && lista.length)); $("#quem").replaceChildren(); $("#bMenu").classList.toggle("hidden", !tem);
  const c = cofre(), velha = c.lida && Date.now() - new Date(c.lida) > 864e5, fora = f && !ja && P.fora, volta = fora && parou();
  $("#aviso").textContent = [window.EXEMPLO_FICHAS?.aviso, P.amanha && "Fichas de AMANHÃ", ja && "Não foi achada pronta de ontem", !ja && urg.length && `Preparar agora: ${urg.map(Ficha.chamada).join(", ")}`, fora && "Fora da ordem" + (volta ? `: você parou em ${Ficha.chamada(volta)}` : ""), velha && `Sem atualização desde ${new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. As dietas podem ter mudado.`, tem && Nuvem.sumico() ? "Muitas fichas sumiram da pasta: continue com estas e avise o responsável pelas dietas" : tem && Nuvem.estado().erro && navigator.onLine && !window.EXEMPLO_FICHAS && Nuvem.estado().t + ": abra o Menu"].filter(Boolean).join(" · ");
  if (!tem) return m.replaceChildren(inicio());
  if (!b) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Qual é a bancada?"), el("div", { cls: "escolhas" }, bancadas().map(x => el("button", { onclick: () => troca({ bancada: x }) }, x, el("small", {}, quantas(doDia(x).length)))), el("button", { onclick: () => troca({ bancada: MOTORISTA }) }, MOTORISTA, el("small", {}, (q => q === 1 ? "1 entrega" : q + " entregas")(Entregas.todas(asEntregas()).length)))), el("p", {}, el("button", { cls: "btn", onclick: Impressao.abre }, "Imprimir fichas"))));
  if (!lista.length) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Nenhuma ficha para este dia"), el("p", {}, `A bancada ${b} não tem dieta liberada para ${Ficha.NOMEDIA[n]}.`)));
  const ant = $("#bAnt"), px = $("#bProx"), nome = x => (x.vet ? "Veterinária: " : "") + chama(x); ant.disabled = !fora && !!f && !pos && !pag; ant.replaceChildren(fora ? "Voltar" : "Anterior");
  if (ja) {
    const so = emQuais(ja), recs = ja.recintos?.filter(x => !so || so.includes(x.r)), jaf = recs ? { ...ja, agora: true, recintos: recs, animais: recs.reduce((s, x) => s + x.n, 0) } : ja; paginas = encaixa(jaf, { ...Ficha.refaz(ja, nDia(dia()), sumiu(ja)), agora: true }); const o = urg.find(x => x !== ja);
    ant.disabled = false; ant.replaceChildren("Voltar");
    return px.replaceChildren(...(pag < paginas.length - 1 ? ["Mais refeições", el("small", {}, "desta mesma ficha")] : ["✓ Pronta", el("small", {}, o ? "e preparar agora " + nome(o) : f ? "e voltar para " + nome(f) : "e voltar")]));
  }
  if (!f) {
    m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, falta ? `Fim da lista: ${falta > 1 ? "faltam " + falta : "falta 1"}` : urg.length ? "Falta preparar o que não foi achado" : "Tudo pronto"), falta || urg.length ? null : el("p", {}, `${quantas(lista.length)} da bancada ${b}.`), falta ? el("div", { cls: "resta" }, faltam().map(linha)) : null));
    return px.replaceChildren(...(urg.length ? ["Fazer ›", el("small", {}, nome(urg[0]))] : falta ? ["Fazer ›", el("small", {}, nome(faltam()[0]))] : ["Ver a lista"]));
  }
  const novoB = blocoNovo(f);
  if (novoB) {
    paginas = [0]; $("#quem").replaceChildren(el("div", { cls: "quem" }, el("h1", {}, novoB.t, el("small", {}, nBloco(novoB))), el("div", { cls: "dados" }, novoB.l[0].racao ? "As vasilhas de cada grupo saem completas, separadas por ponto de distribuição." : "Separe estes itens para o bloco inteiro.")));
    m.replaceChildren(itensDo(novoB)); px.replaceChildren("Fazer bloco ›", el("small", {}, nome(f))); m.scrollTop = 0; return enche(); // por último: o botão muda a altura do cabeçalho
  }
  if (f.racao) {
    paginas = [0]; $("#quem").replaceChildren(el("div", { cls: "quem" }, el("h1", {}, f.gel ? f.nome : f.rs.map((x, n) => [n ? " + " : "", x.nome, el("small", { style: "white-space:nowrap" }, Blocos.inteiro(x.total))])), el("div", { cls: "dados" }, f.gel ? [el("span", {}, el("b", {}, AMANHA().replace(/^./, x => x.toUpperCase())), ": tudo junto em uma caixa, na geladeira. Porcione só no dia do preparo."), trechoDe(f)?.l.length > 1 ? el("button", { cls: "bBloco", onclick: () => verItens(trechoDe(f)) }, "Ver as caixas") : null] : [el("span", {}, "Ração ", el("b", {}, AMANHA())), el("button", { cls: "bBloco", onclick: () => verItens(trechoDe(f)) }, "Bloco " + f.bloco)])));
    m.replaceChildren(f.gel ? itensDo({ l: [f] }) : emColunas(f.linhas, l => Blocos.tabelaRacao(f, l))); m.scrollTop = 0; if (pronta(f)) $("#quem h1").after(el("div", { cls: "ok" }, "✓ Pronta"));
  } else {
  paginas = encaixa(f); const tb = trechoDe(f); if (tb) $("#quem .dados")?.append(el("button", { cls: "bBloco", onclick: () => verItens(tb) }, "Bloco " + tb.t)); if (pronta(f)) $("#quem h1").after(...[el("div", { cls: "ok" }, "✓ Pronta"), f.muda && el("div", { cls: "depois" }, `A dieta mudou: vale ${P.amanha ? "no dia seguinte" : "a partir de amanhã"}`, el("button", { onclick: () => { if (confirm("Refazer agora com a dieta nova? Só faça isso se o responsável pelas dietas pediu.")) refazer(f); } }, "Refazer"))].filter(Boolean));
  }
  if (paginas.length > 1) $("#conta").textContent += ` · parte ${pag + 1} de ${paginas.length}`;
  const prox = fora ? volta : depois(f);
  px.replaceChildren(...(pag < paginas.length - 1 ? ["Mais refeições", el("small", {}, "desta mesma ficha")] : fora ? ["✓ Pronta", el("small", {}, urg.length ? "e preparar agora " + nome(urg[0]) : prox ? "e voltar para " + nome(prox) : "e voltar")] : urg.length ? ["Próxima ›", el("small", {}, "Preparar agora: " + nome(urg[0]))] : prox ? ["Próxima ›", el("small", {}, nome(prox))] : ["Terminar a lista"]));
  if (f.racao) enche(); // por último: o botão muda a altura do cabeçalho
}
const quantas = n => n > 1 ? n + " fichas" : n ? "1 ficha" : "nenhuma ficha";
// O responsável pediu na bancada: a dieta volta a faltar, já com a ficha nova.
function refazer(f) {
  const id = f.dieta || f.id; lista.filter(x => (x.dieta || x.id) === id && pronta(x)).forEach(x => marca(x, false)); lista = doDia(P.bancada);
  const n = lista.find(x => x.id === f.id) || lista.find(x => (x.dieta || x.id) === id); if (n && S.onde?.[qual()] === "fim") paraEm(n.id); pag = 0; poe({ id: n ? n.id : null, fora: !!n && parou() !== n, agora: null }); desenha();
}
function troca(o) { pag = 0; poe({ id: null, fora: false, agora: null, bloco: null, ...o }); desenha(); }
// Mão molhada costuma tocar duas vezes: o segundo toque logo em seguida não conta.
let ultimo = 0; const repetido = () => { const t = Date.now(), r = t - ultimo < 450; if (!r) ultimo = t; return r; };
function vai(f) { pag = 0; poe({ id: f ? f.id : null, fora: false, agora: null }); }
function anda(d) {
  if (repetido() || !lista.length || $("#dlg").open) return; acorda();
  const f = lista[pos], ja = urgentes().find(x => x.id === P.agora);
  if (ja) {
    if (d > 0 && pag < paginas.length - 1) pag++; else if (d > 0) { anota(ja, sumiu(ja), FEITA); return segue(); } else if (pag) pag--; else poe({ agora: null });
    return desenha();
  }
  const b = blocoNovo(f);
  if (d > 0 && b) guardaS({ vb: { ...S.vb, [qual()]: [...(S.vb?.[qual()] || []), b.k] } });
  else if (d > 0) {
    if (!f && urgentes().length) return segue();
    if (!f) { const r = faltam()[0]; if (!r) return indice(); paraEm(r.id); vai(r); }
    else if (pag < paginas.length - 1) pag++;
    else { marca(f, true); if (P.fora) vai(parou()); else { const p = depois(f); paraEm(p ? p.id : "fim"); vai(p); } if (urgentes().length) return segue(); }
  } else if (pag) pag--; else if (P.fora) vai(parou()); else if (!f) vai(lista[lista.length - 1]); else if (pos) vai(lista[pos - 1]); else return;
  desenha();
}
$("#bProx").onclick = () => anda(1); $("#bAnt").onclick = () => anda(-1);
addEventListener("keydown", e => {
  if (e.repeat || $("#dlg").open || /INPUT|BUTTON/.test(e.target.tagName) && [" ", "Enter"].includes(e.key) && !e.target.closest("#bAnt,#bProx")) return;
  const d = { " ": 1, Enter: 1, ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); anda(d); }
});

/* ---------- lista do dia ---------- */
// Abrir pela lista não tira a sequência do lugar, a não ser que ela já tenha acabado.
function abre(f) {
  const p = parou(); novas = false; $("#dlg").close(); pag = 0;
  if (!p && !pronta(f)) paraEm(f.id);
  poe({ id: f.id, fora: p ? p !== f : pronta(f), agora: null }); desenha();
}
function linha(f) {
  const p = parou(), aqui = p === f, ok = pronta(f), h = horaHoje(f), hora = f.gel ? AMANHA() : f.racao ? Blocos.inteiro(f.total) : h === "99" ? "" : h || (Ficha.trabalho(f, nDia(dia())).linhas.length ? AMANHA() : "já pronta"), { t, s } = Ficha.titulo(f);
  return el("div", { cls: "ir" + (ok ? " ok" : "") + (aqui ? " aqui" : "") },
    el("button", { cls: "marca", "aria-pressed": String(ok), "aria-label": (ok ? "Desmarcar " : "Marcar como pronta: ") + t, onclick: () => { marca(f, !ok); desenha(); if ($("#dlg").open) indice(true); } }),
    el("button", { cls: "nome", onclick: () => abre(f) }, el("span", {}, el("b", {}, t), el("small", {}, [f.vet && el("span", { cls: "tagv" }, "Veterinária "), f.muda && el("span", { cls: "tagm" }, P.amanha ? "Muda no dia seguinte " : "Muda amanhã "), aqui && el("span", { cls: "taga" }, "Parou aqui "), [s, Ficha.onde(f)].filter(Boolean).join(" · ")])), el("small", {}, hora)));
}
function expedicao(aberto) {
  const t = Ficha.expede([...lista, ...resto], nDia(dia())), tudo = t.flat(); if (!tudo.length) return null;
  const falta = tudo.filter(x => !situacao(x.f, x.l)).length;
  return el("details", { cls: "exped", open: aberto ?? (falta > 0 && faltam().length === lista.length) }, el("summary", {}, `${ONTEM()}, separar para expedição`, P.amanha ? null : el("small", {}, falta ? falta + " para conferir" : "✓ tudo conferido")),
    el("div", { cls: "turnos" }, t.map((l, k) => l.length ? el("section", { cls: k === 2 ? "semh" : "" }, el("h3", {}, Ficha.TURNOS[k]), l.map(porcao)) : null)),
    tudo.some(x => recente(x.f)) ? el("small", {}, "* Dieta ou recintos mudaram hoje: confira antes de separar.") : null);
}
function porcao({ f, l }) {
  const s = situacao(f, l), { t } = Ficha.titulo(f), ks = l.map(x => x.k), so = emQuais(f), poeS = v => () => {
    if (v === FALTA && s !== FALTA && s !== FEITA && f.recintos?.length > 1) return faltou(f, ks, () => { novas = true; desenha(); indice(true, true); }, () => indice(true, true));
    anota(f, ks, s === v || s === FEITA && v === FALTA ? 0 : v); if (v === FALTA && situacao(f, l) === FALTA) novas = true; desenha(); indice(true); };
  return el("div", { cls: "por s" + (s || 0) }, el("span", {}, el("b", {}, t + (recente(f) ? "*" : "")), el("small", {}, [s === FALTA ? "Preparar agora" : s === FEITA ? "✓ Preparada agora" : "", so && (s === FALTA || s === FEITA) ? so.join(", ") : "", Ficha.quais(l), so && (s === FALTA || s === FEITA) ? "" : Ficha.onde(f)].filter(Boolean).join(" · "))),
    P.amanha ? null : [["Achei", ACHEI], ["Não achei", FALTA]].map(([r, v]) => el("button", { cls: "v" + v, "aria-pressed": String(s === v || v === FALTA && s === FEITA), "aria-label": `${r}: ${t}`, onclick: poeS(v) }, r)));
}
// Na dieta de vários recintos, pergunta em quais faltou. vai: o que fazer depois; volta: se desistir.
function faltou(f, ks, vai, volta) {
  if (!(f.recintos?.length > 1)) { anota(f, ks, FALTA); return vai(); }
  const d = $("#dlg"), sim = new Set(); d.className = "faltou";
  const pronto = q => { anota(f, ks, FALTA, q); vai(); };
  const mostra = () => d.replaceChildren(el("h2", {}, Ficha.chamada(f) + ": em quais faltou?"), el("div", { cls: "recs" }, f.recintos.map(x => el("button", { cls: "rec", "aria-pressed": String(sim.has(x.r)), onclick: () => { sim.has(x.r) ? sim.delete(x.r) : sim.add(x.r); mostra(); } }, x.r))),
    el("div", { cls: "linha" }, el("button", { cls: "btn pri", disabled: !sim.size, onclick: () => pronto(sim.size < f.recintos.length ? f.recintos.map(x => x.r).filter(r => sim.has(r)) : null) }, sim.size ? `Preparar ${sim.size > 1 ? "estes " + sim.size : "este"}` : "Toque nos que faltam"), el("button", { cls: "btn", onclick: () => pronto(null) }, "Faltou em todos"), el("button", { cls: "btn", onclick: () => volta ? volta() : d.close() }, "Cancelar")));
  mostra(); if (!d.open) d.showModal();
}
let novas = false; // marcou "Não achei" com a Lista aberta: ao fechar, é a primeira coisa a fazer
function urgente(f) { poe({ agora: f.id }); pag = 0; novas = false; $("#dlg").close(); desenha(); }
$("#dlg").addEventListener("close", () => { const u = novas && urgentes()[0]; novas = false; if (u) urgente(u); });
function indice(fica, exped) {
  const d = $("#dlg"), y = $(".itens")?.scrollTop, aberto = exped ?? (fica ? $(".exped")?.open : undefined), falta = faltam().length, p = parou(), u = urgentes(); d.className = "indice";
  d.replaceChildren(el("div", { cls: "topo" }, el("h2", {}, P.bancada, el("small", {}, falta ? `falta${falta > 1 ? "m" : ""} ${falta} de ${lista.length}` : u.length ? "" : "tudo pronto")),
    u.length ? el("button", { cls: "btn pri agora", onclick: () => urgente(u[0]) }, "Preparar agora: " + Ficha.chamada(u[0])) : p ? el("button", { cls: "btn pri", onclick: () => { d.close(); vai(p); desenha(); } }, "Continuar em " + Ficha.chamada(p)) : null, botaoFechar(() => d.close())),
    el("div", { cls: "itens" }, expedicao(aberto), u.map(f => el("button", { cls: "ir urg", onclick: () => urgente(f) }, el("b", {}, Ficha.chamada(f)), el("span", {}, "Preparar agora"))), Blocos.tem(lista) ? trechos().map(t => [el("h3", { cls: "blT" }, el("span", {}, t.t, el("small", {}, [t.so && "só para adiantar", nBloco(t)].filter(Boolean).join(", "))), t.bloco ? el("button", { cls: "btn", onclick: () => verItens(t, () => indice(true)) }, "Itens") : null, t.bloco && !t.l.every(pronta) ? el("button", { cls: "btn", onclick: () => fazBloco(t) }, "Fazer bloco") : null), t.l.map(linha)]) : lista.map(linha)));
  if (!d.open) d.showModal();
  if (fica) $(".itens").scrollTop = y; else if (falta < lista.length) $(".itens .aqui")?.scrollIntoView({ block: "center" });
}
$("#bLista").onclick = () => indice();

/* ---------- motorista ----------
   As entregas do dia, por ponto de distribuição: as dietas da manhã e da tarde e o total do dia de volumosos, rações e frutas. Uma marca em cada uma, ou em todas do ponto. As marcas vão para a pasta (entregas.js). */
const MOTORISTA = "Motorista", asEntregas = () => Entregas.lista(inteiras(), Entregas.iso(dia()), nDia(dia()));
function telaMotorista(m) {
  const l = asEntregas(), t = Entregas.todas(l), sim = P.amanha ? {} : Entregas.marcas(), feitas = t.filter(x => sim[x.chave]).length, y = m.querySelector(".entrG") ? m.scrollTop : 0;
  $("#onde").replaceChildren("Entregas", el("span", {}, ` · ${P.amanha ? "amanhã, " : ""}${Ficha.NOMEDIA[nDia(dia())]}, ${dia().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`));
  $("#conta").textContent = !t.length || P.amanha ? "" : feitas < t.length ? `${feitas} de ${t.length} entregues` : "tudo entregue";
  $("#aviso").textContent = [window.EXEMPLO_FICHAS?.aviso, P.amanha && "Entregas de AMANHÃ", !P.amanha && Entregas.recado()].filter(Boolean).join(" · ");
  if (!t.length) return m.replaceChildren(el("div", { cls: "centro" }, el("h1", {}, "Nenhuma entrega neste dia")));
  const poeMarca = (cs, v) => { if (!Entregas.marca(cs, v)) alert("Não consegui guardar a marca neste aparelho."); desenha(); };
  const linha = x => { const f = sim[x.chave]; return el("button", { cls: "entr" + (x.levar ? " lev" : ""), "aria-pressed": String(!!f), disabled: !!P.amanha, onclick: () => poeMarca([x.chave], !f) }, el("i", {}), el("span", {}, el("b", {}, x.nome), el("small", {}, x.onde)), f ? el("em", {}, "Entregue ", f.h) : null); };
  // São centenas de entregas: cada ponto fica fechado, com a conta do que já foi, e abre um de cada vez.
  const ponto = (k, p) => { const id = k + p.s, ab = pontoAberto === id, falta = p.l.filter(x => !sim[x.chave]).map(x => x.chave), n = p.l.length - falta.length;
    return el("div", { cls: "entrG" + (ab ? " ab" : "") }, el("button", { cls: "entrP" + (falta.length || P.amanha ? "" : " ok"), "aria-expanded": String(ab), onclick: e => { const antes = e.currentTarget.getBoundingClientRect().top; pontoAberto = ab ? null : id; desenha(); const c = [...m.querySelectorAll(".entrP")].find(x => x.dataset.p === id); m.scrollTop += c.getBoundingClientRect().top - antes; }, "data-p": id }, el("b", {}, Entregas.sigla(p.s) ? el("span", { cls: "sigla" }, Entregas.sigla(p.s)) : null, p.s), el("span", {}, P.amanha ? String(p.l.length) : falta.length ? `${n} de ${p.l.length}` : "✓ tudo entregue"), icone("seta", "20")),
      ab ? [P.amanha || p.l.length < 2 || !falta.length ? null : el("button", { cls: "btn entrT", onclick: () => poeMarca(falta, true) }, n ? `Marcar as ${falta.length} que faltam`.replace(/^Marcar as 1 que faltam$/, "Marcar a que falta") : `Marcar todas (${falta.length})`), p.l.map(linha)] : null); };
  m.replaceChildren(el("div", { cls: "turnos" }, l.map(x => el("section", {}, el("h3", {}, x.t), x.pontos.map(p => ponto(x.t, p)))),
    Entregas.temLevar(Entregas.iso(dia())) ? null : el("p", { cls: "semh" }, "Sem a lista de volumosos, rações e frutas deste dia. Ela chega quando alguém abre a Formulação ou o Painel no computador, com internet."))); m.scrollTop = y;
}
let pontoAberto = null, vaiEntregas; Entregas.liga({ avisa: () => { if (P.bancada === MOTORISTA) desenha(); }, pede: () => { clearTimeout(vaiEntregas); vaiEntregas = setTimeout(() => { if (!window.EXEMPLO_FICHAS) Nuvem.entregas(); }, 1200); } });

/* ---------- primeira vez e menu ---------- */
function inicio() {
  const con = Nuvem.conectado(), es = Nuvem.estado(), c = (t, ...x) => el("div", { cls: "centro" }, el("h1", {}, t), ...x);
  if (!Nuvem.disponivel()) return c("Fichas de preparo", el("p", {}, navigator.onLine ? "Abrindo…" : "Sem internet. Conecte para buscar as fichas pela primeira vez."));
  if (!con) return c("Fichas de preparo", el("p", {}, "Entre com a conta Microsoft deste aparelho. Só é preciso na primeira vez."), el("button", { cls: "btn pri", onclick: () => Nuvem.entrar() }, "Entrar"));
  if (es.t === "Pasta não encontrada") return pedeLink(c);
  if (es.erro) return c(es.t, el("button", { cls: "btn pri", onclick: () => Nuvem.sincronizar() }, "Tentar de novo"));
  if (es.t !== "Atualizado") return c("Buscando as fichas…", el("p", {}, "Na primeira vez demora um pouco."));
  return c("Nenhuma ficha liberada ainda", el("p", {}, "As fichas aparecem aqui quando a dieta é liberada para a bancada."), el("button", { cls: "btn", onclick: () => Nuvem.sincronizar() }, "Procurar de novo"));
}
function pedeLink(c) {
  const i = el("input", { type: "url", placeholder: "https://1drv.ms/…", "aria-label": "Link da pasta Dietas", value: P.link || "" });
  return c("Falta o link da pasta", el("p", {}, `A conta ${Nuvem.quem()} não tem a pasta das dietas. Cole aqui o link de compartilhamento da pasta Dietas do OneDrive.`), i, el("button", { cls: "btn pri", onclick: () => { poe({ link: i.value.trim() }); Nuvem.sincronizar(); } }, "Usar este link"), " ", el("button", { cls: "btn", onclick: () => Nuvem.entrar() }, "Trocar de conta"));
}
function menu() {
  const d = $("#dlg"), fecha = f => () => { d.close(); f && f(); }, c = cofre(), es = Nuvem.estado(), dias = o => el("button", { cls: "btn", "aria-pressed": String(!!P.amanha === o), onclick: fecha(() => troca({ amanha: o })) }, o ? "Amanhã" : "Hoje");
  const item = (ic, t, f) => el("button", { cls: "btn mi", onclick: f }, icone(ic, "26"), el("span", {}, t), icone("seta", "20"));
  d.className = "menu"; d.replaceChildren(el("div", { cls: "topo" }, el("h2", {}, "Menu"), botaoFechar(fecha())), Versao.nova ? el("div", { cls: "linha" }, el("button", { cls: "btn pri", onclick: Versao.aplica }, "Versão nova do app: Atualizar")) : "",
    el("div", { cls: "linha" }, dias(false), dias(true)),
    item("trocar", "Trocar bancada", fecha(() => troca({ bancada: null }))), item("imprimir", "Imprimir", fecha(Impressao.abre)), Acesso.temInicio() ? item("inicio", "Início", () => { location.href = "inicio.html"; }) : "",
    window.EXEMPLO_FICHAS ? "" : el("div", { cls: "estado" }, el("button", { cls: "btn", onclick: fecha(() => Nuvem.conectado() ? Nuvem.sincronizar() : Nuvem.entrar()) }, comIcone("atualizar", Nuvem.conectado() ? "Atualizar agora" : "Entrar na conta")), el("span", {}, [es.t, c.lida && "última atualização " + new Date(c.lida).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · "))));
  // Só quem cuida das dietas sabe se foram apagadas mesmo; por isso fica aqui, e com pergunta.
  const s = !window.EXEMPLO_FICHAS && Nuvem.sumico();
  if (s) d.append(el("div", { cls: "linha" }, el("button", { cls: "btn", onclick: () => { if (confirm(`Tirar deste aparelho as ${s.n} fichas que sumiram da pasta? Só faça isso se o responsável pelas dietas confirmou.`)) { tirar = true; d.close(); Nuvem.sincronizar(); } } }, `Tirar as ${s.n} fichas que sumiram`)));
  d.showModal();
}
let tirar = false; // vale para uma atualização só
$("#bMenu").onclick = menu;
$("#bInicio").prepend(icone("inicio"), " "); $("#bInicio").onclick = () => { location.href = "inicio.html"; }; $("#bInicio").classList.toggle("hidden", !Acesso.temInicio()); Acesso.faixa();

/* ---------- atualização e tela acesa ---------- */
let trava = null;
async function acorda() { if (trava || document.visibilityState !== "visible") return; try { trava = await navigator.wakeLock.request("screen"); trava.addEventListener("release", () => { trava = null; }); } catch { /* o aparelho não deixa: vale o tempo de tela dele */ } }
// Dia novo: a lista recomeça, no dia de hoje.
function viraDia() { const h = diaTxt(new Date()); if (P.hoje !== h) { const o = new Date(); o.setDate(o.getDate() - 1); const ontem = P.hoje === diaTxt(o) ? Object.entries(S.f || {}).filter(([k]) => !k.endsWith(" amanhã")).flatMap(([, x]) => Object.values(x)) : []; poe({ hoje: h, amanha: false, id: null, fora: false, agora: null, bloco: null }); pag = 0; S = {}; guardaS({ ontem }); return true; } }
const ponte = {
  instituicao: Instituicao,
  aoMudar: () => { const c = JSON.stringify([Nuvem.estado(), Nuvem.conectado(), Nuvem.disponivel()]); if (c !== ponte.ja) { ponte.ja = c; if (!todas().length || Nuvem.estado().t !== "Atualizando…") desenha(); } },
  fichas: {
    link: () => P.link || "", guardadas: () => cofre().f, podeTirar: () => tirar,
    recebe(f) { tirar = false; const c = { lida: new Date().toISOString(), f }; memoria = guarda.por("fichas", c) ? null : c; desenha(); Impressao.refaz(); },
    // O login vence. Renova sozinho, no máximo uma vez a cada 6 horas; se não der, as fichas guardadas continuam na tela.
    expirou(conta) { if (Date.now() - (P.renovou || 0) > 216e5) { poe({ renovou: Date.now() }); Nuvem.entrar(conta); } }
  }
};
Impressao.liga({
  fichas: inteiras, bancadas, bancada: () => P.bancada === MOTORISTA ? null : P.bancada, aberta: () => lista[pos] && inteiras().find(x => x.id === (lista[pos].dieta || lista[pos].id)),
  situacao: () => { const l = cofre().lida; return l ? "Dietas atualizadas em " + new Date(l).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) + "." : ""; },
  atualiza() { if (!window.EXEMPLO_FICHAS && Nuvem.conectado()) Nuvem.sincronizar(); }
});
viraDia(); desenha(); acorda(); addEventListener("offline", () => { if (P.bancada === MOTORISTA) desenha(); });
let gira; addEventListener("resize", () => { clearTimeout(gira); gira = setTimeout(desenha, 150); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { acorda(); if (viraDia()) desenha(); if (!window.EXEMPLO_FICHAS) Nuvem.sincronizar(); } });
if (!window.EXEMPLO_FICHAS) {
  setInterval(() => { if (viraDia()) { if (Versao.nova) return Versao.aplica(); desenha(); } Nuvem.sincronizar(); }, 3e5);
  Versao.inicia();
  Nuvem.iniciar(ponte);
}
