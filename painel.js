"use strict";
// Painel: o que as dietas liberadas representam em um dia. Só lê; nenhuma dieta muda por aqui.
//   Bancadas: vasilhas, quilos e itens porcionados, por bancada e por horário. Entregas: o que cada setor recebe. Volumosos: quanto levar para alguns dias.
//   Hortifrúti: a lista de cada pedido. Alimento: onde ele entra e quanto sai. Conferir: o que falta preencher ou liberar.
// Vale a ficha que está na bancada, com o desconto dos internados. O que o tratador oferece não está nela: é calculado da dieta como foi liberada (ref, do historico.js).
// Guardado só neste computador, em "painel": { dias, folga (%), outros, perda: { item: % }, mistura: { fruta: % }, entregue: { dia: "2026-12-25", l: [chave da linha] } }.
const Painel = (() => {
  const DIAS = Ficha.NOMEDIA, hoje = () => (new Date().getDay() + 6) % 7, soma = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), kg = g => nf(g / 1000, g < 10000 ? 1 : 0) + " kg";
  const alfabeto = new Intl.Collator("pt", { numeric: true }).compare, plural = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`, vas = n => plural(n, "vasilha", "vasilhas");
  const grupo = (l, k) => { const m = new Map(); l.forEach(x => { const c = k(x); if (!m.has(c)) m.set(c, []); m.get(c).push(x); }); return [...m]; };
  const ler = () => ({ dias: 3, folga: 0, perda: {}, ...guarda.ler("painel", {}) }), poe = o => guarda.por("painel", { ...ler(), ...o });
  // Os pedidos do hortifrúti (Lucas): o de domingo chega na segunda e vale de terça a quinta; o de quarta chega na quinta e vale de sexta a segunda. São os dias em que a cozinha usa.
  const PEDIDOS = [{ t: "Domingo", s: "chega na segunda, para usar de terça a quinta", d: [1, 2, 3] }, { t: "Quarta", s: "chega na quinta, para usar de sexta a segunda", d: [4, 5, 6, 0] }];

  /* ---------- dados ---------- */
  const setorDe = (f, x) => { const s = (x.setor || f.setor || "").trim(); return Ajustes.oficial(s) || s || "Sem setor"; };
  // Cada refeição em cada recinto: { id, f, o, s: setor, r: recinto, n: vasilhas, itens: [{ nome, g: total de todas as vasilhas, dias, ant, un }] }.
  const linhas = (f, id) => (f.recintos ? Ficha.grupos(f) : [null]).flatMap(g => f.refeicoes.flatMap(o => {
    const itens = o.itens.map(i => g ? Ficha.serve(i, i, o, g) : i);
    return (g ? g.recs : [{ r: f.recinto }]).map(x => { const n = g && o.porAnimal ? g.n || x.n : o.vasilhas; return { id, f, o, s: setorDe(f, x), r: x.r || "", n, itens: itens.map(i => ({ nome: i.nome, g: i.g * n, dias: i.dias, ant: !!i.ant, un: i.un })) }; });
  }));
  // Só os itens que o tratador oferece, na dieta como foi liberada. naFicha: os volumosos que ainda estão na ficha da cozinha não contam duas vezes.
  function doTratador(d, f) {
    const naFicha = new Set(d.ficha.refeicoes.flatMap(o => o.itens.map(i => i.nome))), sai = i => i.tratador || Manejo.volumoso(i.alimento) && !naFicha.has(i.alimento);
    const n = arruma({ ...structuredClone(d), ...structuredClone(d.ref || {}) }); if (![...n.itens, ...n.refeicoes.flatMap(o => o.diretos || [])].some(sai)) return [];
    [n.itens, ...n.refeicoes.map(o => o.diretos || [])].forEach(l => l.forEach(i => { i.tratador = !sai(i); }));
    const x = comDieta(n, () => { const r = calcula(); return r && Ficha.monta(r); }); if (!x) return [];
    const varios = x.recintos && f.recintos; return linhas({ ...x, nome: f.nome, setor: f.setor, ...(varios ? { recintos: f.recintos } : { recinto: f.recinto }) }, d.id);
  }
  function junta() {
    const vet = guarda.ler("internados", {}), l = [], trat = [], semConta = [], usadas = [];
    for (const d of salvas()) {
      if (d.fora || !d.ficha) continue;
      const s = vet.subs?.[d.id], f = s && s.b === Ficha.versao(d.ficha) ? s.ficha : d.ficha; if (!f) continue;
      usadas.push({ d, f }); l.push(...linhas(f, d.id)); try { trat.push(...doTratador(d, f)); } catch (e) { console.warn("painel", d.nome, e); semConta.push(d.nome); }
    }
    (vet.fichas || []).forEach(f => { usadas.push({ f }); l.push(...linhas(f, "vet" + f.de)); });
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
      return { b, hora, adianta, vas: soma(Object.values(hora)) + adianta, g: soma(feitos, x => soma(x[1], i => i.g)), itens: soma(feitos, x => x[1].length * x[0].n), dietas: new Set(feitos.map(x => x[0].id)).size };
    });
  }
  const TURNOS = [["Manhã", x => !x.o.prep || x.o.prep < "12:00"], ["Tarde", x => x.o.prep >= "12:00"]]; // sem hora de preparo vai de manhã (Lucas)
  function porSetor(l, d) {
    return grupo(l.filter(x => serveEm(x, d).length), x => x.s).sort((a, b) => alfabeto(a[0], b[0])).map(([s, v]) => ({ s, n: soma(v, x => x.n),
      turnos: TURNOS.map(([t, f]) => ({ t, l: v.filter(f).sort((a, b) => (a.o.prep || "").localeCompare(b.o.prep || "") || alfabeto(a.f.nome, b.f.nome) || alfabeto(a.r, b.r)) })).filter(x => x.l.length) }));
  }
  // Quanto levar para n dias: a sequência de n dias que mais gasta, porque alguns itens não vão todos os dias. Depois, em feixes, fardos ou caixas inteiros.
  // O item que está na dieta por unidade conta as unidades da própria dieta (1,5 feixe é 1,5 feixe, com o peso que ela usa). O que está em kg vira unidade pelo peso de Configurações.
  function levar(l, n, folga) {
    return grupo(l.flatMap(x => x.itens.map(i => ({ ...i, s: x.s, dieta: x.f.nome }))), i => i.nome).map(([nome, v]) => {
      const un = Manejo.volumoso(nome) ? Medidas.pesoPadrao(nome) || v.find(i => i.un > 0)?.un || 0 : 0;
      const pior = f => { const dia = DIAS.map((_, d) => soma(v.filter(i => i.dias.includes(d)), f)); return { dia: soma(dia) / 7, n: Math.max(...dia.map((_, d) => soma(Array.from({ length: n }, (_, k) => dia[(d + k) % 7])))) * (1 + folga / 100) }; };
      const g = pior(i => i.g), q = un ? pior(i => i.g / (i.un > 0 ? i.un : un)) : { dia: 0, n: 0 };
      return { nome, dia: g.dia, g: g.n, un, qd: q.dia, q: Math.ceil(+q.n.toFixed(6)), emKg: v.some(i => !(i.un > 0)), dietas: [...new Set(v.map(i => i.dieta))].sort(alfabeto) };
    }).sort((a, b) => b.dia - a.dia);
  }
  const conta = x => x.un ? Ficha.conta(x.q, Medidas.nome(x.nome, x.un)) : `${nf(Math.ceil(+(x.g / 1000).toFixed(6)))} kg`;
  // O que vem na compra de hortifrúti: frutas, legumes, folhas e milho verde, menos o que sai do Estoque. Cru e cozido são a mesma compra.
  const SECOS = /^(grao de bico|ervilha|feijao (branco|preto)|lentilha|soja|amendoim|amendoa|farinha|tofu)|em conserva|, (seco|seca|desidratada|tostada)/; // grãos e secos não vêm no pedido de hortifrúti
  const deFeira = n => (["Frutas", "Legumes", "Verduras"].includes(cat(n)) || /^milho verde/.test(limpa(n))) && Marcas.produto(n) === n && !SECOS.test(limpa(n));
  const naCompra = n => /^Mix Frutas/.test(n) ? "Frutas variadas" : n.split(",")[0].trim();
  function feira({ l, trat }, dias) {
    const m = new Map(), poeN = (i, vezes) => { if (!vezes || !deFeira(i.nome)) return; const n = naCompra(i.nome), x = m.get(n) || { n, c: /^milho/i.test(n) ? "Legumes" : cat(i.nome), g: 0 }; x.g += i.g * vezes; m.set(n, x); };
    l.forEach(x => x.itens.forEach(i => poeN(i, dias.filter(d => i.dias.includes(i.ant ? (d + 1) % 7 : d)).length))); trat.forEach(x => x.itens.forEach(i => poeN(i, dias.filter(d => i.dias.includes(d)).length)));
    return [...m.values()].sort((a, b) => b.g - a.g);
  }
  // Frutas variadas é uma média; na compra ela vira as frutas que a compõem (Lucas: banana, mamão, maçã e goiaba), cada uma com a sua parte, em %.
  const VAR = "Frutas variadas", mistura = () => ler().mistura || { "Banana": 25, "Mamão": 25, "Maçã": 25, "Goiaba": 25 };
  function divide(l, mix) {
    const v = l.find(x => x.n === VAR), t = soma(Object.values(mix)); if (!v || !t) return l;
    const r = l.filter(x => x !== v).map(x => ({ ...x }));
    Object.entries(mix).forEach(([n, p]) => { if (!p) return; let x = r.find(y => y.n === n); if (!x) r.push(x = { n, c: "Frutas", g: 0 }); x.g += x.mix = v.g * p / t; });
    return r.sort((a, b) => b.g - a.g);
  }
  // Leva as partes a somar 100, na mesma proporção e em números inteiros.
  function cem(mix) {
    const t = soma(Object.values(mix)), l = Object.entries(mix).map(([n, p]) => { const x = t ? p * 100 / t : 100 / Object.keys(mix).length; return { n, p: Math.floor(x + 1e-9), r: x % 1 }; });
    let falta = 100 - soma(l, x => x.p); [...l].sort((a, b) => b.r - a.r).forEach(x => { if (falta-- > 0) x.p++; }); return Object.fromEntries(l.map(x => [x.n, x.p]));
  }
  // Para cima: de quilo em quilo ou, abaixo de 1 kg, de 100 em 100 g.
  const pede = (g, perda, tem) => { const v = +(g / 1000 / (1 - Math.min(90, Math.max(0, perda || 0)) / 100) - (tem || 0)).toFixed(4); return v <= 0 ? 0 : v < 1 ? Math.ceil(+(v * 10).toFixed(3)) / 10 : Math.ceil(v); };

  /* ---------- tela ---------- */
  let aba = "bancadas", dia = 0, dados = null, pedido = 0, busca = "", aberto = null, tem = {};
  const ABAS = [["bancadas", "Bancadas", telaBancadas], ["entregas", "Entregas", telaEntregas], ["volumosos", "Volumosos", telaVolumosos], ["feira", "Hortifrúti", telaFeira], ["alimento", "Alimento", telaAlimento], ["conferir", "Conferir", telaConferir]];
  const escolhe = (rot, ops, atual, vai) => el("div", { cls: "pSel", role: "group", "aria-label": rot }, ops.map((t, k) => el("button", { "aria-pressed": String(k === atual), onclick: () => vai(k) }, t)));
  const numero = (v, t) => el("div", {}, el("b", {}, v), t), campo = (rot, v, max, vai) => el("label", {}, rot[0], el("input", { cls: "sel", inputmode: "numeric", value: v, onchange: e => vai(Math.min(max, Math.max(0, Math.round(lerNum(e.target.value))))) }), rot[1]);
  const semana = () => escolhe("Dia da semana", DIAS.map(d => d[0].toUpperCase() + d.slice(1)), dia, k => { dia = k; tela(); });
  function mostra() { aba = "bancadas"; dia = hoje(); pedido = dia < 3 ? 1 : 0; busca = ""; aberto = null; tem = {}; dados = junta(); tela(); }
  function tela() {
    const d = $("#dlg"), y = d.open ? d.scrollTop : 0, nova = d.dataset.aba !== aba;
    const barra = el("div", { cls: "pAbas", role: "group", "aria-label": "Partes do painel" }, ABAS.map(([k, t]) => el("button", { "aria-pressed": String(k === aba), onclick: () => { aba = k; tela(); } }, t)));
    janela("Painel das dietas liberadas", barra, el("div", { cls: "corpo" }, dados.usadas.length ? ABAS.find(x => x[0] === aba)[2]() : el("p", { cls: "muted" }, "Nenhuma dieta liberada para as bancadas ainda.")));
    d.dataset.aba = aba; if (!d.classList.contains("painel")) { d.classList.add("painel"); d.addEventListener("close", () => { d.classList.remove("painel"); delete d.dataset.aba; }, { once: true }); }
    d.scrollTop = nova ? 0 : y;
  }

  function telaBancadas() {
    const l = porBancada(dados.l, dia), horas = [...new Set(l.flatMap(x => Object.keys(x.hora)))].sort((a, b) => a.localeCompare(b)), maior = Math.max(1, ...l.flatMap(x => [...Object.values(x.hora), x.adianta]));
    const cel = (x, n) => el("div", { cls: "pCel" + (n && n === Math.max(...Object.values(x.hora)) ? " pico" : "") }, n ? [el("i", { style: `width:${n / maior * 100}%` }), el("span", {}, nf(n))] : null);
    return [semana(), el("div", { cls: "pNum" }, numero(nf(soma(l, x => x.vas)), "vasilhas preparadas"), numero(kg(soma(l, x => x.g)), "de alimento"), numero(nf(dados.usadas.length), "dietas liberadas"), numero(nf(soma(dados.usadas, x => x.f.animais)), "animais")),
      el("h3", {}, "O trabalho de cada bancada"),
      el("div", { cls: "pTab", style: `--n:${l.length}` }, el("div"), l.map(x => el("b", {}, x.b)),
        [["Vasilhas", x => nf(x.vas)], ["Alimento", x => kg(x.g)], ["Itens porcionados", x => nf(x.itens)], ["Dietas", x => nf(x.dietas)]].flatMap(([t, f]) => [el("div", { cls: "pRot" }, t), l.map(x => el("div", { cls: "pVal" }, f(x)))]),
        el("div", { cls: "pSec" }, "Vasilhas por horário de preparo"), horas.flatMap(h => [el("div", { cls: "pRot" }, h), l.map(x => cel(x, x.hora[h]))]),
        el("div", { cls: "pRot" }, "Adiantar para " + DIAS[(dia + 1) % 7]), l.map(x => el("div", { cls: "pCel am" }, x.adianta ? [el("i", { style: `width:${x.adianta / maior * 100}%` }), el("span", {}, nf(x.adianta))] : null))),
      el("p", { cls: "muted" }, "Itens porcionados: cada alimento colocado em cada vasilha.")];
  }

  const chaveDe = x => [x.s, x.id, x.r, x.o.nome].join("|"), hojeTxt = () => new Date().toLocaleDateString("sv"), entregues = () => { const e = ler().entregue; return new Set(e?.dia === hojeTxt() + dia ? e.l : []); };
  function marca(ls, sim) { const e = entregues(); ls.forEach(x => e[sim ? "add" : "delete"](chaveDe(x))); poe({ entregue: { dia: hojeTxt() + dia, l: [...e] } }); tela(); }
  const detalhe = x => [x.r && (/^recinto/i.test(x.r) || x.f.recintos?.some(y => y.onde != null) ? x.r : "recinto " + x.r), Ficha.curto(x.o), x.o.prep, prontaNaVespera(x, dia) && "pronta da véspera"].filter(Boolean).join(" · ");
  function telaEntregas() {
    const l = porSetor(dados.l, dia), e = entregues();
    return [semana(), el("div", { cls: "pAcao" }, el("p", { cls: "muted" }, "Manhã e tarde pela hora de preparo. Toque no setor para ver as dietas."), el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaEntregas(l)]) }, "Imprimir")),
      l.map(x => { const todas = x.turnos.flatMap(t => t.l), ok = todas.every(y => e.has(chaveDe(y))), ab = aberto === x.s;
        return el("div", { cls: "pSet" + (ok ? " ok" : "") }, el("div", { cls: "pLin" }, el("button", { cls: "pNome", "aria-expanded": String(ab), onclick: () => { aberto = ab ? null : x.s; tela(); } }, el("b", {}, x.s), el("small", {}, x.turnos.map(t => `${t.t}: ${soma(t.l, y => y.n)}`).join(" · "))),
          el("span", {}, vas(x.n)), el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: ok, "aria-label": `${x.s}: tudo entregue`, onchange: v => marca(todas, v.target.checked) }), "Entregue")),
          ab ? x.turnos.map(t => [el("h4", {}, `${t.t}: ${vas(soma(t.l, y => y.n))}`), t.l.map(y => el("label", { cls: "chk pItem" + (e.has(chaveDe(y)) ? " ok" : "") }, el("input", { type: "checkbox", checked: e.has(chaveDe(y)), onchange: v => marca([y], v.target.checked) }), el("span", {}, y.f.nome, el("small", {}, " " + detalhe(y))), el("b", {}, y.n)))]) : null); })];
  }

  const separa = () => { const v = i => Manejo.volumoso(i.nome), so = f => dados.trat.map(x => ({ ...x, itens: x.itens.filter(f) })).filter(x => x.itens.length); return [so(v), so(i => !v(i))]; };
  const setoresDe = (l, n, folga) => grupo(l, x => x.s).sort((a, b) => alfabeto(a[0], b[0])).map(([s, v]) => ({ s, l: levar(v, n, folga) }));
  // O total é a soma do que vai em cada setor, já arredondado.
  function totais(ss) { return grupo(ss.flatMap(x => x.l), x => x.nome).map(([nome, v]) => ({ ...v[0], nome, dia: soma(v, x => x.dia), qd: soma(v, x => x.qd), emKg: v.some(x => x.emKg), q: soma(v, x => x.q), g: soma(v, x => x.un ? x.g : Math.ceil(+(x.g / 1000).toFixed(6)) * 1000) })).sort((a, b) => b.dia - a.dia); }
  const linhaLeva = x => el("p", {}, el("span", {}, x.nome, el("small", {}, x.un ? `${x.qd < .1 ? "menos de 0,1" : nf(x.qd, 1)} por dia, ${kg(x.dia)}` : `${kg(x.dia)} por dia`)), el("b", {}, conta(x)));
  function telaVolumosos() {
    const { dias, folga, outros } = ler(), [vol, resto] = separa(), ss = setoresDe(vol, dias, folga), rs = setoresDe(resto, dias, folga), pesos = totais(ss).filter(x => x.un && x.emKg);
    return [el("div", { cls: "pAcao" }, el("div", { cls: "pCampos" }, campo(["Levar para", "dias"], dias, 31, v => { poe({ dias: Math.max(1, v) }); tela(); }), campo(["Folga de", "%"], folga, 100, v => { poe({ folga: v }); tela(); })), el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaVolumosos(ss, outros ? rs : [], dias, folga)]) }, "Imprimir")),
      dados.semConta.length ? el("div", { cls: "aviso" }, `Não consegui calcular: ${dados.semConta.join(", ")}.`) : null,
      ss.length ? [el("h3", {}, "Total para separar"), el("div", { cls: "pCols" }, totais(ss).map(linhaLeva)), el("h3", {}, "Por setor"), el("div", { cls: "pCart" }, ss.map(x => el("section", {}, el("h4", {}, x.s), x.l.map(linhaLeva)))),
        pesos.length ? el("p", { cls: "muted" }, "Vale o número de feixes, fardos e caixas de cada dieta. O que está em kg na dieta foi dividido pelo peso de Configurações: " + pesos.map(x => `${x.nome}, ${Medidas.nome(x.nome, x.un)} de ${Ficha.pesa(x.un)}`).join("; ") + ".") : null] : el("p", { cls: "muted" }, "Nenhuma dieta liberada tem volumoso."),
      rs.length ? [el("h3", {}, "Outros itens marcados “Direto pelo tratador”"), el("p", { cls: "muted" }, "Não são volumosos, mas também estão fora da ficha da cozinha."),
        el("div", { cls: "pCart" }, rs.map(x => el("section", {}, el("h4", {}, x.s), x.l.map(y => el("p", {}, el("span", {}, y.nome, el("small", {}, `${kg(y.dia)} por dia · ${y.dietas.join(", ")}`)), el("b", {}, conta(y))))))),
        el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: !!outros, onchange: e => { poe({ outros: e.target.checked }); tela(); } }), "Incluir estes itens na folha impressa")] : null];
  }

  const CATF = [["Frutas", "Frutas"], ["Legumes", "Legumes"], ["Verduras", "Folhas e verduras"]];
  function telaFeira() {
    const p = PEDIDOS[pedido], todas = feira(dados, p.d), mix = mistura(), l = divide(todas, mix), { perda } = ler(), q = x => pede(x.g, perda[x.n], tem[x.n]), pedir = CATF.map(([c, t]) => ({ t, l: l.filter(x => x.c === c) })).filter(x => x.l.length);
    const texto = () => `Hortifrúti, pedido de ${p.t.toLowerCase()}\n` + pedir.map(c => `\n${c.t}\n` + c.l.filter(q).map(x => `${x.n}: ${nf(q(x), 1)} kg`).join("\n")).join("\n");
    const copia = async e => { try { await navigator.clipboard.writeText(texto()); e.target.textContent = "Copiado"; } catch { e.target.textContent = "Não consegui copiar"; } };
    const cp = (x, k, v, vai) => el("input", { cls: "sel", inputmode: "decimal", "aria-label": `${x.n}: ${k}`, value: v ? nf(v, 1) : "", placeholder: "0", onchange: e => { vai(Math.max(0, lerNum(e.target.value))); tela(); } });
    return [escolhe("Pedido", PEDIDOS.map(x => "Pedido de " + x.t.toLowerCase()), pedido, k => { pedido = k; tem = {}; tela(); }), el("div", { cls: "pAcao" }, el("p", {}, `O pedido de ${p.t.toLowerCase()} ${p.s}. `, el("b", {}, `Total: ${nf(soma(l, q))} kg.`)), el("button", { cls: "btn", onclick: copia }, "Copiar lista"), el("button", { cls: "btn", onclick: () => Ficha.imprime([folhaFeira(p, pedir, q)]) }, "Imprimir")),
      telaMistura(todas.find(x => x.n === VAR), mix), el("div", { cls: "pFeira" }, ["Item", "Vai usar", "Perda %", "Já tenho kg", "Pedir"].map(t => el("small", {}, t)), pedir.flatMap(c => [el("h4", {}, c.t), ...c.l.flatMap(x => [el("span", {}, x.n, x.mix ? el("small", {}, ` ${kg(x.mix)} de frutas variadas`) : null), el("span", { cls: "g1" }, kg(x.g)), cp(x, "perda, em %", perda[x.n], v => { const n = { ...ler().perda }; if (v) n[x.n] = Math.min(90, v); else delete n[x.n]; poe({ perda: n }); }), cp(x, "já tenho, em kg", tem[x.n], v => { tem[x.n] = v; }), el("b", {}, nf(q(x), 1) + " kg")])])),
      el("p", { cls: "muted" }, "Perda é casca, talo e miolo, e fica guardada neste computador. Legumes e folhas variados: você escolhe quais, na soma do peso.")];
  }
  function telaMistura(v, mix) {
    if (!v) return null; const t = soma(Object.values(mix)), muda = m => { poe({ mistura: m }); tela(); }, sem = n => Object.fromEntries(Object.entries(mix).filter(x => x[0] !== n));
    const outras = [...new Set(Object.keys(ALIM).filter(n => cat(n) === "Frutas" && deFeira(n)).map(naCompra))].filter(n => n !== VAR && !(n in mix)).sort(alfabeto), k = Object.keys(mix).length;
    return el("div", { cls: "pMix" }, el("h4", {}, `Frutas variadas: ${kg(v.g)}, divididas em`),
      el("div", {}, Object.entries(mix).map(([n, p]) => el("span", {}, el("label", {}, n, el("input", { cls: "sel", inputmode: "numeric", value: p, "aria-label": `${n}: parte das frutas variadas, em %`, onchange: e => muda({ ...mix, [n]: Math.min(100, Math.max(0, Math.round(lerNum(e.target.value) || 0))) }) }), "%"), el("button", { cls: "x", "aria-label": `Tirar ${n}`, title: `Tirar ${n}`, onclick: () => muda(k > 1 ? cem(sem(n)) : {}) }, "×"))),
        el("select", { cls: "sel", "aria-label": "Incluir outra fruta", onchange: e => { if (e.target.value) muda(cem({ ...mix, [e.target.value]: k ? (t || 100) / k : 100 })); } }, el("option", { value: "" }, "+ Outra fruta"), outras.map(n => el("option", { value: n }, n)))),
      k && t !== 100 ? el("p", { cls: "pAlerta" }, `As partes somam ${t}%. `, el("button", { cls: "btn", onclick: () => muda(cem(mix)) }, "Ajustar para 100%")) : null);
  }

  function telaAlimento() {
    const achados = el("div"), todos = grupo([...dados.l, ...dados.trat].flatMap(x => x.itens.map(i => ({ ...i, x }))), i => i.nome).map(([nome, v]) => ({ nome, dia: soma(v, i => i.g * i.dias.length) / 7, dietas: grupo(v, i => i.x.f.nome).map(([n, w]) => ({ n, g: soma(w, i => i.g * i.dias.length) / 7, b: w[0].x.f.bancada, s: [...new Set(w.map(i => i.x.s))].join(", ") })).sort((a, b) => b.g - a.g) })).sort((a, b) => b.dia - a.dia);
    const mostra = () => { const q = limpa(busca.trim()), l = todos.filter(x => limpa(x.nome).includes(q)); achados.replaceChildren(...(l.length ? l.slice(0, q ? 8 : 12) : []).map(x => el("details", { cls: "pAlim" }, el("summary", {}, el("b", {}, x.nome), el("span", {}, `${kg(x.dia)} por dia · ${plural(x.dietas.length, "dieta", "dietas")}`)), x.dietas.map(y => el("p", {}, el("span", {}, y.n, el("small", {}, ` ${[y.b && "Bancada " + y.b, y.s].filter(Boolean).join(" · ")}`)), el("b", {}, y.g < 1000 ? nf(y.g) + " g" : kg(y.g)))))), l.length ? "" : el("p", { cls: "muted" }, "Nenhuma dieta liberada usa esse alimento.")); };
    mostra(); return [el("input", { type: "search", "data-f": "pBusca", placeholder: "Nome do alimento que faltou ou mudou", "aria-label": "Procurar alimento", autocomplete: "off", value: busca, oninput: e => { busca = e.target.value; mostra(); } }), achados];
  }

  function telaConferir() {
    const ds = dados.usadas.filter(x => x.d).map(x => x.d), abrir = d => { if (sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?")) return; $("#dlg").close(); abre(salvas().find(x => x.id === d.id)); scrollTo(0, 0); };
    const casos = [["Setor em branco ou fora da lista", d => Recintos.semSetor(d) || Recintos.foraDaLista(d)], ["Sem hora de preparo", d => d.ficha.refeicoes.some(o => !o.prep)], ["Sem recinto", d => Recintos.falta(d)], ["Mudança salva e ainda não liberada", Liberacao.mudou]].map(([t, f]) => [t, ds.filter(f).sort((a, b) => alfabeto(a.nome, b.nome))]);
    return casos.map(([t, l]) => el("details", { cls: "pAlim" }, el("summary", {}, el("b", {}, t), el("span", {}, l.length ? plural(l.length, "dieta", "dietas") : "Tudo certo")), l.map(d => el("button", { cls: "op", onclick: () => abrir(d) }, d.nome, el("small", {}, [d.ficha.bancada && "Bancada " + d.ficha.bancada, d.setor].filter(Boolean).join(" · "))))));
  }

  /* ---------- papel ---------- */
  const quadrinho = () => el("span", { cls: "qd" }, el("i")), folha = (t, s, ...c) => el("section", { cls: "folha dia" }, el("div", { cls: "fcab" }, el("img", { src: document.querySelector("header img").src, alt: "Zoo São Paulo" }), el("div", {}, el("b", {}, t), el("strong", {}, s)), el("small", {}, "Impressa em " + new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))), ...c);
  const tabela = (cols, linhas) => el("table", { cls: "seq" }, el("colgroup", {}, cols.map(c => el("col", { style: `width:${c[1]}mm` }))), el("thead", {}, el("tr", {}, cols.map(c => el("th", {}, c[0])))), el("tbody", {}, linhas)), sub = (t, n) => el("tr", { cls: "sub" }, el("td", { colspan: n }, t));
  // Uma linha por dieta em cada recinto, com as vasilhas de cada turno, em três colunas para caber em poucas folhas.
  function folhaEntregas(l) {
    const nomes = TURNOS.map(t => t[0]).filter(t => l.some(x => x.turnos.some(y => y.t === t)));
    return folha("Entregas por setor", DIAS[dia], el("div", { cls: "pEnt", style: `--t:${nomes.length}` }, l.map(x => el("section", {}, el("h3", {}, `${x.s}: ${vas(x.n)}`), el("p", { cls: "cab" }, el("span"), nomes.map(t => el("b", {}, t))),
      grupo(x.turnos.flatMap(t => t.l.map(y => ({ ...y, t: t.t }))), y => y.id + "|" + y.r).sort((a, b) => alfabeto(a[1][0].f.nome, b[1][0].f.nome) || alfabeto(a[1][0].r, b[1][0].r)).map(([, v]) => el("p", {}, el("span", {}, v[0].f.nome, v[0].r ? el("small", {}, " " + v[0].r) : null), nomes.map(t => { const n = soma(v.filter(y => y.t === t), y => y.n); return el("b", {}, n ? [n, quadrinho()] : null); })))))));
  }
  const folhaVolumosos = (ss, rs, n, folga) => { const lin = x => el("tr", {}, el("td", { cls: "c" }, quadrinho()), el("td", {}, x.nome), el("td", {}, el("b", {}, conta(x))), el("td", {}, kg(x.g))), t = totais(ss);
    return folha("Volumosos para levar", `para ${n === 1 ? "1 dia" : n + " dias"}${folga ? `, com ${folga}% de folga` : ""}`, tabela([["Entregue", 24], ["Item", 130], ["Levar", 70], ["Peso", 57]], [sub("Total para separar", 4), ...t.map(lin), ...ss.flatMap(x => [sub(x.s, 4), ...x.l.map(lin)]), ...rs.flatMap(x => [sub(`${x.s}: outros itens do tratador`, 4), ...x.l.map(lin)])])); };
  const folhaFeira = (p, cs, q) => folha("Pedido de hortifrúti", `${p.t}: ${p.s}`, tabela([["Item", 130], ["Pedir", 60], ["Chegou", 40], ["Observação", 51]], cs.flatMap(c => [sub(c.t, 4), ...c.l.filter(q).map(x => el("tr", {}, el("td", {}, el("b", {}, x.n)), el("td", {}, nf(q(x), 1) + " kg"), el("td", { cls: "c" }, quadrinho()), el("td")))])));

  return { abre: mostra, junta, porBancada, porSetor, levar, feira, divide, cem, pede };
})();
