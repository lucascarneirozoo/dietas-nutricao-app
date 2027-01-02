"use strict";
function toast(t, desfaz) {
  const x = $("#toast"), some = () => x.classList.add("hidden"); x.replaceChildren(t, ...(desfaz ? [el("button", { onclick: () => { some(); desfaz(); } }, "Desfazer")] : []));
  x.classList.remove("hidden"); clearTimeout(toast.t); toast.t = setTimeout(some, desfaz ? 8000 : 3500);
}

/* ---------- cadastros ---------- */
// Categorias na ordem da tela. "media" é o alimento do Banco que representa a categoria inteira.
const CATS = [["Volumosos", "Volumosos", "#5E8C3A"], ["Ração", "Ração", "#8B5E34"], ["Frutas", "Frutas", "#D9822B", "Mix Frutas"], ["Legumes", "Legumes", "#C4532D", "Mix Legumes"], ["Verduras", "Folhas e verduras", "#2F8F5B", "Mix Folhas"], ["Carnes", "Carnes", "#A33B3B"], ["Presa", "Presas e insetos", "#6B4A5E"], ["Pescado", "Peixes", "#3A7CA5"], ["Derivados OA", "Ovos e leite", "#D8B63C"], ["Cereais", "Cereais", "#B08D3C"], ["Sementes", "Sementes e castanhas", "#7A6A3A"], ["Suplementos", "Suplementos", "#6C6FA8"], ["Gorduras", "Óleos e gorduras", "#C9A227"], ["Sucedâneo", "Sucedâneos do leite", "#8FA3AD"], ["Bebidas", "Bebidas", "#6FA8C7"], ["Diversos", "Diversos", "#8A8A7A"]]
  .map(([id, nome, cor, media]) => ({ id, nome, cor, media }));
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const MODELOS = [["EM Ruminante", "Ruminante"], ["EM Herb. Mono", "Herbívoro monogástrico"], ["EM Carnívoro", "Carnívoro"], ["EM Primata", "Primata"], ["EM Primata c/ ferm.", "Primata com fermentação"], ["Atwater", "Geral (Atwater)"]];
const PREC = [1, 2, 5, 10, 20, 50, 100, 250, 500, 1000];
// Bancadas que preparam as dietas. Para criar outra, basta acrescentar o nome aqui.
const BANCADAS = ["Aves", "Carnes", "Primatas", "Herbívoros"];
const PADRAO = ["PB (%MN)", "EE (%MN)", "FB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P"];
let DB = null, ALIM = {}, REQ = {}, TAXA = {}, NUTS = [];

const chave = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\([^)]*\)/g, "").replace(/ rae|fibra detergente (neutra|acida)|^a\. |^acido /g, "").replace("glucose", "glicose").replace("mono insaturados", "monoinsaturadas").replace("polinsaturados", "polinsaturadas").replace("saturados", "saturadas").replace(/\s+/g, "").trim();
function grupoNut(c) { return /^Vitamina/.test(c) ? "Vitaminas" : /Taurina|Lisina|Metionina|Histidina|eucina|Fenilalanina|Treonina|Triptofano|Valina|Arginina|Glutamina|Cisteína|Tirosina/.test(c) ? "Aminoácidos" : /^AG |Ômega|cido lino|Acido Lino|EPA|DHA|Aracd/.test(c) ? "Gorduras" : /Fibra Diet|elulose|Lignina|FD[NA]|Glicose|Fructose|Sucrose|Amido|Lactose/.test(c) ? "Fibras e açúcares" : /mg\/kg|^(Ca|P|Na|K|Mg) |Ca\/P/.test(c) ? "Minerais" : "Básicos"; }
const NOMES = { "PB (%MN)": "Proteína bruta", "EE (%MN)": "Gordura (EE)", "FB (%MN)": "Fibra bruta", "ENN (%MN)": "Carboidrato (ENN)", "MM (%MN)": "Matéria mineral", "Ca (%MN)": "Cálcio", "P (%MN)": "Fósforo", "Na (%MN)": "Sódio", "K (%MN)": "Potássio", "Mg (%MN)": "Magnésio", "Fe (mg/kg)": "Ferro", "Cu (mg/kg)": "Cobre", "Zn (mg/kg)": "Zinco", "Mn (mg/kg)": "Manganês", "I (mg/kg)": "Iodo", "Se (mg/kg)": "Selênio", "Relação Ca/P": "Relação Ca/P", "EM/PB": "Energia por proteína (EM/PB)", "Glicose (%MN)": "Glicose", "Fructose (%MN)": "Frutose", "Sucrose (%MN)": "Sacarose", "A. Aracdônico (%MN)": "Ácido araquidônico" };
// Siglas usuais, para onde o nome inteiro não cabe em uma linha.
const SIGLAS = { "Proteína bruta": "PB", "Gordura (EE)": "EE", "Fibra bruta": "FB", "Carboidrato (ENN)": "ENN", "Matéria mineral": "MM", "Relação Ca/P": "Ca/P", "Energia por proteína (EM/PB)": "EM/PB", Cálcio: "Ca", Fósforo: "P", Sódio: "Na", Potássio: "K", Magnésio: "Mg", Ferro: "Fe", Cobre: "Cu", Zinco: "Zn", Manganês: "Mn", Iodo: "I", Selênio: "Se",
  Taurina: "Tau", Lisina: "Lis", Metionina: "Met", Histidina: "His", Leucina: "Leu", Isoleucina: "Ile", Fenilalanina: "Fen", Treonina: "Tre", Triptofano: "Trp", Valina: "Val", Arginina: "Arg", Glutamina: "Gln", Cisteína: "Cis", Tirosina: "Tir",
  "AG Monoinsaturadas": "AG mono", "AG Polinsaturadas": "AG poli", "AG Saturadas": "AG sat.", "Ácido linoleico": "Linoleico", "Ácido Linolênico": "Linolênico", "Ácido araquidônico": "Araquid.", "Fibra Dietética": "Fibra diet.", Hemicelulose: "Hemicel." };
const sigla = n => SIGLAS[n.nome] || n.nome.replace(/^Vitamina (\w+).*/, "Vit. $1");
const UN = { "Relação Ca/P": "", "EM/PB": " kcal/g" };
function prepara(b) {
  DB = b; ALIM = {}; REQ = {}; TAXA = {};
  Leitor.objetos(b.al).forEach(a => ALIM[a.Alimento = nomeAtual(a.Alimento)] = a);
  Alimentos.poe(); // os cadastrados fora do Banco, já aprovados
  Proporcao.doBancoNovo();
  Leitor.objetos(b.tm).forEach(t => TAXA[t.Grupo] = t);
  const c = b.al.cols, ini = c.indexOf("PB (%MN)"), fim = c.findIndex(x => /^Lactose/.test(x));
  const cols = c.slice(ini, fim + 1).filter(Boolean); cols.splice(1, 0, "EM/PB");
  const rq = {}; b.req.cols.forEach((x, i) => rq[/Kcal EM/.test(x) ? "EM/PB" : chave(x)] = i);
  NUTS = cols.map(col => ({ col, nome: NOMES[col] || col.replace(/\s*\((%MN|mg\/kg|UI\/g)\)/g, "").replace(/\bAcido\b/g, "Ácido").replace("Pantotenico", "Pantotênico").trim(), un: UN[col] ?? (/mg\/kg/.test(col) ? " mg/kg" : /UI\/g/.test(col) ? " UI/g" : "%"), grupo: grupoNut(col), iReq: rq[col === "EM/PB" ? col : chave(col)] }));
  b.req.linhas.forEach(l => REQ[l[0]] = l);
}
const refNut = n => { const l = REQ[D.recom]; if (!l) return 0; if (n.col === "Relação Ca/P") { const g = k => l[NUTS.find(x => x.col === k).iReq] || 0; return g("P (%MN)") ? g("Ca (%MN)") / g("P (%MN)") : 0; } const v = n.iReq == null ? 0 : l[n.iReq]; return typeof v === "number" ? v : 0; };

/* ---------- dieta ---------- */
// O que ainda falta preencher sobre o animal. Não impede de salvar.
const pendencias = d => d.padrao ? [] : [!Nomes.comum(d) && "nome comum", Recintos.semSetor(d) && "ponto de distribuição", Recintos.foraDaLista(d) && `ponto de distribuição da lista (está “${Recintos.deFora(d).join("”, “")}”)`, Recintos.falta(d) && "recinto", Recintos.semNome(d) && "nome do animal"].filter(Boolean);
const faltaTexto = p => p.length ? "Falta: " + p.join(", ") : "";
const nova = () => ({ id: Date.now().toString(36), nome: "", especie: "", peso: "", animais: 1, taxa: "", tmb: 2, ajuste: 0, kcalFixa: "", modelo: "", recom: "", precisao: 10, setor: "", recinto: "", bancada: "", vet: false, obs: "", refeicoes: [{ prep: "", oferta: "", vasilhas: 1 }], itens: [], nuts: PADRAO.slice() });
let D = nova(), aberta = null, nutAberto = null, maisCats = false, animalAberto = true, sujo = false;
let base = null; // a versão salva, quando a composição da aberta está diferente dela
let atAberta = false; // lista de pontos para conferir
let fechadas = {}; // etapas que o formulador fechou com o Pronto: { dieta, manejo }
const energiaBase = () => { const t = TAXA[D.taxa]; return t && +D.peso > 0 ? Motor.requerimento(t, +D.peso, +D.tmb) : 0; };
const energia = () => +D.kcalFixa > 0 ? +D.kcalFixa : energiaBase() * (1 + D.ajuste / 100);
// Maior precisão geral em que nenhum item principal (5% ou mais) sobe mais de 30% e a energia deles não passa de 110%.
// Os itens pequenos e os servidos por unidade não entram: para eles a saída é o manejo, não a balança.
// Também não propõe passo menor do que um milésimo da dieta, nem quando a balança mais fina não resolve.
function precisaoBoa(r) {
  if (D.recintos) return D.precisao; // o arredondamento é de cada recinto
  const g = r.itens.filter(x => x.item.inc >= 5 && !(x.item.gUn > 0) && !x.item.presas), piso = r.itens.reduce((s, x) => s + x.idealG, 0) / 1000, t = g.reduce((s, x) => s + x.idealG * x.em, 0);
  const vale = p => { let k = 0; for (const x of g) { const q = Manejo.pesado(x, p); k += q * x.em; if (q / x.idealG > 1.3) return false; } return !t || k / t <= 1.1; };
  return vale(D.precisao) ? D.precisao : PREC.filter(p => p < D.precisao && p >= piso).reverse().find(vale) || D.precisao;
}
// Calcula com outra dieta no lugar da aberta, sem mudar a tela.
function comDieta(d, f) { const antes = D; D = d; try { return f(); } finally { D = antes; } }
const itensDe = c => D.itens.filter(i => ALIM[i.alimento]?.["Grupo alimentar"] === c);
const soma = l => +l.reduce((s, i) => s + (+i.inc || 0), 0).toFixed(4);
const calcula = () => {
  const it = D.itens.filter(i => i.inc > 0 && ALIM[i.alimento]);
  const um = D.recintos && !D.individual; // mesma porção para vários recintos: os valores de 1 animal, sem arredondar, porque a ficha arredonda o total de cada recinto. Só a medida de suplemento já sai arredondada
  const fx = Manejo.fixos().filter(i => i.direto.g > 0 && ALIM[i.alimento]);
  const r = D.modelo ? Motor.formular({ fixos: fx.map(Manejo.contaDireto), pesoKg: +D.peso, animais: +D.animais || 1, kcal: energia(), modeloEM: D.modelo, precisao: um ? 0 : D.precisao, itens: it.map(i => ({ alimento: i.alimento, inclusao: i.inc / 100, ingestao: (i.come || 100) / 100, precisao: Manejo.emMedida(i) || !um && (i.presas || i.gUn > 0) ? Manejo.passo(i) : !um && i.precisao || null, vezes: Manejo.vezes(i), vasilhas: Manejo.vasilhas(), partes: Manejo.partes(i), folga: Manejo.folga(i) })) }, ALIM) : null;
  if (r) { r.itens.forEach((x, k) => x.item = it[k]); r.fixos.forEach((x, k) => x.item = fx[k]); }
  return r;
};
// O que a dieta entrega, por animal: alimentos, quantidades, energia e, por consequência, os nutrientes.
// Véspera, horários, corte, recinto e observações não entram, porque não mudam a composição.
const composicao = (d, r) => { const an = +d.animais || 1, a = x => +(x || 0).toPrecision(8); return JSON.stringify([a(comDieta(d, energia)), r ? a(r.kcal) : 0, d.itens.map(i => { const x = r?.itens.find(q => q.item === i); return [i.alimento, a(+i.inc), +i.come || 100, x ? a(x.pesadoG / an) : 0].join("|"); }).sort(), (r?.fixos || []).map(x => [x.item.alimento, a(x.pesadoG / an)].join("|")).sort()]); };
// Enquanto a composição da dieta aberta difere da última salva, o que mudou mostra como estava. Dieta que nunca foi salva não tem comparação.
// Devolve { d: a dieta salva, r: o resultado dela } ou null.
let guardada = {}; // a última conta da versão salva, para não refazer a cada clique
function versaoSalva(r) {
  const s = guardadaAgora(); if (!s || !s.recintos !== !D.recintos || essencia(s) === essencia(D)) return null; // de um para vários recintos, a conta não se compara
  if (guardada.id !== s.id || guardada.data !== s.data || guardada.banco !== DB) { const d = arruma(s), r = comDieta(d, calcula); guardada = { id: s.id, data: s.data, banco: DB, d, r, c: composicao(d, r) }; }
  return composicao(D, r) === guardada.c ? null : guardada;
}
// Desfaz só o que mudou na composição. Véspera, horários, corte, recinto e o resto do teste ficam.
const DA_COMPOSICAO = ["peso", "animais", "taxa", "tmb", "ajuste", "kcalFixa", "modelo", "precisao"], DO_PREPARO = ["corte", "vespera", "tratador"], DOS_HORARIOS = ["prep", "oferta", "tipo"];
function comoSalva(s) {
  const d = structuredClone(D), poe = (de, em, ks) => ks.forEach(k => { if (de && k in de) em[k] = structuredClone(de[k]); else if (de) delete em[k]; });
  poe(s, d, DA_COMPOSICAO);
  const alvo = composicao(s, comDieta(s, calcula)), igual = x => composicao(x, comDieta(x, calcula)) === alvo;
  const junta = comGrade => structuredClone(s.itens).map(i => { const m = D.itens.find(o => o.alimento === i.alimento); poe(m, i, comGrade ? [...DO_PREPARO, "grade"] : D.refeicoes.length >= s.refeicoes.length ? DO_PREPARO : ["corte"]); return i; });
  const com = d.refeicoes.concat(s.refeicoes).some(o => o.diretos), mesmas = D.refeicoes.length === s.refeicoes.length && (!com || D.refeicoes.every((o, k) => (o.tipo || "") === (s.refeicoes[k].tipo || "")));
  const par = com ? Historico.pares(s.refeicoes, D.refeicoes).par : [], casam = D.refeicoes.length === s.refeicoes.length && par.every(z => z != null); // refeições trocadas de lugar continuam sendo as mesmas
  if (casam && com) par.forEach((z, k) => { const o = d.refeicoes[z]; delete o.diretos; poe(s.refeicoes[k], o, ["diretos"]); }); // a quantidade digitada é da composição
  // Primeiro, com os dias e as refeições de agora. Se a conta não fechar com a salva, eles voltam também.
  d.itens = junta(true); if (casam && s.itens.every(i => D.itens.some(o => o.alimento === i.alimento)) && igual(d)) return d;
  d.itens = junta(false); d.refeicoes = structuredClone(s.refeicoes); if (mesmas) d.refeicoes.forEach((o, k) => poe(D.refeicoes[k], o, DOS_HORARIOS));
  return Manejo.normaliza(d);
}
function voltaAoSalvo() {
  const s = guardadaAgora(), teste = structuredClone(D); if (!s) return;
  const poe = (d, nova) => { D = d; sujo = nova; guarda.por("rascunho", D); desenha(); };
  const a = arruma(s), d = comoSalva(a), resta = essencia(d) !== essencia(s); poe(d, resta);
  toast(resta ? "A composição voltou à salva. As outras mudanças ficaram: salve para guardar." : "Voltou à versão salva.", () => { if (D.id === teste.id) poe(teste, true); });
}
// "antes 19% · 1,98 kg", só com o que mudou no que aparece na tela.
const pctTela = v => nf(v, v < 1 ? 2 : 1) + "%";
function antesDe(as, inc, gAgora) { // as: alimentos; inc e gAgora: como estão agora
  if (!base) return null;
  const l = base.d.itens.filter(i => as.includes(i.alimento)); if (!l.length) return el("small", { cls: "antes" }, "novo");
  const s = soma(l), g = base.r && base.r.itens.filter(x => l.includes(x.item)).reduce((t, x) => t + x.pesadoG, 0) / (+base.d.animais || 1);
  const p = [pctTela(s) !== pctTela(inc) && pctTela(s), g != null && gAgora != null && Manejo.media(g) !== Manejo.media(gAgora) && Manejo.media(g)].filter(Boolean);
  return p.length ? el("small", { cls: "antes" }, "antes " + p.join(" · ")) : null;
}
function mudaCat(c, v) {
  const l = itensDe(c), s = soma(l); v = Math.min(100, Math.max(0, v));
  l.forEach(i => i.inc = +(s > 0 ? i.inc * v / s : v / l.length).toFixed(4));
}
// Se todos os pontos de distribuição da dieta passam a ser a Veterinária, a prioridade no preparo liga; se nenhum mais é, desliga. Com parte na Veterinária, ou em outro ponto, a marca fica como o formulador deixou.
const naVet = () => { const s = Recintos.setores(D); return !s.some(Ajustes.vet) ? 0 : s.every(Ajustes.vet) ? 2 : 1; };
function mudou(f) { const era = f && naVet(); f && f(); if (f) { const e = naVet(); if (e !== era && e !== 1) D.vet = e === 2; } sujo = true; guarda.por("rascunho", D); pedeDesenho(); }
// Espera o foco mudar de campo, ou o clique terminar, antes de redesenhar: sem isso o Tab e o clique se perderiam.
let apertado = false, pendente = 0;
const pedeDesenho = () => { if (apertado) { pendente = 1; return; } clearTimeout(pedeDesenho.t); pedeDesenho.t = setTimeout(desenha, 0); };
addEventListener("pointerdown", () => { apertado = true; }, true);
["pointerup", "pointercancel"].forEach(e => addEventListener(e, () => { apertado = false; if (pendente) { pendente = 0; setTimeout(pedeDesenho, 0); } }, true));

/* ---------- tela ---------- */
// O que falta conferir na dieta e no manejo, como aparece no alto do Resultado.
const pontosDe = (r, dieta, manejo, rd, rm) => !D.itens.length ? [] : [...rd.falta.map(x => ({ k: "dieta", ...x })), ...[...dieta.querySelectorAll(".aviso")].map((a, n) => ({ k: "dieta", t: a.dataset.curto, b: a.dataset.breve, s: ".aviso", n })), ...(manejo ? rm.falta.map(x => ({ k: "manejo", ...x })) : []), ...energiaPonto(r), ...nutsBaixos(r)];
// O mesmo, para uma dieta guardada que não está aberta: os Cientes dados na tela não valem para ela. Os nutrientes vêm à parte, com quanto têm.
function pontosFora(d) {
  const antes = [cientes, base]; cientes = new Set(); base = null;
  try { return comDieta(d, () => { const r = calcula(); return pontosDe(r, cartaoDieta(r), Manejo.cartao(r), resumoDieta(r), Manejo.resumoEtapa(r)).filter(x => x.k !== "fixo").map(x => x.t).concat(faltaTexto(pendencias(D)) || []); }); }
  finally { [cientes, base] = antes; }
}
// Os nutrientes selecionados em d.nuts que ficam abaixo da recomendação, com a porcentagem dela: { col: { n, p } }.
const baixosDe = (d, nuts = d.nuts) => comDieta(d, () => { const r = calcula(); return r ? Object.fromEntries(NUTS.filter(n => nuts.includes(n.col) && refNut(n) > 0).map(n => [n.col, { n, p: Real.de(r).real.nutriente(n.col) / refNut(n), baixo: estaBaixo(r, n) }])) : {}; });
// Redesenha tudo e devolve o foco ao mesmo campo.
function desenha() {
  const ativo = document.activeElement, foco = ativo?.dataset?.f, y = scrollY, alt = foco && !ativo.closest(".fixo") && ativo.getBoundingClientRect().top, yd = $(".fixo")?.scrollTop;
  const m = $("#tela");
  const fo = Acesso.formula();
  $("#bSalvar").classList.toggle("hidden", !DB || !fo); $("#bLista").classList.toggle("hidden", !DB || !fo); $("#bAjustes").classList.toggle("hidden", !DB || !Acesso.aprova()); Instituicao.convida(!!DB && Acesso.aprova()); $("#bPainel").classList.toggle("hidden", !DB || !fo && Acesso.atual() !== "lider");
  $("header .ini").classList.toggle("hidden", !Acesso.abreVarios()); contaPedidos(); Acesso.faixa();
  if (!DB) { m.className = ""; m.replaceChildren(telaBanco()); return; }
  if (!fo) { m.className = ""; $("#sub").textContent = "Formulação"; m.replaceChildren(Acesso.semFormulacao()); return; }
  Manejo.marcaPadroes(D); // o rascunho e a dieta nova não passam por arruma
  m.className = "duas"; $("#sub").textContent = (D.padrao ? "Dieta padrão" + (D.nome ? ": " + D.nome : "") : D.nome || "Nova formulação") + (sujo ? " · não salva" : ""); $("#sub").classList.toggle("sujo", sujo);
  const r = calcula(); base = versaoSalva(r);
  const dieta = cartaoDieta(r), manejo = Manejo.cartao(r), rd = resumoDieta(r), rm = Manejo.resumoEtapa(r);
  const pontos = pontosDe(r, dieta, manejo, rd, rm);
  const lib = r && D.itens.length && !D.padrao ? Liberacao.situacao(r) : null;
  m.replaceChildren(el("div", { cls: "col" }, cartaoAnimal(lib && Liberacao.faixa(r, lib, pontos.length)), etapa("dieta", dieta, rd), etapa("manejo", manejo, rm), lib && Liberacao.cartao(r, lib, pontos), D.itens.length && !D.padrao ? Historico.cartao() : null), el("div", { cls: "card fixo" }, resultado(r, pontos)));
  if (foco) m.querySelector(`[data-f="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  scrollTo(0, y);
  // O botão que a pessoa acabou de usar fica no mesmo lugar, mesmo que um aviso apareça acima dele.
  const volta = typeof alt === "number" && m.querySelector(`[data-f="${CSS.escape(foco)}"]`); if (volta) scrollBy(0, volta.getBoundingClientRect().top - alt);
  // Nome de nutriente que quebraria a linha aparece pela sigla; o inteiro fica ao passar o mouse.
  [...m.querySelectorAll(".nut [data-sigla]")].filter(x => x.offsetHeight > 26).forEach(x => x.firstChild.data = x.dataset.sigla);
  if (yd) $(".fixo").scrollTop = yd;
  Lado?.desenhou();
}
const campo = (rot, f, val, por, extra = {}) => el("label", { cls: "c" }, rot, el("input", { "data-f": f, value: val, inputmode: "decimal", autocomplete: "off", onchange: e => mudou(() => por(e.target.value)), ...extra }));
const escolha = (rot, f, val, vazio, abre) => el("label", { cls: "c larga" }, rot, el("button", { cls: "sel" + (val ? "" : " vazio"), "data-f": f, type: "button", onclick: abre }, val || vazio));
const lista = (rot, f, ops, val, por) => el("label", { cls: "c" }, rot, el("select", { "data-f": f, onchange: e => mudou(() => por(e.target.value)) }, ops.map(([v, t]) => el("option", { value: v, selected: String(v) === String(val) }, t))));

// Título de uma etapa: o número em destaque e o nome.
const tituloEtapa = (n, t) => el("h2", { cls: "etapa" }, el("span", { cls: "num" }, String(n)), " " + t);
// Aviso: bloco que não passa despercebido. "curto" é o que aparece na lista de pontos do Resultado; "breve", o que cabe em uma linha ao lado do título.
// "chave" identifica o aviso para o Ciente.
// O Ciente fica ao lado do botão do aviso. Quando há várias opções, uma por linha, ele vem depois delas.
function aviso(chave, curto, breve, ...f) {
  if (jaViu(chave)) return null;
  const a = el("div", { cls: "aviso", "data-chave": chave, "data-curto": curto, "data-breve": breve }, ...f), l = a.querySelectorAll(":scope > div");
  (l.length === 1 && l[0].children.length === 1 ? l[0] : a).append(" ", bCiente(chave)); return a;
}
// Ciente: o formulador viu o aviso e decidiu seguir assim. Vale até sair da dieta; não é gravado nem conta como mudança.
let cientes = new Set();
const jaViu = chave => cientes.has(chave);
function bCiente(chaves) {
  const l = [chaves].flat();
  return el("button", { cls: "ciente", type: "button", title: "Já vi. Tirar este aviso da tela", onclick: () => {
    const antes = cientes, id = D.id; cientes = new Set([...antes, ...l]); desenha();
    toast("Aviso retirado. Ele volta quando você abrir a dieta de novo.", () => { if (D.id === id) { cientes = antes; desenha(); } });
  } }, "Ciente");
}
const linhaPende = (chaves, t) => [chaves].flat().every(jaViu) ? null : el("div", {}, t, " ", bCiente(chaves));
const chaveCadastro = d => "cadastro " + pendencias(d).join();

function telaBanco() {
  const inp = el("input", { type: "file", accept: ".xlsm,.xlsx", cls: "hidden", onchange: e => carregaBanco(e.target.files[0]) });
  const nuv = Nuvem.disponivel(), con = Nuvem.conectado(), es = Nuvem.estado();
  if (con && !Acesso.real()) return Acesso.semFormulacao();
  if (con && es.t === "Pasta não encontrada nesta conta") return telaLink();
  if (nuv) return el("div", { cls: "card centro" }, el("img", { cls: "logoB", src: "bradypus.png", alt: "Bradypus, manejo nutricional e alimentar" }), el("h2", {}, "Bradypus 2.0"), el("p", {}, con ? (es.erro ? es.t + "." : "Buscando o Banco e as dietas no OneDrive…") : "Entre com a conta Microsoft para abrir o Banco e as dietas."), inp,
    !con ? el("button", { cls: "btn pri", onclick: Nuvem.entrar }, "Entrar") : es.erro && el("button", { cls: "btn pri", onclick: Nuvem.sincronizar }, "Tentar de novo"), el("p", {}, el("button", { cls: "lnk", onclick: () => inp.click() }, "Usar um arquivo do Banco deste computador")));
  return el("div", { cls: "card centro" }, el("h2", {}, "Escolha o seu Banco de alimentos"), el("p", {}, "Use o arquivo Banco.xlsm. Ele fica guardado só neste computador."), inp, el("button", { cls: "btn pri", onclick: () => inp.click() }, "Escolher arquivo"));
}
// A conta não foi liberada no OneDrive. O link da pasta já vem no app; colar outro fica para quando ele mudar.
function telaLink() {
  const i = el("input", { type: "url", cls: "sel", placeholder: "https://1drv.ms/…", "aria-label": "Link da pasta das dietas", value: Nuvem.linkPasta() });
  return el("form", { cls: "card centro", onsubmit: e => { e.preventDefault(); Nuvem.usaLink(i.value); } }, el("h2", {}, "Esta conta ainda não abre a pasta das dietas"), el("p", {}, `Você entrou com a conta ${Nuvem.email()}. Peça ao responsável técnico para compartilhar a pasta com ela no OneDrive.`),
    el("div", { cls: "chips", style: "justify-content:center" }, el("button", { cls: "btn pri", type: "button", onclick: Nuvem.sincronizar }, "Tentar de novo"), el("button", { cls: "btn", type: "button", onclick: () => Nuvem.entrar() }, "Trocar de conta")),
    el("details", {}, el("summary", {}, "Recebi outro link da pasta"), i, el("div", { cls: "chips", style: "justify-content:center" }, el("button", { cls: "btn" }, "Usar este link"))));
}
async function carregaBanco(arq) {
  if (!arq) return;
  try { toast("Lendo o Banco…"); const b = await Leitor.lerBanco(await arq.arrayBuffer()); b.arquivo = arq.name; b.tag = DB?.tag; prepara(b); if (!guarda.por("banco", b)) toast("Banco lido, mas não coube na memória deste navegador."); else toast(b.al.linhas.length + " alimentos carregados."); desenha(); }
  catch (e) { toast(e.message || "Não consegui ler este arquivo."); }
}

// O Pronto do fim da etapa: ela recolhe e a tela vai para o resumo dela, com a etapa seguinte logo abaixo.
function prontoNoFim(k, fecha) {
  return el("div", { cls: "fim" }, el("button", { cls: "btn", "data-f": "fim" + k, onclick: () => {
    fecha(); desenha();
    const b = $(`[data-f="abre${k}"]`), c = b.closest(".card"); b.focus({ preventScroll: true });
    scrollBy(0, c.getBoundingClientRect().top - $("header").offsetHeight - 14);
  } }, "Pronto"));
}

// "Tirar de uso" à esquerda e Pronto à direita. A pergunta ocupa a linha inteira, acima do Pronto.
function fimAnimal(pronto) {
  const t = tirarDaqui(), p = pronto && prontoNoFim("Animal", () => { animalAberto = false; tirando = null; });
  if (!p) return t && el("div", { cls: "fim" }, t);
  if (t?.matches(".pergunta")) return [t, p];
  if (t) p.prepend(t);
  return p;
}

function campoSetor() {
  const fora = D.setor && !Ajustes.oficial(D.setor);
  return el("label", { cls: "c" }, "Ponto de distribuição", el("select", { cls: fora || vazioAqui(D.setor).cls ? "falta" : "", "data-f": "setor", onchange: e => mudou(() => D.setor = e.target.value) }, Recintos.opcoes(D.setor, "Escolher").map(([v, t, sim]) => el("option", { value: v, selected: sim }, t))));
}
// Na dieta que começou por uma padrão, o que é do animal vem em branco e destacado.
const vazioAqui = tem => D.origem && !tem ? { cls: "falta" } : {};
// faixa: a situação da dieta na bancada, com o botão de liberar.
function cartaoAnimal(faixa) {
  const pronto = energia() > 0 && D.modelo && +D.peso > 0, falta = D.nome ? faltaTexto(pendencias(D)) : "";
  const vet = D.vet ? el("div", { cls: "selos" }, el("span", { cls: "vet" }, "Veterinária: prioridade no preparo")) : null;
  const fora = D.fora ? el("div", { cls: "parada" }, el("span", {}, "Esta dieta está fora de uso."), el("button", { cls: "btn", "data-f": "volta", onclick: () => poeEmUso(D, true) }, "Usar de novo")) : null;
  if (pronto && !animalAberto) return el("section", { cls: "card" }, fora, Propria.faixa(), Padroes.faixa(), el("div", { cls: "topo", style: "margin:0" },
    el("div", { style: "flex:1" }, tituloEtapa(1, D.nome || "Animal"), vet, D.especie || D.setor || Recintos.onde(D) || D.bancada ? el("div", { cls: "muted" }, [D.especie, Recintos.setores(D).length && (Recintos.setores(D).length > 1 ? "Pontos de distribuição: " : "Ponto de distribuição: ") + Recintos.setores(D).join(", "), D.recintos ? (D.individual ? "Animais: " : "Recintos: ") + D.recintos.map(Recintos.rotulo).join(", ") : D.recinto && "Recinto: " + D.recinto, D.bancada && "Bancada: " + D.bancada, D.bloco && "Bloco: " + D.bloco, D.semEtiqueta && "Sem etiquetas"].filter(Boolean).join(" · ")) : null, el("div", { cls: "muted" }, `${nf(+D.peso, 3)} kg · ${D.padrao ? "" : (D.recintos ? Recintos.resumo(D.recintos) : Recintos.nAnimais(+D.animais || 1)) + " · "}${MODELOS.find(m => m[0] === D.modelo)[1]} · ${nf(energia())} kcal por dia`), falta && !jaViu(chaveCadastro(D)) ? el("div", { cls: "pende" }, linhaPende(chaveCadastro(D), falta)) : null),
    el("button", { cls: "btn", "data-f": "abreAnimal", onclick: () => { animalAberto = true; desenha(); } }, "Alterar")), faixa);
  const tmb = TAXA[D.taxa]?.["Tipo de Taxa metabólica"] === "TMB", com = c => e => { e.classList.add(c); return e; }, meia = com("meia"), larga = com("larga"), comBotao = c => { const b = Recintos.botaoPlantel(); return b ? el("div", { cls: "meia recUm" }, c, b, Recintos.opcoesPlantel()) : meia(c); }, comMedia = c => { const b = Recintos.usarMedia(); return b ? el("div", { cls: "meia recUm" }, c, ...b) : c; };
  const ajuste = tmb ? e => e : meia; // com a taxa basal, os três campos de energia dividem a linha
  return el("section", { cls: "card" }, fora, Propria.faixa(), Padroes.faixa(), el("div", { cls: "topo" }, tituloEtapa(1, "Animal"), pronto && el("button", { cls: "btn", "data-f": "abreAnimal", onclick: () => { animalAberto = false; tirando = null; desenha(); } }, "Pronto")),
    el("div", { cls: "campos animal" },
      D.padrao ? larga(campo("Nome da dieta padrão", "nome", D.nome, v => D.nome = v.trim(), { inputmode: "text" })) : larga(campo("Nome do animal", "nome", Nomes.animal(D), v => Nomes.poeAnimal(D, v), { inputmode: "text", placeholder: "Se tiver" })),
      meia(campo("Nome comum", "comum", Nomes.comum(D), v => Nomes.poeComum(D, v, Especies.todas()), { inputmode: "text", list: "especies", ...vazioAqui(Nomes.comum(D)) })),
      meia(campo("Nome científico", "cientifico", Nomes.cientifico(D), v => Nomes.poeCientifico(D, v), { inputmode: "text" })),
      D.padrao ? null : meia(campoSetor()),
      D.recintos || D.padrao ? null : comBotao(campo("Recinto", "recinto", D.recinto || "", v => D.recinto = v.trim(), { inputmode: "text", ...(Populacao.tem() && { list: "recPlantel" }), ...vazioAqui(D.recinto) })),
      meia(lista("Bancada que prepara", "bancada", [["", "Escolher"], ...[...new Set([...BANCADAS, D.bancada])].filter(Boolean).map(b => [b, b])], D.bancada || "", v => { D.bancada = v; if (D.bloco !== Blocos.RACOES && !Ajustes.blocos(v).includes(D.bloco)) delete D.bloco; })),
      D.padrao || !D.bancada || !Ajustes.blocos(D.bancada).length && !D.bloco ? null : meia(lista("Bloco de preparo", "bloco", [["", "Escolher"], ...[...new Set([...Ajustes.blocos(D.bancada), Blocos.RACOES, D.bloco])].filter(Boolean).map(b => [b, b])], D.bloco || "", v => { if (v) D.bloco = v; else delete D.bloco; })),
      D.padrao || D.recintos && !D.vet && naVet() < 2 ? null : meia(el("label", { cls: "chk marcaVet" + (D.vet ? " sim" : "") }, el("input", { type: "checkbox", "data-f": "vet", checked: !!D.vet, onchange: e => mudou(() => D.vet = e.target.checked) }), "Está na Veterinária (prioridade no preparo)")),
      D.padrao ? null : meia(el("label", { cls: "chk marcaEtq" }, el("input", { type: "checkbox", "data-f": "etiqueta", checked: !D.semEtiqueta, onchange: e => mudou(() => { if (e.target.checked) delete D.semEtiqueta; else D.semEtiqueta = true; }) }), "Imprimir etiquetas das vasilhas")),
      D.padrao ? null : Recintos.marca(), D.recintos ? Recintos.quadro() : null,
      comMedia(campo("Peso referência (kg)", "peso", D.peso === "" ? "" : nf(+D.peso, 4), v => D.peso = lerNum(v) || "", vazioAqui(+D.peso > 0))),
      D.recintos || D.padrao ? null : campo("Quantos animais", "animais", D.animais, v => { D.animais = Math.max(1, Math.round(lerNum(v))); D.refeicoes.forEach(o => { if (o.porAnimal) o.vasilhas = D.animais; }); }),
      escolha("Gasto de energia: referência", "taxa", D.taxa, "Escolher espécie ou grupo", () => escolher("Gasto de energia", Object.values(TAXA).map(x => ({ v: x.Grupo, t: x.Grupo, s: x["Fórmula"] })), v => D.taxa = v)),
      tmb && meia(campo("Multiplicar a taxa basal por", "tmb", nf(+D.tmb, 2), v => D.tmb = lerNum(v) || 1)),
      ajuste(lista("Ajuste de energia", "ajuste", Array.from({ length: 30 }, (_, i) => (i - 9) * 10).map(p => [p, (p > 0 ? "+" : "") + p + "%"]), D.ajuste, v => D.ajuste = +v)),
      ajuste(campo("kcal pré-definida", "kcal", D.kcalFixa, v => D.kcalFixa = lerNum(v) || "", { placeholder: "opcional" })),
      larga(lista("Fórmula para determinação de energia", "modelo", [["", "Escolher"], ...MODELOS], D.modelo, v => D.modelo = v)),
      escolha("Recomendação de nutrientes", "recom", D.recom, "Escolher espécie ou grupo", () => escolher("Recomendação de nutrientes", Object.keys(REQ).map(x => ({ v: x, t: x })), v => D.recom = v))),
    el("datalist", { id: "especies" }, [...new Set(Especies.todas().map(v => Nomes.comum({ especie: v })))].map(v => el("option", { value: v }))),
    faixa, fimAnimal(pronto));
}

// Aberta, a etapa ganha o botão Pronto. Fechada, vira título, resumo e o que ainda pede atenção: { t: resumo, falta: [avisos] }.
function etapa(k, card, { t, falta }) {
  if (!card || !D.itens.length) return card;
  const bt = (rot, f) => el("button", { cls: "btn", "data-f": "abre" + k, onclick: () => { fechadas[k] = f; desenha(); } }, rot);
  if (!fechadas[k]) { card.querySelector(".topo").append(bt("Pronto", true)); card.append(prontoNoFim(k, () => fechadas[k] = true)); return card; }
  const avisos = [...falta.map(x => [x.c, x.t]), ...[...card.querySelectorAll(".aviso")].map(a => [a.dataset.chave, a.dataset.curto])];
  return el("section", { cls: `card ${k} ${avisos.length ? "pendente" : ""}` }, el("div", { cls: "topo", style: "margin:0" }, el("div", { style: "flex:1" }, card.querySelector("h2").cloneNode(true), el("div", { cls: "muted" }, t), avisos.length ? el("div", { cls: "pende" }, avisos.map(a => linhaPende(...a))) : null), bt("Alterar", false)));
}
const faltaPara100 = () => +(100 - +soma(D.itens).toFixed(1)).toFixed(1); // a conta com o total como aparece na tela
const faltaTotal = d => d > 0.05 ? `, faltam ${nf(d, 1)}%` : d < -0.05 ? `, passou ${nf(-d, 1)}%` : "";
function resumoDieta(r) {
  const tot = soma(D.itens), d = faltaTotal(faltaPara100());
  return { t: CATS.filter(c => itensDe(c.id).length).map(c => { const s = soma(itensDe(c.id)); return `${c.nome} ${nf(s, s < 1 ? 2 : 1)}%`; }).join(" · ") + (r ? ` · ${Manejo.media(r.pesado / (+D.animais || 1))} por dia${D.animais > 1 || D.recintos ? ", por animal" : ""}` : ""), falta: d && !jaViu("total") ? [{ c: "total", t: `Total ${nf(tot, 1)}%${d}`, b: `Total ${nf(tot, 1)}%`, s: ".soma" }] : [] };
}
function cartaoDieta(r) {
  const tot = soma(D.itens), usadas = CATS.filter(c => itensDe(c.id).length), livres = CATS.filter(c => !itensDe(c.id).length && Object.values(ALIM).some(a => a["Grupo alimentar"] === c.id));
  const fora = D.itens.filter(i => !ALIM[i.alimento]);
  const falta = faltaPara100(), saiu = base ? base.d.itens.filter(i => ALIM[i.alimento] && !D.itens.some(o => o.alimento === i.alimento)) : [];
  const boa = r ? precisaoBoa(r) : D.precisao, sug = Perfis.sugeridas(), vistas = livres.filter(c => maisCats || !sug || sug.has(c.id));
  const sol = !!r && Solver.aberto(); // com a sugestão aberta, mínimo, máximo e sugerido ocupam o lugar das outras colunas
  return el("section", { cls: "card dieta" + (sol ? " comSolver" : "") }, el("div", { cls: "topo" }, tituloEtapa(2, "Dieta"),
    el("label", { style: "display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px" }, "Pesar de", el("select", { cls: "sel", style: "width:auto;margin:0", "data-f": "prec", onchange: e => mudou(() => D.precisao = +e.target.value) }, PREC.map(p => el("option", { value: p, selected: p === D.precisao }, `${rotP(p)} em ${rotP(p)}`))))),
    boa < D.precisao ? aviso("precisao", "Precisão da balança ruim para esta dieta", "Pesar mais fino", `Pesar de ${rotP(D.precisao)} em ${rotP(D.precisao)} é impreciso para esta dieta. `, el("button", { "data-f": "boa", onclick: () => mudou(() => D.precisao = boa) }, `Usar ${rotP(boa)} em ${rotP(boa)}`)) : null,
    sol ? Solver.titulos() : r && usadas.length ? el("div", { cls: "lin muted titulos" }, el("span", { title: "Matéria natural: o alimento como é servido, com a água" }, "% em MN"), el("span", { cls: "ms", title: "Quanto o item representa da matéria seca da dieta" }, "% em MS"), el("span", { cls: "g" }, D.animais > 1 || D.recintos ? ["Média por dia,", el("br"), "por animal (MN)"] : ["Média por", el("br"), "dia (MN)"])) : null,
    usadas.length ? usadas.map(c => linhaCat(c, r, boa < D.precisao, sol)) : el("p", { cls: "muted" }, "Escolha as categorias que entram na dieta."),
    sol ? Solver.novos() : null,
    saiu.length ? el("div", { cls: "antes saiu" }, "Retirado neste teste: " + saiu.map(i => { const x = base.r?.itens.find(q => q.item === i); return `${Manejo.nomeItem(i)} (${[pctTela(+i.inc || 0), x && Manejo.media(x.pesadoG / (+base.d.animais || 1))].filter(Boolean).join(" · ")})`; }).join(", ")) : null,
    fora.length ? aviso("banco " + fora.map(i => i.alimento).join(), "Alimento fora do Banco", "Fora do Banco", "Fora do Banco atual e sem contar na dieta: " + fora.map(i => i.alimento).join(", ") + ". ", el("button", { onclick: () => mudou(() => D.itens = D.itens.filter(i => ALIM[i.alimento])) }, "Retirar")) : null,
    usadas.length ? el("div", { style: "margin-top:10px" }, el("div", { cls: "barra", "aria-hidden": "true" }, usadas.map(c => el("i", { style: `width:${Math.min(100, soma(itensDe(c.id)) * 100 / Math.max(100, tot))}%;background:${c.cor}` }))),
      el("div", { cls: "soma" + (Math.abs(falta) > 0.05 && !jaViu("total") ? " errada" : "") }, el("span", {}, `Total ${nf(tot, 1)}%` + faltaTotal(falta)), Math.abs(falta) > 0.05 && tot > 0 && el("button", { cls: "btn", "data-f": "cem", onclick: () => mudou(() => D.itens.forEach(i => i.inc = +(i.inc * 100 / tot).toFixed(4))) }, "Ajustar para 100%"), Solver.botao(r), Math.abs(falta) > 0.05 && !jaViu("total") && bCiente("total")), sol ? Solver.painel() : null) : null,
    r?.fixos.length ? el("div", { cls: "muted somaFixos" }, `Mais ${Manejo.media(r.fixos.reduce((s, x) => s + x.pesadoG, 0) / (+D.animais || 1))} por dia${D.animais > 1 || D.recintos ? ", por animal," : ""} em ${Manejo.tiposFixos()}, fora dos 100%.`) : null,
    livres.length ? [el("div", { cls: "muted", style: "margin-top:14px" }, "Adicionar"), el("div", { cls: "chips" }, vistas.map(c => el("button", { onclick: () => novaCat(c) }, "+ " + c.nome)),
      vistas.length < livres.length || maisCats && sug ? el("button", { cls: "mais", "data-f": "maisCats", "aria-expanded": String(maisCats), onclick: () => { maisCats = !maisCats; desenha(); } }, maisCats ? "Menos categorias" : "Mais categorias") : null)] : null,
    el("div", { style: "margin-top:6px" }, Alimentos.atalho()));
}
// Quanto um ou mais itens representam da matéria seca da dieta, a partir da % em matéria natural escolhida pelo formulador.
function msDe(xs, r) {
  const ms = l => l.reduce((t, x) => t + (+x.item.inc || 0) * (x.ms || 0), 0), tot = r ? ms(r.itens) : 0, v = tot > 0 ? ms(xs) / tot * 100 : 0;
  return el("small", { cls: "ms" }, v > 0 ? pctTela(v) : "–");
}
const rotP = p => p >= 1000 ? p / 1000 + " kg" : p + " g";
const poeItem = (alimento, inc) => D.itens.push(Manejo.comPadroes({ alimento, inc, come: 100 }));
function novaCat(c) {
  const inc = Math.max(0, Math.min(10, +(100 - soma(D.itens)).toFixed(2)));
  if (c.media && ALIM[c.media]) return mudou(() => poeItem(c.media, inc));
  pegaAlimento(c, v => poeItem(v, inc));
}
const pegaAlimento = (c, por) => escolher(c.nome, Object.values(ALIM).filter(a => a["Grupo alimentar"] === c.id && (a.Alimento === c.media || !D.itens.some(i => i.alimento === a.Alimento))).sort((a, b) => (b.Alimento === c.media) - (a.Alimento === c.media)).map(a => ({ v: a.Alimento, t: a.Alimento === c.media ? "Média da categoria" : a.Alimento, s: (a.servidos ? Proporcao.texto(c.id) + " · " : "") + `Proteína ${nf(+a["PB (%MN)"] || 0, 1)}% · água ${nf(+a["Umidade (%)"] || 0)}%` + Marcas.rotulo(a.Alimento) + (a.novo ? " · cadastrado no app" : "") })), por, false, Alimentos.atalho());
function linhaCat(c, r, calado, sol) {
  const l = itensDe(c.id), s = soma(l), ab = aberta === c.id, rs = r ? r.itens.filter(x => l.includes(x.item)) : [];
  const g = rs.reduce((t, x) => t + x.pesadoG, 0), an = +D.animais || 1, soMedia = l.length === 1 && l[0].alimento === c.media;
  // 1 ponto por clique; abaixo de 1%, 0,1. Quando o clique cruzaria os 100% do total, para exatamente neles.
  const anda = (v, d) => {
    const resta = +(100 - soma(D.itens)).toFixed(4), passo = d * (v < 1 || v === 1 && d < 0 ? .1 : 1);
    const muda = Math.abs(resta) < .05 ? passo + resta : resta * d > 0 && Math.abs(resta) < Math.abs(passo) + .05 ? resta : passo; // sobra que a tela não mostra é absorvida
    return +Math.min(100, Math.max(0, v + muda)).toFixed(4);
  };
  const passo = d => mudou(() => mudaCat(c.id, anda(soma(itensDe(c.id)), d)));
  // Com um nutriente aberto no Resultado: o que acontece com ele se este alimento aumentar.
  const nut = r && nutAberto && NUTS.find(n => n.col === nutAberto && !/Ca\/P|EM\/PB/.test(n.col)), vn = nut && r.nutriente(nut.col);
  const seta = i => { const x = nut && rs.find(q => q.item === i); if (!x || !(x.ms > 0)) return null; const t = (+x.a[nut.col] || 0) / x.ms, sobe = t > vn; return el("small", { cls: "seta " + (sobe ? "sobe" : "desce"), title: `Aumentar ${sobe ? "sobe" : "baixa"}: ${nut.nome}` }, sobe ? "▲ sobe" : "▼ baixa"); };
  const pct = (rot, f, v, menos, mais, por, cls = "") => el("div", { cls: "pct " + cls }, el("button", { "aria-label": "Diminuir " + rot, "data-f": "menos" + f, onclick: menos }, "−"), el("input", { "aria-label": rot + " em % da dieta", "data-f": "pct" + f, inputmode: "decimal", value: nf(v, v < 1 ? 2 : 1) + "%", onfocus: e => e.target.select(), onchange: e => mudou(() => por(lerNum(e.target.value))) }), el("button", { "aria-label": "Aumentar " + rot, "data-f": "mais" + f, onclick: mais }, "+"));
  const avisos = l.map(Marcas.aviso);
  rs.forEach(x => {
    if (!calado || c.id === "Suplementos" || x.item.inc < 5 || x.item.gUn > 0) avisos.push(Manejo.sugestao(x, r));
    avisos.push(Manejo.pedeTamanho(x));
    if (!(x.em > 0) && !["Suplementos", "Bebidas"].includes(c.id)) avisos.push(aviso("semEnergia " + x.item.alimento, x.item.alimento + ": sem energia no Banco", "Sem energia", `${x.item.alimento} está sem energia no Banco para a fórmula escolhida. A dieta pode sair maior do que deveria.`));
  });
  if (c.media && !ALIM[c.media]?.servidos && s > 20 && l.some(i => i.alimento === c.media)) avisos.push(aviso("media " + c.id, `${c.nome}: média acima de 20% da dieta`, "Média > 20%", `Acima de 20%, a média pode ficar longe do que é servido. `, el("button", { onclick: () => { aberta = c.id; desenha(); } }, "Escolher os alimentos")));
  return el("div", { cls: "cat", style: "--cor:" + c.cor }, el("div", { cls: "lin" },
    el("button", { cls: "nome", "aria-expanded": String(ab), "data-f": "cat" + c.id, onclick: () => { aberta = ab ? null : c.id; desenha(); } }, c.nome, el("small", { cls: l.length > 1 ? "" : "um" }, (soMedia ? "Média da categoria" : l.length > 1 ? l.length + " alimentos" : l[0].alimento) + (ab ? " ▴" : " ▾"))),
    antesDe([...new Set([...l, ...(base ? base.d.itens.filter(i => ALIM[i.alimento]?.["Grupo alimentar"] === c.id) : [])].map(i => i.alimento))], s, r && g / an) || el("span", { cls: "antes" }),
    pct(c.nome, c.id, s, () => passo(-1), () => passo(1), v => mudaCat(c.id, v)), msDe(rs, r),
    el("div", { cls: "g" }, r ? Manejo.media(g / an) : "–", l.length === 1 ? seta(l[0]) : null), sol ? l.length > 1 ? Solver.daCategoria(l.map(i => i.alimento)) : Solver.celulas(l[0].alimento) : null),
    l.length > 1 && l.map((i, k) => { const x = rs.find(q => q.item === i), n = i.alimento === c.media ? "Média" : i.alimento, f = c.id + "_" + k, vai = d => () => mudou(() => i.inc = anda(+i.inc || 0, d));
      return el("div", { cls: "lin sub" }, el("div", { cls: "sn" }, n), antesDe([i.alimento], +i.inc || 0, x && x.pesadoG / an) || el("span", { cls: "antes" }), pct(n, f, +i.inc || 0, vai(-1), vai(1), v => i.inc = Math.min(100, Math.max(0, v)), "mini"), msDe(x ? [x] : [], r), el("div", { cls: "g" }, seta(i), el("span", {}, x ? Manejo.media(x.pesadoG / an) : "–")), sol ? Solver.celulas(i.alimento) : null); }),
    avisos, ab && el("div", { cls: "det" }, l.map((i, k) => {
      const x = rs.find(q => q.item === i), f = c.id + k;
      return el("div", { cls: "item" }, el("div", { cls: "larga" }, el("button", { cls: "sel", "data-f": "al" + f, onclick: () => pegaAlimento(c, v => { i.alimento = v; ["gUn", "un", "med", "gAntes", "presas", "revisto"].forEach(k => delete i[k]); Manejo.volumosoEmUn(i); }) }, i.alimento === c.media ? "Média da categoria" : i.alimento), el("b", {}, x ? Manejo.resumo(x) : ""), el("button", { cls: "x", "aria-label": "Retirar " + i.alimento, onclick: () => mudou(() => D.itens.splice(D.itens.indexOf(i), 1)) }, "✕")),
        campo("Quanto ele come (%)", "come" + f, i.come || 100, v => i.come = Math.min(100, Math.max(1, lerNum(v) || 100))),
        lista("Pesar de", "pr" + f, [["", "Igual ao geral"], ...PREC.map(p => [p, rotP(p)])], i.precisao || "", v => i.precisao = +v || null));
    }), el("button", { cls: "lnk", "data-f": "add" + c.id, onclick: () => pegaAlimento(c, v => poeItem(v, 0)) }, "+ Outro alimento em " + c.nome.toLowerCase())));
}

// Vale o que é pesado de verdade, também com o arredondamento de cada recinto (Real).
const estaBaixo = (r, n) => refNut(n) > 0 && Real.de(r).real.nutriente(n.col) < refNut(n) * .995;
// O zero do Banco quase sempre é falta de análise, e por isso conta como sem dado (Lucas, 30/12/2026). Estes são os zeros verdadeiros, só os óbvios: na dúvida, fica como sem dado.
// Zero verdadeiro fora da lista: escrever 0,00001 no Banco. No alimento cadastrado no app (novo), o que não foi preenchido fica vazio, e o 0 digitado vale. As contas não mudam: vazio e zero somam zero.
const FIBRAS = "FB|Fibra Diet|Celulose|Hemicelulose|Lignina|FDN|FDA", ZEROS = [
  { grupos: ["Carnes", "Pescado"], cols: `${FIBRAS}|Amido|Lactose`, menos: /camar[ãa]o|caranguejo|siri/i }, // a casca do camarão e do caranguejo tem quitina, que a análise mede como fibra
  { grupos: ["Derivados OA"], cols: `${FIBRAS}|Amido` }, // ovos, leite e derivados
  { grupos: ["Frutas", "Legumes", "Verduras", "Volumosos", "Cereais", "Sementes"], cols: "Vitamina B12|Taurina|Lactose", menos: /matinais|silagem/i },
  { grupos: ["Gorduras"], cols: `PB|${FIBRAS}|Amido|Lactose`, so: /^([óo]leo|azeite|banha)/i }
].map(z => ({ ...z, cols: new RegExp(`^(${z.cols})`) }));
const zeroCerto = (a, col) => ZEROS.some(z => z.grupos.includes(a["Grupo alimentar"]) && z.cols.test(col) && !z.menos?.test(a.Alimento) && (!z.so || z.so.test(a.Alimento)));
const temDado = (a, col) => typeof a[col] === "number" && (a[col] !== 0 || !!a.novo || zeroCerto(a, col));
// Abaixo do recomendado, mas com menos de 75% da matéria seca da dieta com o valor no Banco: aparece em cinza, e não em vermelho (Lucas, 30/12/2026).
// Muda só a cor: o nutriente continua contando como abaixo nos avisos e no solver, que usam estaBaixo.
const POUCO = 75, dadosDe = (r, n) => Math.round(Resumo.dados(Real.de(r).real, n.col)), poucoDado = (r, n) => estaBaixo(r, n) && dadosDe(r, n) < POUCO;
const nutsAvisados = r => r ? NUTS.filter(n => D.nuts.includes(n.col) && estaBaixo(r, n) && !jaViu("nut " + n.col)) : [];
function nutsBaixos(r) {
  const l = nutsAvisados(r);
  return l.length ? [{ k: "fixo", s: ".falta1", todos: true, t: l.length > 1 ? l.length + " nutrientes abaixo do recomendado" : l[0].nome + " abaixo do recomendado" }] : [];
}
// Energia real fora da faixa: abaixo de 99,5% ou acima de 110% da necessidade. Como nos nutrientes, avisam só a cor do número e a lista de pontos do fim, sem caixa (Lucas).
const energiaFora = e => e < .995 ? "falta" : e > 1.1 ? "passa" : "";
function energiaPonto(r) {
  const e = r ? Real.de(r).real.energia : 1, c = energiaFora(e);
  return c ? [{ k: "fixo", s: ".ener ." + c, t: c === "falta" ? `Faltam ${nf((1 - e) * 100, 1)}% da energia` : `Energia ${nf((e - 1) * 100)}% acima da necessidade` }] : [];
}
// Vai até o ponto e pisca. Nos nutrientes, pisca todos os que estão abaixo.
const pisca = a => { a.classList.add("pisca"); setTimeout(() => a.classList.remove("pisca"), 1600); };
const vai = p => () => { atAberta = false; fechadas[p.k] = false; desenha(); const l = document.querySelectorAll(`.${p.k} ${p.s}`), a = p.todos ? [...l] : [l[p.n || 0]].filter(Boolean); if (!a.length) return; a[0].scrollIntoView({ block: "center" }); a.forEach(pisca); };
// No fim, na etapa 4: todos os pontos, com os nutrientes e a energia. Um aparece escrito; vários abrem embaixo.
let fimAberto = false;
function pontosNoFim(pontos) {
  if (!pontos.length || jaViu("pontos")) return null;
  const bt = (p, k) => el("button", { cls: "lnk", type: "button", "data-f": k, onclick: vai(p) }, p.t);
  return el("div", { cls: "pfim" }, el("div", {}, pontos.length === 1 ? ["Atenção: ", bt(pontos[0], "fimPonto0")] : el("button", { cls: "lnk", type: "button", "data-f": "fimPontos", "aria-expanded": String(fimAberto), onclick: () => { fimAberto = !fimAberto; desenha(); } }, `Atenção: ${pontos.length} pontos para conferir ${fimAberto ? "▴" : "▾"}`), " ", bCiente("pontos")),
    pontos.length > 1 && fimAberto ? el("ul", {}, pontos.map((p, n) => el("li", {}, bt(p, "fimPonto" + n)))) : null);
}
// Os pontos da dieta e do manejo, ao lado do título. Nutriente e energia não entram aqui: já estão em vermelho no próprio valor (Lucas). Um ponto aparece escrito; vários abrem em uma lista por cima, sem empurrar os nutrientes.
function atencao(pontos) {
  if (!pontos.length) return null;
  if (pontos.length === 1) return el("div", { cls: "atencao" }, el("button", { cls: "alerta", "data-f": "pontos", title: pontos[0].t, "aria-label": pontos[0].t, onclick: vai(pontos[0]) }, el("span", {}, pontos[0].b)));
  return el("div", { cls: "atencao" }, el("button", { cls: "alerta", "data-f": "pontos", title: pontos.map(p => p.t).join("\n"), "aria-label": pontos.length + " pontos para conferir", "aria-expanded": String(atAberta), onclick: () => { atAberta = !atAberta; desenha(); } }, el("span", {}, `${pontos.length} pontos ${atAberta ? "▴" : "▾"}`)),
    atAberta ? el("ul", {}, pontos.map((p, n) => el("li", {}, el("button", { "data-f": "ponto" + n, onclick: vai(p) }, p.t)))) : null);
}
document.addEventListener("click", e => { if (atAberta && !e.target.closest(".atencao")) { atAberta = false; document.querySelector(".atencao ul")?.remove(); pedeDesenho(); } });
function resultado(r, pontos) {
  const cab = el("div", { cls: "topo" }, el("h2", {}, "Resultado"), atencao(pontos.filter(p => p.k !== "fixo")), base ? el("button", { cls: "btn volta", "data-f": "voltaSalvo", onclick: voltaAoSalvo }, "↺ Desfazer", el("br"), "mudanças") : null);
  if (!r) return [cab, el("p", { cls: "muted" }, !(energia() > 0) || !D.modelo || !(+D.peso > 0) ? "Preencha o peso, a referência de energia e a fórmula para determinação de energia." : "Escolha as categorias da dieta.")];
  const an = +D.animais || 1, { plano, real } = Real.de(r), rb = base?.r && comDieta(base.d, () => Real.de(base.r)).real, at = real.energia * 100, dg = x => nf(x, casas(x));
  const antes = (t, agora) => rb && t !== agora ? el("small", { cls: "antes" }, "antes ", el("span", {}, t)) : null, planejado = (t, agora) => t !== agora ? el("small", { cls: "plano" }, "planejado ", el("span", {}, t)) : null;
  const pesoDia = Manejo.media(real.porAnimal), menor = r.todos.some(x => Manejo.dias(x.item).length < 7) ? "Média por dia" : "Por dia";
  const avisados = nutsAvisados(r), vistos = NUTS.filter(n => D.nuts.includes(n.col)), col = rb && vistos.some(n => dg(rb.nutriente(n.col)) !== dg(real.nutriente(n.col)));
  const linha = n => {
    const v = real.nutriente(n.col), vp = plano.nutriente(n.col), unid = n.un === "%" ? "(%MS)" : /\/k?g$/.test(n.un) ? `(${n.un.trim()} MS)` : "", ref = refNut(n), baixo = estaBaixo(r, n), ab = nutAberto === n.col, sm = !/Ca\/P|EM\/PB/.test(n.col), va = col && dg(rb.nutriente(n.col)), alerta = baixo && !jaViu("nut " + n.col), pouco = poucoDado(r, n), cor = pouco ? "pouco" : baixo ? "baixo" : "";
    return [el("button", { cls: "nut" + (alerta ? " falta1" : "") + (alerta && pouco ? " pouco1" : ""), title: pouco ? `Só ${dadosDe(r, n)}% da dieta tem este nutriente no Banco: o teor real pode ser maior` : null, "aria-expanded": String(ab), "data-f": "n" + n.col, onclick: () => { nutAberto = ab ? null : n.col; desenha(); } },
      el("span", { "data-sigla": sigla(n), title: n.nome }, n.nome, sm && unid ? el("i", { cls: "base" }, " " + unid) : null), el("small", {}, dg(vp)), el("small", {}, ref ? dg(ref) : "–"), col ? el("small", { cls: "antes" }, va !== dg(v) ? va : "") : null, el("b", {}, dg(v)), el("small", { cls: cor }, ref ? difere(v / ref - 1) : ""),
      alerta && sm ? el("small", { cls: cor + " quanto" }, falta(v, ref, n.un), pouco ? ` · só ${dadosDe(r, n)}% dos dados` : "") : null),
      ab && sm && fontes(real, n, v, ref)];
  };
  return [cab, el("div", { cls: "ener" },
      el("div", {}, el("span", { cls: "muted" }, menor + (an > 1 || D.recintos ? ", por animal" : "")), el("div", {}, el("b", {}, pesoDia), antes(rb && Manejo.media(rb.porAnimal), pesoDia)), planejado(Manejo.media(plano.porAnimal), pesoDia)),
      el("div", {}, el("span", { cls: "muted" }, "Energia atendida"), el("div", {}, el("b", { cls: energiaFora(real.energia) }, nf(at) + "%"), antes(rb && nf(rb.energia * 100) + "%", nf(at) + "%")), planejado(nf(plano.energia * 100) + "%", nf(at) + "%")),
      el("span", { cls: "muted resto" }, [an > 1 && `${Manejo.media(real.porAnimal * an)} para os ${an}`, `${nf(real.kcal)} de ${nf(real.kcal / real.energia)} kcal`, `Matéria seca: ${nf(real.ms / (+D.peso * 1000) * 100, 2)}% do peso`].filter(Boolean).join(" · "))),
    quadroAjustes({ plano, real }),
    el("div", { cls: "nuts" + (col ? " comAntes" : "") },
      el("div", { cls: "nut cabn" }, el("span", {}, el("h2", {}, "Nutrientes"), el("button", { cls: "lnk", "data-f": "nuts", onclick: escolheNuts }, "Escolher")), el("small", { title: "Como foi formulada, antes dos arredondamentos" }, "Planej."), el("small", { title: "Recomendado" }, "Recom."), col ? el("small", {}, "Antes") : null, el("small", { title: "O que é pesado, depois dos arredondamentos e das unidades" }, "Real"), el("small", { title: "Diferença entre o real e o recomendado" }, "Difer.")),
      !D.recom && el("div", { cls: "muted" }, "Sem recomendação escolhida: aparece só o teor."),
      vistos.map(linha)),
    avisados.length ? el("div", { cls: "cienteNuts" + (avisados.every(n => poucoDado(r, n)) ? " pouco" : "") }, el("button", { cls: "lnk", type: "button", "data-f": "vaiNuts", onclick: vai({ k: "fixo", s: ".falta1", todos: true }) }, `${avisados.length} abaixo do recomendado`), bCiente(avisados.map(n => "nut " + n.col))) : null,
    el("div", { cls: "fim fimRes" }, el("button", { cls: "btn", type: "button", "data-f": "resumo", onclick: Resumo.tela }, "Resumo técnico para imprimir"), botaoComparar()), perguntaComparar()];
}
// Comparar dietas, com uma confirmação antes de abrir, para um clique errado não trocar a tela (Lucas, 29/12/2026).
let comparar = null; // a dieta em que a confirmação está aberta
const botaoComparar = () => Lado ? null : el("button", { cls: "btn", type: "button", "data-f": "comparar", "aria-expanded": String(comparar === D.id), onclick: () => { comparar = D.id; desenha(); focaPergunta($("#tela .fixo .pergunta")); } }, "Comparar dietas");
function perguntaComparar() {
  if (Lado || comparar !== D.id) return null;
  const sai = () => { comparar = null; desenha(); $('[data-f="comparar"]')?.focus({ preventScroll: true }); };
  const p = pergunta([el("b", {}, "Comparar com outra dieta?"), " A tela se divide ao meio, com esta dieta à esquerda."], "Comparar", () => { comparar = null; desenha(); Comparar.abre(); }, sai); p.classList.add("calma"); return p;
}
// A diferença com sinal: 0,1 vira "+10%". Muito acima, em vezes: "12×".
const difere = p => p >= 9.995 ? nf(p + 1) + "×" : Math.abs(p) < .005 ? "0%" : (p > 0 ? "+" : "−") + nf(Math.abs(p) * 100) + "%";
// Que itens o preparo mais afasta do planejado, para o formulador saber onde mexer. Fechado, só o maior. Informação, não aviso.
let ajustesAberto = false;
function quadroAjustes(c) {
  const l = Real.desvios(c, .05), cs = c.real.casos || [], ord = [...cs].sort((a, b) => a.energia - b.energia), de = ord[0], ate = ord.at(-1), varia = cs.length > 1 && nf(de.energia * 100) !== nf(ate.energia * 100); if (!l.length && !varia) return null;
  const g = v => Manejo.media(v), linha = o => el("div", { cls: "aj" }, el("span", {}, Manejo.nomeInteiro(o.x.item)), el("small", {}, `${g(o.de)} → ${g(o.para)}`), el("b", {}, difere(o.p)));
  return el("div", { cls: "ajs" }, el("button", { "data-f": "ajustes", "aria-expanded": String(ajustesAberto), onclick: () => { ajustesAberto = !ajustesAberto; desenha(); } }, el("span", {}, l.length ? ["Maior ajuste no preparo: ", el("b", {}, `${Manejo.nomeItem(l[0].x.item)} ${difere(l[0].p)}`)] : "Energia por recinto"), ajustesAberto ? " ▴" : " ▾"),
    ajustesAberto ? [l.length ? el("div", { cls: "aj cabAj" }, el("span", {}, "Do planejado ao real, por animal no dia")) : null, l.slice(0, 6).map(linha), l.length > 6 ? el("small", { cls: "muted" }, `E mais ${l.length - 6} com 5% ou mais.`) : null,
      varia ? el("div", { cls: "aj cabAj" }, el("span", {}, D.individual ? "Energia atendida de cada animal" : "Energia atendida em cada recinto")) : null, varia ? (ord.length > 6 ? [...ord.slice(0, 3), ...ord.slice(-3)] : ord).map(o => el("div", { cls: "aj" }, el("span", {}, o.t[0].toUpperCase() + o.t.slice(1)), el("small", {}), el("b", {}, nf(o.energia * 100) + "%"))) : null] : null);
}
const casas = x => x >= 100 ? 0 : x >= 10 ? 1 : 2;
// A diferença em pontos, a partir dos números como aparecem na tela: 13,5% para 16% são 2,5 pontos.
function falta(v, ref, un) {
  const arr = x => +x.toFixed(casas(x)), d = +(arr(ref) - arr(v)).toFixed(2); if (!(d > 0)) return "Falta muito pouco";
  return (d < 2 ? "Falta " : "Faltam ") + nf(d, 2) + (un === "%" ? d < 2 ? " ponto percentual" : " pontos percentuais" : un);
}
// De onde vem o nutriente: o teor de cada alimento, na matéria seca como o recomendado, e quanto do total ele traz.
function fontes(r, n, v, ref) {
  const l = r.todos.map(x => ({ x, teor: x.ms > 0 ? (+x.a[n.col] || 0) / x.ms : 0, parte: v ? r.parte(x, n.col) / v * 100 : 0 })).sort((a, b) => b.parte - a.parte), t = x => nf(x, casas(x)) + n.un;
  return el("div", { cls: "fonte" },
    l.map(({ x, teor, parte }) => el("div", { cls: "fo" }, el("span", {}, Manejo.nomeInteiro(x.item)), el("b", {}, teor > 0 ? t(teor) : "–"),
      el("small", {}, teor > 0 ? `traz ${nf(parte)}% do total` : temDado(x.a, n.col) ? "não tem este nutriente" : "sem valor no Banco: o teor real pode ser maior"),
      teor > 0 && ref > 0 ? el("small", { cls: teor >= ref ? "alto" : "baixo" }, teor >= ref ? "▲ acima do recomendado" : "▼ abaixo do recomendado") : null,
      teor > 0 && el("i", { "aria-hidden": "true" }, el("i", { style: `width:${Math.min(100, parte)}%` })))));
}

/* ---------- janelas ---------- */
// O que é aberto a partir de Configurações traz a volta para lá no alto, até a janela ser fechada.
let deAjustes = false, deLista = false;
// O que é aberto pela página inicial volta para ela ao ser fechado, pelo botão Fechar ou pela tecla Esc. Quem segue para uma dieta fica na Formulação.
let doInicio = false, fechou = false;
$("#dlg").addEventListener("click", e => { if (e.target.closest(".fechar:not(.dentro)")) fechou = true; }, true);
$("#dlg").addEventListener("cancel", e => { if ($("#dlg .fechar.dentro")) { e.preventDefault(); Painel.volta(); } else fechou = true; });
$("#dlg").addEventListener("close", () => setTimeout(() => {
  if ($("#dlg").open) { fechou = false; return; } // algumas telas fecham e abrem outra em seguida
  const volta = doInicio && fechou; deAjustes = deLista = doInicio = fechou = false; if (volta) voltaInicio(); else mostraFormulacao();
}));
const mostraFormulacao = () => document.documentElement.classList.remove("soJanela");
// Antes de sair, envia o que mudou: a página inicial não fala com o OneDrive. Sem internet, vai na próxima vez que abrir.
async function voltaInicio() {
  if (Nuvem.conectado() && navigator.onLine && pendentes()) {
    toast("Enviando para o OneDrive…"); Nuvem.sincronizar();
    for (const fim = Date.now() + 1e4; pendentes() && Date.now() < fim;) await new Promise(r => setTimeout(r, 200));
  }
  location.replace("inicio.html");
}
// A página inicial abre direto as Configurações ou o Painel: index.html#configuracoes, #instituicao, #painel ou #conferir.
function veioDoInicio() {
  const h = location.hash, painel = h === "#painel" || h === "#conferir", vai = { "#configuracoes": Ajustes.tela, "#instituicao": Ajustes.pessoas, "#painel": () => Painel.abre(), "#conferir": () => Painel.abre("conferir") }[h];
  if (!vai) return; history.replaceState(null, "", location.pathname + location.search);
  if (!DB || !(painel ? Acesso.formula() || Acesso.atual() === "lider" : Acesso.aprova())) return mostraFormulacao();
  doInicio = true; vai();
  if (!painel) return;
  const t = setInterval(() => { if (!doInicio) return clearInterval(t); if (Nuvem.estado().t === "Salvo no OneDrive") { clearInterval(t); Painel.atualiza(); } }, 300); setTimeout(() => clearInterval(t), 6e4);
}
// Uma tela aberta dentro do Painel (um alimento para aprovar, por exemplo) volta para ele ao fechar.
// volta: [nome, ação] do "‹" no alto, para a tela de dentro da mesma janela de onde a pessoa veio.
function janela(tit, busca, corpo, volta) { const d = $("#dlg"), g = deAjustes && Ajustes.grupo(tit), dentro = d.open && d.classList.contains("painel") && tit !== Painel.TITULO;
  const fecha = dentro ? Object.assign(botaoFechar(() => Painel.volta()), { className: "btn fechar dentro" }) : botaoFechar(() => d.close()); d.replaceChildren(el("div", { cls: "cab" }, el("div", { cls: "topo" }, volta ? botaoVoltar(...volta) : deAjustes ? Object.assign(botaoVoltar("Configurações", () => Ajustes.tela()), { className: "btn voltar voltaAj" }) : deLista ? botaoVoltar("Minhas dietas", () => verLista()) : null, el("h2", {}, g ? g.nome : tit), fecha), g ? g.abas : busca), corpo); if (!d.open) d.showModal(); return d; }
// solto: a escolha não faz parte da dieta aberta. fim: o que aparece depois da lista.
function escolher(tit, ops, por, solto, fim, volta) {
  const corpo = el("div", { cls: "corpo" }), q = el("input", { type: "search", placeholder: "Digite para procurar", autocomplete: "off", oninput: () => mostra() });
  const mostra = () => { const p = limpa(q.value).split(/\s+/).filter(Boolean), l = ops.filter(o => p.every(x => limpa(o.t).includes(x))); corpo.replaceChildren(...(l.length ? l.map(o => el("button", { cls: "op", onclick: () => { d.close(); solto ? por(o.v) : mudou(() => por(o.v)); } }, o.t, o.s ? el("small", {}, o.s) : null)) : [el("p", { cls: "muted" }, "Nada encontrado.")]), fim || ""); };
  mostra(); const d = janela(tit, q, corpo, volta); if (matchMedia("(pointer:fine)").matches) q.focus();
}
function escolheNuts() {
  const corpo = el("div", { cls: "corpo" });
  const mostra = () => corpo.replaceChildren(el("div", { cls: "chips" }, D.recom && el("button", { onclick: () => { D.nuts = NUTS.filter(n => refNut(n) > 0).map(n => n.col); mostra(); mudou(); } }, "Só os que têm recomendação"), el("button", { onclick: () => { D.nuts = PADRAO.slice(); mostra(); mudou(); } }, "Voltar ao padrão")),
    ...["Básicos", "Minerais", "Vitaminas", "Aminoácidos", "Gorduras", "Fibras e açúcares"].flatMap(g => [el("h3", {}, g), ...NUTS.filter(n => n.grupo === g).map(n => el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: D.nuts.includes(n.col), onchange: e => { D.nuts = e.target.checked ? [...D.nuts, n.col] : D.nuts.filter(x => x !== n.col); mudou(); } }), n.nome))]));
  mostra(); janela("Nutrientes desta formulação", null, corpo);
}
const renomeia = d => ({ ...d, itens: d.itens.map(i => ({ ...i, alimento: nomeAtual(i.alimento) })) }); // a ficha já liberada não muda
const salvas = () => guarda.ler("lista", []);
// As mesmas dietas, só para olhar, sem alterar nada (leitura, no base.js). É o que a tela usa a cada clique: montar centenas de dietas toda vez deixava o app lento.
const olhaSalvas = leitura("lista", []), olhaSalva = id => olhaSalvas().find(x => x.id === id);
// A versão guardada do que está aberto: uma dieta ou uma dieta padrão.
const guardadaAgora = () => D.padrao ? Padroes.acha(D.id) : olhaSalva(D.id);
// O que é da dieta em si, para saber se ela mudou desde a última vez que foi salva.
const arruma = d => Medidas.acerta(Manejo.marcaPadroes(Manejo.normaliza({ ...nova(), ...structuredClone(d), especie: Especies.de(d), bancada: Especies.bancada(d) })));
const essencia = d => { const { data, od, pend, fora, ficha, elaborada, historico, ref, alt, herdado, saiuDe, origem, pedido, ...x } = arruma(d); return JSON.stringify(x, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v); };
// Data da elaboração: a última vez em que a dieta mudou. Salvar ou liberar sem mudar nada não a altera, nem mudar só a lista de recintos.
const elaboradaEm = () => { const a = olhaSalva(D.id); return a && essencia(D.recintos && a.recintos ? { ...a, recintos: D.recintos, plantel: D.plantel } : a) === essencia(D) ? a.elaborada || a.data : new Date().toISOString(); };
// historico: os campos do histórico, quando é uma liberação. Sem ele, seguem os que a dieta já tinha.
function salvar(msg, historico) {
  if (D.padrao) { if (D.nome) return Padroes.salva(); animalAberto = true; desenha(); $('[data-f="nome"]').focus(); return toast("Dê um nome para salvar."); }
  if (!D.nome) { animalAberto = true; desenha(); $('[data-f="comum"]').focus(); return toast("Preencha o nome comum para salvar."); }
  D.elaborada = elaboradaEm(); const antes = salvas().find(x => x.id === D.id), so = !historico && Recintos.direto(D, antes); // só os recintos mudaram: a bancada recebe junto
  if (so) { D.ficha = so.ficha; historico = so.historico; if (!D.fora) msg = `Dieta salva. A bancada ${D.ficha.bancada} já recebe: ${Recintos.curto(so.mudou)}.`; }
  let l = salvas().filter(x => x.id !== D.id); const separa = historico && !so && D.saiuDe && !D.saiuDe.em, saiu = separa && Propria.sai(l, D.ficha.liberada), dele = D.saiuDe; // o animal deixa a dieta do grupo no mesmo salvamento
  if (separa) { D.saiuDe = { ...dele, em: D.ficha.liberada }; if (saiu) { l = saiu.l; msg += " " + saiu.msg; } }
  l.unshift({ ...D, ...(historico || Historico.leva(antes, D)), od: antes?.od, fora: !!antes?.fora, data: new Date().toISOString(), pend: true });
  if (!guarda.por("lista", l)) { if (separa) D.saiuDe = dele; return toast("Não consegui salvar neste navegador."); }
  saiu?.internados?.(); sujo = false; guarda.por("rascunho", D); desenha(); const falta = faltaTexto(pendencias(D)); toast(Nuvem.conectado() ? (navigator.onLine ? (typeof msg === "string" ? msg : "Dieta salva.") + (falta ? " " + falta + "." : "") : "Dieta salva aqui. Vai para o OneDrive quando a internet voltar.") : "Dieta salva neste computador."); Nuvem.sincronizar(); return true;
}
const semGuardados = d => { for (const k of ["data", "od", "pend", "historico", "ref", "alt", "herdado"]) delete d[k]; return d; }; // o que fica só na versão guardada
function abre(d) { if (Lado && !Lado.pode(d.id)) return; D = semGuardados(arruma(d)); cientes = new Set(); Solver.zera(); aberta = nutAberto = null; maisCats = false; fechadas = {}; atAberta = false; animalAberto = !D.taxa && !D.kcalFixa; sujo = false; tirando = null; guarda.por("rascunho", D); desenha(); }
// Espécie de cada dieta: o que está escrito nela ou, para as que vieram das fichas, o Especies.json da pasta de dados.
// O mesmo arquivo traz a bancada sugerida, que vale até a dieta ser salva no app com a dela.
// Formato do arquivo: { versao: 1, dietas: { id: "Nome comum (Nome científico)" }, bancadas: { id: "Aves" } }
const Especies = {
  le: leitura("especies", {}),
  de: d => d.especie || Especies.le().dietas?.[d.id] || "",
  bancada: d => d.bancada || Especies.le().bancadas?.[d.id] || "",
  todas() { const m = Especies.le().dietas || {}; return [...new Set(olhaSalvas().map(d => d.especie || m[d.id]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt")); },
  tag() { const e = guarda.ler("especies", {}); return e.bancadas && e.tag; }, // guardado por uma versão antiga, sem as bancadas: lê de novo
  recebe(p, tag) { if (!p?.dietas || typeof p.dietas !== "object") throw new Error("formato"); guarda.por("especies", { dietas: p.dietas, bancadas: p.bancadas || {}, tag }); pedeDesenho(); }
};
// Cada palavra digitada precisa ser o começo de uma palavra do nome, da espécie ou do recinto.
// O setor entra sem o número, porque muitas dietas só dizem onde o animal está por ele (Safari, Planície).
const palavras = s => limpa(s).split(/[^a-z0-9]+/).filter(Boolean);
function achaDietas(l, busca) {
  const p = palavras(busca); if (!p.length) return l;
  const m = Especies.le().dietas || {};
  return l.filter(x => { const t = palavras([x.nome, x.especie || m[x.id] || "", Recintos.nomes(x) ? (x.individual ? "" : "recinto ") + Recintos.nomes(x) : "", Recintos.setores(x).join(" ").replace(/\d+/g, "")].join(" ")); return p.every(q => t.some(w => w.startsWith(q))); }).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
}
// Dieta fora de uso continua guardada, em outra pasta do OneDrive, e pode voltar a qualquer momento.
function poeEmUso(x, uso) {
  const s = salvas().find(y => y.id === x.id); if (!s) return; if (s.ficha && !Acesso.aprova()) return toast("Esta dieta está na bancada: só o responsável técnico tira de uso.");
  if (!trocaNaLista(x.id, y => [{ ...y, fora: !uso, pend: true }])) return toast("Não consegui salvar neste navegador.");
  if (D.id === x.id) { D.fora = !uso; guarda.por("rascunho", D); }
  desenha(); Nuvem.sincronizar();
}
function apagaDieta(x) {
  const at = salvas().find(y => y.id === x.id);
  guarda.por("lista", salvas().filter(y => y.id !== x.id)); // primeiro, porque libera espaço para a anotação
  if (at?.od) guarda.por("apagadas", { ...guarda.ler("apagadas", {}), [x.id]: at.od.tag });
}
// Pergunta antes de tirar de uso ou apagar. O Cancelar já vem escolhido e fica à direita: um segundo clique sem querer não faz nada.
function pergunta(texto, acao, faz, sai) {
  return el("div", { cls: "pergunta", onmousedown: e => { if (!e.target.closest("button")) e.preventDefault(); }, onkeydown: e => { if (e.key === "Escape") { e.preventDefault(); sai(); } } },
    el("div", { role: "alert" }, texto), el("div", { cls: "resp" }, el("button", { cls: "btn faz", onclick: faz }, acao), el("button", { cls: "btn", "data-f": "cancela", onclick: sai }, "Cancelar")));
}
const focaPergunta = p => { p.querySelector('[data-f="cancela"]').focus({ preventScroll: true }); p.scrollIntoView({ block: "nearest" }); };
const textoTirar = x => [el("b", {}, `Tirar ${x.nome} de uso?`), x.ficha ? " Ela sai da lista e a bancada deixa de ver a ficha." : " Ela sai da lista.", " Continua guardada em Fora de uso e pode voltar."];
// O mesmo botão, no fim da etapa 1 da dieta aberta. Vai para fora de uso a versão salva; o que não foi salvo continua na tela.
let tirando = null; // a dieta em que a pergunta está aberta
function tirarDaqui() {
  const x = olhaSalva(D.id); if (!x || D.fora || x.ficha && !Acesso.aprova()) return null;
  if (tirando !== D.id) return el("button", { cls: "btn uso1", "data-f": "tira", onclick: () => { tirando = D.id; desenha(); focaPergunta($("#tela .pergunta")); } }, "Tirar de uso");
  return pergunta([...textoTirar(x), sujo ? el("div", { cls: "naoSalvo" }, "As mudanças que você ainda não salvou não vão junto. Elas continuam nesta tela.") : null], "Tirar de uso",
    () => { tirando = null; poeEmUso(x, false); scrollTo(0, 0); toast(`${x.nome}: fora de uso.`); },
    () => { tirando = null; desenha(); $('[data-f="tira"]')?.focus({ preventScroll: true }); });
}
// Onde a lista estava: reabre no mesmo filtro e na mesma altura, para seguir de onde parou.
const naLista = { filtro: "", altura: 0 };
function verLista(busca = "") {
  deLista = false; let filtro = naLista.filtro;
  const { dietas: esp = {}, bancadas: sug = {} } = guarda.ler("especies", {}), banc = x => x.bancada || sug[x.id], falta = x => pendencias({ ...x, especie: x.especie || esp[x.id] });
  let l = salvas(); const jaVi = new Map(), mudou = x => { if (!x.ficha || x.fora) return false; if (!jaVi.has(x)) jaVi.set(x, Liberacao.mudou(x)); return jaVi.get(x); };
  const sai = f => () => { if (sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?")) return; $("#dlg").close(); f(); };
  const q = el("input", { type: "search", placeholder: "Procurar por nome, espécie ou recinto", "aria-label": "Procurar por nome, espécie ou recinto", autocomplete: "off", value: busca, oninput: () => mostra() });
  const conta = el("div", { cls: "muted conta", "aria-live": "polite" }), achadas = el("div");
  const FILTROS = [["", "Todas em uso", () => true], ["vet", "Veterinária", x => x.vet], ["falta", "Com algo a preencher", x => falta(x).length], ["setor", "Ponto de distribuição fora da lista", Recintos.foraDaLista], ...BANCADAS.map(b => ["b" + b, "Bancada: " + b, x => banc(x) === b]), ["sug", "Bancada sugerida, a conferir", x => !x.bancada && sug[x.id]], ["sem", "Sem bancada", x => !banc(x)], ["semBloco", "Sem bloco de preparo", x => !x.bloco && !x.vet && Ajustes.blocos(banc(x)).length], ["lib", "Na bancada (liberadas)", x => x.ficha], ["mudou", "Mudou depois de liberada", mudou], ["nlib", "Ainda não liberadas", x => !x.ficha], ["padrao", "Dieta padrão mudou, a conferir", Padroes.mudancas], ["pedido", "Esperando aprovação", x => x.pedido], ["fora", "Fora de uso", () => true]];
  const passa = ([id, , f]) => l.filter(x => !!x.fora === (id === "fora") && f(x));
  const sf = el("select", { cls: "sel", "aria-label": "Mostrar", onchange: () => { filtro = naLista.filtro = sf.value; mostra(); } });
  const muda = (x, uso) => { poeEmUso(x, uso); l = salvas(); mostra(); $("#dlg input[type=search]").focus({ preventScroll: true }); avisoUso(x, uso); };
  const avisoUso = (x, uso) => { recado.replaceChildren(`${x.nome}: ${uso ? "de volta ao uso." : "fora de uso."} `, el("button", { cls: "lnk", onclick: () => { recado.replaceChildren(); poeEmUso(x, !uso); l = salvas(); mostra(); } }, "Desfazer")); };
  const recado = el("div", { cls: "recado", role: "status" });
  // A pergunta abre na própria linha.
  const confirma = (x, ev, texto, acao, faz) => {
    const lin = ev.currentTarget.closest(".salva"), p = pergunta(texto, acao, faz, () => p.replaceWith(linha(x)));
    lin.replaceWith(p); focaPergunta(p);
  };
  const linha = x => el("div", { cls: "salva" }, el("button", { cls: "op", onclick: sai(() => abre(x)) }, el("b", {}, x.nome),
    x.vet || !x.fora && (x.pedido || falta(x).length || mudou(x) || Padroes.mudancas(x)) ? el("span", { cls: "selos" }, x.vet && el("span", { cls: "vet" }, "Veterinária"), !x.fora && x.pedido ? el("span", { cls: "falta2" }, "Esperando aprovação") : null, !x.fora && falta(x).length ? el("span", { cls: "falta2" }, faltaTexto(falta(x))) : null, mudou(x) ? el("span", { cls: "falta2" }, "Mudou depois de liberada") : null, Padroes.mudancas(x) ? el("span", { cls: "falta2" }, "A dieta padrão mudou") : null) : null,
    el("small", { cls: "onde" }, Recintos.linha(x).flatMap((t, k, l) => [el("span", {}, t + (k < l.length - 1 ? "\u00a0·" : "")), " "])),
    el("small", { cls: "mais" }, [banc(x) && `Bancada ${banc(x)}${x.bancada ? "" : " (sugerida)"}${x.fora ? "" : x.ficha ? " desde " + Ficha.data(x.ficha.liberada) : ", ainda não liberada"}`, (c => limpa(x.nome).startsWith(limpa(c)) ? "" : c)(Nomes.comum({ especie: x.especie || esp[x.id] }))].filter(Boolean).join(" · "))),
    x.ficha && !Acesso.aprova() ? null : el("button", { cls: "btn uso1", "aria-label": (x.fora ? "Usar de novo " : "Tirar de uso ") + x.nome, onclick: e => x.fora ? muda(x, true) : confirma(x, e, textoTirar(x), "Tirar de uso", () => muda(x, false)) }, x.fora ? "Usar de novo" : "Tirar de uso"),
    x.ficha && !Acesso.aprova() ? null : el("button", { cls: "x", title: "Apagar", "aria-label": "Apagar " + x.nome, onclick: e => confirma(x, e, [el("b", {}, `Apagar ${x.nome}?`), x.od ? " Ela sai do app e do OneDrive, para todos. Depois, só dá para recuperar pela cópia de segurança, em Configurações, se ela já estava lá, ou pela lixeira do OneDrive, por até 30 dias." : " Ela só está neste computador e não dá para recuperar.", x.fora ? "" : " Para guardar, use Tirar de uso."], "Apagar", () => apaga(x)) }, "✕"));
  const apaga = x => {
    apagaDieta(x); verLista(q.value); Nuvem.sincronizar();
  };
  const mostra = () => {
    const v = FILTROS.map(f => passa(f).length); // filtro vazio não aparece, a não ser o escolhido
    sf.replaceChildren(...FILTROS.map(([id, t], k) => v[k] || !id || id === filtro ? el("option", { value: id, selected: id === filtro }, `${t} (${v[k]})`) : "").filter(Boolean));
    const base = passa(FILTROS.find(f => f[0] === filtro)), r = achaDietas(base, q.value);
    conta.textContent = q.value.trim() ? `${r.length} de ${base.length} dietas` : "";
    achadas.replaceChildren(...(r.length ? r.map(linha) : [el("p", { cls: "muted" }, l.length ? "Nenhuma dieta encontrada aqui." : "Nenhuma dieta salva ainda.")]));
  };
  mostra();
  janela("Dietas salvas", q, el("div", { cls: "corpo" }, el("div", { cls: "chips" }, el("button", { onclick: sai(Padroes.novaDieta) }, "+ Nova dieta"), el("button", { onclick: sai(() => { const c = { ...D, id: Date.now().toString(36), nome: D.nome + " (cópia)", ...(D.animal != null && { animal: D.animal ? D.animal + " (cópia)" : "cópia" }), fora: false }; Nomes.acerta(c); if (c.ficha) delete c.racaoVista; delete c.ficha; delete c.elaborada; delete c.saiuDe; delete c.pedido; abre(c); sujo = true; desenha(); }) }, "Copiar a atual"), el("button", { onclick: () => { deLista = true; Padroes.tela(); } }, "Dietas padrão"), el("button", { onclick: () => open("preparo.html", "fichas") }, "Fichas por bancada")),
    el("label", { cls: "c mostrar" }, "Mostrar", sf), recado, conta, achadas));
  if (matchMedia("(pointer:fine)").matches) q.focus({ preventScroll: true });
  const d = $("#dlg"); if (!busca) d.scrollTop = naLista.altura;
  d.onscroll = () => { if (d.open && q.isConnected && !q.value.trim()) naLista.altura = d.scrollTop; };
}
// No botão Painel, quantas dietas e quantos alimentos novos esperam aprovação.
function contaPedidos() {
  const ap = DB && Acesso.aprova(), n = ap ? Liberacao.pedidos().length : 0, a = ap ? Alimentos.esperando().length : 0;
  $("#bPainel").replaceChildren(icone("painel"), " Painel", n + a ? el("span", { cls: "nPed", title: esperaTxt(n, a) }, String(n + a)) : "");
}
/* ---------- OneDrive ---------- */
// Quantas mudanças ainda não chegaram à pasta.
const pendentes = () => olhaSalvas().filter(x => x.pend).length + Marcas.pend() + Ajustes.pend() + Instituicao.pend() + Medidas.pend() + Painel.pend() + Acesso.pend() + Internados.pend() + Padroes.pend() + Alimentos.pend() + Precos.pend() + Populacao.pend() + Atribuir.pend();
function mostraNuvem() {
  const b = $("#bNuvem"), es = Nuvem.estado(), n = pendentes();
  b.classList.toggle("hidden", !Nuvem.disponivel()); b.classList.toggle("erro", es.erro && navigator.onLine);
  b.textContent = !Nuvem.conectado() ? es.erro ? es.t : "Entrar" : !navigator.onLine ? "Sem internet" + (n ? `: ${n} a enviar` : "") : es.t || "Sincronizar";
  b.title = Nuvem.quem(); contaPedidos(); Copia.faixa(); Impressao.refaz(); Etiquetas.refaz(); Comparar.nuvem(); if (!DB) desenha();
}
$("#bNuvem").onclick = () => Nuvem.sumico() ? Copia.telaSumico() : Nuvem.conectado() ? Nuvem.sincronizar() : Nuvem.entrar();
const trocaNaLista = (id, f, por = guarda.por) => por("lista", salvas().flatMap(x => x.id === id ? f(x) : [x]));
// Faltou espaço no navegador: a faixa fica no alto até caber de novo. O Banco tem aviso próprio e é baixado outra vez a cada abertura.
guarda.aoFaltar = () => {
  const f = $("#cheia"), sim = [...guarda.falta].some(k => k !== "banco"); f.classList.toggle("hidden", !sim);
  f.replaceChildren(sim ? el("div", { cls: "aviso", role: "alert" }, el("b", {}, "A memória deste navegador está cheia."), " O que você mudar agora pode não ficar guardado aqui, e a troca com o OneDrive fica parada. Não feche esta página e avise o responsável técnico.") : "");
};
const ponte = {
  aoMudar: mostraNuvem, aviso: toast, lista: salvas, copia: Copia,
  bancoTag: () => DB?.tag,
  async trocaBanco(buf, nome, tag) { const b = await Leitor.lerBanco(buf); b.arquivo = nome; b.tag = tag; const tinha = !!DB; prepara(b); Comparar.banco(b); if (!guarda.por("banco", b)) toast("O Banco não coube na memória deste navegador: será baixado de novo a cada abertura."); else if (tinha) toast("Banco atualizado pela pasta."); pedeDesenho(); },
  apagadas: () => guarda.ler("apagadas", {}),
  esqueceApagada(id) { const a = guarda.ler("apagadas", {}); delete a[id]; guarda.por("apagadas", a); },
  // O que está sendo enviado de cada dieta, até a pasta confirmar. Com a marca, guarda; sem ela, diz qual é.
  enviando(id, marca) { const e = guarda.ler("enviando", {}); if (marca) { e[id] = marca; guarda.por("enviando", e); } return e[id]; },
  // Só dá por enviada se ninguém salvou outra vez durante o envio.
  enviada(d, fora, od) { const { [d.id]: _, ...e } = guarda.ler("enviando", {}); guarda.por("enviando", e); trocaNaLista(d.id, x => [{ ...x, od, pend: x.data !== d.data || !!x.fora !== fora || JSON.stringify(x.alt) !== JSON.stringify(d.alt) }], guarda.exige); },
  // Outra pessoa só mudou a dieta de pasta (em uso ou fora de uso).
  situacao(id, fora) { trocaNaLista(id, x => [{ ...x, fora }], guarda.exige); if (D.id === id) { D.fora = fora; guarda.por("rascunho", D); pedeDesenho(); } },
  recebida(d) { d = renomeia(d); const l = salvas().filter(x => x.id !== d.id); l.push(d); l.sort((a, b) => (b.data || "").localeCompare(a.data || "")); guarda.exige("lista", l); if (D.id === d.id && !sujo) abre(d); else if (D.id === d.id) toast("Esta dieta foi alterada em outro aparelho."); },
  padroes: Padroes, alimentos: Alimentos, precos: Precos, populacao: Populacao, atribuir: Atribuir,
  acesso: Acesso, marcas: Marcas, ajustes: Ajustes, instituicao: Instituicao, modulos: Modulos, medidas: Medidas, painel: Painel, internados: Internados, perfis: Perfis, especies: Especies, antigos: Historico,
  // Depois de trocar tudo com a pasta: põe nas dietas já liberadas a marca dos volumosos, uma única vez. Diz se alguma precisa ser enviada.
  ajusta() {
    if (!Acesso.aprova()) return;
    const l = salvas(), novas = l.map(d => Liberacao.poeTratador(d, true) || d), n = novas.filter((d, k) => d !== l[k]).length; if (!n || !guarda.por("lista", novas)) return;
    const aberta = Liberacao.poeTratador(D); if (aberta) { D = aberta; guarda.por("rascunho", D); }
    guardada = { id: null }; pedeDesenho(); toast(`Volumosos marcados para o tratador em ${n > 1 ? n + " dietas já liberadas" : "1 dieta já liberada"}.`);
  },
  retira(id) { trocaNaLista(id, () => []); },
  // As gravações da troca com a pasta usam guarda.exige: se não couber, a sincronização para e mostra o erro (nuvem.js).
  /* A dieta foi salva aqui sem chegar ao OneDrive (sem internet, app fechado antes de enviar), e lá já havia outra versão. Vale a salva por último, nunca as duas em uso (Lucas, 28/12/2026).
     A mais antiga vai para Fora de uso, com a data no nome, para nada se perder. la: a da pasta. Devolve a daqui, se é ela que vai ser enviada. */
  conflito(id, la) {
    const x = salvas().find(y => y.id === id), daqui = (x.data || "") > (la.data || ""), velha = daqui ? la : x;
    const { od, ficha, historico, ref, alt, herdado, saiuDe, pedido, ...y } = structuredClone(velha), t = ` (cópia antiga${y.data ? " de " + new Date(y.data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : ""})`;
    const copia = { ...y, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nome: y.nome + t, ...(y.animal != null && { animal: ((y.animal || y.nome) + t).trim() }), fora: true, pend: true };
    // A ficha que a bancada usa é a liberada por último, mesmo que a formulação daqui seja mais nova.
    const lib = d => d.ficha ? Ficha.versao(d.ficha) || "" : "", DA_FICHA = ["ficha", "historico", "ref", "alt"], nova = daqui ? { ...x, od: la.od } : renomeia(la);
    if (daqui && lib(la) > lib(x)) DA_FICHA.forEach(k => { if (la[k] == null) delete nova[k]; else nova[k] = la[k]; });
    guarda.exige("lista", [nova, copia, ...salvas().filter(z => z.id !== id)]);
    if (D.id === id) { if (!sujo) abre(nova); else { if (nova.ficha) D.ficha = nova.ficha; guarda.por("rascunho", D); pedeDesenho(); } } else pedeDesenho();
    toast(`${x.nome}: havia duas versões. Ficou a salva por último${daqui ? "" : ", que estava no OneDrive"}. A anterior está em Fora de uso.`);
    return daqui ? nova : null;
  }
};
$("#bLista").onclick = () => verLista(); $("#bPainel").onclick = () => Painel.abre(); $("#bAjustes").onclick = () => Ajustes.tela(); $("#bInst").onclick = () => Ajustes.pessoas(); $("#bSalvar").onclick = salvar;

/* ---------- início ---------- */
(function () {
  const ex = window.EXEMPLO; // só na versão de teste: Banco e dieta já embutidos
  const b = guarda.ler("banco", null) || ex?.banco; if (b) prepara(b);
  if (ex?.perfis) Perfis.recebe(ex.perfis);
  if (ex?.antigos) Historico.recebe(ex.antigos);
  if (ex && !guarda.ler("lista", null)) guarda.por("lista", ex.dietas);
  if (salvas().some(d => d.itens.some(i => RENOMEADOS[i.alimento]))) guarda.por("lista", salvas().map(renomeia));
  const d = guarda.ler("rascunho", null) || ex?.dietas[0]; if (d) { D = Medidas.acerta(semGuardados(Manejo.normaliza({ ...nova(), ...renomeia(d), especie: Especies.de(d), bancada: Especies.bancada(d) }))); animalAberto = !D.taxa && !D.kcalFixa; const s = guardadaAgora(); sujo = !!s && essencia(s) !== essencia(D) || !!Lado?.sujo; }
  desenha();
  if (Lado) return Lado.pronto(); // metade de Comparar dietas: o OneDrive e a versão nova ficam com a página de fora
  Versao.inicia();
  for (const [b, i] of [["header .ini", "inicio"], ["#bLista", "dietas"], ["#bSalvar", "salvar"]]) $(b).prepend(icone(i), " ");
  $("#bAjustes i").replaceChildren(icone("config"));
  Entregas.liga({ avisa: () => Painel.marcou(), pede: () => Nuvem.entregas() });
  Nuvem.iniciar(ponte); // antes, porque o Painel já pede a sincronização
  veioDoInicio();
})();
