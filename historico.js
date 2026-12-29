"use strict";
// Histórico de atualizações da dieta. Só entra o que foi liberado para a bancada: cada liberação é comparada com a anterior e vira um registro.
// Fica no arquivo da própria dieta, em três campos que a dieta aberta (D) não carrega:
//   historico: [{ id, em, por, mudou: ["Alfafa: 19% para 22,5%"], motivo, primeira, trat }]. trat: o que mudou para o tratador (Painel.mudouOferta), só se mudou
//   ref: a dieta como foi liberada pela última vez ou, antes da primeira liberação, como veio da ficha antiga. É com ela que se compara.
//   alt: { id do registro: [{ em, por, texto, naoValeu }] }, o que o responsável técnico alterou. O registro original não muda.
//   herdado { nome: a dieta do grupo, l: [registro como aparecia lá] }, só na dieta de um animal que saiu de um grupo (propria.js).
// Os registros das fichas antigas ficam em "Fichas antigas.json", na pasta de dados, só para leitura:
//   { versao: 1, registros: { id da dieta: [[data, texto]] }, bases: { id da dieta: como ela veio da ficha } }
// O id de um registro antigo é "a" e a posição dele na lista: nunca mude a ordem nesse arquivo.
const Historico = (() => {
  const DA_DIETA = ["nome", "animal", "especie", "setor", "recinto", "recintos", "individual", "bancada", "bloco", "vet", "peso", "animais", "taxa", "tmb", "ajuste", "kcalFixa", "modelo", "recom", "precisao", "obs", "refeicoes", "ordem"];
  const DO_ITEM = ["alimento", "inc", "come", "precisao", "gUn", "presas", "corte", "grade", "vespera", "tratador", "parte", "medidor", "medidorAte"];
  const so = (o, ks) => Object.fromEntries(ks.filter(k => o[k] != null && o[k] !== "").map(k => [k, structuredClone(o[k])]));
  const resume = d => ({ ...so(d, DA_DIETA), itens: d.itens.map(i => so(i, DO_ITEM)) });
  const daFicha = id => /^f.{10,}$/.test(id); // ids das dietas que vieram das fichas antigas; as criadas no app começam pela hora
  const antigos = leitura("antigos", {});

  // A dieta d como foi liberada. Até a v73, ref não guardava os medidores: eles vêm da ficha liberada, para não aparecerem de novo como mudança.
  const base = d => { const m = d.ficha?.medR; return !d.ref || !m ? d.ref : { ...d.ref, itens: d.ref.itens.map(i => i.medidor || !m[i.alimento] ? i : { ...i, medidor: Object.keys(m[i.alimento].m) }) }; };

  // Antes da primeira mudança em uma dieta que veio das fichas, guarda como ela era.
  const comBase = d => d.ref ? { ...d, ref: base(d) } : !daFicha(d.id) ? d : { ...d, ref: antigos().bases?.[d.id] || resume(arruma(d)) };
  // O que a dieta guardada tem de histórico, para acompanhar a nova versão dela.
  const leva = (antes, d) => { const { historico, ref, alt, herdado } = antes ? comBase(antes) : {}; return { historico, ref, alt, ...(herdado && { herdado }), ...(d?.saiuDe && !d.saiuDe.em && Propria.herda(d)) }; };

  /* ---------- o que mudou ---------- */
  const lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "";
  const curto = t => t.length > 160 ? t.slice(0, 157) + "…" : t;
  // Cada refeição de antes e a que corresponde a ela agora: a de mesmo horário ou, se nenhuma tem, a que sobrou na mesma ordem.
  function pares(a, b) {
    const livres = b.map((_, k) => k), par = a.map(() => null), casa = f => a.forEach((o, k) => { if (par[k] != null) return; const z = livres.find(j => f(o, b[j], k, j)); if (z != null) { par[k] = z; livres.splice(livres.indexOf(z), 1); } });
    const t = o => o.tipo || "", h = (o, c) => o[c] || "";
    casa((o, n) => t(o) === t(n) && h(o, "prep") === h(n, "prep") && h(o, "oferta") === h(n, "oferta"));
    casa((o, n) => t(o) === t(n) && (h(o, "prep") && h(o, "prep") === h(n, "prep") || h(o, "oferta") && h(o, "oferta") === h(n, "oferta")));
    casa((o, n) => t(o) === t(n)); return { par, novas: livres };
  }
  // Como a dieta é vista por quem lê: nomes, dias e quantidades já resolvidos.
  const olha = d => comDieta(d, () => { const r = calcula(), an = +d.animais || 1; return { d, seq: Manejo.sequencia(), kcal: energia(), dia: r && Manejo.media(r.pesado / an),
    rot: d.refeicoes.map((_, k) => Manejo.rot(k) + (d.refeicoes[k].tipo ? "" : " refeição")), its: d.itens.filter(i => i.inc > 0).map(i => ({ i, nome: Manejo.nomeItem(i), cat: ALIM[i.alimento]?.["Grupo alimentar"], pct: pctTela(+i.inc), forma: Manejo.forma(i), grade: Manejo.grade(i), parte: Manejo.partes(i) })), dir: d.refeicoes.map((_, k) => Manejo.fixos(k).filter(i => i.direto.g > 0).map(i => ({ i, nome: Manejo.nomeItem(i), q: Manejo.textoDireto(i.direto), dias: Manejo.rotDias(i.direto.dias), forma: Manejo.forma(i) }))) }; });
  const tams = i => ["PP", "P", "M", "G"].filter(k => i.medidor?.includes(k)).join(" e "); // sempre na mesma ordem, para a ordem dos toques não virar mudança
  function compara(ref, agora) {
    // O peso do feixe muda com a entrega: não é uma mudança da dieta.
    const cheia = d => Medidas.acerta(Manejo.normaliza({ ...nova(), ...structuredClone(d), itens: d.itens.map(i => ({ ...structuredClone(i), alimento: nomeAtual(i.alimento) })) }), true);
    const a = olha(cheia(ref)), b = olha(cheia(agora)), l = [], diz = (rot, x, y, vazio = "em branco") => { if (x !== y) l.push(`${rot}: ${x || vazio} para ${y || vazio}`); };
    // Alimentos
    const falta = a.its.filter(x => !b.its.some(y => y.i.alimento === x.i.alimento)), entra = b.its.filter(y => !a.its.some(x => x.i.alimento === y.i.alimento));
    for (const y of entra) { const k = falta.findIndex(x => x.cat === y.cat && x.pct === y.pct); if (k < 0) l.push(`${y.nome}: entrou, ${y.pct}`); else l.push(`${y.nome}: entrou no lugar de ${falta.splice(k, 1)[0].nome}, ${y.pct}`); }
    falta.forEach(x => l.push(`${x.nome}: saiu (era ${x.pct})`));
    const juntos = b.its.flatMap(y => { const x = a.its.find(q => q.i.alimento === y.i.alimento); return x ? [[x, y]] : []; });
    juntos.forEach(([x, y]) => diz(y.nome, x.pct, y.pct));
    juntos.forEach(([x, y]) => diz(`${y.nome}, quanto come`, (x.i.come || 100) + "%", (y.i.come || 100) + "%"));
    // Animal e quantidade
    const A = a.d, B = b.d, txt = v => String(v ?? "").trim(), kcal = v => v > 0 ? nf(v) + " kcal" : "", mod = v => MODELOS.find(m => m[0] === v)?.[1] || v;
    diz("Peso do animal", A.peso ? nf(+A.peso, 3) + " kg" : "", B.peso ? nf(+B.peso, 3) + " kg" : ""); const varios = d => d.recintos ? Recintos.resumo(d.recintos) : "";
    if (A.recintos && B.recintos && !A.individual !== !B.individual) l.push(B.individual ? "Passou a ser individual, com a porção pelo peso de cada animal" : "Voltou a ter a mesma porção para todos"); else if (A.recintos && B.recintos) l.push(...Recintos.diferenca(A.recintos, B.recintos, A.setor, B.setor)); else if (A.recintos || B.recintos) l.push(B.recintos ? `Passou a valer para vários recintos: ${varios(B)} (${B.recintos.map(x => `${Recintos.rotulo(x)}: ${x.n}${x.setor ? ` no ponto de distribuição ${x.setor}` : ""}`).join(", ")})` : `Voltou a ser de um recinto só, com ${Recintos.nAnimais(+B.animais || 1)} (era ${varios(A)})`); else diz("Número de animais", txt(+A.animais || 1), txt(+B.animais || 1));
    diz("Energia necessária por dia, por animal", kcal(a.kcal), kcal(b.kcal)); diz("Total por dia, por animal", a.dia, b.dia);
    diz("Fórmula de energia", mod(A.modelo), mod(B.modelo)); diz("Recomendação de nutrientes", A.recom, B.recom);
    // Refeições
    const { par, novas } = pares(A.refeicoes, B.refeicoes), ha = o => [o.prep && "preparo " + o.prep, o.oferta && "oferta " + o.oferta].filter(Boolean).map(t => ", " + t).join(""), quem = (v, k) => { const n = [...v.its.filter(x => x.grade[k].length).map(x => x.nome), ...v.dir[k].map(x => `${x.nome} (${x.q}, ${x.dias})`)]; return n.length ? ", com " + lista(n) : ""; };
    const vs = o => o.porAnimal ? "1 por animal" : txt(+o.vasilhas || 1);
    novas.forEach(k => l.push(`${b.rot[k]}: entrou${ha(B.refeicoes[k])}${quem(b, k)}`)); par.forEach((z, k) => { if (z == null) l.push(`${a.rot[k]} de antes: saiu${ha(A.refeicoes[k])}`); });
    par.forEach((z, k) => {
      if (z == null) return; const o = A.refeicoes[k], n = B.refeicoes[z], r = b.rot[z];
      diz(`${r}, preparo`, o.prep, n.prep); diz(`${r}, oferta`, o.oferta, n.oferta); diz(`${r}, vasilhas`, vs(o), vs(n));
      const da = a.dir[k], db = b.dir[z], de = (l, x) => l.find(y => y.i.alimento === x.i.alimento);
      db.filter(y => !de(da, y)).forEach(y => l.push(`${y.nome}, ${r}: entrou, ${y.q}, ${y.dias}`)); da.filter(x => !de(db, x)).forEach(x => l.push(`${x.nome}, ${r}: saiu (era ${x.q}, ${x.dias})`));
      db.forEach(y => { const x = de(da, y), t = `${y.nome}, ${r}`; if (!x) return; diz(t, x.q, y.q); diz(t, x.dias, y.dias); diz(`${t}, forma de preparo`, x.forma, y.forma);
        if (!x.i.tratador !== !y.i.tratador) l.push(`${t}: ${y.i.tratador ? "passou a ser oferecido direto pelo tratador" : "voltou a ser preparado na cozinha"}`); else if (!y.i.tratador && !x.i.vespera !== !y.i.vespera) l.push(`${t}: ${y.i.vespera ? "passou a ser preparado" : "não é mais preparado"} na véspera`); });
      juntos.forEach(([x, y]) => { const p = x.grade[k], q = y.grade[z], v = i => !!i.vespera, coz = !x.i.tratador && !y.i.tratador; if (p.join() !== q.join()) l.push(`${y.nome}, ${r}: ` + (!p.length ? "entrou, " + Manejo.rotDias(q) : !q.length ? "saiu" : `${Manejo.rotDias(p)} para ${Manejo.rotDias(q)}`));
        const va = v(x.i) && x.i.vespera.includes(k), vb = v(y.i) && y.i.vespera.includes(z); if (coz && va !== vb && p.length && q.length) l.push(`${y.nome}, ${r}: ${vb ? "passou a ser preparado" : "não é mais preparado"} na véspera`); });
    });
    juntos.forEach(([x, y]) => {
      if (!x.i.tratador !== !y.i.tratador) l.push(`${y.nome}: ${y.i.tratador ? "passou a ser oferecido direto pelo tratador" : "voltou a ser preparado na cozinha"}`);
      const p = v => v.parte ? v.parte.map((f, k) => f > 0 ? `${v.rot[k].replace(" refeição", "")} ${nf(f * 100)}%` : "").filter(Boolean).join(", ") : "", q = [p({ ...x, rot: a.rot }), p({ ...y, rot: b.rot })];
      diz(`${y.nome}, divisão entre as refeições`, q[0], q[1], "partes iguais"); diz(`${y.nome}, forma de preparo`, x.forma, y.forma);
      const u = i => i.presas ? `${Ficha.conta(i.presas, "presa")} em cada porção` : i.gUn > 0 ? `${Medidas.nome(y.i.alimento, i.gUn)} de ${peso(i.gUn, .1)}` : ""; diz(`${y.nome}, medidor para o preparador`, tams(x.i), tams(y.i), "só em gramas"); const ate = i => i.medidor && i.medidorAte != null ? `mais de ${nf(i.medidorAte * 100)}% além da dieta` : ""; if (x.i.medidor && y.i.medidor) diz(`${y.nome}, na balança`, ate(x.i), ate(y.i), "nenhuma"); diz(`${y.nome}, servido em`, u(x.i), u(y.i), "gramas");
      const s = i => i.precisao ? `${rotP(i.precisao)} em ${rotP(i.precisao)}` : ""; diz(`${y.nome}, pesar de`, s(x.i), s(y.i), "igual ao geral");
    });
    diz("Pesar de", `${rotP(+A.precisao)} em ${rotP(+A.precisao)}`, `${rotP(+B.precisao)} em ${rotP(+B.precisao)}`);
    diz(A.animal == null && B.animal == null ? "Nome" : "Nome do animal", txt(Nomes.animal(A)), txt(Nomes.animal(B))); diz("Nome comum", txt(Nomes.comum(A)), txt(Nomes.comum(B))); diz("Nome científico", txt(Nomes.cientifico(A)), txt(Nomes.cientifico(B)));
    [["Ponto de distribuição", "setor"], ["Recinto", "recinto"], ["Bancada", "bancada"], ["Bloco", "bloco"]].forEach(([r, k]) => { if (k !== "recinto" || !A.recintos && !B.recintos) diz(r, txt(A[k]), txt(B[k])); });
    const comuns = (v, w) => v.seq.filter(n => w.seq.includes(n)).join("|"); if ((A.ordem || B.ordem) && comuns(a, b) !== comuns(b, a)) l.push(`Ordem dos itens na ficha: ${B.ordem ? "alterada" : "voltou à automática"}`);
    if (!!A.vet !== !!B.vet) l.push(B.vet ? "Está na Veterinária" : "Saiu da Veterinária");
    if (A.recintos && B.recintos) { const p = Recintos.par(A.recintos, B.recintos); B.recintos.forEach(x => { const y = p.de(x); if (y) diz(`Observação de ${Recintos.rotulo(x)}`, txt(y.obs), txt(x.obs), "nenhuma"); }); }
    if (txt(A.obs) !== txt(B.obs)) l.push(txt(B.obs) ? `Observações: ${curto(txt(B.obs).replace(/\s+/g, " "))}` : "Observações: retiradas");
    return l;
  }

  /* ---------- registro, ao liberar ---------- */
  let motivo = { id: null, t: "" };
  const campoMotivo = (id = D.id) => el("label", { cls: "c motivo" }, "Motivo da mudança (opcional)", el("input", { "data-f": "motivo", value: motivo.id === id ? motivo.t : "", autocomplete: "off", maxlength: 300, placeholder: "Vai para o histórico", oninput: e => motivo = { id, t: e.target.value } }));
  // A ficha sem o que vem de Configurações e não muda a quantidade.
  const semNomes = f => ({ ...f, refeicoes: f.refeicoes.map(o => ({ ...o, itens: o.itens.map(({ nu, pr, ...i }) => ({ ...i, ...(pr && { pr: pr.n }) })) })) });
  // Os campos que a liberação acrescenta à dieta. antes: a versão guardada; fichaAntes: a que estava na bancada.
  function libera(antes, fichaAntes) {
    const h = leva(antes, D), primeira = !h.historico?.length, mudou = h.ref ? compara(h.ref, D) : [], t = motivo.id === D.id ? motivo.t.trim() : "";
    // Sem mudança na dieta, mas com outras quantidades: o Banco mudou desde a última liberação.
    if (!mudou.length && !primeira && fichaAntes && !Ficha.igual(fichaAntes, D.ficha)) mudou.push(Ficha.igual(semNomes(fichaAntes), semNomes(D.ficha)) ? "Nomes das unidades ou tamanhos das presas atualizados, como em Configurações" : "Quantidades recalculadas com o Banco e as medidas atuais");
    const trat = h.ref && fichaAntes ? Painel.mudouOferta({ ...antes, ref: h.ref, ficha: fichaAntes }, D, D.ficha) : [];
    mudou.push(...trat.filter(x => x.a !== x.b).map(x => `Oferta do tratador, ${x.r ? x.r + ", " : ""}${x.nome}: ${x.a && x.b ? `${x.a} para ${x.b}` : x.b ? "entrou, " + x.b : `saiu (era ${x.a})`}`));
    if (primeira || mudou.length || t) h.historico = [...(h.historico || []), { id: Date.now().toString(36), em: D.ficha.liberada, por: Nuvem.quem(), mudou, ...(t && { motivo: t }), ...(primeira && { primeira: true }), ...(trat.length && { trat }) }];
    h.ref = resume(D); return h;
  }
  // Volumosos marcados pelo app em uma dieta já liberada: vira um registro, e a próxima liberação não os aponta de novo.
  // O registro não leva hora nem nome de quem abriu o app: dois aparelhos que façam a mesma marca gravam o mesmo conteúdo, sem conflito.
  function poeTratador(d, nomes) {
    if (!d.historico?.length || !nomes.length) return d;
    const { id, em } = d.historico.at(-1);
    d.historico.push({ id: id + "t", em: em > PEDIDO ? em : PEDIDO, por: "", mudou: nomes.map(n => `${n}: passou a ser oferecido direto pelo tratador`), motivo: "Marcado pelo app em todos os volumosos" });
    d.ref?.itens.forEach(Manejo.doTratador); return d;
  }
  const PEDIDO = "2026-12-23T23:18:53.000Z"; // quando o responsável técnico pediu a marca em todas
  const liberou = () => { motivo = { id: null, t: "" }; };

  /* ---------- tela ---------- */
  let aberto = null, todos = false, editando = null, filtro = {}; // aberto: id da dieta com o histórico à vista; editando: { id do registro, texto, nao }; filtro: { d: id da dieta, a: animal, geral }
  // Hoje só o responsável técnico usa o app. Quando houver perfis, é aqui que se confere se a pessoa pode alterar.
  const podeAlterar = () => Acesso.aprova();
  const VALIDA = /^\d{4}-\d\d-\d\d$/, dia = t => VALIDA.test(t) ? t.split("-").reverse().join("/") : t ? `${t} (data como estava na ficha)` : "Sem data na ficha";
  // Do mais novo para o mais antigo. Os antigos sem data certa ficam onde estavam na ficha.
  function registros(d) {
    const alt = r => ({ ...r, alt: d.alt?.[r.id]?.at(-1) });
    const novos = (d.historico || []).map(r => alt({ id: r.id, quando: Ficha.data(r.em), por: r.por, direto: r.direto, titulo: r.direto === "saiu" ? "Um animal passou a ter dieta própria" : r.direto === "saiuRec" ? "Um recinto passou a ter dieta própria" : r.direto === "setor" ? "Ponto de distribuição, direto para a bancada" : r.direto === "proporcao" ? "Proporção mudada no Painel, direto para a bancada" : r.direto ? "Recintos e número de animais, direto para a bancada" : r.primeira && d.herdado ? "Primeira liberação da dieta própria" + (r.mudou.length ? ", comparada com a do grupo" : "") : r.primeira ? "Primeira liberação no app" + (r.mudou.length ? ", comparada com a ficha antiga" : "") : "", texto: r.mudou.join("\n"), motivo: r.motivo }));
    let ult = ""; const velhos = (antigos().registros?.[d.id] || []).map(([data, texto], k) => { if (VALIDA.test(data)) ult = data; return { ordem: ult, k, ...alt({ id: "a" + k, quando: dia(data), duvida: !VALIDA.test(data), texto, antigo: true }) }; });
    return [...novos.reverse(), ...velhos.sort((a, b) => b.ordem.localeCompare(a.ordem) || b.k - a.k), ...(d.herdado?.l || []).map(r => alt({ ...r, grupo: d.herdado.nome }))];
  }

  /* ---------- só um animal do grupo ---------- */
  // De quem é a mudança: "Fulano: peso de…". O que não é de animal nenhum é da dieta toda. nomes: os que estão na lista hoje.
  const DO_BICHO = /^(.+?): (?:entrou, \d[\d.]* anima|saiu$|saiu e agora |peso de |setor de |agora é |na bandeja sai |de .+ para )/;
  function deQuem(t, nomes) {
    const m = /^Observação de (.+?): /.exec(t) || DO_BICHO.exec(t); if (m && !/ de antes$|^Observações$/.test(m[1])) return m[1];
    const [q, ...resto] = t.split(": "); return resto.length && Propria.partes(q).some(p => nomes.has(Propria.ch(p))) ? q : "";
  }
  const nomesDe = d => (d.recintos || []).flatMap(Propria.bichos).map(b => b.a);
  // Os registros dele, com as linhas que são dele em ver. geral: também as mudanças da dieta toda, desde que ele entrou na lista. Acompanha as trocas de nome.
  // rec: quando é um recinto, e a é o que sai na bandeja; as linhas dos outros recintos também não são dele.
  function deUm(l, d, a, geral, rec) {
    const ch = Propria.ch, atuais = new Set([...nomesDe(d), ...(rec ? d.recintos.map(Recintos.rotulo) : [])].filter(Boolean).map(ch)), eu = new Set([ch(a)]), meu = q => Propria.partes(q).some(p => eu.has(ch(p))); let entrou = false;
    return l.flatMap(r => {
      let agora = false; const texto = r.alt ? r.alt.texto : r.texto, ver = texto.split("\n").filter(Boolean).filter(t => {
        const q = deQuem(t, new Set([...atuais, ...eu])); if (!q) return geral && !entrou;
        const novo = /: agora é (.+)$/.exec(t); if (novo && meu(novo[1])) eu.add(ch(q)); if (!meu(q)) return false;
        const antes = /: na bandeja sai o \w+, e não mais (.+)$/.exec(t); if (antes) eu.add(ch(antes[1])); if (/: entrou, \d/.test(t)) agora = true; return true;
      });
      const vai = ver.length || !texto && geral && !entrou; entrou ||= agora; return vai ? [{ ...r, ver: ver.join("\n") }] : [];
    });
  }
  // Para a dieta própria: o que valeu para ele no grupo, como aparece hoje, com as alterações do responsável técnico.
  const doAnimal = (d, b) => deUm(registros(d), d, b.rec ? b.t : b.a, true, b.rec).map(({ id, quando, por, direto, titulo, motivo, antigo, duvida, alt, ver, grupo, nao, rt }) => ({ id: "g" + id, quando, texto: ver, ...(por && { por }), ...(direto && { direto }), ...(titulo && { titulo }), ...(motivo && { motivo }), ...(antigo && { antigo }), ...(duvida && { duvida }), ...((alt ? alt.naoValeu : nao) && { nao: true }), ...((alt || rt) && { rt: alt ? alt.em : rt }) }));
  // Quem dá para escolher no filtro: os da lista de hoje e os que saíram dela.
  function nomesNoFiltro(d, l) {
    const hoje = [...new Set(nomesDe(d))].sort((a, b) => a.localeCompare(b, "pt")); if (!hoje.length) return { hoje, foram: [] };
    const tem = new Set([...hoje, ...d.recintos.map(x => x.r)].map(Propria.ch)), foram = new Map(); l.forEach(r => (r.alt ? r.alt.texto : r.texto).split("\n").forEach(t => { const m = /^(.+?): saiu(?:$| e agora )/.exec(t); if (m && !/ de antes$/.test(m[1])) Propria.partes(m[1]).slice(/, | e /.test(m[1]) ? 1 : 0).forEach(p => { if (!tem.has(Propria.ch(p))) foram.set(Propria.ch(p), p); }); }));
    return { hoje, foram: [...foram.values()].sort((a, b) => a.localeCompare(b, "pt")) };
  }
  function altera(r, texto, naoValeu) {
    const id = D.id, igual = texto === r.texto && !naoValeu === !r.nao;
    if (!trocaNaLista(id, x => { const alt = { ...x.alt }; if (igual) delete alt[r.id]; else alt[r.id] = [...(alt[r.id] || []), { em: new Date().toISOString(), por: Nuvem.quem(), texto, ...(naoValeu && { naoValeu: true }) }]; return [{ ...x, alt, pend: true }]; })) return toast("Não consegui salvar neste navegador.");
    editando = null; desenha(); toast(igual ? "Registro de volta ao original." : "Registro alterado."); Nuvem.sincronizar();
  }
  const linhas = t => t.split("\n").filter(Boolean).map(x => el("div", {}, x));
  function linha(r, fixo) {
    const a = r.alt, texto = a ? a.texto : r.texto, nao = a ? a.naoValeu : r.nao;
    if (editando?.id === r.id) return el("div", { cls: "reg" }, el("b", {}, r.quando),
      el("textarea", { "data-f": "regTexto", "aria-label": "Texto do registro", rows: Math.min(8, Math.max(2, editando.texto.split("\n").length)), oninput: e => editando.texto = e.target.value }, editando.texto),
      el("label", { cls: "chk" }, el("input", { type: "checkbox", "data-f": "regNao", checked: editando.nao, onchange: e => editando.nao = e.target.checked }), "Esta mudança não valeu na prática"),
      el("div", { cls: "botoes" }, el("button", { cls: "btn pri", "data-f": "regSalva", onclick: () => altera(r, editando.texto.trim(), editando.nao) }, "Salvar alteração"), el("button", { cls: "btn", onclick: () => { editando = null; desenha(); } }, "Cancelar")));
    return el("div", { cls: "reg" + (nao ? " nao" : "") },
      el("div", { cls: "regCab" }, el("b", { cls: r.duvida ? "duvida" : "" }, r.quando), el("span", { cls: "muted" }, r.antigo ? "Ficha antiga" : r.por ? (r.direto ? "Por " : "Liberada por ") + r.por : ""), r.grupo ? el("span", { cls: "doGrupo" }, "Da dieta do grupo ", r.grupo) : null,
        podeAlterar() && fixo ? el("button", { cls: "lnk", "data-f": "reg" + r.id, "aria-label": "Alterar o registro de " + r.quando, onclick: () => { editando = { id: r.id, texto, nao: !!nao }; desenha(); $('[data-f="regTexto"]').focus({ preventScroll: true }); } }, "Alterar") : null),
      nao ? el("span", { cls: "selo" }, "Não valeu na prática") : null, r.titulo ? el("div", { cls: "regTit" }, r.titulo) : null,
      el("div", { cls: "regTxt" }, linhas(r.ver ?? texto)), r.motivo ? el("div", {}, el("b", {}, "Motivo: "), r.motivo) : null,
      a ? el("div", { cls: "muted" }, `Alterado pelo RT em ${Ficha.data(a.em)}. `, a.texto !== r.texto ? el("details", {}, el("summary", {}, "Ver o original"), linhas(r.texto || "Sem texto")) : null) : r.rt ? el("div", { cls: "muted" }, `Alterado pelo RT em ${Ficha.data(r.rt)}.`) : null);
  }
  function cartao() {
    const salva = olhaSalva(D.id), d = salva || D.saiuDe && { ...D, ...leva(null, D) }, l = d ? registros(d) : [], ab = aberto === D.id, n = l.length;
    const quem = ab ? nomesNoFiltro(d, l) : { hoje: [], foram: [] }, a = filtro.d === D.id && [...quem.hoje, ...quem.foram].includes(filtro.a) ? filtro.a : "", f = a ? deUm(l, d, a, filtro.geral) : l, vistos = todos ? f : f.slice(0, 10);
    const op = x => el("option", { value: x, selected: x === a }, x), poe = x => { filtro = { d: D.id, a, geral: filtro.geral, ...x }; todos = false; editando = null; desenha(); };
    return el("section", { cls: "card historico" }, el("div", { cls: "topo", style: "margin:0" }, el("div", { style: "flex:1" }, el("h2", {}, "Histórico de atualizações"),
      el("div", { cls: "muted" }, n ? `${n > 1 ? n + " registros" : "1 registro"}. O mais novo: ${l[0].quando}` : "Ainda sem registros. O primeiro entra quando a ficha for liberada para a bancada.")),
      n ? el("button", { cls: "btn", "data-f": "historico", "aria-expanded": String(ab), onclick: () => { aberto = ab ? null : D.id; todos = false; editando = null; desenha(); } }, ab ? "Esconder" : "Ver") : null),
      ab && n ? el("div", { cls: "regs" }, el("p", { cls: "muted" }, "Só entra o que foi liberado para a bancada. O responsável técnico (RT) pode alterar um registro."),
        quem.hoje.length + quem.foram.length > 1 ? el("div", { cls: "regFiltro" }, el("label", {}, "Mostrar", el("select", { cls: "sel" + (a ? " sim" : ""), "data-f": "regDe", onchange: e => poe({ a: e.target.value }) }, el("option", { value: "" }, "Todos os animais"), quem.hoje.map(op), quem.foram.length ? el("optgroup", { label: "Saíram da lista" }, quem.foram.map(op)) : null)),
          a ? el("label", { cls: "chk" }, el("input", { type: "checkbox", "data-f": "regGeral", checked: !!filtro.geral, onchange: e => poe({ geral: e.target.checked }) }), "Com as mudanças da dieta toda") : null) : null,
        a && !f.length ? el("p", {}, `Nenhuma mudança só de ${a}.`) : null, vistos.map(r => linha(r, !!salva)),
        f.length > vistos.length ? el("button", { cls: "btn", "data-f": "regTodos", onclick: () => { todos = true; desenha(); } }, `Mostrar todos (${f.length})`) : null) : null);
  }
  return { doAnimal, cartao, campoMotivo, libera, liberou, poeTratador, leva, comBase, base, compara, pares, resume,
    tag: () => antigos().tag, recebe(p, tag) { if (!p?.registros || typeof p.registros !== "object") throw new Error("formato"); if (!guarda.por("antigos", { registros: p.registros, bases: p.bases || {}, tag })) throw new Error("sem espaço"); pedeDesenho(); } };
})();
