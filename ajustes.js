"use strict";
// Configurações do setor, em um lugar só: as pessoas e os perfis (acesso.js), a instituição (instituicao.js), os setores de entrega, as rações em uso (marcas.js), as presas e os pesos por unidade (medidas.js), os animais internados (internados.js), a cópia de segurança (copia.js) e o Banco de alimentos.
// Os setores ficam em "Configuracoes.json", na pasta de dados: { versao: 1, setores: ["Safari"], busca: [pontos que buscam na cozinha, fora da lista do motorista], siglas: { ponto: a abreviatura dele nas etiquetas }, blocos: { bancada: [nomes, na ordem] }, geladeira: { bancada: [ids das dietas com caixa própria] }, data }. Sem o arquivo, valem os de PADRAO, sem nenhum bloco; ele é criado na primeira mudança.
const Ajustes = (() => {
  const ARQUIVO = "Configuracoes.json", PADRAO_SETORES = ["Veterinária", "Extra aves", "Extra mamíferos", "Herpeto", "Safari", "Setor de aves", "Cozinha 23", "Alameda Lobos", "Chimpanzé", "Território 1", "Girafas", "Rinocerontes", "Colônia", "126", "Planície"];
  const ler = () => guarda.ler("config", {}), alfabeto = new Intl.Collator("pt", { numeric: true }), ordem = l => [...l].sort(alfabeto.compare);
  const emOrdem = leitura("config", {}, c => ordem(c.setores || PADRAO_SETORES)), setores = () => [...emOrdem()];
  const igual = (a, b) => limpa((a || "").trim()) === limpa((b || "").trim());
  // O nome como está na lista, mesmo que venha com outra maiúscula ou acento. Vazio: não está na lista.
  const oficial = s => s ? setores().find(x => igual(x, s)) || "" : "";
  const vet = s => igual(s, "Veterinária");
  // A abreviatura de cada ponto, que vai na etiqueta da vasilha (Lucas, 30/12/2026). Sai do nome (Cozinha 23: C23; Chimpanzé: CHI; Extra aves: EXAV) até alguém escrever outra em Configurações. Nunca há duas iguais.
  const abrevia = s => { const w = limpa(s).split(/[^a-z0-9]+/).filter(x => x && !/^(d[aeo]s?|e)$/.test(x)).slice(0, 2), num = w.some(x => /^\d/.test(x)); return (w.length < 2 ? (w[0] || "").slice(0, 3) : w.map(x => /^\d/.test(x) ? x : x.slice(0, num ? 1 : 2)).join("")).toUpperCase().slice(0, 5); };
  const asSiglas = leitura("config", {}, c => {
    const l = ordem(c.setores || PADRAO_SETORES), m = new Map(), usadas = new Set(), poe = (s, x) => { m.set(limpa(s), x); usadas.add(x); };
    for (const s in c.siglas || {}) if (l.some(x => igual(x, s)) && !usadas.has(c.siglas[s])) poe(s, c.siglas[s]);
    l.forEach(s => { if (m.has(limpa(s))) return; const a = abrevia(s), junto = limpa(s).replace(/[^a-z0-9]/g, "").toUpperCase(); let x = [a, junto.slice(0, 4), junto.slice(0, 5)].find(y => y && !usadas.has(y)); for (let n = 2; !x; n++) if (!usadas.has(a.slice(0, 3) + n)) x = a.slice(0, 3) + n; poe(s, x); });
    return m;
  });
  const sigla = s => s?.trim() ? asSiglas().get(limpa(s.trim())) || abrevia(s) : "";
  // As da lista l, para guardar: assim um ponto novo nunca muda a abreviatura de outro, que já está impressa.
  const siglas = (l = setores()) => Object.fromEntries(l.filter(s => asSiglas().has(limpa(s))).map(s => [s, sigla(s)]));
  // Os blocos de preparo de uma bancada, na ordem em que são feitos. O último, Rações, existe sempre e não fica na lista.
  const blocos = b => ler().blocos?.[b] || [];
  // O que vai na ficha da dieta que está no bloco n da bancada b.
  const naFicha = (b, n, l = blocos(b)) => n ? { bloco: n, ...(l.includes(n) && { blocoN: l.indexOf(n) }) } : {};

  // Marca na ficha f, da dieta id, o que se pica no fim do dia anterior e fica na geladeira (cx: 1 na caixa comum, 2 na caixa só da dieta), se a bancada trabalha assim: os legumes e, nas dietas do bloco Rações, também as frutas e folhas, que são recompensas.
  const geladeira = b => !!ler().geladeira?.[b], caixas = b => ler().geladeira?.[b] || [];
  function comCaixa(f, id = D.id) {
    const liga = geladeira(f.bancada) && !f.vet, cxa = caixas(f.bancada).includes(id) ? 2 : 1, vai = n => { const g = ALIM[n]?.["Grupo alimentar"] || Object.keys(Ficha.VARIADOS).find(c => Ficha.VARIADOS[c] === n); return g === "Legumes" || f.bloco === Blocos.RACOES && ["Frutas", "Folhas"].includes(g); }; let mudou = false;
    const refeicoes = f.refeicoes.map(o => { const itens = o.itens.map(i => { const { cx, ...x } = i, s = liga && !!i.nome && vai(i.nome); if ((s ? cxa : undefined) === cx && !(s && i.ant)) return i; mudou = true; if (!s) return x; delete x.ant; return { ...x, cx: cxa }; }), { vesp, ...y } = o; return vesp && !itens.every(i => i.ant) ? { ...y, itens } : { ...o, itens }; });
    return mudou ? { ...f, refeicoes } : f;
  }

  /* ---------- pasta de dados ---------- */
  const valida = l => Array.isArray(l) && l.length > 0 && l.every(x => typeof x === "string" && x.trim());
  const conteudo = () => JSON.stringify({ versao: 1, setores: setores(), busca: ler().busca, siglas: ler().siglas, blocos: ler().blocos, geladeira: ler().geladeira, data: ler().data }, null, 1);
  // Vale a lista alterada por último.
  function junta(la, tag) {
    if (!valida(la?.setores)) throw new Error("formato");
    const b = la.blocos; if (b != null && (typeof b !== "object" || Array.isArray(b) || !Object.values(b).every(l => Array.isArray(l) && l.every(x => typeof x === "string" && x.trim())))) throw new Error("formato");
    if (la.geladeira != null && !(typeof la.geladeira === "object" && Object.values(la.geladeira).every(l => Array.isArray(l) && l.every(x => typeof x === "string")))) throw new Error("formato");
    if (la.busca != null && !(Array.isArray(la.busca) && la.busca.every(x => typeof x === "string"))) throw new Error("formato");
    if (la.siglas != null && !(typeof la.siglas === "object" && !Array.isArray(la.siglas) && Object.values(la.siglas).every(x => typeof x === "string" && x.trim()))) throw new Error("formato");
    const c = ler(); if (c.pend && (c.data || "") > (la.data || "")) guarda.exige("config", { ...c, tag }); else guarda.exige("config", { setores: la.setores, busca: la.busca || undefined, siglas: la.siglas || undefined, blocos: b || undefined, geladeira: la.geladeira, data: la.data, tag });
    pedeDesenho();
  }
  function enviado(texto, tag) { guarda.exige("config", { ...ler(), tag, pend: conteudo() !== texto }); }
  const grava = (l, b, sg) => gravaTudo({ setores: ordem(l), siglas: { ...siglas(l), ...sg }, ...(b && { busca: b }) });
  const busca = () => ler().busca || Entregas.PADRAO_BUSCA.filter(oficial);
  function gravaTudo(o) {
    if (!guarda.por("config", { ...ler(), ...o, data: new Date().toISOString(), pend: true })) { toast("Não consegui guardar neste navegador."); return false; }
    Nuvem.sincronizar(); pedeDesenho(); return true;
  }

  /* ---------- trocar o setor nas dietas ---------- */
  // novo(setor de hoje, nome do recinto ou nada) devolve o setor certo. Muda a dieta e os recintos dela.
  function poe(d, novo) {
    const antes = d.setor || ""; d.setor = novo(antes);
    d.recintos?.forEach(x => { const s = novo(x.setor || antes, x.r); if (!s || igual(s, d.setor)) delete x.setor; else x.setor = s; });
    return d;
  }
  const escrito = d => JSON.stringify([d.setor || "", d.recintos?.map(x => x.setor || "")]);
  // A dieta guardada com o setor trocado, ou nada se não muda. Se ela já foi liberada, a ficha da bancada muda junto, sem liberar de novo, com registro no histórico:
  // o setor é só o lugar de entrega, e a dieta do animal continua a mesma.
  function trocaSetor(d, novo) {
    const n = poe(structuredClone(d.ficha ? Historico.comBase(d) : d), novo), f = d.ficha, em = new Date().toISOString(); let mexeu = escrito(n) !== escrito(d);
    if (f) {
      poe(n.ficha, novo); if (f.recintos) n.ficha.recintos = Recintos.daFicha(n.ficha.recintos, n.ficha.setor); // na ordem de sempre dos campos, para comparar igual
      if (n.ref) poe(n.ref, novo);
      if (escrito(n.ficha) !== escrito(f)) {
        mexeu = true; const g = n.ficha, mudou = [f.setor !== g.setor && `Ponto de distribuição: ${f.setor || "em branco"} para ${g.setor || "em branco"}`, ...(f.recintos ? Recintos.diferenca(f.recintos, g.recintos, f.setor, g.setor) : [])].filter(Boolean), s = f.recintos && { ...f.rec?.s };
        if (s) f.recintos.forEach(x => s[x.n] = { em, mudou });
        if (mudou.length) g.rec = { em, mudou, ...(s && { s }), setor: 1 }; // só maiúscula ou acento em um recinto: nada a avisar
        if (mudou.length) n.historico = [...(n.historico || []), { id: Date.now().toString(36), em, por: Nuvem.quem(), mudou, direto: "setor" }];
      }
    }
    return mexeu ? { ...n, data: em, pend: true } : null;
  }
  // Troca em todas as dietas guardadas. Devolve quantas mudaram, ou -1 se não deu para salvar.
  function trocaEmTodas(novo) {
    let n = 0; const l = salvas().map(d => { const x = trocaSetor(d, novo); if (x) n++; return x || d; });
    if (n && !guarda.por("lista", l)) return -1;
    poe(D, novo); const s = l.find(x => x.id === D.id); if (s?.ficha) D.ficha = structuredClone(s.ficha); // o que ainda não foi salvo na dieta aberta continua
    guarda.por("rascunho", D); return n;
  }

  /* ---------- mudar os blocos nas dietas ---------- */
  // A lista l passa a ser a da bancada b. novo(nome de hoje) devolve o nome certo, ou nada se o bloco acabou. As fichas liberadas mudam junto, sem liberar de novo: o bloco só diz a ordem do preparo.
  function trocaBloco(d, b, l, novo) {
    const poeB = (x, ficha) => { if (x.bancada !== b || !x.bloco) return x; const { bloco, blocoN, ...r } = x, n = novo(bloco); return { ...r, ...(ficha ? naFicha(b, n, l) : n && { bloco: n }) }; };
    const n = { ...poeB(d), ...(d.ficha && { ficha: comCaixa(poeB(d.ficha, true), d.id) }), ...(d.ref && { ref: poeB(d.ref) }) }, ve = x => JSON.stringify([x, x.ficha, x.ref].map(y => y && [y.bloco, y.blocoN]));
    return ve(n) !== ve(d) ? { ...n, data: new Date().toISOString(), pend: true } : null;
  }
  // Grava a lista e acerta as dietas. Devolve quantas mudaram de bloco, ou -1 se não deu para salvar.
  function gravaBlocos(b, l, novo = x => x) {
    const antes = salvas(); let n = 0; const dietas = antes.map(d => { const x = trocaBloco(d, b, l, novo); if (x && x.bloco !== d.bloco) n++; return x || d; });
    if (!guarda.por("lista", dietas)) return -1;
    if (!gravaTudo({ blocos: { ...ler().blocos, [b]: l } })) { guarda.por("lista", antes); return -1; }
    const x = trocaBloco(D, b, l, novo); if (x) { if (x.bloco) D.bloco = x.bloco; else delete D.bloco; if (D.ficha) D.ficha = structuredClone(x.ficha); guarda.por("rascunho", D); }
    Internados.refaz(); pedeDesenho(); return n;
  }

  // Liga ou desliga a geladeira da bancada b (l: as dietas com caixa própria; nada: desligada) e acerta as fichas liberadas dela, sem liberar de novo: as quantidades são as mesmas.
  function gravaGeladeira(b, l) {
    const { [b]: _, ...g } = ler().geladeira || {}, antes = ler().geladeira; if (!gravaTudo({ geladeira: l ? { ...g, [b]: l } : g })) return false;
    const coube = guarda.por("lista", salvas().map(d => { const f = d.ficha?.bancada === b ? comCaixa(d.ficha, d.id) : d.ficha; return f === d.ficha ? d : { ...d, ficha: f, data: new Date().toISOString(), pend: true }; }));
    if (!coube) { gravaTudo({ geladeira: antes }); toast("Não consegui guardar neste navegador."); return false; }
    if (D.ficha) { D.ficha = comCaixa(D.ficha); guarda.por("rascunho", D); } Internados.refaz(); Nuvem.sincronizar(); pedeDesenho(); return true;
  }

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo" }, ...f), nDietas = n => n === 1 ? "1 dieta" : n + " dietas";
  const usa = (d, s) => Recintos.setores(d).some(x => igual(x, s));
  // As partes parecidas ficam juntas, em abas no alto da janela: [título, como abre].
  const GRUPOS = [
    ["Pontos de distribuição e blocos", [["Pontos de distribuição", () => telaSetores()], ["Blocos de preparo", () => telaBlocos()]]],
    ["Alimentos e medidas", [["Rações em uso", () => Marcas.tela()], ["Tamanho das presas", () => Medidas.telaPresas()], ["Pesos por unidade", () => Medidas.telaPesos()], ["Medidores de ração", () => Medidas.telaRacao()], ["Alimentos novos", () => Alimentos.tela()]]]
  ];
  // O grupo da janela tit, com as abas, ou nada se ela não é de um grupo.
  function grupo(tit) {
    const g = GRUPOS.find(([, l]) => l.some(([t]) => t === tit)); if (!g) return null;
    return { nome: g[0], abas: el("nav", { cls: "abas", "aria-label": g[0] }, g[1].map(([t, vai]) => el("button", { "aria-current": t === tit ? "page" : null, onclick: () => { mudando = mudandoB = null; vai(); $("#dlg").scrollTop = 0; $("#dlg .abas [aria-current]")?.focus(); } }, t))) };
  }
  const opcao = (ic, t, s, vai) => el("button", { cls: "op cfg", onclick: () => { deAjustes = true; vai(); } }, icone(ic, "28"), el("span", {}, el("b", {}, t), el("small", {}, s)), icone("seta", "20"));
  function tela() {
    deAjustes = false; mudando = mudandoB = null; const abre = k => GRUPOS[k][1][0][1]();
    janela("Configurações", null, corpo(opcao("plantel", "Plantel: animais e recintos", Populacao.resumo(), () => Populacao.tela()), opcao("pontos", GRUPOS[0][0], `Onde a cozinha deixa cada dieta (${setores().length} pontos) e as dietas feitas em sequência${resumoBlocos()}`, () => abre(0)),
      opcao("balanca", GRUPOS[1][0], "Rações em uso, tamanho das presas, pesos por unidade, medidores de ração e alimentos novos", () => abre(1)),
      opcao("internados", "Animais internados", Internados.resumo(), () => Internados.tela()),
      opcao("instituicao", "Instituição, pessoas e arquivos", `${Instituicao.resumo()} ${Acesso.resumo()}`, () => Acesso.tela())));
  }
  // No fim da tela da instituição e das pessoas (acesso.js): o que quase nunca é usado.
  function arquivos() {
    const inp = el("input", { type: "file", accept: ".xlsm,.xlsx", cls: "hidden", "aria-label": "Arquivo do Banco", onchange: e => { $("#dlg").close(); carregaBanco(e.target.files[0]); } });
    return [el("h3", {}, "Arquivos do sistema"), opcao("copia", "Cópia de segurança das dietas", Copia.resumo(), () => Copia.tela()), opcao("banco", "Trocar o Banco de alimentos", `Em uso: ${DB?.arquivo || "Banco"}`, () => inp.click()), inp];
  }
  const pessoas = () => { deAjustes = true; Acesso.tela(); }; // direto, com a volta para Configurações no alto
  let mudando = null; // o setor com o nome aberto para alterar
  function telaSetores(recado) {
    const l = setores(), emUso = salvas().filter(d => !d.fora), conta = s => emUso.filter(d => usa(d, s)).length, nome = v => v.trim().replace(/\s+/g, " ");
    const aviso = el("div", { cls: "recado", role: "status" }, recado), novoIn = el("input", { cls: "sel", "aria-label": "Nome do novo ponto de distribuição", placeholder: "Novo ponto de distribuição", autocomplete: "off", maxlength: 40 });
    const diz = t => aviso.replaceChildren(t), vale = (v, menos) => !v ? "Escreva o nome do ponto de distribuição." : l.some(x => x !== menos && igual(x, v)) ? `${v} já está na lista.` : "";
    const desfaz = (t, l0) => [t + " ", el("button", { cls: "lnk", onclick: () => { if (grava(l0)) telaSetores(); } }, "Desfazer")];
    const acrescenta = e => { e.preventDefault(); const v = nome(novoIn.value), p = vale(v); if (p) return diz(p); if (grava([...l, v])) telaSetores(desfaz(`${v}: na lista.`, l)); };
    // sg: a abreviatura. Vazia, volta a sair do nome.
    function renomeia(s, v, sg) {
      v = nome(v); sg = sg.trim().toUpperCase().replace(/\s+/g, "") || abrevia(v); if (v === s && sg === sigla(s)) { mudando = null; return telaSetores(); }
      const outro = l.find(x => x !== s && sigla(x) === sg), p = vale(v, s) || (outro ? `${sg} já é a abreviatura de ${outro}.` : ""); if (p) return diz(p);
      if (v === s) { mudando = null; if (grava(l, null, { [s]: sg })) telaSetores(`${s}: ${sg} nas próximas etiquetas. Imprima a legenda de novo.`); return; }
      const n = trocaEmTodas(x => igual(x, s) ? v : x); if (n < 0) return diz("Não consegui salvar neste navegador. Nada mudou.");
      mudando = null; if (grava(l.map(x => x === s ? v : x), busca().map(x => igual(x, s) ? v : x), { [v]: sg })) telaSetores(`${s} agora é ${v}${n ? `, também em ${nDietas(n)}` : ""}.`);
    }
    function tira(s, n, lin) {
      const vai = () => { if (grava(l.filter(x => x !== s))) telaSetores(desfaz(`${s}: fora da lista.`, l)); }; if (!n) return vai();
      const p = pergunta([el("b", {}, `Tirar ${s} da lista?`), ` ${nDietas(n)} ${n > 1 ? "usam" : "usa"} este ponto de distribuição. O nome continua escrito, e o app avisa para você escolher outro.`], "Tirar", vai, () => p.replaceWith(lin)); lin.replaceWith(p); focaPergunta(p);
    }
    function linha(s) {
      const n = conta(s);
      if (mudando === s) {
        const i = el("input", { cls: "sel", "aria-label": "Novo nome de " + s, value: s, autocomplete: "off", maxlength: 40 }), g = el("input", { cls: "sel sgl", "aria-label": "Abreviatura na etiqueta", title: "Abreviatura na etiqueta, até 5 letras", value: sigla(s), autocomplete: "off", maxlength: 5 }); setTimeout(() => i.select(), 0);
        return el("form", { cls: "marca setor", onsubmit: e => { e.preventDefault(); renomeia(s, i.value, g.value); } }, g, i, el("button", { cls: "btn pri" }, "Salvar"), el("button", { cls: "btn", type: "button", onclick: () => { mudando = null; telaSetores(); } }, "Cancelar"));
      }
      const lin = el("div", { cls: "marca setor" }, el("span", { cls: "sigla" }, sigla(s)), el("div", {}, el("b", {}, s), el("small", {}, n ? nDietas(n) + " em uso" : "Nenhuma dieta")),
        el("label", { cls: "chk busca" }, el("input", { type: "checkbox", checked: Entregas.buscam(s, busca()), "aria-label": s + ": busca na cozinha", onchange: e => { const v = e.target.checked, b = busca().filter(x => !igual(x, s)); if (gravaTudo({ busca: v ? [...b, s] : b })) telaSetores(v ? `${s}: busca na cozinha. Não aparece para o motorista.` : `${s}: o motorista entrega.`); } }), "Busca na cozinha"), el("button", { cls: "btn uso1", "aria-label": "Mudar o nome ou a abreviatura de " + s, onclick: () => { mudando = s; telaSetores(); } }, "Mudar"), l.length > 1 && el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + s, onclick: () => tira(s, n, lin) }, "✕"));
      return lin;
    }
    const fora = emUso.filter(Recintos.foraDaLista).length;
    janela("Pontos de distribuição", null, corpo(el("p", { cls: "muted" }, "É onde a cozinha deixa a dieta para os tratadores. Nas dietas, só dá para escolher um destes. O ponto que busca na cozinha fica fora da lista do motorista. A abreviatura é a que sai na etiqueta."), el("p", {}, el("button", { cls: "btn", "data-f": "legenda", onclick: () => Etiquetas.legenda() }, "Imprimir a legenda")), fora ? el("div", { cls: "aviso" }, `${nDietas(fora)} com ponto de distribuição fora desta lista. `, el("button", { onclick: () => { naLista.filtro = "setor"; naLista.altura = 0; verLista(); } }, "Ver quais")) : null, aviso,
      el("form", { cls: "marca setor", onsubmit: acrescenta }, novoIn, el("button", { cls: "btn pri" }, "Acrescentar")), l.map(linha)));
  }
  const resumoBlocos = () => { const n = BANCADAS.reduce((s, b) => s + blocos(b).length, 0); return n ? n === 1 ? " (1 bloco)" : ` (${n} blocos)` : ""; };
  let bancadaB = null, mudandoB = null; // a bancada à vista e o bloco com o nome aberto para alterar
  function telaBlocos(recado) {
    const b = bancadaB ||= BANCADAS[0], emUso = salvas().filter(d => !d.fora && (d.bancada || Especies.bancada(d)) === b), dele = s => emUso.filter(d => d.bloco === s), nome = v => v.trim().replace(/\s+/g, " ");
    // A hora do bloco, só para informar, é a da dieta que começa mais cedo, sem o que é da véspera.
    const hora = s => dele(s).filter(d => d.ficha && !d.vet).map(d => Ficha.horaDoDia(d.ficha)).filter(Boolean).sort()[0] || "", todos = blocos(b), h = new Map(todos.map(s => [s, hora(s)])), l = todos;
    const aviso = el("div", { cls: "recado", role: "status" }, recado), novoIn = el("input", { cls: "sel", "aria-label": "Nome do novo bloco", placeholder: "Novo bloco em " + b, autocomplete: "off", maxlength: 40 });
    const diz = t => aviso.replaceChildren(t), erro = "Não consegui salvar neste navegador. Nada mudou.", vale = (v, menos) => !v ? "Escreva o nome do bloco." : [Blocos.RACOES, Blocos.GELADEIRA].some(x => igual(x, v)) ? `${v} já existe em todas as bancadas.` : todos.some(x => x !== menos && igual(x, v)) ? `${v} já está na lista.` : "";
    const acrescenta = e => { e.preventDefault(); const v = nome(novoIn.value), p = vale(v); if (p) return diz(p); telaBlocos(gravaBlocos(b, [...l, v]) < 0 ? erro : `${v}: na lista. Escolha as dietas dele na etapa 1 de cada uma.`); };
    // As dietas que têm uma caixa só delas na geladeira. As outras ficam juntas.
    const asCaixas = () => {
      const l = caixas(b), dietas = salvas().filter(d => !d.fora && d.bancada === b).sort((x, y) => x.nome.localeCompare(y.nome, "pt")), poe = (v, t) => telaBlocos(gravaGeladeira(b, v) ? t : erro);
      return el("div", { cls: "caixas" }, el("small", {}, "Caixa só para:"), dietas.filter(d => l.includes(d.id)).map(d => el("span", { cls: "cxa" }, d.nome, el("button", { cls: "x", title: "Tirar", "aria-label": `Tirar a caixa de ${d.nome}`, onclick: () => poe(l.filter(x => x !== d.id), `${d.nome}: na caixa das demais dietas.`) }, "✕"))),
        el("select", { cls: "sel", "aria-label": "Dieta com uma caixa só dela", onchange: e => { const d = dietas.find(x => x.id === e.target.value); if (d) poe([...l, d.id], `${d.nome}: com uma caixa só dela.`); } }, el("option", { value: "" }, "+ Outra dieta"), dietas.filter(d => !l.includes(d.id) && d.ficha?.refeicoes.some(o => o.itens.some(i => i.cx))).map(d => el("option", { value: d.id }, d.nome))));
    };
    function renomeia(s, v) {
      v = nome(v); if (v === s) { mudandoB = null; return telaBlocos(); }
      const p = vale(v, s); if (p) return diz(p);
      const n = gravaBlocos(b, l.map(x => x === s ? v : x), x => x === s ? v : x); mudandoB = null; telaBlocos(n < 0 ? erro : `${s} agora é ${v}${n ? `, também em ${nDietas(n)}` : ""}.`);
    }
    function tira(s, lin) {
      const n = salvas().filter(d => d.bancada === b && d.bloco === s).length, vai = () => { telaBlocos(gravaBlocos(b, l.filter(x => x !== s), x => x === s ? "" : x) < 0 ? erro : `${s}: fora da lista.`); }; if (!n) return vai();
      const p = pergunta([el("b", {}, `Tirar o bloco ${s}?`), ` ${nDietas(n)} ${n > 1 ? "ficam" : "fica"} sem bloco e ${n > 1 ? "voltam" : "volta"} para a ordem da hora de preparo. As quantidades não mudam.`], "Tirar", vai, () => p.replaceWith(lin)); lin.replaceWith(p); focaPergunta(p);
    }
    const sobe = k => { const x = [...l]; [x[k - 1], x[k]] = [x[k], x[k - 1]]; telaBlocos(gravaBlocos(b, x) < 0 ? erro : `${l[k]}: agora antes de ${l[k - 1]}.`); };
    function linha(s, k) {
      if (mudandoB === s) {
        const i = el("input", { cls: "sel", "aria-label": "Novo nome de " + s, value: s, autocomplete: "off", maxlength: 40 }); setTimeout(() => i.select(), 0);
        return el("form", { cls: "marca setor", onsubmit: e => { e.preventDefault(); renomeia(s, i.value); } }, i, el("button", { cls: "btn pri" }, "Salvar"), el("button", { cls: "btn", type: "button", onclick: () => { mudandoB = null; telaBlocos(); } }, "Cancelar"));
      }
      const n = dele(s).length, x = h.get(s), lin = el("div", { cls: "marca setor bloco" }, el("div", {}, el("b", {}, s), el("small", {}, [n ? nDietas(n) : "Nenhuma dieta", x === "99" ? "sem hora de preparo" : x ? "começa às " + x : n ? "só para adiantar" : ""].filter(Boolean).join(" · "))),
        k ? el("button", { cls: "btn uso1", "aria-label": `Fazer ${s} antes de ${l[k - 1]}`, onclick: () => sobe(k) }, "↑ Fazer antes") : null, el("button", { cls: "btn uso1", "aria-label": "Mudar o nome de " + s, onclick: () => { mudandoB = s; telaBlocos(); } }, "Mudar o nome"), el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + s, onclick: () => tira(s, lin) }, "✕"));
      return lin;
    }
    const sem = salvas().filter(d => !d.fora && !d.bloco && !d.vet && blocos(d.bancada || Especies.bancada(d)).length).length; // de todas as bancadas, como na lista que o botão abre
    janela("Blocos de preparo", null, corpo(el("p", { cls: "muted" }, "Dietas parecidas, feitas em sequência. A bancada segue esta ordem, de cima para baixo."),
      el("div", { cls: "chips", role: "group", "aria-label": "Bancada" }, BANCADAS.map(x => el("button", { "aria-pressed": String(x === b), onclick: () => { bancadaB = x; mudandoB = null; telaBlocos(); } }, x))),
      sem ? el("div", { cls: "aviso" }, `${nDietas(sem)} sem bloco, em todas as bancadas. `, el("button", { onclick: () => { naLista.filtro = "semBloco"; naLista.altura = 0; verLista(); } }, "Ver quais")) : null, aviso,
      el("form", { cls: "marca setor", onsubmit: acrescenta }, novoIn, el("button", { cls: "btn pri" }, "Acrescentar")), l.map(linha), l.length ? [el("label", { cls: "marca setor bloco" }, el("div", {}, el("b", {}, "Legumes na geladeira"), el("small", {}, "Picados no fim do dia e porcionados só no dia")), el("input", { type: "checkbox", style: "width:24px;height:24px;accent-color:var(--verde)", checked: geladeira(b), onchange: e => telaBlocos(gravaGeladeira(b, e.target.checked ? [] : null) ? `Legumes na geladeira: ${e.target.checked ? "ligado" : "desligado"} em ${b}.` : erro) })), geladeira(b) ? asCaixas() : null,
        el("div", { cls: "marca setor bloco" }, el("div", {}, el("b", {}, Blocos.RACOES), el("small", {}, "Sempre o último. Reúne as rações da bancada" + (dele(Blocos.RACOES).length ? ` e ${nDietas(dele(Blocos.RACOES).length)} que só ${dele(Blocos.RACOES).length > 1 ? "têm" : "tem"} ração` : ""))))] : null));
  }
  return { ARQUIVO, busca, sigla, siglas, blocos, naFicha, comCaixa, geladeira, gravaGeladeira, gravaBlocos, setores, oficial, vet, trocaSetor, trocaEmTodas, tela, grupo, arquivos, pessoas, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
