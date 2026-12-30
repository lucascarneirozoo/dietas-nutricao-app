"use strict";
// Alimentos novos: o que não está no Banco, cadastrado por formulário ou pela planilha padrão (planilha-alimentos.xlsx). O Banco não é alterado.
// O Formulador cadastra; o alimento só aparece nas dietas depois que o Responsável técnico aprova. O cadastro feito pelo próprio responsável já entra aprovado.
// Ficam em "Alimentos novos.json", na pasta de dados: { versao: 1, alimentos: { id: { vale, pede, volta, fora, data } } }.
// vale: os dados aprovados, em uso nas dietas. pede: os que esperam aprovação; a mudança de um alimento em uso não vale antes disso. volta: { motivo, por, em }, quando o responsável devolveu. fora: retirado.
// Dados: { nome, grupo, base: gramas do produto a que os valores se referem, seca: os valores são da matéria seca, energia: conta energia, fonte, outro: nomes parecidos que a pessoa disse serem outros alimentos, v: { coluna do Banco: [valor, unidade] }, em, por, ok: quando foi aprovado, okPor }.
// Guarda o que está escrito no rótulo, com a unidade dele. A conversão para as unidades do Banco e as energias, com as fórmulas do Banco, são refeitas a cada uso (linha).
const Alimentos = (() => {
  const ARQUIVO = "Alimentos novos.json", PLANILHA = "planilha-alimentos.xlsx";
  const ler = () => guarda.ler("alimentos", {}), olha = leitura("alimentos", {}, x => Object.entries(x.alimentos || {}).filter(([, a]) => !a.fora).map(([id, a]) => ({ id, ...a }))); // olha: só para ler
  const alfabeto = (a, b) => a.localeCompare(b, "pt"), nomeDe = a => (a.pede || a.vale).nome;
  const esperando = () => olha().filter(a => a.pede && !a.volta).sort((a, b) => a.pede.em < b.pede.em ? -1 : 1);

  /* ---------- colunas e unidades ---------- */
  const U = "Umidade (%)", PB = "PB (%MN)", EE = "EE (%MN)", FB = "FB (%MN)", MM = "MM (%MN)", CA = "Ca (%MN)", P = "P (%MN)", ENN = "ENN (%MN)", MS = "MS (%)";
  const BASICOS = [U, PB, EE, FB, MM, CA, P], CONTA = new Set([ENN, "Relação Ca/P", "EM/PB"]); // CONTA: o app calcula
  const ROTULO = { [U]: "Umidade", [PB]: "Proteína bruta", [EE]: "Gordura (extrato etéreo)", [FB]: "Fibra bruta", [MM]: "Matéria mineral (cinzas)", [CA]: "Cálcio" }, QUAL = { [U]: "máx.", [PB]: "mín.", [EE]: "mín.", [FB]: "máx.", [MM]: "máx.", [CA]: "o mínimo", [P]: "mín." };
  const rotulo = c => ROTULO[c] || NUTS.find(n => n.col === c)?.nome || c;
  const tipo = c => /UI\/g/.test(c) ? "ui" : /mg\/kg/.test(c) ? /^Vitamina E/.test(c) ? "e" : "mg" : "pc";
  const UNIDADES = { ui: ["UI", "mcg"], e: ["UI", "mg", "g", "%"], mg: ["mg", "mcg", "g", "%"], pc: ["g", "mg", "%"] }, unidades = c => c === U ? ["%", "g"] : UNIDADES[tipo(c)];
  const NO_BANCO = { ui: " UI/g", e: " mg/kg", mg: " mg/kg", pc: "%" };
  // A unidade que costuma vir no rótulo. Por kg de produto: macro em g. Por 100 g ou por porção: minerais em mg.
  const usual = (c, base) => c === U ? "%" : tipo(c) === "ui" || tipo(c) === "e" ? "UI" : /^Vitamina B12/.test(c) ? "mcg" : tipo(c) === "mg" ? "mg" : base !== 1000 && grupoNut(c) === "Minerais" ? "mg" : "g";
  // Valor do rótulo na unidade do Banco. Vitamina E: 1 UI = 1 mg, a regra do setor para ração e suplemento. Retinol: 1 UI = 0,3 mcg. Vitamina D: 1 UI = 0,025 mcg.
  function converte(c, [v, un], base) {
    if (c === U) return un === "g" ? v / base * 100 : v;
    if (tipo(c) === "ui") return v / base / (un === "UI" ? 1 : /^Vitamina A/.test(c) ? .3 : .025);
    const g = un === "%" ? v / 100 : v / base * (un === "g" ? 1 : un === "mcg" ? 1e-6 : 1e-3); // UI da vitamina E conta como mg
    return g * (tipo(c) === "pc" ? 100 : 1e6);
  }
  const certo = v => +v.toPrecision(10), n0 = v => typeof v === "number" ? v : 0;
  // Os dados do rótulo viram uma linha igual às do Banco. O que o rótulo não traz fica vazio.
  function linha(d) {
    const a = {}; DB.al.cols.forEach(c => { if (c) a[c] = null; }); a.Alimento = d.nome; a["Grupo alimentar"] = d.grupo;
    const v = d.v, u = v[U] && converte(U, v[U], d.base), seco = u == null ? 1 : (100 - u) / 100;
    for (const c in v) a[c] = certo(converte(c, v[c], d.base) * (d.seca && c !== U ? seco : 1));
    if (u == null) return a;
    const m = a[MS] = certo(100 - u); a["Correção Ms"] = m / 100;
    const o = (c, l) => { if (a[c] == null && l.some(x => a[x] != null)) a[c] = l.reduce((s, x) => s + n0(a[x]), 0); }, col = r => DB.al.cols.find(c => r.test(c));
    o("Ômega 6", [col(/linoleico/i), col(/Arac/)]); o("Ômega 3", [col(/Linol[êe]nico/i), col(/^EPA/), col(/^DHA/)]);
    if (n0(a[P]) > 0) a["Relação Ca/P"] = n0(a[CA]) / a[P];
    const pb = n0(a[PB]), ee = n0(a[EE]), fb = n0(a[FB]), mm = n0(a[MM]), k = m / 100, E = Motor.COLUNA_EM, vol = d.grupo === "Volumosos";
    if (!d.energia || !(k > 0)) { Object.values(E).forEach(c => a[c] = 0); return a; }
    const enn = a[ENN] = Math.max(0, certo(100 - u - pb - ee - fb - mm)), fda = n0(a[col(/^FDA/)]), fdn = n0(a[col(/^FDN/)]), at = 4 * pb + 4 * enn + 9 * ee;
    // As mesmas fórmulas das colunas de energia do Banco, em kcal por 100 g de matéria natural.
    // Óleos e gorduras: a fórmula de ruminante não serve, e o Banco deixa zero (a formulação avisa).
    a[E["EM Ruminante"]] = d.grupo === "Gorduras" ? 0 : Math.max(0, (vol ? 16.654 - .024 * fda / k * 10 : 11.78 + .0654 * pb / k + (.0665 * ee / k) ** 2 - .0414 * ee / k * fb / k - .118 * mm / k) * 23.884 * k);
    a[E["EM Herb. Mono"]] = vol ? (-3.54 + .0209 * pb / k * 10 + .042 * ee / k * 10 + .0001 * fb / k * 10 + .0185 * enn / k * 10) * 23.884 * .9 * k : (pb * .91 + 2.25 * ee * .86 + fb * .45 + enn * .95) * 4.4 * .9;
    a[E["EM Carnívoro"]] = d.grupo === "Presa" ? 3.5 * pb + 3.5 * enn + 8.5 * ee : at;
    a[E["EM Primata c/ ferm."]] = at + 1.6 * fdn; a[E["EM Primata"]] = a[E.Atwater] = at; a["Energia kcal/g MS"] = at / m;
    return a;
  }
  // Põe os aprovados junto com os do Banco. Se o Banco já tem um alimento com o mesmo nome, vale o do Banco.
  const noBanco = nome => ALIM[nome] && !ALIM[nome].novo;
  function poe() { olha().forEach(x => { if (x.vale && !ALIM[x.vale.nome]) ALIM[x.vale.nome] = { ...linha(x.vale), novo: x.id }; }); }
  function refaz() { if (!DB) return; prepara({ ...DB }); pedeDesenho(); }

  /* ---------- conferência, a mesma para o formulário e a planilha ---------- */
  const novo = () => ({ nome: "", grupo: "", base: 1000, seca: false, energia: true, fonte: "", v: {} });
  // Número como se escreve no Brasil: 12,5 e 12.000. "12%" também traz a unidade. Vazio: undefined. Não entendi: null.
  function numero(t) {
    if (typeof t === "number") return isFinite(t) && t >= 0 ? [t] : null;
    const s = String(t ?? "").replace(/\s/g, ""), pc = s.endsWith("%"), x = pc ? s.slice(0, -1) : s; if (!s || /^(tr|tra[çc]os?|na|nd|[-–*])$/i.test(s)) return undefined; // traço ou não informado, como nas tabelas de composição
    const v = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, "").replace(",", ".") : /^\d+([.,]\d+)?$/.test(x) ? x.replace(",", ".") : null;
    return v == null ? null : pc ? [+v, "%"] : [+v];
  }
  const simples = s => limpa(s).replace(/[^a-z0-9]+/g, " ").trim();
  /* Nomes repetidos. Igual: as mesmas palavras, sem contar acento, plural, ordem, "cozida" ou "cozido" e nome popular. Não deixa cadastrar.
     Parecido: erro de digitação, um nome dentro do outro, quase todas as palavras iguais ou a mesma composição. Só segue se a pessoa disser que é outro alimento (outro, nos dados), e quem aprova vê isso. */
  const POPULAR = { aipim: "mandioca", macaxeira: "mandioca", jerimum: "abobora", mexerica: "tangerina", bergamota: "tangerina", ponkan: "tangerina", poncan: "tangerina" }, SOLTAS = new Set(["de", "da", "do", "das", "dos", "para", "e", "a", "o", "racao", "tipo"]);
  const singular = p => /\d/.test(p) || p.length < 4 ? p : p.replace(/(oes|aes)$/, "ao").replace(/ns$/, "m").replace(/([rz])es$/, "$1").replace(/([aeo])is$/, "$1l").replace(/s$/, "");
  const palavras = nome => { const l = simples(nome).replace(/(\d) (g|gr|kg)\b/g, "$1$2").replace(/\b([a-z]) (?=\d)/g, "$1").split(" ").filter(Boolean).map(p => { const x = singular(p); return POPULAR[x] || x.replace(/^(\w+[ai]d|sec|fresc|cru)a$/, (_, r) => r === "cru" ? r : r + "o"); }), u = l.filter(p => !SOLTAS.has(p)); return [...new Set(u.length ? u : l)].sort(); };
  // Quantas letras trocadas, a mais ou a menos entre duas palavras.
  function letras(a, b) { let l = Array.from({ length: b.length + 1 }, (_, k) => k); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] !== b[j - 1])); l = n; } return l[b.length]; }
  const casa = (a, b) => a === b || !/\d/.test(a + b) && Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) < 3 && letras(a, b) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1);
  function compara(a, b) {
    if (a.join(" ") === b.join(" ") || a.join("") === b.join("")) return "igual";
    const [m, n] = a.length <= b.length ? [a, b] : [b, a], q = m.filter(x => n.some(y => casa(x, y))).length;
    return q === m.length || q >= 2 && q / n.length >= .6 ? "parecido" : letras(a.join(""), b.join("")) <= 1 && a.join("").length >= 5 ? "parecido" : "";
  }
  // Os já existentes: do Banco, os cadastrados e os que esperam aprovação, também pelo nome antigo. Devolve { igual: nome, parecidos: [nomes], mesmos: [nomes com a mesma composição] }.
  function repetidos(d, id, a, outros = []) {
    const p = palavras(d.nome), r = { igual: "", parecidos: [], mesmos: [] }; if (!p.length) return r;
    const nomes = new Set([...Object.keys(ALIM).filter(n => ALIM[n].novo !== id || !id), ...olha().filter(x => x.id !== id).map(nomeDe), ...outros.filter(Boolean)]);
    for (const [n, real] of [...[...nomes].map(n => [n, n]), ...Object.entries(RENOMEADOS)]) { const c = compara(p, palavras(n)); if (c === "igual") { r.igual = real; return r; } if (c && !r.parecidos.includes(real)) r.parecidos.push(real); }
    const perto = n => p.filter(x => palavras(n).some(y => casa(x, y))).length / palavras(n).length; r.parecidos.sort((x, y) => perto(y) - perto(x) || alfabeto(x, y));
    const cs = [U, PB, EE, FB, MM].filter(c => a && d.v[c] && a[c] > 0); // com menos de quatro valores para comparar, pode ser coincidência
    if (cs.length >= 4) for (const n of Object.keys(ALIM)) if ((ALIM[n].novo !== id || !id) && !r.parecidos.includes(n) && cs.every(c => Math.abs(n0(ALIM[n][c]) - a[c]) < .005)) r.mesmos.push(n);
    return r;
  }
  const outroOk = (d, l) => l.every(n => (d.outro || []).includes(n)), lista4 = l => l.slice(0, 4).join("; ") + (l.length > 4 ? ` e mais ${l.length - 4}` : "");
  const bom = v => nf(v, v >= 100 ? 0 : v >= 1 ? 2 : v >= .01 ? 3 : 5), valor = (c, v) => bom(v) + NO_BANCO[tipo(c)];
  const VISTAS = new WeakMap(); // o que existe no Banco em cada grupo: { grupo: { coluna: [menor, maior, quantos] } }
  function faixas() {
    if (VISTAS.has(DB)) return VISTAS.get(DB); const r = { "": {} };
    for (const a of Object.values(ALIM)) if (!a.novo && !a.servidos) for (const g of [a["Grupo alimentar"], ""]) for (const c in a) { const v = a[c]; if (typeof v !== "number" || !(v > 0)) continue; const f = (r[g] ||= {})[c] ||= [v, v, 0]; f[0] = Math.min(f[0], v); f[1] = Math.max(f[1], v); f[2]++; }
    VISTAS.set(DB, r); return r;
  }
  const precisa = d => [U, ...(d.energia ? d.grupo === "Gorduras" ? [EE] : [PB, EE, MM] : []), ...(d.energia && /^(Ração|Volumosos)$/.test(d.grupo) ? [FB] : [])];
  // erros: impedem de enviar. avisos: a pessoa confere e decide. c: a coluna, para levar ao campo. id: o próprio alimento. outros: nomes da mesma planilha.
  function confere(d, id, outros = []) {
    const erros = [], avisos = [], ruim = d.ruim || {}, e = (t, c) => erros.push({ t, c }), av = (t, c) => avisos.push({ t, c }), s = simples(d.nome);
    if (!s) e("Falta o nome.", "nome");
    // O nome de um alimento já aprovado não muda mais: não há o que comparar.
    const x = olha().find(x => x.id === id), rep = x?.vale ? { igual: "", parecidos: [], mesmos: [] } : repetidos(d, id, d.base > 0 ? linha(d) : null, outros), quase = [...rep.parecidos, ...rep.mesmos];
    if (rep.igual) e(`Já existe: ${rep.igual}. Use o que já está cadastrado.`, "nome");
    else if (quase.length && !outroOk(d, quase)) e(`${rep.parecidos.length ? "Nome parecido com" : "Mesma composição de"}: ${lista4(rep.parecidos.length ? rep.parecidos : rep.mesmos)}. Confirme se é outro alimento.`, "outro");
    if (!CAT[d.grupo]) e("Falta escolher a categoria.", "grupo");
    if (!(d.base > 0)) e("Falta dizer quantos gramas tem a porção.", "base");
    for (const c in ruim) e(`${rotulo(c)}: não entendi “${ruim[c]}”. Escreva só o número.`, c);
    const falta = precisa(d).filter(c => !d.v[c] && !(c in ruim)); if (falta.length) e(`Falta preencher: ${falta.map(rotulo).join(", ")}.`, falta[0]);
    if (!(d.base > 0)) return { erros, avisos, a: null, rep, quase };
    const a = linha(d), u = a[U], F = faixas(), g = F[d.grupo] || {}, soma = [U, PB, EE, FB, MM].reduce((t, c) => t + n0(a[c]), 0);
    if (u != null && u >= 100) e("A umidade precisa ser menor que 100%.", U);
    const cheio = Object.keys(d.v).filter(c => c !== U && tipo(c) !== "ui" && n0(a[c]) > (tipo(c) === "pc" ? 100 : 1e6)); cheio.forEach(c => e(`${rotulo(c)}: passa de 100% do produto. Confira o valor e a unidade.`, c));
    if (!cheio.length && soma > 105) e(`Umidade, proteína, gordura, fibra e matéria mineral somam ${nf(soma, 1)}%. Confira os valores e as unidades.`, PB);
    else if (soma > 100.05) av(`Umidade, proteína, gordura, fibra e matéria mineral somam ${nf(soma, 1)}%, um pouco mais que 100%.`, PB);
    if (d.v[MM] && n0(a[CA]) + n0(a[P]) > n0(a[MM]) * 1.02) av("Cálcio e fósforo somam mais que a matéria mineral. Confira a unidade.", CA);
    if (CAT[d.grupo]) for (const c in d.v) {
      if (!(a[c] > 0) || cheio.includes(c)) continue; const dele = g[c]?.[2] >= 4, f = dele ? g[c] : F[""][c]; if (!f || f[2] < 4) continue;
      const onde = dele ? `no Banco, em ${CAT[d.grupo].nome}` : "no Banco"; // sem outros da categoria para comparar, só chama a atenção o que passa de tudo
      if (a[c] > f[1] * 3) av(`${rotulo(c)}: ${valor(c, a[c])} é bem mais que o maior valor ${onde} (${valor(c, f[1])}). Confira a unidade.`, c);
      else if (dele && a[c] < f[0] / 5) av(`${rotulo(c)}: ${valor(c, a[c])} é bem menos que o menor valor ${onde} (${valor(c, f[0])}). Confira a unidade.`, c);
    }
    const fda = DB.al.cols.find(c => /^FDA/.test(c)); if (d.grupo === "Volumosos" && d.energia && fda && !d.v[fda]) av("Sem o FDA, a energia para ruminantes sai maior do que a real, e a dieta, menor do que deveria.", fda);
    const semCaP = [CA, P].filter(c => !d.v[c] && !(c in ruim)); if (semCaP.length) av(`Sem valor de ${semCaP.map(c => rotulo(c).toLowerCase()).join(" e ")}. Na dieta, conta como zero.`, semCaP[0]);
    return { erros, avisos, a, rep, quase };
  }

  /* ---------- guardar e trocar com a pasta ---------- */
  function grava(muda) {
    const t = ler(), l = structuredClone(t.alimentos || {}); muda(l);
    if (!guarda.por("alimentos", { ...t, alimentos: l, pend: true })) { toast("Não consegui guardar neste navegador."); return false; }
    refaz(); Nuvem.sincronizar(); return true;
  }
  const conteudo = () => JSON.stringify({ versao: 1, alimentos: ler().alimentos || {} }, null, 1);
  // Em cada alimento vale a mudança mais recente. Os dados aprovados são vistos à parte: uma mudança pedida por quem ainda não viu a aprovação não a desfaz.
  function une(a, b) {
    const n = (a.data || "") >= (b.data || "") ? a : b, v = n.fora ? null : [a.vale, b.vale].filter(Boolean).sort((x, y) => x.ok < y.ok ? 1 : -1)[0], r = { ...n };
    if (v) r.vale = v; else delete r.vale; if (r.pede && v && r.pede.em === v.em) { delete r.pede; delete r.volta; }
    return r;
  }
  const dadosBons = d => d == null || typeof d.nome === "string" && d.base > 0 && !!d.v && Object.values(d.v).every(x => Array.isArray(x) && typeof x[0] === "number");
  function junta(la, tag) {
    if (!la?.alimentos || typeof la.alimentos !== "object" || !Object.values(la.alimentos).every(a => (a.fora || a.vale || a.pede) && dadosBons(a.vale) && dadosBons(a.pede))) throw new Error("formato");
    const t = ler(), r = { ...la.alimentos }, igual = (x, y) => JSON.stringify(x) === JSON.stringify(y); let pend = false;
    for (const [id, a] of Object.entries(t.alimentos || {})) { const x = r[id] ? une(a, r[id]) : a; if (!igual(x, r[id])) { r[id] = x; pend = true; } }
    guarda.exige("alimentos", { alimentos: r, pend, tag }); refaz();
  }
  function enviado(texto, tag) { guarda.exige("alimentos", { ...ler(), tag, pend: conteudo() !== texto }); }

  /* ---------- enviar, aprovar, devolver e retirar ---------- */
  const agora = () => new Date().toISOString(), novoId = k => Date.now().toString(36) + k + Math.random().toString(36).slice(2, 5);
  // l: [{ id: vazio se é novo, d }]. Quem aprova já deixa valendo.
  function envia(l) {
    const em = agora(), por = Nuvem.quem(), ap = Acesso.aprova();
    return grava(t => l.forEach(({ id, d }, k) => {
      const { ruim, ok, okPor, ...y } = d, x = { ...structuredClone(y), nome: d.nome.trim().replace(/\s+/g, " "), em, por }, a = t[id] || {}; delete a.volta;
      if (ap) { a.vale = { ...x, ok: em, okPor: por }; delete a.pede; } else a.pede = x;
      a.data = em; t[id || novoId(k)] = a;
    }));
  }
  const aprova = id => grava(t => { const a = t[id], em = agora(); a.vale = { ...a.pede, ok: em, okPor: Nuvem.quem() }; delete a.pede; delete a.volta; a.data = em; });
  const devolve = (id, motivo) => grava(t => { const a = t[id]; a.volta = { motivo, por: Nuvem.quem(), em: agora() }; a.data = a.volta.em; });
  // Tira o pedido; o alimento que já estava em uso continua como estava.
  const desiste = id => grava(t => { const a = t[id]; delete a.pede; delete a.volta; if (!a.vale) a.fora = true; a.data = agora(); });
  const tira = id => grava(t => t[id] = { fora: true, data: agora() });
  const usam = nome => [...olhaSalvas(), ...Padroes.lista()].filter(d => [...(d.itens || []), ...(d.refeicoes || []).flatMap(o => o.diretos || [])].some(i => i.alimento === nome));

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo alim" }, ...f), dia = t => new Date(t).toLocaleDateString("pt-BR"), sobe = () => { $("#dlg").scrollTop = 0; };
  const quem = d => `${d.por || "O formulador"}, ${dia(d.em)}`, nAlim = n => n === 1 ? "1 alimento" : n + " alimentos";
  let volta = null; // de onde a pessoa veio, para o botão Voltar
  const outraTela = (tit, f, v) => { janela(tit, null, f, v); sobe(); };
  const NA_LISTA = ["Alimentos", () => tela()];
  const sai = () => (volta || tela)();
  function tela(recado) {
    volta = null; lote = null; const ap = Acesso.aprova(), l = olha(), porNome = (a, b) => alfabeto(nomeDe(a), nomeDe(b));
    const op = (a, sub, vai, ruim) => el("button", { cls: "op", onclick: vai }, el("b", {}, nomeDe(a)), el("small", { cls: ruim ? "baixo" : "" }, sub)), parte = (t, x) => x.length ? [el("h3", {}, t), x] : null;
    const arq = el("input", { type: "file", accept: ".xlsx,.xlsm", cls: "hidden", "aria-label": "Planilha de alimentos preenchida", onchange: e => { const f = e.target.files[0]; if (f) lePlanilha(f); } }), rasc = guarda.ler("alimentoRasc", null);
    outraTela("Alimentos novos", corpo(el("p", { cls: "muted" }, ap ? "O que ainda não está no Banco. O que você cadastra já aparece nas dietas; o que o formulador cadastra espera a sua aprovação." : "O que ainda não está no Banco. Aparece nas dietas depois que o responsável técnico aprovar."),
      el("div", { cls: "recado", role: "status" }, recado), el("div", { cls: "alAcoes" }, el("button", { cls: "btn pri", "data-f": "alNovo", onclick: () => abre(rasc ? { d: rasc } : { d: novo() }) }, rasc ? "Continuar o cadastro começado" : "Cadastrar um alimento"), el("button", { cls: "btn", onclick: () => arq.click() }, "Enviar a planilha preenchida"), arq, el("a", { cls: "lnk", href: PLANILHA, download: "Planilha padrão de alimentos.xlsx" }, "Baixar a planilha padrão")),
      parte("Esperando aprovação", esperando().map(a => op(a, `${quem(a.pede)}${a.vale ? " · mudança em alimento já em uso" : ""}`, () => ap ? mostra(a.id) : abre({ id: a.id, d: a.pede })))),
      parte("Devolvidos para corrigir", l.filter(a => a.volta).sort(porNome).map(a => op(a, `${a.volta.por || "Responsável técnico"}: ${a.volta.motivo}`, () => abre({ id: a.id, d: a.pede }), true))),
      parte("Já nas dietas", l.filter(a => a.vale).sort(porNome).map(a => op({ vale: a.vale }, noBanco(a.vale.nome) ? "Agora está no Banco: vale o que está lá" : `${CAT[a.vale.grupo]?.nome || a.vale.grupo} · aprovado em ${dia(a.vale.ok)}`, () => mostra(a.id, true))))));
  }

  // Os valores do rótulo e como entram no Banco. antes: a versão em uso, quando é uma mudança.
  function quadro(d, antes) {
    const a = linha(d), b = antes && linha(antes), cols = [U, ...NUTS.map(n => n.col)], tem = cols.filter(c => d.v[c] || b && antes.v[c]), un = x => x === "%" ? "%" : " " + x;
    const muda = c => b && Math.abs(n0(a[c]) - n0(b[c])) > 1e-9 * Math.max(1, n0(b[c])), cel = (x, c) => x[c] == null ? "–" : c in NOME_EM ? nf(x[c] * 10) : c === ENN ? bom(x[c]) + "%" : valor(c, x[c]);
    const lin = (c, t, r) => el("tr", { cls: muda(c) ? "mudou" : "" }, el("th", { scope: "row" }, t), el("td", {}, r), b ? el("td", {}, cel(b, c)) : null, el("td", {}, el("b", {}, cel(a, c))));
    return el("table", { cls: "alQ" }, el("thead", {}, el("tr", {}, ["", "No rótulo", b && "Hoje", b ? "Como vai ficar" : "No app"].filter(x => x != null && x !== false && x !== undefined).map(t => el("th", {}, t)))),
      el("tbody", {}, tem.map(c => lin(c, rotulo(c), d.v[c] ? nf(d.v[c][0], 6) + un(d.v[c][1]) : "–")), d.energia ? [lin(ENN, "Carboidrato (ENN)", "calculado"), Object.keys(NOME_EM).map(c => lin(c, `Energia, ${NOME_EM[c]} (kcal/kg)`, "calculada"))] : el("tr", {}, el("th", { scope: "row" }, "Energia"), el("td", { colspan: b ? 3 : 2 }, "não conta"))));
  }
  const NOME_EM = Object.fromEntries(MODELOS_EM());
  function MODELOS_EM() { const n = { "EM Ruminante": "ruminante", "EM Herb. Mono": "herbívoro monogástrico", "EM Carnívoro": "carnívoro", "EM Primata": "primata", "EM Primata c/ ferm.": "primata com fermentação", Atwater: "geral" }; return Object.keys(n).map(k => [Motor.COLUNA_EM[k], n[k]]); }
  const baseTxt = d => (d.base === 1000 ? "por kg de produto" : d.base === 100 ? "por 100 g de produto" : `por porção de ${nf(d.base, 2)} g`) + (d.seca ? ", na matéria seca" : "");
  const avisosDe = l => l.length ? el("div", { cls: "aviso" }, el("b", {}, "Conferir"), el("ul", {}, l.map(x => el("li", {}, x.t)))) : null;
  // Um alimento para ver ou aprovar. uso: mostra o que está em uso, e não o pedido.
  function mostra(id, uso) {
    const x = olha().find(a => a.id === id), ap = Acesso.aprova(), d = x && (uso ? x.vale : x.pede); if (!d) return sai();
    const antes = !uso && x.vale || null, c = confere(d, id), us = x.vale ? usam(x.vale.nome).filter(y => !y.fora) : [], nomes = us.map(y => y.nome).sort(alfabeto), acoes = el("div", { cls: "alFim" });
    const fecha = t => { toast(t); sai(); };
    const pedeMotivo = () => {
      const m = el("textarea", { rows: 2, "aria-label": "O que precisa corrigir", placeholder: "O que precisa corrigir?" });
      acoes.replaceChildren(m, el("button", { cls: "btn pri", onclick: () => { const t = m.value.trim(); if (!t) return m.focus(); if (mudouAgora()) return; if (devolve(id, t)) fecha(`${d.nome}: devolvido para corrigir.`); } }, "Devolver"), el("button", { cls: "btn", onclick: () => mostra(id) }, "Cancelar")); m.focus();
    };
    // Chegou outra versão enquanto esta estava na tela: mostra a nova, em vez de aprovar o que não foi visto.
    const mudouAgora = () => { const y = olha().find(a => a.id === id); if (y?.pede?.em === d.em) return false; toast("Este cadastro mudou agora há pouco. Confira de novo."); mostra(id); return true; };
    const tirar = () => { const q = pergunta([el("b", {}, `Tirar ${d.nome}?`), " Ele deixa de aparecer para as dietas."], "Tirar", () => { if (usam(d.nome).length) return mostra(id, true); if (tira(id)) tela(`${d.nome}: retirado.`); }, () => mostra(id, true)); acoes.replaceWith(q); focaPergunta(q); };
    const guardadas = uso ? usam(d.nome).length : 0;
    acoes.append(...(uso ? [x.pede ? null : el("button", { cls: "btn", onclick: () => abre({ id, d }) }, "Corrigir os valores"), ap ? guardadas ? el("span", { cls: "muted" }, `Para tirar, troque antes nas dietas que usam (${guardadas}, com as fora de uso e as dietas padrão).`) : el("button", { cls: "btn", onclick: tirar }, "Tirar") : null]
      : [el("button", { cls: "btn pri", "data-f": "alAprova", disabled: c.erros.length > 0, onclick: () => { if (!mudouAgora() && aprova(id)) fecha(`${d.nome}: aprovado. Já aparece nas dietas.`); } }, "Aprovar"), el("button", { cls: "btn", onclick: pedeMotivo }, "Devolver para corrigir"), el("button", { cls: "btn", onclick: () => abre({ id, d }) }, "Corrigir eu mesmo")]).filter(Boolean));
    outraTela(uso ? "Alimento novo" : "Aprovar alimento", corpo(el("div", { cls: "alTopo" }, el("b", {}, d.nome), el("span", {}, `${CAT[d.grupo]?.nome || d.grupo} · valores ${baseTxt(d)}`), el("small", {}, `Cadastrado por ${quem(d)}${uso && d.okPor ? `. Aprovado por ${d.okPor}, ${dia(d.ok)}` : ""}.`), d.fonte ? el("small", {}, "De onde vêm os valores: " + d.fonte) : el("small", { cls: "baixo" }, "Sem dizer de onde vêm os valores.")),
      uso && x.pede ? el("div", { cls: "aviso" }, x.volta ? "Há uma mudança devolvida para corrigir." : "Há uma mudança esperando aprovação.") : null,
      c.erros.length ? el("div", { cls: "aviso" }, c.erros.map(y => el("div", {}, y.t))) : null, !uso && c.quase.length && outroOk(d, c.quase) ? el("div", { cls: "aviso" }, el("b", {}, "Parecido com: "), lista4(c.quase), ". Quem cadastrou disse que é outro alimento.") : null, avisosDe(c.avisos), quadro(d, antes),
      us.length ? el("p", {}, `${us.length > 1 ? `${us.length} dietas usam` : "1 dieta usa"} este alimento: ${nomes.slice(0, 8).join(", ")}${nomes.length > 8 ? ` e mais ${nomes.length - 8}` : ""}.${antes ? " Elas serão recalculadas. A bancada só muda quando você liberar de novo." : ""}`) : null,
      uso && /^(Ração|Suplementos|Sucedâneo)$/.test(d.grupo) && Marcas.produto(d.nome) === d.nome && ap ? el("p", { cls: "muted" }, "Se este produto está no Estoque, ligue os dois em Configurações, Alimentos e medidas, Rações em uso.") : null,
      acoes), volta ? null : NA_LISTA); // aberto pelo Painel, o "Fechar" já volta para ele
  }
  function doPainel(id, vai) { volta = vai; mostra(id); }

  /* ---------- formulário ---------- */
  // F: { id: vazio se é novo, d, abertas: grupos abertos, k: posição na planilha lida }
  let F = null, lote = null;
  const GRUPOS = [["Minerais", "Outros minerais"], ["Vitaminas", "Vitaminas"], ["Aminoácidos", "Aminoácidos"], ["Gorduras", "Gorduras"], ["Fibras e açúcares", "Fibras e açúcares"]];
  const colunas = g => NUTS.filter(n => n.grupo === g && !BASICOS.includes(n.col) && !CONTA.has(n.col)).map(n => n.col);
  const todas = () => [...BASICOS, ...GRUPOS.flatMap(([g]) => colunas(g))];
  function abre({ id = "", d, k = null }) { d = structuredClone({ ...novo(), ...d }); F = { id, d, k, un: Object.fromEntries(Object.entries(d.v).map(([c, x]) => [c, x[1]])), abertas: new Set(GRUPOS.map(x => x[0]).filter(g => colunas(g).some(c => d.v[c] || d.ruim?.[c]))) }; form(); sobe(); }
  const rascunho = () => { if (!F.id && F.k == null) guarda.por("alimentoRasc", F.d); };
  function form() {
    const { id, d } = F, ap = Acesso.aprova(), dlg = $("#dlg"), semelhantes = el("div", { cls: "larga", role: "status" }), emUso = id && olha().find(x => x.id === id)?.vale, outros = F.k == null ? [] : lote.filter((_, k) => k !== F.k).map(x => x.d.nome), saidas = {}, fim = el("div", {});
    const un = c => F.un[c] || usual(c, d.base), y = dlg.open ? dlg.scrollTop : 0;
    const refazF = f => { f(); rascunho(); const a = document.activeElement?.dataset?.f; form(); if (a) dlg.querySelector(`[data-f="${CSS.escape(a)}"]`)?.focus({ preventScroll: true }); };
    const vaiA = c => { const g = GRUPOS.find(([g]) => colunas(g).includes(c))?.[0]; if (g && !F.abertas.has(g)) { F.abertas.add(g); form(); } const x = dlg.querySelector(`[data-f="al ${CSS.escape(c)}"]`); x?.focus({ preventScroll: true }); x?.scrollIntoView({ block: "center" }); };
    function atualiza() {
      rascunho(); const c = confere(d, id, outros), E = Motor.COLUNA_EM;
      const k = c.rep.igual ? "=" + c.rep.igual : c.quase.join("|"); if (semelhantes.dataset.k !== k) { semelhantes.dataset.k = k; semelhantes.replaceChildren(...(c.rep.igual ? [el("div", { cls: "aviso alRep" }, el("b", {}, "Este alimento já existe: "), c.rep.igual, ". Não precisa cadastrar de novo.")] : c.quase.length ? [caixaParecidos(c)] : [])); }
      for (const k in saidas) { const v = c.a?.[k]; saidas[k].textContent = d.v[k] && v != null ? "= " + valor(k, v) : ""; }
      const l = (x, cls) => el("li", { cls }, el("button", { cls: "lnk", onclick: () => vaiA(x.c) }, x.t));
      fim.replaceChildren(...[c.erros.length || c.avisos.length ? el("div", { cls: "aviso" }, el("b", {}, "Conferir"), el("ul", {}, c.erros.map(x => l(x, "falta")), c.avisos.map(x => l(x, "")))) : el("div", { cls: "alOk" }, "Tudo certo com os valores."),
        c.a && !precisa(d).some(k => !d.v[k]) && d.energia ? el("p", { cls: "muted" }, `Calculado pelo app: carboidrato ${bom(n0(c.a[ENN]))}% e energia de ${nf(c.a[E.Atwater] * 10)} kcal/kg (fórmula geral).`) : null].filter(Boolean));
      return c;
    }
    const caixaParecidos = c => el("div", { cls: "aviso alRep" }, el("b", {}, c.rep.parecidos.length ? "Já existe um nome parecido. É um destes?" : "Já existe um com os mesmos valores. É um destes?"), el("ul", {}, c.quase.slice(0, 8).map(n => el("li", {}, n, el("small", {}, ` ${CAT[ALIM[n]?.["Grupo alimentar"]]?.nome || "esperando aprovação ou na mesma planilha"}${c.rep.mesmos.includes(n) ? ", mesmos valores" : ""}`))), c.quase.length > 8 ? el("li", {}, `e mais ${c.quase.length - 8}`) : null),
      el("div", {}, "Se for um destes, use o que já está cadastrado."), el("label", { cls: "chk" }, el("input", { type: "checkbox", "data-f": "al outro", checked: outroOk(d, c.quase), onchange: e => { if (e.target.checked) d.outro = c.quase; else delete d.outro; atualiza(); } }), "Não é nenhum destes: é outro alimento"));
    const lin = c => {
      const x = d.v[c], ruim = d.ruim?.[c], i = el("input", { cls: "sel" + (ruim != null ? " ruim" : ""), "data-f": "al " + c, inputmode: "decimal", autocomplete: "off", "aria-label": rotulo(c), value: ruim ?? (x ? nf(x[0], 6) : ""), onchange: () => {
        const n = numero(i.value); if (d.ruim) delete d.ruim[c]; delete d.v[c];
        if (n === null) (d.ruim ||= {})[c] = i.value.trim(); else if (n) { if (n[1] && unidades(c).includes(n[1])) { F.un[c] = u.value = n[1]; } else if (n[1]) { (d.ruim ||= {})[c] = i.value.trim(); } if (!d.ruim?.[c]) { d.v[c] = [n[0], un(c)]; i.value = nf(n[0], 6); } }
        i.classList.toggle("ruim", d.ruim?.[c] != null); atualiza();
      } });
      const u = el("select", { cls: "sel", "data-f": "un " + c, "aria-label": "Unidade: " + rotulo(c), onchange: () => { F.un[c] = u.value; if (d.v[c]) d.v[c][1] = u.value; atualiza(); } }, unidades(c).map(t => el("option", { value: t, selected: t === un(c) }, t)));
      return el("div", { cls: "alL" }, el("span", {}, rotulo(c), QUAL[c] ? el("small", {}, ` ${QUAL[c]}`) : null), i, u, saidas[c] = el("small", { cls: "alV" }));
    };
    const texto = (rot, k, extra) => el("label", { cls: "c larga" }, rot, el("input", { cls: "sel", "data-f": "al " + k, autocomplete: "off", value: d[k], onchange: e => { d[k] = e.target.value.trim(); atualiza(); }, ...extra }));
    // Trocar a base troca as unidades usuais só do que ainda não foi preenchido.
    const base = v => refazF(() => { d.base = v === "p" ? 0 : +v; if (v === "p") F.porcao = true; else F.porcao = false; for (const c in F.un) if (!d.v[c]) delete F.un[c]; });
    const porcao = F.porcao ?? ![1000, 100].includes(d.base), marca = (t, k, f) => el("label", { cls: "chk larga" }, el("input", { type: "checkbox", "data-f": "al " + k, checked: d[k], onchange: e => refazF(() => f(e.target.checked)) }), t);
    const vai = () => {
      const c = atualiza(); if (c.erros.length) { vaiA(c.erros[0].c); return toast(c.erros[0].t); }
      if (F.k != null) { lote[F.k] = { d }; return telaLote(); }
      if (!envia([{ id, d }])) return; if (!id) guarda.por("alimentoRasc", null);
      const t = ap ? `${d.nome}: cadastrado. Já aparece nas dietas.` : `${d.nome}: enviado. Aparece nas dietas depois de aprovado.`; if (volta) { toast(t); return sai(); } tela(t);
    };
    const descarta = () => { if (F.k != null) return telaLote(); if (!id) { guarda.por("alimentoRasc", null); return tela("Cadastro apagado."); } if (olha().find(x => x.id === id)?.pede && !ap) { if (desiste(id)) tela("Pedido retirado."); } else sai(); };
    const pedido = id && olha().find(x => x.id === id), limpo = !id && F.k == null && !d.nome && !Object.keys(d.v).length;
    const atras = F.k != null ? ["Planilha", telaLote] : !volta ? NA_LISTA : id ? ["Alimento", () => mostra(id)] : null;
    janela(id ? "Corrigir alimento" : F.k != null ? "Alimento da planilha" : "Cadastrar alimento", null, corpo(
      pedido?.volta ? el("div", { cls: "aviso" }, el("b", {}, "Devolvido: "), pedido.volta.motivo) : null,
      el("div", { cls: "campos alC" }, texto("Nome, com a marca", "nome", { maxlength: 80, disabled: !!emUso, placeholder: "Ex.: Marca, ração para tucanos" }), semelhantes,
        el("label", { cls: "c larga" }, "Categoria", el("select", { cls: "sel", "data-f": "al grupo", onchange: e => refazF(() => { d.grupo = e.target.value; if (e.target.value === "Suplementos" && !d.v[PB]) d.energia = false; else if (e.target.value !== "Suplementos") d.energia = true; }) }, el("option", { value: "" }, "Escolher"), CATS.map(c => el("option", { value: c.id, selected: c.id === d.grupo }, c.nome)))),
        el("label", { cls: "c" + (porcao ? "" : " larga") }, "Os valores do rótulo são para", el("select", { cls: "sel", "data-f": "al base", onchange: e => base(e.target.value) }, [["1000", "1 kg de produto"], ["100", "100 g de produto"], ["p", "uma porção"]].map(([v, t]) => el("option", { value: v, selected: v === (porcao ? "p" : String(d.base)) }, t)))),
        porcao ? el("label", { cls: "c" }, "Tamanho da porção (g)", el("input", { cls: "sel", "data-f": "al porcao", inputmode: "decimal", autocomplete: "off", value: d.base ? nf(d.base, 2) : "", onchange: e => { d.base = numero(e.target.value)?.[0] || 0; F.porcao = true; atualiza(); } })) : null,
        texto("De onde vêm os valores", "fonte", { maxlength: 160, placeholder: "Ex.: rótulo de dezembro de 2026" })),
      marca("Conta energia (desmarque em suplemento só de minerais e vitaminas)", "energia", v => d.energia = v), marca("Valores na matéria seca (laudo de laboratório)", "seca", v => d.seca = v),
      el("h3", {}, "Níveis de garantia"), el("p", { cls: "muted" }, "Copie como está no rótulo. O app converte. O que o rótulo não traz fica em branco."), BASICOS.map(lin),
      GRUPOS.map(([g, t]) => { const cs = colunas(g), n = cs.filter(c => d.v[c]).length; return el("details", { cls: "alG", open: F.abertas.has(g), ontoggle: e => F.abertas[e.target.open ? "add" : "delete"](g) }, el("summary", {}, t, n ? el("small", {}, ` ${n} ${n > 1 ? "preenchidos" : "preenchido"}`) : null), cs.map(lin)); }),
      fim, el("div", { cls: "alFim" }, el("button", { cls: "btn pri", "data-f": "alEnvia", onclick: vai }, F.k != null ? "Pronto" : ap ? "Salvar e usar nas dietas" : "Enviar para aprovação"),
        limpo ? null : el("button", { cls: "btn", onclick: descarta }, F.k != null ? "Cancelar" : !id ? "Apagar tudo" : pedido?.pede && !ap ? "Retirar o pedido" : "Cancelar"))), atras);
    dlg.scrollTop = y; atualiza();
  }

  /* ---------- planilha ---------- */
  // Uma linha por nutriente e, para cada alimento, uma coluna de valor e outra de unidade. As linhas são achadas pelo nome, na coluna A.
  const CAMPOS = { nome: "Nome, com a marca", grupo: "Categoria", base: "Os valores são para", porcao: "Tamanho da porção (g)", fonte: "De onde vêm os valores", energia: "Conta energia?", seca: "Valores na matéria seca?" };
  const chaveL = s => simples(String(s ?? "").replace(/\((o )?(m[íi]n|m[áa]x)[^)]*\)/i, "")), BASES = { "1 kg": 1000, "100 g": 100, "uma porcao": 0 };
  function daPlanilha(l) {
    const onde = {}; l.forEach(r => { const k = chaveL(r?.[0]); if (k && !(k in onde)) onde[k] = r; });
    const cab = Object.fromEntries(Object.entries(CAMPOS).map(([k, t]) => [k, onde[chaveL(t)]])), cols = todas().map(c => [c, onde[chaveL(rotulo(c))]]);
    if (!cab.nome || !cab.grupo || !cab.base || cols.filter(x => x[1]).length < 10) throw new Error("Esta não é a planilha padrão. Baixe a planilha, preencha e envie de novo.");
    const r = [], tx = (k, j) => String(cab[k]?.[j] ?? "").trim(), fim = Math.max(...l.map(x => x?.length || 0));
    for (let j = 1; j < fim; j += 2) {
      const tem = cols.filter(([, x]) => String(x?.[j] ?? "").trim() !== ""); if (!tx("nome", j) && !tem.length) continue;
      const d = novo(), g = limpa(tx("grupo", j)), b = limpa(tx("base", j)); d.nome = tx("nome", j); d.fonte = tx("fonte", j); d.grupo = CATS.find(c => [c.nome, c.id].some(x => limpa(x) === g))?.id || "";
      d.base = b in BASES ? BASES[b] || numero(cab.porcao?.[j])?.[0] || 0 : b ? 0 : 1000;
      d.energia = tx("energia", j) ? !/^n/i.test(tx("energia", j)) : d.grupo !== "Suplementos"; d.seca = /^s/i.test(tx("seca", j));
      for (const [c, x] of tem) {
        const n = numero(x[j]); if (n === undefined) continue; const u = String(x[j + 1] || "").trim(), qual = n?.[1] || unidades(c).find(y => limpa(y) === limpa(u)) || (u ? null : usual(c, d.base));
        if (!n || !qual || !unidades(c).includes(qual)) (d.ruim ||= {})[c] = [x[j], n?.[1] ? "" : u].join(" ").trim(); else d.v[c] = [n[0], qual];
      }
      r.push({ d });
    }
    return r;
  }
  // O conteúdo da planilha padrão, para gerar o arquivo com ferramentas/planilha_alimentos.py quando os nutrientes ou as categorias mudarem.
  function paraPlanilha() {
    const l = cs => cs.map(c => ({ c, t: rotulo(c) + (QUAL[c] ? ` (${QUAL[c]})` : ""), un: unidades(c), kg: usual(c, 1000), cem: usual(c, 100) })), sn = ["Sim", "Não"];
    return { grupos: CATS.map(c => c.nome), partes: [{ t: "Níveis de garantia", l: l(BASICOS) }, ...GRUPOS.map(([g, t]) => ({ t, l: l(colunas(g)) }))],
      campos: Object.entries(CAMPOS).map(([k, t]) => ({ k, t, ...({ grupo: { lista: 1 }, base: { lista: ["1 kg", "100 g", "Uma porção"], padrao: "1 kg" }, energia: { lista: sn }, seca: { lista: sn } })[k] })),
      exemplo: { nome: "Marca Exemplo, ração para aves", grupo: "Ração", base: "1 kg", fonte: "Rótulo da embalagem", energia: "Sim", seca: "Não", v: { [U]: ["120", "g"], [PB]: ["180", "g"], [EE]: ["45", "g"], [FB]: ["60", "g"], [MM]: ["90", "g"], [CA]: ["8", "g"], [P]: ["5000", "mg"], ...Object.fromEntries(colunas("Vitaminas").filter(c => /^Vitamina (A|D3|E|B12)/.test(c)).map((c, k) => [c, [["12.000", "UI"], ["2.500", "UI"], ["100", "UI"], ["20", "mcg"]][k]])) } } };
  }
  async function lePlanilha(f) {
    try { const l = daPlanilha(await Leitor.primeiraAba(await f.arrayBuffer())); if (!l.length) return tela("A planilha está vazia: nenhum alimento preenchido."); lote = l; telaLote(); }
    catch (e) { console.warn(e); tela(/planilha/i.test(e.message) ? e.message : "Não consegui ler este arquivo. Envie a planilha padrão, em .xlsx."); }
  }
  function telaLote() {
    const cs = lote.map(({ d }, k) => confere(d, "", lote.filter((_, q) => q !== k).map(x => x.d.nome))), bons = lote.filter((_, k) => !cs[k].erros.length), ap = Acesso.aprova();
    const vai = () => { const n = bons.length; if (!envia(bons.map(x => ({ d: x.d })))) return; lote = lote.filter(x => !bons.includes(x)); const t = `${nAlim(n)} ${ap ? n > 1 ? "cadastrados" : "cadastrado" : n > 1 ? "enviados para aprovação" : "enviado para aprovação"}.`; if (lote.length) { telaLote(); toast(t); } else tela(t); };
    outraTela("Planilha de alimentos", corpo(el("p", {}, `${nAlim(lote.length)} na planilha. Toque em um para ver ou corrigir. Nada foi enviado ainda.`),
      lote.map(({ d }, k) => { const c = cs[k]; return el("button", { cls: "op", onclick: () => abre({ d, k }) }, el("b", {}, d.nome || "Sem nome"), el("small", {}, `${CAT[d.grupo]?.nome || "Sem categoria"} · ${Object.keys(d.v).length} valores`), c.erros.map(x => el("small", { cls: "baixo" }, x.t)), c.avisos.map(x => el("small", { cls: "alAv" }, x.t)), !c.erros.length && !c.avisos.length ? el("small", { cls: "alBom" }, "Tudo certo") : null); }),
      el("div", { cls: "alFim" }, bons.length ? el("button", { cls: "btn pri", "data-f": "alLote", onclick: vai }, ap ? `Salvar ${nAlim(bons.length)} e usar nas dietas` : `Enviar ${nAlim(bons.length)} para aprovação`) : null, el("button", { cls: "btn", onclick: () => tela() }, "Cancelar"))), NA_LISTA);
  }

  /* ---------- atalhos nas outras telas ---------- */
  // No fim da etapa 2 e na escolha do alimento. Quem corrige vê quantos voltaram.
  const atalho = f => { const v = olha().filter(a => a.volta).length; return el("button", { cls: "lnk", type: "button", "data-f": "alimNovo", onclick: () => { f?.(); tela(); } }, "Cadastrar alimento novo" + (v && !Acesso.aprova() ? ` (${v} para corrigir)` : "")); };
  return { ARQUIVO, poe, refaz, esperando, tela, atalho, doPainel, quem, paraPlanilha, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag, _t: { palavras, compara, repetidos, linha, confere, daPlanilha, todas, rotulo, unidades, usual, CAMPOS, QUAL, numero } };
})();
