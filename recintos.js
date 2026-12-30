"use strict";
// Uma dieta para vários recintos da mesma espécie. A formulação e o manejo mostram os valores de 1 animal; a porção de cada recinto é calculada na ficha.
// Na dieta: recintos [{ r: nome, n: animais, setor (só quando é outro, e não o da dieta), obs, z: como está no relatório do plantel }]. Sem este campo, a dieta é de um recinto só, com recinto e animais.
//   Com ele, animais é 1 e recinto fica vazio. Na refeição, porAnimal: uma vasilha para cada animal (sem ele, vasilhas é por recinto).
//   plantel { sp: espécie no relatório, min: idade mínima em meses, em: quando foi aplicado, fora: [recintos do relatório deixados de fora] }.
// Na bandeja sai o recinto ou o nome do animal. Na linha: nome (sim: sai o nome), a (o nome que sai) e an [{ i: número, a: nome, kg, em }], os animais dela no relatório. em: a data da pesagem; sem ela, o peso vale, com o aviso de que pode não ser o atual (Lucas, 28/12/2026).
// Dieta individual (individual: true): cada linha é um animal, com kg e em (a data da pesagem), e tem a própria ficha, com a porção pelo peso dele. Sem isso, a porção é igual para todos.
//   Como o peso muda a quantidade, ele só chega à bancada quando a dieta é liberada. Animal que entra ou sai vai direto.
// Mudança só na lista (recinto, setor ou número de animais) vai direto para a ficha que já está na bancada, sem liberar de novo, porque a dieta de cada animal não muda.
const Recintos = (() => {
  const nAnimais = n => n === 1 ? "1 animal" : `${nf(n)} animais`, total = l => l.reduce((s, x) => s + x.n, 0), nRec = n => n === 1 ? "1 recinto" : n + " recintos";
  // As funções abaixo servem para a linha da dieta e para a da ficha, em que r já é o que sai na bandeja e onde é o recinto.
  const nomeado = x => x.onde != null || !!(x.nome && x.a), rotulo = x => x.nome && x.a || x.r, lugar = x => x.onde ?? x.r;
  const resumo = l => `${nAnimais(total(l))} em ${nRec(l.some(nomeado) ? new Set(l.map(x => Plantel.chave(lugar(x)))).size : l.length)}`;
  const validos = l => l.filter(rotulo), quilos = v => nf(v, 3) + " kg";
  // Onde o animal está, para as listas e a busca.
  const onde = d => d.individual ? nAnimais(d.recintos.length) + ", individual" : d.recintos ? nRec(d.recintos.length) : d.recinto ? "Recinto " + d.recinto : "";
  // O resumo da lista de dietas: recinto, número de animais e setor. Até três recintos aparecem pelo nome; acima disso, só quantos são. O que falta não entra: a lista já avisa.
  function linha(d) {
    const l = d.recintos ? [...new Map(d.recintos.filter(x => x.r).map(x => [Plantel.chave(x.r), x.r])).values()] : d.recinto ? [d.recinto] : [], s = setores(d);
    return [l.length > 3 ? nRec(l.length) : l.length ? (l.length > 1 ? "Recintos " : "Recinto ") + juntaNomes(l) : "",
      nAnimais(d.recintos ? total(d.recintos) : +d.animais || 1) + (d.individual ? ", individual" : ""), s.length ? (s.length > 1 ? "Pontos " : "Ponto ") + juntaNomes(s) : ""].filter(Boolean);
  }
  const nomes = d => d.recintos ? d.recintos.map(x => x.r + (x.nome && x.a ? " " + x.a : "")).join(" ") : d.recinto || "";
  // Setor é onde a cozinha deixa a dieta para os tratadores buscarem. Cada recinto segue o da dieta, a menos que tenha o próprio.
  const mesmo = (a, b) => limpa((a || "").trim()) === limpa((b || "").trim());
  const setores = d => d.recintos ? Ficha.setores(d) : d.setor ? [d.setor] : [];
  const semSetor = d => d.recintos?.length ? d.recintos.some(x => !(x.setor || d.setor)) : !d.setor;
  // Setores escritos na dieta que não estão na lista das Configurações.
  const deFora = d => setores(d).filter(s => !Ajustes.oficial(s)), foraDaLista = d => deFora(d).length > 0;
  const falta = d => d.recintos ? !validos(d.recintos).length || d.recintos.some(x => !rotulo(x)) : !d.recinto;
  const semNome = d => !!d.recintos?.some(x => x.nome && !x.a);

  /* ---------- a data da pesagem ---------- */
  const diaPeso = em => em.split("-").reverse().join("/"), pesado = x => x.kg ? x.em ? "pesado em " + diaPeso(x.em) : "sem data da pesagem" : "";
  const semData = l => { const t = l.filter(x => x.kg && !x.em); return t.length ? el("div", { cls: "selo" }, `Sem data da pesagem: ${t.length > 6 ? nAnimais(t.length) : juntaNomes(t.map(x => rotulo(x) || x.i || "1 animal"))}. O peso pode não ser o atual.`) : null; };
  // Na porção igual para todos: os pesos que vieram do relatório, para conferir o peso de referência.
  const pesados = l => l.flatMap(x => (x.an || []).filter(y => y.kg).map(y => ({ ...y, r: x.r }))), media = t => +(t.reduce((s, x) => s + x.kg, 0) / t.length).toPrecision(3);
  function pesos(l) {
    const t = pesados(l); if (!t.length) return null;
    const ds = t.map(x => x.em).filter(Boolean).sort(), quando = ds.length ? ds[0] === ds.at(-1) ? `, em ${diaPeso(ds[0])}` : `, de ${diaPeso(ds[0])} a ${diaPeso(ds.at(-1))}` : "";
    return el("div", {}, el("details", { cls: "pesosRel" }, el("summary", {}, `Pesos do relatório: média de ${quilos(media(t))}, ${nAnimais(t.length)}${quando}`), t.map(x => el("p", {}, el("b", {}, x.a || x.i || x.r), ` ${quilos(x.kg)}, ${pesado(x)}`))), semData(t.map(x => ({ ...x, nome: true, a: x.a || x.i }))));
  }

  // Ao lado do peso de referência, que é o que conta: a média só entra na dieta quando o formulador toca aqui.
  function usarMedia() {
    const t = D.individual ? [] : pesados(D.recintos || []), m = t.length ? media(t) : 0; if (!m || m === +D.peso) return null;
    const ks = t.map(x => x.kg), a = Math.min(...ks), z = Math.max(...ks), n = total(D.recintos), sao = t.length < n ? `${t.length} de ${nAnimais(n)}` : nAnimais(n);
    return [el("button", { cls: "btn", "data-f": "usaMedia", onclick: () => { const antes = D.peso, id = D.id; mudou(() => D.peso = m); toast(`Peso de referência: ${quilos(m)}. Salve para guardar.`, () => { if (D.id === id) mudou(() => D.peso = antes); }); } }, `Usar a média: ${quilos(m)}`), el("small", { cls: "muted" }, `${a === z ? "Peso" : "Pesos"} de ${a === z ? "" : nf(a, 3) + " a "}${quilos(z)}, ${sao}`)];
  }

  /* ---------- o que mudou na lista ---------- */
  // sa e sb: o setor de cada dieta. Quando só ele muda, o registro é o da dieta, e não um por recinto.
  // Que linha de a é cada linha de b. Pelo nome, acompanha o animal mesmo que ele mude de recinto; dois animais diferentes no mesmo recinto nunca são o mesmo.
  function par(a, b) {
    const livres = new Set(a), m = new Map(), um = x => x.i || (x.an?.length === 1 && x.an[0].i) || "", nome = x => Plantel.chave(rotulo(x)), dois = (x, y) => nomeado(x) && nomeado(y), outro = (x, y) => dois(x, y) && um(x) && um(y) && um(x) !== um(y);
    [(x, y) => dois(x, y) && um(x) && um(x) === um(y), (x, y) => dois(x, y) && !outro(x, y) && nome(x) === nome(y), (x, y) => !outro(x, y) && x.z && x.z === y.z, (x, y) => !outro(x, y) && lugar(x) && Plantel.chave(lugar(x)) === Plantel.chave(lugar(y))]
      .forEach(casa => b.forEach(x => { if (m.has(x)) return; const y = [...livres].find(y => casa(x, y)); if (y) { m.set(x, y); livres.delete(y); } }));
    return { de: x => m.get(x), sairam: [...livres] };
  }
  function diferenca(a, b, sa = "", sb = sa) {
    const p = par(a, b), l = [], kg = x => x.kg ? quilos(x.kg) : "sem peso";
    b.forEach(x => {
      const y = p.de(x), r = rotulo(x), n = nomeado(x); if (!y) return l.push(`${r}: entrou, ${nAnimais(x.n)}${x.setor ? ", ponto de distribuição " + x.setor : ""}`);
      if (n !== nomeado(y)) l.push(n ? `${r}: na bandeja sai o nome, e não mais ${rotulo(y)}` : `${r}: na bandeja sai o recinto, e não mais ${rotulo(y)}`);
      else { if (rotulo(y) !== r) l.push(`${rotulo(y)}: agora é ${r}`); if (n && lugar(x) !== lugar(y)) l.push(`${r}: de ${lugar(y) || "sem recinto"} para ${lugar(x) || "sem recinto"}`); }
      if (y.n !== x.n) l.push(`${r}: de ${y.n} para ${nAnimais(x.n)}`); if ((x.kg || 0) !== (y.kg || 0)) l.push(`${r}: peso de ${kg(y)} para ${kg(x)}`);
      const de = y.setor || sa, para = x.setor || sb; if ((x.setor || y.setor) && !mesmo(de, para)) l.push(`${r}: ponto de distribuição de ${de || "nenhum"} para ${para || "nenhum"}`);
    });
    p.sairam.forEach(x => l.push(`${rotulo(x)}: saiu`)); return l;
  }
  const naFicha = ({ r, n, onde, i, kg, setor, z, obs }) => ({ r, n, ...(onde != null && { onde }), ...(i && { i }), ...(kg > 0 && { kg }), ...(setor && { setor }), ...(z && { z }), ...(obs && { obs }) });
  // Na bancada, o que sai na bandeja identifica a linha: dois nomes iguais levam também o recinto.
  function daFicha(l, geral, individual) {
    const usados = new Set(), unico = x => { let r = rotulo(x); if (!nomeado(x) && !individual) return r; if (usados.has(limpa(r)) && nomeado(x) && x.r) r += ` (${x.r})`; for (let k = 2, b = r; usados.has(limpa(r)); k++) r = `${b} ${k}`; usados.add(limpa(r)); return r; };
    return validos(l).map(x => naFicha({ ...x, r: unico(x), onde: nomeado(x) ? x.r : null, i: nomeado(x) && x.an?.length === 1 ? x.an[0].i : "", kg: individual ? x.kg : 0, setor: mesmo(x.setor, geral) ? "" : x.setor }));
  }
  // De onde descontar um internado: o recinto ou, se há mais de uma linha nele, o que sai na bandeja.
  const deOnde = (f, x) => lugar(x) && f.recintos.filter(y => lugar(y) === lugar(x)).length === 1 ? lugar(x) : x.r;
  // O registro da mudança na lista de uma ficha que já está na bancada, ou nada se ela não mudou.
  function registro(f, l, em) {
    const mudou = diferenca(f.recintos, l, f.setor); if (!mudou.length) return null;
    // O que mudou para cada número de animais (ou para cada animal, na individual), porque cada um tem a sua ficha na bancada.
    const s = { ...f.rec?.s }; if (f.individual) { const p = par(f.recintos, l); l.forEach(x => { const y = p.de(x), m = diferenca(y ? [y] : [], [x], f.setor); if (m.length) s[Ficha.chave(x)] = { em, mudou: m }; }); return { em, mudou, s }; }
    const com = (x, n) => x.filter(y => y.n === n);
    new Set(l.map(x => x.n)).forEach(n => { const m = diferenca(com(f.recintos, n), com(l, n), f.setor); if (m.length) s[n] = { em, mudou: m }; });
    return { em, mudou, s };
  }
  // d: a dieta como vai ser guardada; antes: como estava. Devolve os campos que mudam quando só a lista mudou depois de liberada, ou nada.
  // A observação do recinto é instrução para a cozinha, o setor da dieta vale para todos e o peso muda a quantidade: os três só chegam lá quando ela é liberada.
  function direto(d, antes) {
    const f = d.ficha; if (!Acesso.aprova() || !f?.recintos || !d.recintos || falta(d) || !f.individual !== !d.individual) return null;
    const novas = daFicha(d.recintos, "", d.individual), p = par(f.recintos, novas), l = novas.map(x => {
      const y = p.de(x), s = x.setor || (y && !y.setor ? "" : d.setor); return naFicha({ ...x, setor: mesmo(s, f.setor) ? "" : s, kg: y ? y.kg : x.kg, obs: y?.obs });
    });
    const em = new Date().toISOString(), rec = registro(f, l, em); if (!rec) return null;
    // Se um animal com nome só trocou de recinto, a ficha da cozinha não muda, e ninguém precisa refazer nem imprimir de novo.
    const ve = l => JSON.stringify(l.map(x => [x.r, x.n, x.setor || ""]).sort()), calada = ve(l) === ve(f.recintos);
    const h = Historico.leva(antes), { mudou } = rec;
    return { mudou, ficha: { ...f, recintos: l, animais: total(l), ...(!calada && { rec }) },
      historico: { ...h, historico: [...(h.historico || []), { id: Date.now().toString(36), em, por: Nuvem.quem(), mudou, direto: true }], ...(h.ref && { ref: { ...h.ref, recintos: structuredClone(l) } }) } };
  }

  /* ---------- etapa 1 ---------- */
  const DA_LISTA = ["recintos", "recinto", "animais", "refeicoes", "plantel", "setor", "individual", "peso"], foto = () => JSON.stringify(DA_LISTA.map(k => D[k]));
  const volta = (antes, id) => () => { if (D.id !== id) return; notas.clear(); mudou(() => JSON.parse(antes).forEach((v, k) => { if (v == null) delete D[DA_LISTA[k]]; else D[DA_LISTA[k]] = v; })); };
  function liga(sim) {
    const antes = foto(), id = D.id;
    mudou(() => {
      if (sim) {
        const n = +D.animais || 1; D.recintos = [{ r: D.recinto || "", n }]; D.recinto = ""; D.animais = 1; Manejo.diretosPorAnimal(D, n);
        D.refeicoes.forEach(o => { if (n > 1 && +o.vasilhas === n) { o.porAnimal = true; o.vasilhas = 1; } });
      } else {
        const x = D.recintos[0]; D.recinto = x?.r || x?.a || ""; if (x?.setor) D.setor = x.setor; if (D.individual && x?.kg) D.peso = x.kg; D.animais = x?.n || 1; delete D.recintos; delete D.plantel; delete D.individual;
        D.refeicoes.forEach(o => { if (o.porAnimal) { o.vasilhas = D.animais; delete o.porAnimal; } });
      }
    });
    if (!sim) toast("A dieta voltou a ser de um recinto só: " + (D.recinto || "sem nome") + ".", volta(antes, id));
  }
  const juntaNomes = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "", nomesDe = an => juntaNomes((an || []).map(x => x.a).filter(Boolean));
  // Individual: uma linha para cada animal. De volta: uma para cada recinto, e na bandeja sai o recinto.
  function modo(individual) {
    if (!!D.individual === individual) return; const antes = foto(), id = D.id; notas.clear();
    mudou(() => {
      if (individual) {
        D.individual = true;
        D.recintos = D.recintos.flatMap(({ nome, a, an, kg, n, ...x }) => Array.from({ length: n }, (_, k) => { const q = an?.[k], t = n === 1 && a || q?.a, p = q?.kg || kg; return { ...x, n: 1, nome: true, ...(t && { a: t }), ...(p && { kg: p }), ...(q?.kg && q.em && { em: q.em }), ...(q && { an: [q] }) }; }));
      } else {
        const l = []; delete D.individual;
        D.recintos.forEach(({ nome, a, kg, em, an, ...x }) => {
          const { em: _, ...dele } = an?.[0] || {}, q = [{ ...dele, ...(a && { a }), ...(kg && { kg }), ...(kg && em && { em }) }], y = x.r && l.find(y => x.z ? y.z === x.z : Plantel.chave(y.r) === Plantel.chave(x.r)); if (!y) return l.push({ ...x, an: q });
          y.n++; y.an.push(...q); if (x.obs && x.obs !== y.obs) y.obs = [y.obs, x.obs].filter(Boolean).join(". ");
        });
        D.recintos = l;
      }
    });
    toast(individual ? "Individual: uma ficha para cada animal." : "A porção voltou a ser a mesma para todos.", volta(antes, id));
  }
  const marca = () => el("label", { cls: "chk varios larga" + (D.recintos ? " sim" : "") }, el("input", { type: "checkbox", "data-f": "varios", checked: !!D.recintos, onchange: e => liga(e.target.checked) }), "Esta dieta vai para mais de um recinto ou animal");
  // As opções de setor: as da lista e, se for o caso, o que está escrito e não está nela.
  const opcoes = (s, vazio) => { const o = Ajustes.oficial(s), l = Ajustes.setores(); return [...(s ? [] : [["", vazio, true]]), ...(s && !o ? [[s, s + " (fora da lista)", true]] : []), ...l.map(x => [x, x, x === o])]; };
  // O setor de um recinto que já está na lista de outra dieta (só se todas concordam).
  function lembra(r) {
    const c = Plantel.chave(r || ""), l = c ? salvas().filter(d => d.recintos && d.id !== D.id && !d.fora).flatMap(d => d.recintos.filter(x => Plantel.chave(x.r) === c).map(x => x.setor || d.setor)).filter(Boolean) : [];
    return l.length && l.every(s => mesmo(s, l[0])) && !mesmo(l[0], D.setor) ? Ajustes.oficial(l[0]) : "";
  }
  function poeSetor(x, s) { if (!s || mesmo(s, D.setor)) delete x.setor; else x.setor = s; }
  /* ---------- os recintos do plantel, para escolher ---------- */
  const enxuto = l => l.map(({ i, a, kg, em }) => ({ ...(i && { i }), ...(a && { a }), ...(kg && { kg }), ...(em && { em }) })).filter(x => Object.keys(x).length);
  const daMinha = () => { const m = Populacao.tem() ? Atribuir.especiesDe(D.especie || "") : null; return m?.size ? Populacao.lista().filter(a => m.has(a.especie)) : []; };
  // Digitar outro recinto troca também os animais ligados a ele. Sem isso, a linha do 34 ficaria com os animais do 33. O número só vem do plantel em linha nova.
  function liga1(x) {
    const gs = Plantel.conta(daMinha(), 0).recintos, c = Plantel.chave(x.r), iguais = gs.filter(g => Plantel.chave(Plantel.nome(g.z)) === c || Plantel.chave(g.z) === c), g = iguais[0] || (l => l.length === 1 ? l[0] : null)(gs.filter(g => x.r && Atribuir.mesmoLugar(x.r, g.z)));
    if (!g || g.z === x.z) return; const nova = !x.z && !x.an && x.n === 1; x.z = g.z; x.an = enxuto(g.l); if (nova && !g.l.some(a => a.grupo)) x.n = g.n;
  }
  const opcoesPlantel = () => el("datalist", { id: "recPlantel" }, Plantel.conta(daMinha(), 0).recintos.map(g => el("option", { value: Plantel.nome(g.z) }, nAnimais(g.n))));
  const escolher = () => { Populacao.leComuns(); confere(Populacao.lista(), Populacao.dia()); };
  // Na dieta de um recinto só, embaixo do campo Recinto.
  const botaoPlantel = () => Populacao.tem() ? el("button", { cls: "btn doPlantel", "data-f": "doPlantel", onclick: escolher }, "Escolher do plantel") : null;
  // Um recinto do plantel entra na dieta aberta (atribuir.js). Só vale depois de salva.
  // novas: as espécies que a dieta ainda não diz. Se o recinto já está na dieta, só elas entram, e o número de animais fica.
  function inclui(z, l, novas = []) {
    const { especie, nome } = D, ja = (D.recintos || (D.recinto ? [{ r: D.recinto }] : [])).find(x => x.z === z || x.r && Atribuir.lugar(x.r, z)); if (novas.length) mudou(() => Nomes.inclui(D, novas));
    const antes = foto(), id = D.id, r = Plantel.nome(z), an = enxuto(l), setor = lembra(r), mais = { z, ...(setor && { setor }) }; notas.clear();
    if (ja) { if (D.recintos && !ja.z && !ja.an && !D.individual) mudou(() => { ja.z = z; ja.an = an; }); }
    else if (!D.recintos && !D.recinto) mudou(() => { D.recinto = r; D.animais = l.length; if (setor) D.setor = setor; });
    else { if (!D.recintos) liga(true); mudou(() => D.recintos.push(...(D.individual ? l.map(x => enxuto([x])[0] || {}).map(a => ({ r, n: 1, nome: true, ...(a.a && { a: a.a }), ...(a.kg && { kg: a.kg, ...(a.em && { em: a.em }) }), ...mais, an: [a] })) : [{ r, n: l.length, ...mais, an }]))); }
    const desfaz = volta(antes, id), tudo = () => { if (D.id !== id) return; D.especie = especie; D.nome = nome; desfaz(); };
    toast(ja ? `Nome científico incluído. A dieta já é do recinto ${ja.r || r}. Confira e salve.` : `${r}, ${nAnimais(l.length)}: entrou nesta dieta.${l.some(a => a.grupo) ? " É um grupo: confira o número." : ""} Confira e salve.`, tudo);
  }
  const notas = new Map(); // observações que o formulador abriu ou escondeu: "id da dieta|k" → aberta. Sem escolha, a preenchida aparece.
  function quadro() {
    const l = D.recintos, ind = !!D.individual, chaves = l.map(x => Plantel.chave(rotulo(x))), rep = l.filter((x, k) => chaves[k] && chaves.indexOf(chaves[k]) !== k);
    const inp = el("input", { type: "file", accept: ".xls,.xlsx", cls: "hidden", "aria-label": "Relatório do plantel", onchange: e => abreRelatorio(e.target.files[0]) });
    const linha = (x, k) => { const qual = D.id + "|" + k, nota = notas.get(qual) ?? !!x.obs, n = rotulo(x) || (ind ? "animal " : "recinto ") + (k + 1);
      const nome = cls => el("input", { cls: "sel" + cls + (x.a ? "" : " falta"), "data-f": "reca" + k, "aria-label": ind ? "Nome do animal " + (k + 1) : "Nome que sai na bandeja de " + n, placeholder: "Nome do animal", autocomplete: "off", value: x.a || "", onchange: e => mudou(() => { const v = e.target.value.trim(); if (v) x.a = v; else delete x.a; }) });
      const onde = el("input", { cls: "sel" + (x.r || ind ? "" : " falta"), "data-f": "rec" + k, "aria-label": ind ? "Recinto de " + n : "Nome do recinto " + (k + 1), placeholder: "Recinto", autocomplete: "off", value: x.r, ...(Populacao.tem() && { list: "recPlantel" }), onchange: e => mudou(() => { x.r = e.target.value.trim(); if (!x.setor && lembra(x.r)) x.setor = lembra(x.r); if (!ind) liga1(x); }) });
      return el("div", { cls: "recinto" + (ind ? " ind" : "") }, ind ? nome(" quem") : null, onde,
        el("select", { cls: "sel set" + (!Ajustes.oficial(x.setor || D.setor) ? " falta" : x.setor ? "" : " igual"), "data-f": "recset" + k, "aria-label": "Ponto de distribuição de " + n, onchange: e => mudou(() => poeSetor(x, e.target.value)) }, opcoes(x.setor || D.setor, "Ponto de distribuição").map(([v, t, sim]) => el("option", { value: v, selected: sim }, t))),
        ind ? el("input", { cls: "sel num" + (x.kg ? "" : " falta"), "data-f": "reckg" + k, "aria-label": "Peso de " + n + " em kg", placeholder: "kg", inputmode: "decimal", autocomplete: "off", value: x.kg ? nf(x.kg, 3) : "", onfocus: e => e.target.select(), onchange: e => mudou(() => { const v = lerNum(e.target.value); if (v > 0) x.kg = v; else delete x.kg; delete x.em; }) })
          : el("input", { cls: "sel num", "data-f": "recn" + k, "aria-label": "Quantos animais em " + n, inputmode: "numeric", autocomplete: "off", value: x.n, onfocus: e => e.target.select(), onchange: e => mudou(() => x.n = Math.max(1, Math.round(lerNum(e.target.value)))) }),
        ind ? null : el("button", { cls: "lnk" + (x.nome ? " sim" : ""), "data-f": "recnome" + k, "aria-pressed": String(!!x.nome), "aria-label": "Na bandeja de " + n + ", sair o nome do animal", onclick: () => { mudou(() => { if (x.nome) { delete x.nome; delete x.a; } else { x.nome = true; const t = nomesDe(x.an); if (t) x.a = t; } }); if (x.nome && !x.a) $(`[data-f="reca${k}"]`)?.focus(); } }, x.nome ? "Nome ✓" : "Nome"),
        el("button", { cls: "lnk" + (x.obs && !nota ? " tem" : ""), "data-f": "recnota" + k, "aria-expanded": String(nota), "aria-label": (nota ? "Esconder a observação de " : "Observação para ") + n, onclick: () => { notas.set(qual, !nota); desenha(); if (!nota) $(`[data-f="recobs${k}"]`).focus(); } }, nota ? "Esconder" : x.obs ? "Obs. ✓" : "Obs."),
        Propria.botao(x, k) || el("span"),
        el("button", { cls: "x", "aria-label": "Tirar " + n, onclick: () => { const tirado = x, id = D.id; notas.clear(); mudou(() => l.splice(k, 1)); toast(`${n}: fora da lista.`, () => { if (D.id === id) { notas.clear(); mudou(() => D.recintos.splice(k, 0, tirado)); } }); } }, "✕"),
        !ind && x.nome ? el("label", { cls: "band" }, "Na bandeja sai", nome("")) : null,
        ind && x.kg && x.em ? el("small", { cls: "pesadoEm" }, pesado(x)) : null,
        nota ? el("input", { cls: "sel nota", "data-f": "recobs" + k, "aria-label": "Observação só para " + n, placeholder: ind ? "Observação só para este animal" : "Observação só para este recinto", autocomplete: "off", value: x.obs || "", onchange: e => { notas.delete(qual); mudou(() => { if (e.target.value.trim()) x.obs = e.target.value.trim(); else delete x.obs; }); } }) : null); };
    const rot = () => el("div", { cls: "recinto rot" + (ind ? " ind" : ""), "aria-hidden": "true" }, (ind ? ["Animal", "Recinto", "Ponto de distribuição", "Peso (kg)"] : ["Recinto", "Ponto de distribuição", "Animais"]).map(t => el("span", {}, t)));
    const opc = (sim, t, s) => el("button", { cls: sim === ind ? "sim" : "", "data-f": sim ? "modoInd" : "modoIgual", "aria-pressed": String(sim === ind), onclick: () => modo(sim) }, el("b", {}, t), el("small", {}, s));
    const semKg = ind ? validos(l).filter(x => !x.kg) : [];
    return el("div", { cls: "recintos larga" }, el("div", { cls: "modo" }, opc(false, "Mesma porção para todos", +D.kcalFixa > 0 ? "pela kcal pré-definida" : "pelo peso de referência"), opc(true, "Individual", "pelo peso de cada animal")),
      el("div", { cls: "recTopo" }, el("b", {}, l.length ? ind ? `${nAnimais(l.length)}, uma ficha para cada` : resumo(l) : ind ? "Nenhum animal na lista" : "Nenhum recinto na lista"), D.plantel?.em ? el("span", { cls: "muted" }, (D.plantel.doPlantel ? "Plantel de " : "Relatório de ") + Ficha.data(D.plantel.em)) : null),
      ind && +D.kcalFixa > 0 ? el("div", { cls: "selo" }, "A dieta tem kcal pré-definida, e por isso o peso não muda a porção.") : null,
      l.length ? el("div", { cls: "recLista" + (ind ? " um" : "") }, rot(), l.length > 1 && !ind ? rot() : null, l.map(linha)) : null,
      Propria.emDobro(),
      rep.length ? el("div", { cls: "selo" }, "Repetido na lista: " + rep.map(rotulo).join(", ")) : null,
      semKg.length && +D.peso > 0 && !(+D.kcalFixa > 0) ? el("div", { cls: "selo" }, `Sem peso: ${juntaNomes(semKg.map(rotulo))}. A porção sai para ${quilos(+D.peso)}, o peso da dieta.`) : null,
      ind ? semData(validos(l)) : pesos(l),
      el("div", { cls: "recBotoes" }, el("button", { cls: "btn", "data-f": "maisRec", onclick: () => { mudou(() => l.push(ind ? { r: "", n: 1, nome: true } : { r: "", n: 1 })); setTimeout(() => $(`[data-f="${ind ? "reca" : "rec"}${l.length - 1}"]`)?.focus(), 30); } }, ind ? "+ Animal" : "+ Recinto"), ...(Populacao.tem() ? [botaoPlantel(), opcoesPlantel()] : [inp, el("button", { cls: "btn", "data-f": "relatorio", onclick: () => inp.click() }, "Preencher com o relatório")])));
  }

  /* ---------- relatório do plantel ---------- */
  const especies = l => [...new Set(l.map(a => a.especie))].sort();
  // Compara pelo segundo nome científico, que se mantém quando o gênero muda (Aus bus e Cus bus).
  const epiteto = s => limpa(s).split(/\s+/)[1] || "", daDieta = () => [...(D.especie || "").matchAll(/\(([^)]+)\)/g)].map(m => epiteto(m[1])).filter(Boolean);
  async function abreRelatorio(arq) {
    if (!arq) return;
    try { confere(await Plantel.ler(await arq.arrayBuffer())); } catch (e) { toast(e.message || "Não consegui ler este arquivo."); }
  }
  // doPlantel: o dia do plantel guardado em Configurações (populacao.js). Vazio: a lista veio de um arquivo escolhido na hora.
  // Do plantel, só o que a dieta já tem começa marcado; na dieta sem recinto, também o que nenhuma outra dieta alcança.
  function confere(animais, doPlantel = "") {
    const atuais = D.recintos || (D.recinto ? [{ r: D.recinto, n: +D.animais || 1 }] : []), vazia = !atuais.some(rotulo);
    const proprias = Propria.filhas(D.id).filter(d => d.saiuDe.em), deles = proprias.filter(d => Propria.noRelatorio(d, animais).length), saem = new Set(deles.flatMap(d => Propria.noRelatorio(d, animais))); animais = animais.filter(a => !saem.has(a)); // não voltam para o grupo
    const sps = especies(animais), minha = daDieta(), p = D.plantel || {}, id = D.id, ind = !!D.individual;
    let sp = sps.length === 1 ? sps[0] : sps.includes(p.sp) ? p.sp : sps.find(s => minha.includes(epiteto(s))) || "", min = p.min ?? 3, linhas = [], todas = false;
    const dela = doPlantel ? Atribuir.especiesDe(D.especie || "") : null, minhas = sps.filter(s => dela?.has(s)), TODAS = "*", quais = () => sp === TODAS ? minhas : [sp]; if (doPlantel) sp = sps.includes(p.sp) ? p.sp : minhas.length > 1 ? TODAS : minhas[0] || "";
    const corpo = el("div", { cls: "corpo plantel" });
    // Cada linha: { v: a da dieta, z, r, n, nome, a, kg, an, setor, de (quantos havia), veio (o recinto em que estava), sim (fica na lista), por }.
    // Primeiro pelo animal, nas linhas em que sai o nome, e depois pelo recinto. Assim, o nome, o setor e a observação acompanham o animal que muda de recinto.
    const ids = l => (l || []).map(a => a.i).filter(Boolean), chaveFora = x => ind && (x.an[0]?.i || x.an[0]?.a) || x.z;
    function monta() {
      const c = Plantel.conta(animais.filter(a => quais().includes(a.especie)), min), gs = ind ? c.recintos.flatMap(({ z, l }) => l.map(a => ({ z, n: 1, l: [a] }))) : c.recintos, livres = new Set(atuais), de = new Map();
      // A linha diz "34" e estava ligada ao 33: vale o que está escrito.
      const seu = (v, g) => Plantel.chave(v.r || "") === Plantel.chave(Plantel.nome(g.z)), doOutro = (v, g) => !v.nome && !!v.r && !seu(v, g) && gs.some(q => q.z !== g.z && seu(v, q));
      const tem = (v, g) => ids(v.an).some(i => ids(g.l).includes(i)), chama = (v, g) => v.a && g.l.length === 1 && g.l[0].a && Plantel.chave(v.a) === Plantel.chave(g.l[0].a);
      // Dieta antiga em que o recinto é só o número: "13" é o "Setor 13" do relatório, se só um termina assim.
      const final = g => Plantel.chave(Plantel.nome(g.z)).split(" ").at(-1), soNumero = v => !v.z && /^\d+$/.test(Plantel.chave(v.r || ""));
      const outro = (v, g) => v.nome && !tem(v, g) && (ids(v.an).length > 0 && ids(g.l).length > 0 || ind && v.a && g.l[0].a);
      [(v, g) => v.nome && tem(v, g), (v, g) => v.nome && chama(v, g) && !(ids(v.an).length && ids(g.l).length), (v, g) => !outro(v, g) && v.z === g.z && !doOutro(v, g), (v, g) => !outro(v, g) && (!v.z || !v.nome && seu(v, g)) && v.r && Plantel.chave(v.r) === Plantel.chave(Plantel.nome(g.z)), (v, g) => !outro(v, g) && soNumero(v) && gs.filter(q => final(q) === final(g)).length === 1 && final(g) === Plantel.chave(v.r),
        (v, g) => doPlantel && !outro(v, g) && !v.z && !!v.r && Atribuir.mesmoLugar(v.r, g.z) && gs.filter(q => Atribuir.mesmoLugar(v.r, q.z)).length === 1 && atuais.filter(w => w.r && Atribuir.lugar(w.r, g.z)).length === 1]
        .forEach(casa => gs.forEach(g => { if (de.has(g)) return; const v = [...livres].find(v => casa(v, g) && v.z === g.z) || [...livres].find(v => casa(v, g)); if (v) { de.set(g, v); livres.delete(v); } }));
      const todosNomes = atuais.length > 0 && atuais.every(x => x.nome);
      linhas = gs.map(g => {
        const v = de.get(g), aqui = Plantel.nome(g.z), an = enxuto(g.l), colonia = g.l.some(a => a.grupo);
        const veio = v && v.nome && (v.z ? v.z !== g.z : v.r && Plantel.chave(v.r) !== Plantel.chave(aqui)) ? v.r : "", vizinho = (!v || veio) && atuais.find(x => x !== v && x.z === g.z);
        const nome = ind || (v ? !!v.nome : todosNomes || atuais.some(x => x.nome && x.z === g.z)), junto = nomesDe(an), mesmos = v?.a && (ind || !ids(an).length || ids(an).sort().join() === ids(v.an).sort().join() || Plantel.chave(junto) === Plantel.chave(v.a));
        const x = { v, z: g.z, r: v && !veio && (v.z || !soNumero(v)) ? v.r : aqui, n: doPlantel && v && !ind ? v.n : g.n, an, nome, a: nome ? mesmos ? v.a : junto || v?.a || "" : "", kg: ind ? an[0]?.kg || v?.kg || 0 : 0, em: ind ? (an[0]?.kg ? an[0].em : v?.em) || "" : "", setor: vizinho ? vizinho.setor : veio ? lembra(aqui) || v.setor : v ? v.setor : lembra(aqui), de: v?.n, veio };
        if (!doPlantel) return { ...x, sim: !!v || !p.fora?.includes(chaveFora(x)) };
        const l = [...new Set(g.l.map(a => a.especie))], partes = !v && !ind && atuais.some(w => !w.z && w.r && Atribuir.lugar(w.r, g.z)), outras = v ? [] : Atribuir.comem(quais(), g.z, id).map(d => d.nome);
        const marcado = !v && Atribuir.semDieta(l, g.z);
        return { ...x, sim: !!v || vazia && !partes && !outras.length && !marcado, zims: g.n, marcado, colonia, partes, outras, quem: sp === TODAS ? [...new Set(l.map(e => Populacao.comum(e) || e))].join(", ") : "", trocou: !!v && !ind && ids(v.an).length > 0 && ids(v.an).sort().join() !== ids(an).sort().join() };
      });
      const jovem = x => c.jovens.some(y => ids(x.an).length && x.nome ? y.l.some(a => ids(x.an).includes(a.i)) : y.z === x.z), junto = x => x.nome && gs.some(g => tem(x, g));
      [...livres].filter(rotulo).forEach(x => linhas.push({ ...x, v: x, an: x.an || [], de: x.n, sim: !x.z, sumiu: true, por: x.z ? jovem(x) ? "só tem animais mais novos" : junto(x) ? "agora está junto com outro animal" : "saiu do relatório" : doPlantel ? gs.some(g => x.r && Atribuir.lugar(x.r, g.z)) ? "escrito de outro jeito no plantel" : "não está no plantel" : "não está no relatório" }));
      return c;
    }
    let c = monta();
    const situ = x => x.sumiu ? x.por : x.partes ? "já está na dieta, com outro nome" : x.outras?.length ? `já ${x.n > 1 ? "comem" : "come"}: ${x.outras.slice(0, 2).join(", ")}${x.outras.length > 2 ? ` e mais ${x.outras.length - 2}` : ""}` : x.de == null ? doPlantel ? x.marcado ? "marcado: não recebe dieta" : "sem dieta" : "novo" : [x.trocou && "animais atualizados", doPlantel && !ind && !x.colonia && x.de !== x.zims && `no ZIMS: ${x.zims}`, x.veio && "veio de " + x.veio, x.de !== x.n && `de ${x.de} para ${x.n}`, x.nome && x.v.nome && x.v.a && x.v.a !== x.a && `era ${x.v.a}`, ind && x.kg !== (x.v.kg || 0) && (x.v.kg ? `peso de ${quilos(x.v.kg)} para ${x.kg ? quilos(x.kg) : "nenhum"}` : x.kg && "peso novo")].filter(Boolean).join(", ");
    function mostra() {
      const igual = x => x.sim && !situ(x) && !(ind && !x.kg), primeira = !doPlantel && !atuais.some(x => x.z), calados = doPlantel || primeira || todas ? [] : linhas.filter(igual), vistas = linhas.filter(x => !calados.includes(x)), fica = linhas.filter(x => x.sim), jovens = c.jovens.reduce((s, x) => s + x.n, 0);
      const estranha = sp && sp !== TODAS && minha.length && (dela ? dela.size > 0 && !dela.has(sp) : !minha.includes(epiteto(sp))), nomeS = s => doPlantel && Populacao.comum(s) ? `${Populacao.comum(s)} (${s})` : s, aZ = doPlantel ? [...sps].sort((a, b) => nomeS(a).localeCompare(nomeS(b), "pt")) : sps;
      corpo.replaceChildren(
        doPlantel ? el("p", { cls: "muted" }, `Do plantel de ${diaPeso(doPlantel)}, enviado em Configurações.`) : "",
        el("div", { cls: "plTopo" }, sps.length > 1 ? el("label", { cls: "c" }, doPlantel ? "Espécie" : "Espécie no relatório", el("select", { cls: "sel", "aria-label": doPlantel ? "Espécie" : "Espécie no relatório", onchange: e => { sp = e.target.value; c = monta(); mostra(); } }, [sp ? null : el("option", { value: "" }, "Escolher"), doPlantel && minhas.length > 1 ? el("option", { value: TODAS, selected: sp === TODAS }, "Todas as espécies desta dieta") : null, aZ.map(s => el("option", { value: s, selected: s === sp }, nomeS(s) || "Sem espécie"))])) : null,
          el("label", { cls: "c" }, "Idade mínima (meses)", el("input", { "aria-label": "Idade mínima em meses", inputmode: "numeric", value: min, onchange: e => { min = Math.max(0, Math.round(lerNum(e.target.value))); c = monta(); mostra(); } }))),
        jovens ? el("p", { cls: "muted" }, `Fora da lista: ${nAnimais(jovens)} com menos de ${min} ${min === 1 ? "mês" : "meses"} (${c.jovens.map(x => Plantel.nome(x.z)).join(", ")}).`) : "",
        deles.length ? el("p", { cls: "muted" }, `Fora da lista, com dieta própria: ${juntaNomes(deles.map(d => d.saiuDe.a))}.`) : "",
        estranha ? el("div", { cls: "aviso" }, `${doPlantel ? "A espécie escolhida é" : "O relatório é de"} ${nomeS(sp)}, e esta dieta é de ${D.especie}. Confira antes de aplicar.`) : "",
        c.semIdade ? el("div", { cls: "aviso" }, `${nAnimais(c.semIdade)} sem idade no ${doPlantel ? "plantel" : "relatório"}: ${c.semIdade > 1 ? "foram contados" : "foi contado"}.`) : "",
        (ind ? semData(fica) : pesos(fica)) || "",
        el("div", { cls: "plLista" }, vistas.map(x => el("div", { cls: "plLinha" + (x.sim ? "" : doPlantel && x.de == null ? " nova" : " nao") }, el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: x.sim, onchange: e => { x.sim = e.target.checked; mostra(); } }), el("span", {}, el("b", {}, rotulo(x) || "Sem nome"), x.nome && x.a && x.r ? el("small", {}, " " + x.r) : null, !x.nome && x.z && x.z !== x.r && limpa(x.z) !== limpa(x.r) ? el("small", {}, " " + x.z) : null, x.quem ? el("small", {}, " · " + x.quem) : null, x.colonia ? el("small", {}, " · colônia: confira o número") : null, x.setor ? el("small", {}, " · Ponto de distribuição: " + x.setor) : null)), el("span", { cls: "plSit" }, primeira && !x.sumiu ? "" : situ(x), ind && x.kg ? el("small", { cls: "pesadoEm" + (x.em ? "" : " sem") }, pesado(x)) : null),
          ind ? el("label", { cls: "plKg" }, el("input", { cls: "sel" + (x.kg ? "" : " falta"), "aria-label": "Peso de " + (rotulo(x) || x.r) + " em kg", inputmode: "decimal", value: x.kg ? nf(x.kg, 3) : "", onchange: e => { x.kg = Math.max(0, lerNum(e.target.value)); x.em = ""; mostra(); } }), "kg")
            : el("input", { cls: "sel", "aria-label": "Quantos animais em " + x.r, inputmode: "numeric", value: x.n, onchange: e => { x.n = Math.max(1, Math.round(lerNum(e.target.value))); mostra(); } })))),
        !linhas.length ? el("p", { cls: "muted" }, sp || sps.length === 1 ? `Nenhum animal com esta idade no ${doPlantel ? "plantel" : "relatório"}.` : "Escolha a espécie.") : !vistas.length ? el("p", {}, ind ? "Nada mudou nos animais." : "Nada mudou nos recintos.") : "",
        calados.length ? el("button", { cls: "lnk", onclick: () => { todas = true; mostra(); } }, `Sem mudança: ${ind ? nAnimais(calados.length) : nRec(calados.length)}. Mostrar`) : "",
        el("div", { cls: "plFim" }, el("b", {}, fica.length ? resumo(fica) : ind ? "Nenhum animal marcado" : "Nenhum recinto marcado"), el("button", { cls: "btn pri", disabled: !fica.length, onclick: aplica }, "Aplicar")));
    }
    function aplica() {
      if (D.id !== id) return;
      notas.clear(); const l = linhas.filter(x => x.sim).map(x => ({ r: x.r, n: x.n, ...(x.nome && { nome: true }), ...(x.a && { a: x.a }), ...(x.kg > 0 && { kg: x.kg }), ...(x.kg > 0 && x.em && { em: x.em }), ...(x.setor && !mesmo(x.setor, D.setor) && { setor: x.setor }), ...(x.z && { z: x.z }), ...(x.v?.obs && { obs: x.v.obs }), ...(x.an.length && { an: x.an }) }));
      const plantel = { sp, min, em: doPlantel ? doPlantel + "T15:00:00.000Z" : new Date().toISOString(), ...(doPlantel && { doPlantel: true }), fora: linhas.filter(x => !x.sim && !x.sumiu).map(chaveFora) }; $("#dlg").close();
      if (!D.recintos) { // dieta de um recinto só: continua assim, ou passa a ter a lista
        const antes = foto();
        if (l.length === 1) mudou(() => { D.recinto = l[0].r; D.animais = l[0].n; if (l[0].setor) D.setor = l[0].setor; D.refeicoes.forEach(o => { if (o.porAnimal) o.vasilhas = D.animais; }); });
        else { liga(true); mudou(() => { D.recintos = l; D.plantel = plantel; }); }
        return toast(resumo(l) + ". Salve para guardar.", volta(antes, id));
      }
      // Se a ficha já está na bancada, a lista nova vai para lá agora. O que mais estiver mudado na tela e não foi salvo continua como está.
      const s = salvas().find(x => x.id === id), nova = s?.recintos && { ...s, recintos: l, plantel }, d = nova && direto(nova, s);
      if (d) {
        const limpo = !sujo, x = { ...nova, ...d.historico, ficha: d.ficha, data: new Date().toISOString(), pend: true };
        if (!trocaNaLista(id, () => [x])) return toast("Não consegui salvar neste navegador.");
        D.recintos = structuredClone(l); D.plantel = plantel; D.ficha = d.ficha; sujo = !limpo; guarda.por("rascunho", D); desenha(); Nuvem.sincronizar();
        return toast(`${D.fora ? "Lista atualizada" : `A bancada ${D.ficha.bancada} já recebe a mudança`}: ${curto(d.mudou)}.`);
      }
      mudou(() => { D.recintos = l; D.plantel = plantel; }); toast(resumo(l) + ". Salve para guardar.");
    }
    mostra(); janela(doPlantel ? ind ? "Escolher os animais" : "Escolher os recintos" : ind ? "Conferir os animais" : "Conferir os recintos", null, corpo);
  }
  const curto = l => l.length > 3 ? l.slice(0, 2).join("; ") + ` e mais ${l.length - 2}` : l.join("; ");
  return { naFicha, rotulo, par, deOnde, semNome, nAnimais, total, resumo, onde, linha, nomes, setores, semSetor, deFora, foraDaLista, opcoes, falta, diferenca, registro, daFicha, direto, curto, marca, quadro, confere, botaoPlantel, opcoesPlantel, usarMedia, inclui };
})();
