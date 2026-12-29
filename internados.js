"use strict";
// Ficha diária dos animais internados na Veterinária: uma planilha digitada à mão, com Recinto, Qt, Espécie, CAD, Identificação e Peso.
// O app lê a ficha, sugere a dieta de cada animal e pergunta quando não tem certeza. As respostas ficam guardadas pelo CAD, que não muda de um dia para o outro.
// Quando o formulador manda para a bancada, o app monta uma ficha de preparo por dieta, com cada caixa como um recinto, e desconta o animal do recinto de onde ele saiu.
// Nenhuma dieta é alterada: tudo fica em "Internados [internados].json", na pasta Dietas, que a bancada já lê. Na alta, o desconto some junto com o animal.
//   { versao, id, data, ficha: { dia, total, animais }, resp, fichas: [ficha de preparo, com de: id da dieta e b], subs: { id da dieta: { b, ficha ou nada } } }
//   resp: { ani: { chave: { d: id da dieta } }, esp: { espécie: { d } ou { sem: 1, obs } }, or: { chave: { d, r: recinto } ou 0 }, onde: { CAD: lugar } }
//   b: a versão da dieta que serviu de base. Se a dieta for liberada de novo, a ficha é refeita, e a bancada ignora a troca em subs que não é dela.
const Internados = (() => {
  const ID = "internados", ler = () => guarda.ler(ID, {}), VET = "Veterinária";
  const resp = i => ({ ani: {}, esp: {}, or: {}, onde: {}, ...i.resp });
  const dietas = () => salvas().filter(d => !d.fora);
  const txt = x => String(x ?? "").trim(), um = t => t.replace(/\s+/g, " ").trim(), nA = Recintos.nAnimais;

  /* ---------- leitura da planilha ---------- */
  const NAO = "Este arquivo não é a ficha da Veterinária. Ela precisa ter as colunas Recinto, Espécie e CAD.";
  // "848g", "2,390kg", "1.057kg", "2,5Kg". Em kg, ponto e vírgula separam os decimais: nenhum peso é escrito com milhar.
  function pesoKg(t) {
    const m = /(\d+(?:[.,]\d+)*)\s*(kg|g)?/i.exec(txt(t)); if (!m) return null;
    const g = (m[2] || "").toLowerCase() === "g", v = parseFloat(g ? m[1].replace(/[.,](?=\d{3}$)/, "").replace(",", ".") : m[1].replace(",", ".")); return v > 0 ? +(g ? v / 1000 : v).toFixed(4) : null;
  }
  const dataDe = x => typeof x === "number" && x > 40000 && x < 70000 ? new Date(Math.round((Math.floor(x) - 25569) * 864e5)).toISOString().slice(0, 10) : (m => m && `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}`)(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(txt(x)));
  async function lerFicha(buf) {
    let abas; try { abas = await Leitor.abas(buf); } catch (e) { console.warn("internados", e); throw new Error("Não consegui ler este arquivo. Ele é a ficha em Excel (.xlsx)?"); }
    const acha = (l, r) => l.findIndex(x => r.test(limpa(txt(x))));
    for (const linhas of abas) {
      const cab = linhas.findIndex(l => l && acha(l, /^recinto/) >= 0 && acha(l, /^especie/) >= 0 && acha(l, /^cad\b/) >= 0); if (cab < 0) continue;
      const c = linhas[cab], k = { r: acha(c, /^recinto/), n: acha(c, /^(qt|quant)/), e: acha(c, /^especie/), c: acha(c, /^cad\b/), i: acha(c, /^identifica/), p: acha(c, /^peso/) }, val = (l, j) => j < 0 ? "" : txt(l[j]);
      let dia = null, total = null, sec = ""; linhas.slice(0, cab).forEach(l => { (l || []).forEach((x, j) => { dia ||= dataDe(x); if (/^total/i.test(txt(x))) total ??= l.slice(j + 1).find(y => typeof y === "number") ?? null; }); });
      const animais = [];
      for (const l of linhas.slice(cab + 1)) {
        if (!l) continue; const sp = um(val(l, k.e));
        if (!sp) { if (val(l, k.r)) sec = um(val(l, k.r)); continue; }
        const partes = val(l, k.c).split(/[\n;,/]+| e /).map(um).filter(Boolean), num = x => /^(rp)?\s*\d+$/i.test(x);
        animais.push({ sec, lugar: um(val(l, k.r)) || sec, n: Math.max(1, Math.round(lerNum(val(l, k.n))) || 1), sp, cads: [...new Set(partes.filter(num).map(x => x.toUpperCase().replace(/\s/g, "")))], ident: [...partes.filter(x => !num(x)), ...val(l, k.i).split("\n").map(um)].filter(Boolean).join(", "), peso: pesoKg(val(l, k.p)) });
      }
      if (!animais.length) throw new Error("A ficha não tem nenhum animal.");
      return { dia, total, animais };
    }
    throw new Error(NAO);
  }

  /* ---------- espécies e sugestões ---------- */
  // Siglas e nomes que a Veterinária usa e que são outros nas dietas.
  const OUTROS = { mld: "mico-leão-dourado", mlp: "mico-leão-preto", mlcd: "mico-leão-de-cara-dourada", tov: "tartaruga-de-ouvido-vermelho", "cisne preto": "cisne-negro" };
  const JOVEM = /\b(filhotes?|jovem|jovens|juvenil|juvenis|infantil)\b/, sigla = s => /^[A-Z]{2,5}$/.test(s);
  const filhote = a => JOVEM.test(limpa(a.sp));
  const semFilhote = s => um(limpa(s).replace(JOVEM, " ").replace(/[^a-z0-9]+/g, " ")), outroNome = s => OUTROS[semFilhote(s)], nucleo = s => limpa(outroNome(s) || semFilhote(s));
  const espKey = a => nucleo(a.sp) + (filhote(a) ? " ~filhote" : "");
  const pal = s => limpa(s).split(/[^a-z0-9]+/).filter(p => p.length > 2);
  const comuns = d => Especies.de(d).split(",").map(s => um(s.replace(/\([^)]*\)/g, ""))).filter(Boolean);
  const bate = (a, nome) => { const t = pal(nome); return pal(nucleo(a.sp)).every(p => t.some(w => w === p || p.length > 3 && w.startsWith(p) || w.length > 3 && p.startsWith(w))); };
  const daEspecie = a => dietas().filter(d => comuns(d).some(c => bate(a, c)));
  const nomeAnimal = (a, d) => { const c = d && comuns(d).find(c => bate(a, c)); return c && sigla(a.sp) ? c : a.sp; };
  // O nome do animal aparece no nome da dieta.
  const peloNome = (a, d) => { const fora = pal(Especies.de(d)), t = pal(d.nome).filter(p => !fora.includes(p)); return pal(a.ident).some(p => p.length > 3 && t.includes(p)); };
  // Avisa a partir de 10% de diferença; acima de 30%, nem sugere.
  const longe = (a, d, max = .1) => a.n === 1 && a.peso > 0 && +d.peso > 0 && Math.abs(a.peso / d.peso - 1) > max + 1e-4;
  function candidatas(a, r) {
    const antes = r.esp[espKey(a)]?.d, l = daEspecie(a).filter(d => !filhote(a) || JOVEM.test(limpa(d.nome)));
    if (antes && !l.some(d => d.id === antes)) { const d = dietas().find(x => x.id === antes); if (d) l.push(d); }
    const pt = d => (peloNome(a, d) ? 16 : 0) + (d.id === antes ? 8 : 0) + (d.vet ? 4 : 0) + (d.ficha ? 2 : 0) + (comuns(d).length === 1 ? 1 : 0);
    return l.map(d => ({ d, p: pt(d) })).sort((x, y) => y.p - x.p || x.d.nome.localeCompare(y.d.nome, "pt")).map(x => x.d);
  }
  // Só responde sozinho quando há uma saída clara: a dieta com o nome dele, a única da Veterinária ou a única da espécie; já liberada e com peso parecido.
  function certa(a, l) {
    if (filhote(a)) return null;
    const n = l.filter(d => peloNome(a, d)), v = l.filter(d => d.vet), d = n.length === 1 ? n[0] : n.length ? null : v.length === 1 ? v[0] : l.length === 1 ? l[0] : null;
    return d && d.ficha && !longe(a, d, .3) ? d : null;
  }

  /* ---------- cada animal da ficha ---------- */
  const chaves = a => a.cads.length ? a.cads : [[espKey(a), a.ident, a.lugar].map(limpa).join("|")];
  // Os CADs que estão em mais de uma linha: [{ cad, em: [animal] }].
  const repetidos = l => { const m = new Map(); l.forEach(a => a.cads.forEach(c => m.set(c, [...(m.get(c) || []), a]))); return [...m].filter(([, em]) => em.length > 1).map(([cad, em]) => ({ cad, em })); };
  const lugarDe = a => a.sec + ", " + a.lugar;
  const nomes = a => a.ident.split(",").map(x => x.trim()).filter(Boolean);
  // Tira o CAD repetido, e o nome dele, das linhas em que ele não está. Sem resposta, ele fica nas duas.
  function semRepetir(l, r) {
    l = structuredClone(l);
    repetidos(l).forEach(({ cad, em }) => { if (!em.some(a => lugarDe(a) === r.onde[cad])) return; let ficou = false; em.forEach(a => { if (!ficou && lugarDe(a) === r.onde[cad]) { ficou = true; return; } a.cads = a.cads.filter(c => c !== cad); a.n--; const la = em.filter(y => lugarDe(y) === r.onde[cad]).flatMap(y => nomes(y).map(limpa)); if (a.cads.length) a.ident = nomes(a).filter(x => !la.includes(limpa(x))).join(", "); }); });
    return l.filter(a => a.n > 0);
  }
  const quem = a => [a.cads.join(" e "), a.ident].filter(Boolean).join(", ");
  // Nome da caixa para a cozinha, sempre com o CAD: há várias gaiolas e caixas sem número, e o nome não pode mudar porque o vizinho teve alta.
  const nomeLugar = a => [a.lugar, a.cads.join("/") || a.ident].filter(Boolean).join(" · ");
  // De onde o animal pode ter saído: os recintos das dietas liberadas da espécie dele, menos as da própria Veterinária.
  const origens = a => daEspecie(a).filter(d => d.ficha && !d.vet).flatMap(d => d.ficha.recintos ? d.ficha.recintos.map(x => ({ d: d.id, r: Recintos.deOnde(d.ficha, x), t: `${d.nome}, ${x.r}${x.onde ? ", " + x.onde : ""} (${x.n})` })) : [{ d: d.id, t: `${d.nome} (${d.ficha.animais})` }]);
  // Cada linha com a decisão: { a, r: { d } ou { sem, obs } ou nada, auto, l: dietas possíveis, os: origens possíveis, o: a origem, 0 ou nada }.
  function prepara(ficha, r) {
    return semRepetir(ficha.animais, r).map(a => {
      const ks = chaves(a), l = candidatas(a, r), viva = x => x && (x.sem || dietas().some(d => d.id === x.d)) ? x : null, e = r.esp[espKey(a)];
      let x = ks.map(k => viva(r.ani[k])).find(Boolean) || (e?.sem ? e : null), auto = false;
      if (!x) { const d = certa(a, l); if (d) { x = { d: d.id }; auto = true; } }
      const os = /vida livre/i.test(a.ident) ? [] : origens(a), dela = x?.d && os.filter(o => o.d === x.d);
      let o = ks.map(k => r.or[k]).find(y => y != null); if (o && !os.some(y => y.d === o.d && y.r === o.r)) o = undefined;
      if (o == null && x?.d && (d => d.vet && peloNome(a, d))(dietas().find(d => d.id === x.d))) o = 0; // a dieta da Veterinária já é a dele
      if (o == null && dela?.length === 1 && dietas().find(d => d.id === x.d).ficha.animais === 1) o = { d: dela[0].d }; // a dieta é só dele
      return { a, ks, l, r: x, auto, os, o };
    });
  }

  /* ---------- fichas para a bancada ---------- */
  // A dieta como foi liberada. A que nunca foi liberada vale como está guardada: mandar o animal para a bancada é a aprovação dela.
  const aprovada = d => arruma(d.ficha && d.ref ? { ...d, ordem: undefined, ...structuredClone(d.ref) } : d);
  const versao = d => d.ficha ? Ficha.versao(d.ficha) : "", base = d => d.ficha ? d.ficha.liberada : "";
  const conta = (d, f) => comDieta(d, () => { const r = calcula(); return r ? f(r) : null; });
  const problema = d => !d.bancada && !Especies.bancada(d) ? "Dieta sem bancada" : !conta(aprovada(d), () => 1) ? "Dieta incompleta" : "";
  function daVet(dieta, recs, nome) {
    const d = aprovada(dieta), n = +d.animais || 1, varios = !!d.recintos;
    if (!varios) Manejo.diretosPorAnimal(d, n);
    d.refeicoes.forEach(o => { const v = +o.vasilhas || 1; if (!varios && n > 1) { if (v >= n) o.porAnimal = true; o.vasilhas = 1; } });
    Object.assign(d, { nome, ...(d.animal != null && !dieta.vet && { animal: "" }), recintos: recs, recinto: "", animais: 1, vet: true, setor: Ajustes.oficial(VET) || VET }); delete d.plantel; delete d.individual; delete d.bloco; // a Veterinária é feita antes, fora dos blocos
    const f = conta(d, r => Ficha.monta(r));
    if (f && f.comum.includes(",")) f.comum = ""; // a dieta é de várias espécies, e o nome já diz qual está internada
    return f;
  }
  // O que a bancada já tinha continua com a mesma versão. Se só mudaram as caixas, entra o registro da mudança.
  function acompanha(f, antes, em) {
    if (!antes) return { ...f, liberada: em };
    const { rec, de, b, ...x } = antes; if (Ficha.igual(f, x)) return { ...f, liberada: antes.liberada, ...(rec && { rec }) };
    const { recintos: r1, animais: a1, ...p } = f, { recintos: r2, animais: a2, ...q } = x;
    if (!Ficha.igual(p, q)) return { ...f, liberada: em };
    const novo = Recintos.registro(antes, r1, em); return { ...f, liberada: antes.liberada, ...((novo || rec) && { rec: novo || rec }) };
  }
  // A ficha do recinto de origem sem os internados, ou nada se não sobra ninguém.
  function semInternados(d, saem, em) {
    const f = d.ficha, tira = r => saem.filter(x => (x.r || "") === (r || "")).reduce((s, x) => s + x.n, 0);
    if (f.recintos) {
      const l = f.recintos.map(x => ({ ...x, n: x.n - tira(Recintos.deOnde(f, x)) })).filter(x => x.n > 0); if (!l.length) return null;
      const rec = Recintos.registro(f, l, em); return { ...f, recintos: l, animais: Recintos.total(l), ...(rec && { rec }) };
    }
    const n = f.animais - tira(); if (n < 1) return null;
    const a = aprovada(d); a.refeicoes.forEach(o => { if (f.animais > 1 && +o.vasilhas === f.animais) o.vasilhas = n; }); a.animais = n;
    const g = conta(a, r => Ficha.monta(r)); return g && { ...g, elaborada: f.elaborada, liberada: f.liberada, rec: { em, mudou: [`Animais: de ${f.animais} para ${n}, por internação`] } };
  }
  // animais: os da ficha confirmada, já com { nome, onde, d, o }. tudo: refaz mesmo o que não mudou de base.
  function monta(animais, antes, tudo) {
    const em = new Date().toISOString(), por = id => dietas().find(d => d.id === id), fichas = [], subs = {};
    for (const id of new Set(animais.map(a => a.d).filter(Boolean))) {
      const d = por(id), l = animais.filter(a => a.d === id), velha = antes.fichas?.find(f => f.de === id); if (!d) continue;
      const recs = l.map(a => ({ r: a.onde, n: a.n })), nome = d.vet ? d.nome : [...new Set(l.map(a => a.nome))].join(", ");
      const mesma = velha && velha.b === base(d) && velha.nome === nome && JSON.stringify(velha.recintos.map(x => [x.r, x.n])) === JSON.stringify(recs.map(x => [x.r, x.n]));
      if (mesma && !tudo) { fichas.push(velha); } else { const f = daVet(d, recs, nome); if (f) fichas.push({ ...acompanha(f, velha, em), de: id, b: base(d) }); }
      if (d.vet && d.ficha && fichas.some(f => f.de === id)) subs[id] = { b: versao(d), ficha: null }; // a ficha própria daria a mesma dieta duas vezes
    }
    const saem = {}; animais.forEach(a => { if (a.o) (saem[a.o.d] ||= []).push({ r: a.o.r, n: a.n }); });
    for (const id in saem) {
      const d = por(id); if (!d?.ficha || subs[id]) continue; const velha = antes.subs?.[id], s = JSON.stringify(saem[id]);
      subs[id] = velha && velha.b === versao(d) && velha.s === s ? { ...velha, ficha: Blocos.acerta(velha.ficha, d.ficha) } : { b: versao(d), s, ficha: semInternados(d, saem[id], em) };
    }
    return { fichas, subs };
  }
  // Uma dieta liberada de novo, em qualquer aparelho, muda também a ficha dos internados que a usam. Responde se conseguiu guardar.
  function refaz() {
    const i = ler(); if (!i.ficha || !DB) return true;
    const n = monta(i.ficha.animais, i), igual = JSON.stringify([i.fichas, i.subs]) === JSON.stringify([n.fichas, n.subs]);
    return igual || guarda.por(ID, { ...i, ...n, pend: true });
  }

  // Um animal passou a ter a dieta própria: o internado que saiu do grupo passa a ser descontado dela. de: { d, r }, de onde ele era descontado.
  // resta: como fica a linha de quem dividia o recinto com ele. Nesse caso, só muda o internado com o número ou o nome dele.
  function saiu(b, de, para, resta) {
    const i = ler(); if (!i.ficha && !i.resp) return;
    const dele = a => a.cads.some(c => c.replace(/\D/g, "") === String(b.i || "-").replace(/\D/g, "")) || pal(b.a).length > 0 && pal(b.a).every(p => pal(a.ident).includes(p)), era = o => o && o.d === de.d && o.r === de.r;
    const novo = sim => sim ? { d: para } : { d: de.d, r: resta }, r = structuredClone(resp(i)), x = { ...i, resp: r }; let mexeu = false;
    const l = [...(i.ficha?.animais || []), ...(i.nova?.animais || [])], chavesDele = new Set(l.filter(dele).flatMap(chaves));
    for (const k in r.or) if (era(r.or[k])) { r.or[k] = novo(!resta || chavesDele.has(k)); mexeu = true; }
    if (i.ficha) x.ficha = { ...i.ficha, animais: i.ficha.animais.map(a => { if (!era(a.o)) return a; mexeu = true; return { ...a, o: novo(!resta || dele(a)) }; }) };
    if (mexeu) guarda.por(ID, { ...x, data: new Date().toISOString(), pend: true }); refaz();
  }

  /* ---------- pasta de dados ---------- */
  const conteudo = () => { const { tag, pend, nova, mudou, ...x } = ler(); return JSON.stringify({ versao: 1, id: ID, ...x }, null, 1); };
  // Vale a ficha enviada por último. As respostas dos dois lados se somam.
  function junta(la, tag) {
    if (la?.id !== ID || !Array.isArray(la.fichas) || !Array.isArray(la.ficha?.animais)) throw new Error("formato");
    const i = ler(), a = resp(i), b = resp(la), daqui = i.pend && (i.data || "") > (la.data || "");
    if (daqui) return guarda.exige(ID, { ...i, tag });
    const r = {}; for (const k in a) r[k] = i.mudou ? { ...b[k], ...a[k] } : b[k]; // respostas daqui que ainda não foram mandadas
    guarda.exige(ID, { data: la.data, ficha: la.ficha, fichas: la.fichas, subs: la.subs || {}, resp: r, tag, ...(i.nova && { nova: i.nova }), ...(i.mudou && { mudou: 1 }) }); pedeDesenho();
  }
  function enviado(texto, tag) { guarda.exige(ID, { ...ler(), tag, pend: conteudo() !== texto }); }

  /* ---------- telas ---------- */
  const poeResp = f => { const i = ler(), r = resp(i); f(r); if (!guarda.por(ID, { ...i, resp: r, mudou: 1 })) toast("Não consegui guardar neste navegador."); };
  const dataTxt = t => t ? t.split("-").reverse().join("/") : "sem data", kg = p => p ? p < 1 ? nf(p * 1000) + " g" : nf(p, 2) + " kg" : "";
  const haDias = t => t ? Math.round((new Date(new Date().toLocaleDateString("sv")) - new Date(t)) / 864e5) : 0;
  const bt = (t, vai, cls = "btn") => el("button", { cls, type: "button", onclick: vai }, t);
  const responde = (ls, x) => { poeResp(r => ls.forEach(l => { l.ks.forEach(k => r.ani[k] = x); r.esp[espKey(l.a)] = x; })); tela(); };
  let escrevendo = null, volta = 0; // escrevendo: a espécie, ou o animal já respondido, com o campo da observação aberto. volta: onde a lista estava
  const chaveLinha = x => "animal " + x.ks[0];
  async function abreArquivo(arq) {
    if (!arq) return;
    try { const nova = await lerFicha(await arq.arrayBuffer()); if (!guarda.por(ID, { ...ler(), nova })) return toast("Não consegui guardar neste navegador."); escrevendo = null; tela(); $("#dlg").scrollTop = 0; }
    catch (e) { toast(e.message || "Não consegui ler este arquivo."); }
  }
  // Troca a resposta de um animal só. A da espécie acompanha, menos o "sem dieta" que ainda vale para outros da ficha.
  function trocaUm(x, resposta) {
    const i = ler(), k = espKey(x.a), outros = prepara(i.nova || i.ficha, resp(i)).filter(y => espKey(y.a) === k && y.ks[0] !== x.ks[0]);
    poeResp(r => { x.ks.forEach(c => r.ani[c] = resposta); if (resposta.d && !(r.esp[k]?.sem && outros.some(y => y.r?.sem))) r.esp[k] = resposta; });
  }
  // A lista completa de dietas. Ao fechar, com ou sem escolha, volta para os internados. um: o animal já respondido que está sendo trocado.
  function outraDieta(ls, um) {
    const ja = candidatas(ls[0].a, resp(ler())), todas = [...ja, ...dietas().filter(d => !ja.includes(d)).sort((a, b) => a.nome.localeCompare(b.nome, "pt"))]; volta = $("#dlg").scrollTop;
    escolher("Dieta para " + ls[0].a.sp, [{ v: "sem", t: "Sem dieta individual", s: "Não gera ficha de preparo" }, ...todas.map(d => ({ v: d.id, t: d.nome, s: [Especies.de(d).replace(/\s*\([^)]*\)/g, ""), +d.peso > 0 && "para " + kg(+d.peso), d.vet && VET, !d.ficha && "ainda não liberada"].filter(Boolean).join(" · ") }))], v => {
      if (v === "sem") { escrevendo = um ? chaveLinha(um) : espKey(ls[0].a); return; }
      escrevendo = null; if (um) return trocaUm(um, { d: v });
      poeResp(r => ls.forEach(l => { l.ks.forEach(k => r.ani[k] = { d: v }); r.esp[espKey(l.a)] = { d: v }; }));
    }, true);
    $("#dlg").addEventListener("close", () => tela(), { once: true });
  }
  const linhaAnimal = a => [a.n > 1 && a.n + " animais", lugarDe(a), quem(a), kg(a.peso)].filter(Boolean).join(" · ");
  // O campo da observação. Com um, a resposta pode valer só para esse animal.
  function semDieta(ls, um) {
    const k = espKey(ls[0].a), sp = ls[0].a.sp, i = el("input", { cls: "sel", "aria-label": "Observação", placeholder: "Observação (opcional). Ex.: ração enviada para a Veterinária servir", maxlength: 160, autocomplete: "off", value: (um?.r.sem ? um.r.obs : resp(ler()).esp[k]?.obs) || "" });
    const x = () => ({ sem: 1, ...(i.value.trim() && { obs: i.value.trim() }) });
    const todos = () => { escrevendo = null; const f = ler(), l = prepara(f.nova || f.ficha, resp(f)).filter(y => espKey(y.a) === k); poeResp(r => { l.forEach(y => y.ks.forEach(c => r.ani[c] = x())); r.esp[k] = x(); }); tela(); };
    const soEste = () => { escrevendo = null; trocaUm(um, x()); tela(); };
    setTimeout(() => i.focus(), 0);
    return el("form", { cls: "intSem", onsubmit: e => { e.preventDefault(); um ? soEste() : todos(); } },
      el("p", {}, um ? "Sem ficha de preparo. Vale para quem?" : `Sem ficha de preparo para ${sp}. Vale para todos desta espécie, também nos próximos dias.`), i,
      el("div", { cls: "chips" }, el("button", { cls: "sim" }, um ? "Só este animal" : "Salvar"), um ? bt(`Todos: ${sp}`, todos, "") : null, bt("Cancelar", () => { escrevendo = null; tela(); }, "")));
  }
  function cartaoPergunta(ls) {
    const { a, l } = ls[0], dif = ls.some(x => x.l.length && longe(x.a, x.l[0])), exp = outroNome(a.sp);
    const por = filhote(a) ? "É filhote, e as dietas do app são de adultos." : !l.length ? "Nenhuma dieta em uso para esta espécie." : l.length === 1 ? dif ? `A dieta é para ${kg(+l[0].peso)}.` : "A dieta ainda não foi liberada: confira antes." : "Há mais de uma dieta possível.";
    return el("div", { cls: "intQ" }, el("b", {}, a.sp, exp ? el("small", {}, " " + exp) : null), ls.map(x => el("div", { cls: "intA" }, linhaAnimal(x.a))), el("div", { cls: "muted" }, por),
      escrevendo === espKey(a) ? semDieta(ls) : el("div", { cls: "chips" }, l.slice(0, 5).map(d => el("button", { type: "button", onclick: () => responde(ls, { d: d.id }) }, d.nome, el("small", {}, [+d.peso > 0 && kg(+d.peso), !d.ficha && "não liberada"].filter(Boolean).join(", ")))), bt(l.length ? "Outra dieta" : "Escolher uma dieta", () => outraDieta(ls), "mais"), bt("Sem dieta individual", () => { escrevendo = espKey(a); tela(); }, "mais")));
  }
  // dup: os CADs deste animal que a ficha traz também em outra linha, já respondidos.
  function linhaPronta(x, novas, dup) {
    const { a, r } = x, d = r.d && dietas().find(y => y.id === r.d), pr = d && problema(d), oq = v => v ? `${v.d}|${v.r || ""}` : v === 0 ? "0" : "", t = novas.get(a);
    const avisos = [pr, d && longe(a, d) && `Pesa ${kg(a.peso)}; a dieta é para ${kg(+d.peso)}`, d && !d.ficha && "Dieta ainda não liberada"].filter(Boolean);
    return el("div", { cls: "intL" }, el("div", {}, el("b", {}, a.sp), t ? el("span", { cls: "intN" }, t) : null, el("small", {}, linhaAnimal(a)), avisos.map(v => el("small", { cls: "intV" }, "⚠\uFE0E " + v)),
      dup.map(({ cad, em }) => el("small", {}, `${cad} também está em ${em.map(lugarDe).filter(l => l !== lugarDe(a)).join(" e ")}. Contado só aqui. `, el("button", { cls: "link", type: "button", onclick: () => { volta = 0; poeResp(q => delete q.onde[cad]); $("#dlg").scrollTop = 0; tela(); } }, "Mudar")))),
      escrevendo === chaveLinha(x) ? el("div", { cls: "intD" }, semDieta([x], x)) : el("div", { cls: "intD" }, el("button", { cls: "sel" + (r.sem ? " sem" : ""), type: "button", "aria-label": "Trocar a dieta de " + a.sp + " " + quem(a), onclick: () => outraDieta([x], x) }, d ? d.nome : "Sem dieta individual", r.sem && r.obs ? el("small", {}, r.obs) : x.auto ? el("small", {}, "sugerida pelo app") : null),
        x.os.length ? el("select", { cls: "sel" + (x.o == null ? " falta" : ""), "aria-label": "De onde saiu " + a.sp + " " + quem(a), onchange: e => { const v = e.target.value; poeResp(q => x.ks.forEach(k => { if (v === "") delete q.or[k]; else q.or[k] = v === "0" ? 0 : (([id, z]) => ({ d: id, ...(z && { r: z }) }))(v.split("|")); })); tela(); } },
          [["", "Saiu de qual recinto?"], ...x.os.map(o => [oq(o), "Saiu de " + o.t]), ["0", "Não descontar de nenhum"]].map(([v, t]) => el("option", { value: v, selected: v === oq(x.o) }, t))) : null));
  }
  // O animal como fica guardado depois de confirmado.
  const fecha = ls => ls.map(x => ({ ...x.a, nome: nomeAnimal(x.a, dietas().find(d => d.id === x.r?.d)), onde: nomeLugar(x.a), ...(x.r?.d && !problema(dietas().find(d => d.id === x.r.d)) && { d: x.r.d }), ...(x.r?.sem && { sem: 1 }), ...(x.o && { o: { d: x.o.d, ...(x.o.r && { r: x.o.r }) } }) }));
  // O que mudou desde a última ficha mandada: novos, trocas de lugar e altas.
  function compara(ls, antes) {
    const ks = a => chaves(a), novas = new Map(), acha = a => antes.find(y => ks(y).some(k => ks(a).includes(k))); if (!antes.length) return { novas, altas: [] };
    ls.forEach(({ a }) => { const y = acha(a); if (!y) novas.set(a, "Novo"); else if (lugarDe(y) !== lugarDe(a)) novas.set(a, "Mudou de lugar"); });
    const tem = new Set(ls.flatMap(x => x.ks)); return { novas, altas: antes.flatMap(y => { const f = ks(y).filter(k => !tem.has(k)); return f.length ? [{ ...y, n: y.cads.length ? Math.max(1, y.n - (y.cads.length - f.length)) : y.n, cads: y.cads.length ? f : [] }] : []; }) };
  }
  function tela() {
    const i = ler(), r = resp(i), L = i.nova || i.ficha, d0 = $("#dlg"), y = d0.open && d0.classList.contains("inter") ? d0.scrollTop : volta; volta = 0;
    const inp = el("input", { type: "file", accept: ".xlsx", cls: "hidden", "aria-label": "Ficha da Veterinária", onchange: e => { const f = e.target.files[0]; e.target.value = ""; abreArquivo(f); } });
    const mostra = (...f) => { const d = janela("Animais internados", null, el("div", { cls: "corpo" }, inp, ...f)); d.classList.add("larga", "inter"); d.addEventListener("close", () => d.classList.remove("larga", "inter"), { once: true }); d.scrollTop = y; };
    if (!L) return mostra(el("p", {}, "Envie a ficha do dia da Veterinária. O app sugere a dieta de cada animal e pergunta quando não tiver certeza."), bt("Escolher a ficha", () => inp.click(), "btn pri"));
    const ls = prepara(L, r), antes = i.nova ? i.ficha?.animais || [] : [], { novas, altas } = compara(ls, antes), falta = ls.filter(x => !x.r), prontos = ls.filter(x => x.r), n = ls.reduce((s, x) => s + x.a.n, 0), rep = repetidos(L.animais);
    const soma = L.animais.reduce((s, a) => s + a.n, 0), grupos = [...new Set(falta.map(x => espKey(x.a)))].map(k => falta.filter(x => espKey(x.a) === k)), dias = haDias(L.dia), abertos = rep.filter(x => !x.em.some(a => lugarDe(a) === r.onde[x.cad]));
    const final = fecha(ls), com = final.filter(a => a.d), mudou = i.nova || JSON.stringify(final) !== JSON.stringify(i.ficha.animais), nCom = com.reduce((s, a) => s + a.n, 0), semO = prontos.filter(x => x.os.length && x.o == null).length;
    const usadas = new Set(com.map(a => a.d)), paradas = dietas().filter(d => d.vet && d.ficha && !usadas.has(d.id));
    const nov = [...novas.values()].filter(t => t === "Novo").length, muda = novas.size - nov, dizer = [nov && nov + (nov > 1 ? " novos" : " novo"), altas.length && altas.length + " com alta", muda && muda + (muda > 1 ? " mudaram" : " mudou") + " de lugar"].filter(Boolean).join(", ");
    mostra(el("div", { cls: "intTopo" }, el("div", {}, el("b", {}, `Ficha de ${dataTxt(L.dia)}`), el("small", {}, [nA(n), dias > 1 && `de ${dias} dias atrás`, antes.length && (dizer || "nada mudou desde a anterior"), !mudou && "na bancada"].filter(Boolean).join(" · "))), bt("Enviar outra ficha", () => inp.click())),
      i.nova && i.ficha?.dia && L.dia && L.dia < i.ficha.dia ? el("div", { cls: "aviso" }, `Esta ficha é mais antiga que a última mandada para a bancada, de ${dataTxt(i.ficha.dia)}.`) : null,
      L.total != null && L.total !== n ? el("div", { cls: "aviso" }, `A ficha diz ${nA(L.total)}, e as linhas somam ${soma}${soma !== n ? `, ou ${n} sem o repetido` : ""}. Confira com a Veterinária.`) : null,
      grupos.length || abertos.length ? el("h3", { cls: "sec" }, "Precisa da sua resposta") : null,
      abertos.map(({ cad, em }) => el("div", { cls: "intQ" }, el("b", {}, `${cad} está em ${em.length} linhas. Onde ele está?`), em.map(a => el("div", { cls: "intA" }, `${a.sp} · ${linhaAnimal(a)}`)), el("div", { cls: "chips" }, em.map(a => bt(lugarDe(a), () => { poeResp(q => q.onde[cad] = lugarDe(a)); tela(); }, ""))))),
      grupos.map(cartaoPergunta),
      prontos.length ? el("h3", { cls: "sec" }, "Respondidos") : null, prontos.map(x => linhaPronta(x, novas, rep.filter(y => !abertos.includes(y) && x.a.cads.includes(y.cad)))),
      altas.length ? [el("h3", { cls: "sec" }, "Saíram da ficha"), altas.map(a => { const d = a.o && dietas().find(x => x.id === a.o.d); return el("p", { cls: "intS" }, el("b", {}, a.sp), " " + quem(a) + (d ? `: volta para a conta de ${d.nome}${a.o.r ? ", " + a.o.r : ""}.` : ".")); })] : null,
      paradas.length ? [el("h3", { cls: "sec" }, "Dietas da Veterinária sem animal nesta ficha"), el("p", { cls: "muted" }, "Continuam na bancada. Se o animal teve alta, abra a dieta e retire."), el("div", { cls: "chips" }, paradas.map(d => bt(d.nome, () => { if (sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?")) return; $("#dlg").close(); abre(d); }, "")))] : null,
      el("div", { cls: "plFim" }, el("div", {}, el("b", {}, `${nA(nCom)} com ficha de preparo`), el("small", {}, [abertos.length && `${abertos.map(x => x.cad).join(", ")} em mais de uma linha: ${abertos.length > 1 ? "contados" : "contado"} em dobro`, falta.length && `${nA(falta.reduce((s, x) => s + x.a.n, 0))} sem resposta: ${falta.length > 1 ? "ficam" : "fica"} fora`, semO && `${semO} sem dizer de onde ${semO > 1 ? "saíram" : "saiu"}: a conta do recinto não muda`].filter(Boolean).join(". "))),
        com.length ? bt("Ver as fichas", () => previa(final)) : null, mudou ? bt("Mandar para a bancada", () => manda(final), "btn pri") : null));
  }
  function previa(final) {
    const { fichas, subs } = monta(final, ler(), true), nome = id => dietas().find(d => d.id === id)?.nome, desc = Object.entries(subs).filter(([, x]) => x.s);
    const d = janela("Como vai ficar na bancada", null, el("div", { cls: "corpo" },
      desc.length ? el("div", { cls: "intDesc" }, el("b", {}, "Recintos de origem"), desc.map(([id, x]) => el("p", {}, `${nome(id)}: ${x.ficha ? x.ficha.rec.mudou.join("; ") : "sem ficha enquanto o animal estiver internado"}`))) : null, fichas.map(f => el("div", { cls: "intF" }, Ficha.folha(f)))), ["Internados", () => tela()]);
    d.classList.add("larga"); d.classList.remove("inter"); d.scrollTop = 0; d.addEventListener("close", () => d.classList.remove("larga"), { once: true });
  }
  function manda(final) {
    const i = ler(), L = i.nova || i.ficha, { nova, mudou, ...x } = i, n = monta(final, i, true), r = resp(i);
    prepara(L, r).forEach(l => { if (l.r?.d) l.ks.forEach(k => r.ani[k] ||= { d: l.r.d }); if (l.o) l.ks.forEach(k => r.or[k] ??= l.o); }); // o que o app sugeriu e ele aceitou
    if (!guarda.por(ID, { ...x, ...n, resp: r, ficha: { dia: L.dia, total: L.total, animais: final }, data: new Date().toISOString(), pend: true })) return toast("Não consegui guardar neste navegador.");
    $("#dlg").close(); pedeDesenho(); toast(`${n.fichas.length === 1 ? "1 ficha" : n.fichas.length + " fichas"} da Veterinária na bancada.`); Nuvem.sincronizar();
  }
  // O que dizer na dieta aberta: quantos dela estão internados.
  function naDieta(d) {
    const l = ler().ficha?.animais || [], s = a => a.reduce((t, x) => t + x.n, 0), saem = s(l.filter(a => a.o?.d === d.id)), usam = s(l.filter(a => a.d === d.id)), sub = ler().subs?.[d.id];
    return [saem && sub?.s && `${saem > 1 ? saem + " internados" : "1 internado"} na Veterinária: a bancada ${sub.ficha ? `recebe para ${nA(sub.ficha.animais)}` : "não recebe esta ficha"} até a alta.`, usam && `Usada na Veterinária por ${usam > 1 ? usam + " internados" : "1 internado"}.`].filter(Boolean).join(" ");
  }
  const resumo = () => { const i = ler(); return i.nova ? `Ficha de ${dataTxt(i.nova.dia)} ainda não foi para a bancada` : i.ficha ? `Última ficha: ${dataTxt(i.ficha.dia)}, ${nA(i.ficha.animais.reduce((s, a) => s + a.n, 0))}` : "Enviar a ficha diária da Veterinária"; };
  const reenvia = () => { if (ler().ficha) guarda.por(ID, { ...ler(), pend: true }); }; // o arquivo sumiu da pasta
  return { ID, reenvia, tela, resumo, naDieta, refaz, saiu, lerFicha, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
