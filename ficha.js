"use strict";
// Ficha de preparo: o que a bancada precisa saber para montar as refeições de um animal ou grupo.
// Ao liberar uma dieta, o app guarda nela esta ficha pronta, com as quantidades já calculadas. A bancada só vê a ficha liberada:
// mudanças na dieta, no Banco ou na marca em uso só chegam lá quando o formulador libera de novo.
// Formato: { v: 1, nome, animal (o nome do animal, que pode ser vazio; as fichas de antes não têm este campo e trazem tudo em nome), comum, setor, recinto, bancada, bloco e blocoN (o bloco de preparo e a posição dele na bancada, em blocos.js), animais, vet, obs, elaborada, liberada,
//   refeicoes: [{ nome, tipo, prep, oferta, vasilhas, vesp (preparada inteira um dia antes), itens: [{ nome, g (em cada vasilha), un (peso de uma unidade, se for contado), med (é uma medida de suplemento), nu (o nome da unidade, como "feixe" ou "colher"; sem ele, é "unidade" ou, no suplemento, "medida"),
//     pr (presa inteira: { n: quantas, t: "Rato", c: o tamanho }; nome é o da presa e g segue sendo o peso total. Em vários recintos, no lugar de c vem l: [[tamanho, a partir de quantos g]] e ate, porque o peso muda com o recinto),
//     forma, dias em que é servido (segunda é 0), ant (o item é preparado um dia antes), cx (já picado, na geladeira: 1 na caixa comum, 2 na caixa só da dieta: blocos.js) }] }],
//   mix: { "Frutas variadas": "mamão, banana, maçã e goiaba, em partes iguais" }, a proporção do Painel ao liberar, para as observações
//   secos: { nome: 1 (ração) ou 2 (semente) }, para a ordem automática dos itens; medR: { ração: { m: { PP: g }, x } }, os medidores que o formulador escolheu para o preparador (medidores.js); ordem: [nomes], só quando o formulador arrastou e ela é diferente da automática }
// Dieta de vários recintos: recintos [{ r: nome, n: animais, setor (só quando não é o da ficha), obs }], animais é o total e recinto fica vazio. r é o que sai na bandeja: o recinto ou o nome do animal; com o nome, onde é o recinto e i o número do animal. No lugar de g, cada item traz a (o ideal de 1 animal em cada vez)
//   e s (o passo da balança; fg: a folga do feixe, em motor.js): a porção de cada recinto é calculada aqui, a partir do ideal, e arredondada para cima uma vez só. Assim, mudar o número de animais não exige liberar de novo.
//   Na refeição, porAnimal: uma vasilha para cada animal. rec: { em, mudou: ["R-01: de 2 para 3 animais"] }, a última mudança na lista depois da liberação. Com setor: 1, só o setor de entrega mudou (também nas dietas de um recinto).
// Dieta individual: individual { kg: peso da dieta, e: expoente do gasto de energia } e, em cada recinto, kg: o peso do animal. São linhas de 1 animal, cada uma com a sua ficha, e a porção acompanha a energia para aquele peso, menos a do item com fx: 1, que tem a quantidade digitada.
const Ficha = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], NOMEDIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
  const VARIADOS = { "Frutas": "Frutas variadas", "Legumes": "Legumes variados", "Verduras": "Folhas variadas" }; // na dieta, é a média da categoria
  const data = iso => iso ? new Date(iso).toLocaleDateString("pt-BR") : "–";
  // Na ficha, kg sempre com duas casas, para cima. O toFixed tira o resíduo da conta: 1,57 não vira 1,58.
  const acima = v => Math.ceil(+(v * 100).toFixed(4)) / 100;
  const pesa = g => g >= 1000 ? acima(g / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kg" : nf(acima(g), 2) + " g";
  // Presa inteira: quantas, de que tamanho e quanto pesa cada uma. O peso é uma referência, para a cozinha escolher uma próxima ou trocar por outra coisa.
  const presaUma = v => v < 10 ? Math.ceil(+(v * 10).toFixed(4)) / 10 : Math.ceil(+v.toFixed(4));
  const presa = i => { const n = i.pr.n, w = presaUma(i.g / n), { l, ate } = i.pr; return { n, w, c: i.pr.c ?? ((!ate || w <= ate) && l.findLast(x => x[1] <= w)?.[0] || "") }; };
  // Nome da unidade no plural e com a metade por extenso: "2 colheres de chá", "meio feixe". A medida de suplemento sai em fração: "2 ¼ medidas".
  const noPlural = p => /ão$/.test(p) && !/^mão$/.test(p) ? p.slice(0, -2) + "ões" : /[rz]$/.test(p) ? p + "es" : /m$/.test(p) ? p.slice(0, -1) + "ns" : /[aou]l$/.test(p) ? p.slice(0, -1) + "is" : /el$/.test(p) ? p.slice(0, -2) + "éis" : /il$/.test(p) ? p.slice(0, -1) + "s" : /[sx]$/.test(p) ? p : p + "s";
  const plural = t => { const [, a, b] = t.match(/^(.*?)((?: (?:de|do|da|com|para) .*)?)$/); return a.split(" ").map(noPlural).join(" ") + b; };
  const feminina = t => /(a|dade|ão|colher|vez|ave|gem)$/.test(t.split(" ")[0]);
  const quartos = ["", "¼", "½", "¾"], fracao = n => { const q = Math.round(n * 4); return Math.abs(q - n * 4) > .01 ? nf(n, 2) : [q > 3 || !q ? nf(q >> 2) : "", quartos[q % 4]].filter(Boolean).join("\u00a0"); }; // "2 ¼", sem quebrar a linha
  const numero = (n, t, med) => { const q = nf(n, 1); return med || Math.abs(n * 4 % 2 - 1) < .01 ? fracao(n) : q !== "0,5" ? q : feminina(t.toLowerCase()) ? "meia" : "meio"; }, conta = (n, t, med) => `${numero(n, t, med)} ${n >= 2 ? plural(t) : t}`;
  const nomeUn = i => i.nu || (i.med ? "medida" : "unidade");
  const quanto = i => { if (i.pr) { const { n, c } = presa(i); return c ? `${numero(n, i.pr.t)} ${c}` : conta(n, "unidade"); } return i.un ? conta(i.g / i.un, nomeUn(i), i.med) : pesa(i.g); };
  const noPapel = u => u.replace(/^unidades?$/, "un"); // a coluna da folha é estreita
  const partido = i => { const t = quanto(i), k = t.indexOf(" "); return [t.slice(0, k), t.slice(k + 1)]; }; // o número e a unidade, para escrever em tamanhos diferentes
  // O peso de cada presa em uma porção de g gramas. Da meia presa, também o do animal inteiro, que é o que se procura no estoque.
  const cada = (n, g) => { const w = presaUma(g / n), t = w < 1000 ? nf(w, 1) + " g" : pesa(w); return n > 1 ? t + " cada" : `perto de ${pesa(g)}` + (n < 1 ? `, metade de um de ${t}` : ""); };
  const uma = (i, papel) => i.pr ? cada(i.pr.n, i.g) + (i.pr.n > 1 ? ", total " + pesa(i.g) : "") : i.un ? `${papel ? noPapel(nomeUn(i)) : nomeUn(i)} de ${pesa(i.un)}` : ""; // quanto pesa uma; das presas, também o total
  // Nome da dieta e, depois, a espécie, quando o nome já não a diz. "Veterinária" sai do nome porque a ficha tem aviso próprio.
  const plano = x => limpa(x).replace(/[^a-z0-9]+/g, " ").trim();
  const titulo = f => {
    // Com os três nomes separados (nomes.js), o nome da ficha já é o rótulo dela em uma linha: "Bugio-ruivo - Fulano".
    if (f.animal != null) return { t: f.parte ? `${f.nome} · ${f.parte.t || rotGrupo(f.parte)}` : f.nome, s: "" };
    const n = f.nome.normalize("NFC"), t = (f.vet && n.replace(/\s*\(Veterin[áa]ria\)$/i, "")) || n, e = f.comum ? f.comum.split(",") : [];
    return { t: f.parte ? `${t} · ${f.parte.t || rotGrupo(f.parte)}` : t, s: f.parte?.t ? "" : e.length > 2 ? e.length + " espécies" : e.length && !plano(t).startsWith(plano(f.comum)) ? f.comum : "" };
  };
  // No alto da ficha: primeiro o nome do animal e, menor, o nome comum. Sem nome de animal, só o nome comum. O nome científico nunca aparece aqui.
  const cabeca = f => {
    if (f.animal == null) return titulo(f);
    const c = f.comum ? f.comum.split(/,\s*/) : [], a = f.parte?.t || f.animal, t = a || (c.length > 2 ? "" : c.join(" e ")) || f.nome;
    return { t: f.parte && !f.parte.t ? `${t} · ${rotGrupo(f.parte)}` : t, s: !a || c.length && plano(a).startsWith(plano(c.join(" "))) ? "" : c.length > 2 ? c.length + " espécies" : c.join(" e ") };
  };
  // Em avisos e listas sem o recinto ao lado: a dieta sem nome de animal leva o recinto, porque outras podem ter o mesmo nome comum.
  const chamada = f => { const { t } = titulo(f), o = f.animal === "" && !f.parte?.t ? onde(f) : ""; return o ? `${t}, ${o}` : t; };

  // A energia cresce com o peso elevado ao expoente da taxa escolhida. Com kcal pré-definida, ela não depende do peso.
  const pesoBase = () => ({ kg: +D.peso || 0, e: +D.kcalFixa > 0 ? 0 : +TAXA[D.taxa]?.Expoente || 0 });
  // Quanto a energia deste animal é da energia de 1 animal da dieta. Sem peso, vale a da dieta.
  const fator = (ind, x) => ind?.e && ind.kg > 0 && x.kg > 0 ? Math.pow(x.kg / ind.kg, ind.e) : 1;
  // Com vários recintos, o item leva a porção de 1 animal e o passo do arredondamento. Na dieta individual, sem arredondar, porque ainda depende do peso de cada um.
  const porAnimal = (x, k) => ({ a: +(D.individual && !x.item.direto ? Manejo.cruas(x) : x.porcoes)[k].toFixed(6), s: Manejo.passo(x.item), ...(Manejo.folga(x.item) && { fg: Manejo.folga(x.item) }), ...(D.individual && x.item.direto && { fx: 1 }) });
  // O que a ficha da dieta aberta manda pesar do item x na refeição k, em cada vasilha: [{ t: para quem, g }].
  function servidas(x, k) {
    const o = D.refeicoes[k], i = porAnimal(x, k), r = { vasilhas: +o.vasilhas || 1, porAnimal: o.porAnimal }, f = { recintos: Recintos.daFicha(D.recintos, D.setor, D.individual), refeicoes: [r], ...(D.individual && { individual: pesoBase() }) };
    return grupos(f, [r]).map(g => ({ t: g.t || rotGrupo(g), g: porcao(i, r, g) }));
  }
  /* ---------- a ordem dos itens ----------
     Uma só para a dieta toda, porque na ficha cada alimento é uma linha para todas as refeições. A automática (Lucas): primeiro o que é da véspera em alguma refeição, depois ração, sementes e o resto. Dentro da véspera, a mesma sequência.
     É aplicada ao mostrar: vale também para as fichas liberadas antes dela, sem mudar o arquivo.
     l: [{ nome, ant, seco }], na ordem das categorias; ordem: a que o formulador arrastou. O item que não está nela entra onde a automática o poria. Devolve os nomes. */
  const SECO = { "Ração": 1, "Sementes": 2 }, SEMENTE = /^(semente|castanha|licuri|cacau selvagem)|, semente$|^milho, grao$/; // as fichas de antes não dizem a categoria: a ração delas já é toda da véspera, e a semente sai pelo nome
  function sequencia(l, ordem) {
    const m = new Map(); l.forEach(i => { const x = m.get(i.nome); if (!x) m.set(i.nome, { nome: i.nome, ant: !!i.ant, seco: i.seco }); else x.ant ||= !!i.ant; });
    const p = x => (x.ant ? 0 : 3) + (x.seco || 3), auto = [...m.values()].sort((a, b) => p(a) - p(b)); if (!ordem) return auto.map(x => x.nome);
    const r = auto.filter(x => ordem.includes(x.nome)).sort((a, b) => ordem.indexOf(a.nome) - ordem.indexOf(b.nome));
    auto.filter(x => !ordem.includes(x.nome)).forEach(x => { const k = r.findIndex(y => p(y) > p(x)); r.splice(k < 0 ? r.length : k, 0, x); });
    return r.map(x => x.nome);
  }
  const daFicha = f => f.refeicoes.flatMap(o => o.itens.map(i => ({ nome: i.nome, ant: i.ant, seco: f.secos?.[i.nome] || (SEMENTE.test(limpa(i.nome)) ? 2 : 0) })));
  // As linhas da ficha na ordem dela. As do mesmo alimento continuam juntas.
  const naOrdem = (f, linhas) => { const s = sequencia(daFicha(f), f.ordem), k = new Map(s.map((n, z) => [n, z])); return linhas.sort((a, b) => k.get(a.nome) - k.get(b.nome)); };
  const ordemDe = f => sequencia(daFicha(f), f.ordem);
  const comOrdem = (f, l, nome) => {
    const secos = {}; l.forEach(x => { const s = SECO[ALIM[x.item.alimento]["Grupo alimentar"]], n = nome(x.item); if (s && f.refeicoes.some(o => o.itens.some(i => i.nome === n))) secos[n] = s; });
    const g = Object.keys(secos).length ? { ...f, secos } : f; if (!D.ordem) return g;
    const nomes = D.ordem.flatMap(a => { const x = l.find(x => x.item.alimento === a); return x ? [nome(x.item)] : []; }), itens = daFicha(g), ordem = sequencia(itens, nomes);
    return ordem.join("|") === sequencia(itens).join("|") ? g : { ...g, ordem };
  };
  // Monta a ficha da dieta aberta (D) com o resultado do cálculo.
  function monta(r) {
    const l = CATS.flatMap(c => r.todos.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id)), v = Manejo.vasilhas(), rs = D.recintos && Recintos.daFicha(D.recintos, D.setor, D.individual);
    const nome = i => { if (i.presas) return Medidas.escala(i.alimento).t; const c = CAT[ALIM[i.alimento]["Grupo alimentar"]]; return c.media === i.alimento && VARIADOS[c.id] || i.alimento; };
    // Só vai na ficha o nome diferente do comum: assim, as fichas de antes continuam iguais.
    const outroNome = i => { const n = i.gUn > 0 && Medidas.nome(i.alimento, i.gUn); return n && n !== nomeUn({ med: ALIM[i.alimento]["Grupo alimentar"] === "Suplementos" }) ? { nu: n } : {}; };
    return Ajustes.comCaixa(Medidores.naFicha(comOrdem(comMix({ v: 1, nome: D.nome, ...(D.animal != null && { animal: D.animal }), comum: (D.especie || "").replace(/\s*\([^)]*\)/g, "").trim(), setor: D.setor || "", recinto: D.recinto || "", bancada: D.bancada || "", ...Ajustes.naFicha(D.bancada, D.bloco), animais: rs ? Recintos.total(rs) : +D.animais || 1, ...(rs && { recintos: rs }), ...(rs && D.individual && { individual: pesoBase() }), vet: !!D.vet, obs: (D.obs || "").trim(),
      // O que o tratador oferece direto no recinto não passa pela cozinha.
      refeicoes: D.refeicoes.map((o, k) => ({ nome: Manejo.rot(k) + (o.tipo ? "" : " refeição"), tipo: o.tipo || "", prep: o.prep || "", oferta: o.oferta || "", vasilhas: rs ? +o.vasilhas || 1 : v[k], ...(rs && o.porAnimal && { porAnimal: 1 }), ...(Manejo.todaVespera(k) && { vesp: 1 }),
        itens: l.flatMap(x => { const dias = Manejo.grade(x.item)[k]; return dias.length && !x.item.tratador ? [{ nome: nome(x.item), ...(rs ? porAnimal(x, k) : { g: +x.porcoes[k].toFixed(3) }), un: x.item.gUn > 0 ? x.item.gUn : 0, ...(x.item.presas && { pr: Manejo.presaDe(x.item, x.porcoes[k], !!rs) }), ...(x.item.gUn > 0 && ALIM[x.item.alimento]["Grupo alimentar"] === "Suplementos" && { med: 1 }), ...outroNome(x.item), forma: Manejo.forma(x.item), dias, ...(Manejo.naVespera(x.item, k) && { ant: 1 }) }] : []; }) })).filter(o => o.itens.length) }), l, nome)));
  }
  // A proporção de cada item variado da ficha, para quem prepara saber o que pesar.
  const comMix = f => { const l = Object.entries(VARIADOS).filter(([, n]) => f.refeicoes.some(o => o.itens.some(i => i.nome === n))); return l.length ? { ...f, mix: Object.fromEntries(l.map(([c, n]) => [n, Proporcao.emUso(c).toLowerCase()])) } : f; };
  /* As observações como a bancada lê, uma por linha: as da dieta, a proporção dos variados e as de cada recinto.
     O que o formulador escreveu vale sempre: se a dieta já descreve o mix da categoria ("Mix frutas: ..."), a proporção do Painel não aparece nela. */
  const DESCREVE = { "Frutas variadas": /\bfr?utas?\b/, "Legumes variados": /\blegumes?\b/, "Folhas variadas": /\b(folhas?|verduras?)\b/ };
  const observacoes = f => { const l = f.obs ? f.obs.split("\n") : [], ditas = l.map(limpa).filter(t => /\bmix\b|\bvariad[oa]s\b/.test(t)); return [...l, ...Object.entries(f.mix || {}).filter(([n]) => !ditas.some(t => DESCREVE[n]?.test(t))).map(([n, t]) => `${n}: ${t}`), ...obsRecintos(f)]; };
  // Só no papel: os gramas de cada alimento da mistura, embaixo dela, no lugar da linha de proporção das observações. Se a dieta descreve a própria mistura, vale o texto dela.
  // Se a dieta descreve a própria mistura, os gramas só aparecem quando ela cita os mesmos alimentos da proporção em uso, uma vez só. Com outros, vale o texto dela.
  const itensDe = t => t.replace(/\([^)]*\)/g, "").replace(/\b(dentre |e )?outr[ao]s? \S+ da (estação|época)/gi, "").split(/[,;.]| e /).map(x => limpa(x).replace(/\bcozid[oa]s?\b/g, "").trim()).filter(Boolean).sort().join("|");
  const noPe = (f, n) => { if (!f.mix?.[n]) return false; const l = (f.obs || "").split("\n").filter(t => /\bmix\b|\bvariad[oa]s\b/.test(limpa(t)) && DESCREVE[n].test(limpa(t))); return !l.length || l.length === 1 && l[0].includes(":") && itensDe(l[0].slice(l[0].indexOf(":") + 1)) === itensDe(Blocos.leTexto(f.mix[n]).map(x => x[0]).join(",")); };
  const obsPapel = f => observacoes(f).filter(t => !Object.keys(f.mix || {}).some(n => t === `${n}: ${f.mix[n]}`));
  // As partes somam sempre o total da linha (Lucas, 30/12/2026): 10 g de quatro frutas são 3, 3, 2 e 2. Cada uma leva a parte inteira, e o que falta vai, de um em um, para as que ficaram mais longe da sua conta; no empate, para a que vem antes.
  // O total é o que se lê na linha. A partir de 1 kg ele é escrito de 10 em 10 g, e as partes também. A que fica com zero, porque o total é menor que o número de alimentos, não aparece.
  function reparte(g, partes) {
    const kg = g >= 1000, total = kg ? acima(g / 1000) * 1000 : acima(g), p = kg ? 10 : [1, .1, .01].find(p => Math.abs(total / p - Math.round(total / p)) < 1e-6), n = Math.round(total / p), t = partes.reduce((s, y) => s + y[1], 0);
    const l = partes.map(([nome, y]) => { const q = +(n * y / t).toFixed(6), i = Math.floor(q); return { nome, i, r: +(q - i).toFixed(6) }; });
    [...l].sort((a, b) => b.r - a.r).slice(0, n - l.reduce((s, y) => s + y.i, 0)).forEach(y => y.i++);
    return l.filter(y => y.i).map(y => [y.nome, +(y.i * p).toFixed(2)]);
  }
  const mistura = (f, x) => noPe(f, x.nome) && !x.un ? reparte(x.g, Blocos.leTexto(f.mix[x.nome])).map(([n, g]) => `${n}\u00a0${pesa(g).replace(" ", "\u00a0")}`).join(" · ") : "";
  const temMistura = (f, x) => noPe(f, x.nome) && !x.un, medidor = (f, x) => { const m = Medidores.naBancada(f, x, x.g).med; return m ? el("b", { cls: "mdr" }, m.replace(/ /g, "\u00a0")) : null; };
  // Com vários recintos, a medida de suplemento é comparada pelo que se serve: a conta e o passo por trás dela não aparecem na bancada.
  const servido = f => f.recintos ? { ...f, refeicoes: f.refeicoes.map(o => ({ ...o, itens: o.itens.map(i => i.med ? { ...i, a: grupos(f).map(g => porcao(i, o, g)), s: 0 } : i) })) } : f;
  const igual = (a, b) => { const s = f => { const { elaborada, liberada, rec, mix, secos, bloco, blocoN, ...x } = servido(f); x.refeicoes = x.refeicoes.map(o => ({ ...o, itens: o.itens.map(({ cx, ...i }) => i) })); return JSON.stringify([x, bloco]); }; return s(a) === s(b); };
  // A última vez em que algo da ficha mudou para a bancada: a liberação ou, depois dela, a lista de recintos.
  const versao = f => f.rec?.em || f.liberada;
  // Na ficha de um animal só, o nome já está no título, e aqui vai o setor.
  // Mais de um recinto: cada um entre parênteses (Lucas, 28/12/2026), porque os nomes já têm traço, ponto e vírgula. Um só vai sem nada.
  const lugares = l => l.length > 1 ? l.map(r => `(${r})`) : l;
  const nomeado = x => x.onde != null, soNomes = f => !!f.recintos?.length && f.recintos.every(nomeado), comSetor = s => /^(setor|ponto)\b/i.test(s) ? s : "Ponto " + s;
  const onde = f => f.parte?.t ? setores(f).map(comSetor).join(", ") : soNomes(f) && f.recintos.length < 4 ? f.recintos.map(x => x.r).join(", ") : f.individual ? f.recintos.length + " animais" : f.recintos ? f.recintos.length === 1 ? "Recinto " + f.recintos[0].r : f.recintos.length + " recintos" : f.recinto ? "Recinto " + f.recinto : "";

  /* ---------- vários recintos ---------- */
  // Setor: onde a cozinha deixa a dieta para os tratadores. Os da ficha, na ordem do nome, e os recintos de cada um.
  const setorDe = (f, x) => (x.setor || f.setor || "").trim();
  const setores = f => { const m = new Map(); (f.recintos || [{}]).forEach(x => { const s = setorDe(f, x); if (s && !m.has(limpa(s))) m.set(limpa(s), s); }); return [...m.values()].sort((a, b) => a.localeCompare(b, "pt", { numeric: true })); };
  // Os recintos de cada setor: [{ s, recs }]. Quem não tem setor fica por último, com s vazio.
  const porSetor = f => [...setores(f), ""].map(s => ({ s, recs: f.recintos.filter(x => limpa(setorDe(f, x)) === limpa(s)) })).filter(x => x.recs.length);
  /* Na bancada, a dieta de vários recintos vira uma ficha por número de animais, porque a pessoa acerta a pesagem para aquele número e monta as caixas de cada setor. Cada uma é marcada e procurada à parte.
     Na dieta individual, é uma por animal, mesmo com porções iguais, porque eles comem separados: parte leva também t, o nome.
     dieta: o id da dieta, igual em todas; parte: { k, de, n }. rec.s: a última mudança na lista de cada número de animais, para as outras fichas não voltarem a faltar. */
  function separa(f) {
    const l = f.recintos ? grupos(f) : []; if (l.length < 2 && !f.individual) return [f];
    return l.map(({ n, recs, t }, k) => { const { rec, ...x } = f, c = t ? chave(recs[0]) : n, r = rec?.s ? rec.s[c] : rec;
      return { ...x, id: `${f.id}~${c}`, dieta: f.id, parte: { k, de: l.length, n, ...(t && { t }) }, recintos: recs, animais: n * recs.length, ...(r && { rec: r }) }; });
  }
  const vasNo = (o, n) => o.porAnimal ? n : o.vasilhas;
  const chave = x => limpa(x.r); // de uma linha da dieta individual
  const porcao = (i, o, g) => Motor.arredonda(i.a * (g.n || 1) * (i.fx ? 1 : g.p || 1) / vasNo(o, g.n || 1), i.s, i.fg);
  const passoPresa = i => i.pr.n % 1 ? .5 : 1; // só quem foi escolhido em meia presa é dividido
  // O item com a porção do grupo e, se for presa, quantas vão em cada vasilha dele.
  const serve = (x, i, o, g) => ({ ...x, g: porcao(i, o, g), ...(i.pr && { pr: { ...i.pr, n: Math.ceil(+(i.pr.n * (g.n || 1) / vasNo(o, g.n || 1) / passoPresa(i)).toFixed(6)) * passoPresa(i) } }) });
  // Recintos com o mesmo número de animais recebem porções iguais: [{ n, recs }], do maior para o menor. Com uma vasilha por animal em tudo, a porção é uma só e n é 0.
  // Na dieta individual, um grupo para cada animal: t é o nome e p, quanto a porção dele é da porção da dieta.
  function grupos(f, cols = f.refeicoes) {
    if (f.individual) return f.recintos.map(x => ({ n: x.n, recs: [x], t: x.r, p: fator(f.individual, x) }));
    if (cols.length && cols.every(o => o.porAnimal)) return [{ n: 0, recs: f.recintos }];
    return [...new Set(f.recintos.map(x => x.n))].sort((a, b) => b - a).map(n => ({ n, recs: f.recintos.filter(x => x.n === n) }));
  }
  const rotGrupo = g => !g.n ? "cada animal" : g.n === 1 ? "1 animal" : g.n + " animais";
  // Vasilhas iguais a separar para o grupo em cada refeição. As refeições com a mesma regra ficam juntas: [{ os, conta(grupo): { total, cada recinto } }].
  function vasRegras(cols) {
    const l = []; cols.forEach(o => { const c = o.porAnimal ? "a" : o.vasilhas, x = l.find(y => y.c === c); if (x) x.os.push(o); else l.push({ c, os: [o] }); });
    return l.map(x => ({ os: x.os, conta: g => ({ total: g.recs.reduce((s, y) => s + vasNo(x.os[0], y.n), 0), um: g.n ? vasNo(x.os[0], g.n) : 0 }) }));
  }
  // "7 vasilhas" ou, quando muda com a refeição, "vasilhas 1ª, 3ª: 2 · 2ª: 12".
  const vasTexto = (regras, g) => regras.length > 1 ? "vasilhas " + regras.map(x => `${x.os.map(curto).join(", ")}: ${x.conta(g).total}`).join(" · ") : regras.map(x => { const n = x.conta(g).total; return n === 1 ? "1 vasilha" : n + " vasilhas"; }).join("");
  // O que se serve no dia e o que se adianta nele para o dia seguinte: as refeições que têm algum item.
  const soCom = (f, vale) => f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(vale) })).filter(o => o.itens.length);
  const doDia = (f, d) => soCom(f, i => i.dias.includes(d));
  const adianta = (f, d) => soCom(f, i => i.ant && !i.rl && i.dias.includes((d + 1) % 7));
  // rl, no item: ração que se adianta no bloco das rações (blocos.js), e não na ficha da dieta. Só existe na tela e no papel, nunca na ficha guardada.
  const temTrabalho = (f, d) => doDia(f, d).length + adianta(f, d).length > 0;

  /* O que a bancada pesa no dia: uma linha por alimento, uma coluna por refeição, na ordem do preparo.
     O que é adiantado aparece com a quantidade do dia seguinte (am), na mesma linha, para pesar tudo de uma vez. O que foi feito na véspera sai da conta e vai para "feito".
     Linhas: { nome, forma, un, cels: [{ i, am, ve } ou nada, em cada coluna] }.
     ve: a ração do próprio dia, já pesada na véspera no bloco das rações. Só com ver, na tela de fazer a dieta: é para a pessoa saber que a dieta tem ração (Lucas, 26/12/2026, 17h23), e não conta como trabalho. feito: [{ o, k (a refeição na ficha), itens, tudo }]. */
  const hora = o => (o.vesp ? "0" : "1") + (o.prep || "99");
  const emOrdem = l => l.map((o, k) => ({ o, k })).sort((a, b) => hora(a.o).localeCompare(hora(b.o)) || a.k - b.k).map(x => x.o);
  function quadro(f, hoje, amanha, pronta = () => false) {
    const linhas = [];
    const cols = emOrdem(f.refeicoes.filter(o => o.itens.some(i => hoje(i) || amanha(i) || pronta(i))));
    f.refeicoes.forEach(o => { const k = cols.indexOf(o); o.itens.forEach(i => {
      const am = !!amanha(i), ve = !!pronta(i); if (!am && !ve && !hoje(i)) return;
      let x = linhas.find(y => y.nome === i.nome && y.forma === i.forma && y.un === i.un && !y.cels[k]); if (!x) linhas.push(x = { nome: i.nome, forma: i.forma, un: i.un, med: i.med, nu: i.nu, cels: cols.map(() => null) });
      x.cels[k] = { i, am, ...(ve && { ve }) };
    }); });
    return { cols, linhas: naOrdem(f, linhas) };
  }
  function trabalho(f, d, ver) {
    const feito = emOrdem(f.refeicoes).flatMap(o => { const l = o.itens.filter(i => i.dias.includes(d)), p = l.filter(i => i.ant); return p.length ? [{ o, k: f.refeicoes.indexOf(o), itens: p, tudo: p.length === l.length }] : []; });
    return { ...quadro(f, i => !i.ant && i.dias.includes(d), i => i.ant && !i.rl && i.dias.includes((d + 1) % 7), i => ver && i.rl && i.dias.includes(d)), feito };
  }
  // O que devia estar pronto da véspera nas refeições ks e não foi achado: a porção do próprio dia, para preparar na hora.
  const refaz = (f, d, ks) => ({ ...quadro({ ...f, refeicoes: ks.map(k => f.refeicoes[k]).map(o => o.refaz ? { ...o, itens: o.refaz } : o) }, i => i.ant && i.dias.includes(d), () => false), feito: [] });
  /* A dieta mudou depois de feita ontem: o dia d já tem pronto o que foi adiantado pela ficha velha, e o resto segue a nova. Devolve a nova com o dia d acertado, refeição por refeição:
     - o que a velha adiantou está pronto, mesmo que tenha saído da dieta ou deixado de ser da véspera;
     - o que a nova passa a adiantar e a velha preparava no dia é preparado no dia, para não faltar;
     - o que a nova adianta e a velha não tinha começa no próximo adiantamento, porque pode ser uma troca. Se a velha não adiantou nada na refeição, é preparado no dia.
     refaz, na refeição: o que preparar se o adiantado não for achado, sempre pela nova. ve: a versão com que foi feito. */
  function emenda(nova, velha, d) {
    if (versao(nova) === versao(velha)) return nova;
    const vai = i => i.dias.includes(d), feitos = o => o.itens.filter(i => i.ant && vai(i)).map(i => ({ ...i, dias: [d] })), so = ({ ant, ...i }, a) => ({ ...i, dias: [d], ...(a && { ant: 1 }) }), sem = i => i.dias.length > 1 ? [{ ...i, dias: i.dias.filter(x => x !== d) }] : [];
    const refeicoes = nova.refeicoes.map(o => {
      const v = velha.refeicoes.find(x => x.nome === o.nome), p = v ? feitos(v) : [], pronto = i => p.some(x => x.nome === i.nome), depois = i => i.ant && p.length && !v.itens.some(x => x.nome === i.nome && vai(x));
      const itens = o.itens.flatMap(i => !vai(i) ? [i] : pronto(i) ? [...sem(i), so(i, 1)] : depois(i) ? sem(i) : i.ant ? [...sem(i), so(i)] : [i]).concat(p.filter(x => !o.itens.some(i => vai(i) && i.nome === x.nome)));
      const r = o.itens.filter(i => vai(i) && (pronto(i) || depois(i))).map(i => so(i, 1)), { vesp, ...x } = o; return { ...x, ...(vesp && itens.filter(vai).every(i => i.ant) && { vesp }), itens, ...(p.length && { refaz: r.length ? r : p }) };
    });
    velha.refeicoes.forEach(v => { const p = feitos(v); if (p.length && !nova.refeicoes.some(o => o.nome === v.nome)) refeicoes.push({ ...v, itens: p }); });
    return { ...nova, refeicoes, ...((nova.secos || velha.secos) && { secos: { ...velha.secos, ...nova.secos } }), ve: versao(velha), ...(nova.liberada !== velha.liberada && { outra: 1 }) };
  }
  const curto = o => o.nome.replace(" refeição", "");
  const obsRecintos = f => (f.recintos || []).filter(x => x.obs).map(x => `${x.r}: ${x.obs}`);
  /* No alto da folha, sempre no mesmo lugar e na mesma ordem (Lucas, 28/12/2026): recinto, vasilhas, animais e ponto de distribuição. Uma linha para cada ponto.
     linhas: [{ r: recintos, v: vasilhas, a: animais, s: ponto }]. */
  const quadroOnde = linhas => el("table", { cls: "onde" }, el("thead", {}, el("tr", {}, [linhas.length > 1 || linhas[0].varios ? "Recintos" : "Recinto", "Vasilhas", "Animais", "Ponto de distribuição"].map(t => el("th", {}, t)))),
    el("tbody", {}, linhas.map(x => el("tr", {}, el("td", {}, x.r || "–"), el("td", {}, x.v), el("td", {}, x.a), el("td", {}, x.s || "–")))));
  // "3 em cada refeição" ou, quando muda com a refeição, "1ª, 3ª: 2 · 2ª: 12". l: [{ os: refeições, n: vasilhas }].
  const vasLinha = l => l.length > 1 ? l.map((x, k) => [k ? " · " : "", el("small", {}, x.os.map((o, j) => [j ? ", " : "", o.tipo ? el("em", { cls: o.tipo }, curto(o)) : curto(o)]), ": "), x.n]) : l.length ? [l[0].n, l[0].os.length > 1 ? el("small", {}, " em cada refeição") : null] : "–";
  // O alto da folha, igual em todas: instituição, bancada e bloco; nome do animal e nome comum; e, menores, as datas.
  function altoFolha(f, folha) {
    const { t, s } = cabeca(f), dado = (r, v) => el("div", {}, el("small", {}, r), el("b", {}, v));
    return [el("div", { cls: "fcab" }, Instituicao.cabeca(), el("div", {}, el("small", {}, "Ficha de preparo"), el("b", {}, "Bancada " + (f.bancada || "–")), !f.vet && f.bloco ? el("strong", {}, "Bloco " + f.bloco) : null), f.vet ? el("div", { cls: "fvet" }, "VETERINÁRIA: preparar primeiro") : null),
      el("div", { cls: "fdados" }, el("h1", {}, t, s ? el("small", {}, s) : null), folha ? dado("Folha", folha) : null, dado("Liberada para o preparo em", f.liberada ? data(f.liberada) : "ainda não"),
        f.rec ? dado(f.rec.setor ? "Ponto de distribuição atualizado em" : f.individual ? "Animais atualizados em" : f.recintos ? "Recintos atualizados em" : "Animais atualizados em", data(f.rec.em)) : null, dado("Impressa em", data(new Date().toISOString())))];
  }
  const legenda = (linhas, V) => el("p", { cls: "fleg" }, "Quantidade em cada vasilha.", linhas.some(x => x.refs.some(r => r.ant)) ? [V(), " Preparar um dia antes do dia marcado."] : null);
  /* Papel da dieta de vários recintos: o mesmo desenho da de um recinto só, uma vez para cada número de animais ou, na individual, para cada animal.
     Vão na mesma folha as que cabem sem diminuir a letra. */
  function folhasVarios(f) {
    const { cols, linhas } = semana(f), gs = grupos(f), V = () => el("i", { cls: "fv" }, "V"), regras = vasRegras(cols), obs = obsPapel(f).join("\n"), nObs = obs.split("\n").length;
    const bandeja = (x, g, p) => (g.t ? x.onde ?? x.r : x.onde ? `${x.r} (${x.onde})` : x.r) + (g.n ? "" : x.onde == null && p.recs.length > 1 ? `: ${x.n === 1 ? "1 animal" : x.n + " animais"}` : ` (${x.n})`), nomes = (p, g) => { const l = p.recs.map(x => bandeja(x, g, p)); return p.recs.some(nomeado) ? [l.join(", ")] : lugares(l); };
    const pontos = g => porSetor({ ...f, recintos: g.recs }).map(p => ({ r: nomes(p, g).map((t, k) => [k ? " " : "", el("span", { cls: "lugar" }, t)]), varios: p.recs.length > 1, v: vasLinha(regras.map(x => ({ os: x.os, n: x.conta({ ...g, recs: p.recs }).total }))), a: [String(p.recs.reduce((n, x) => n + x.n, 0)), g.n > 1 && p.recs.length > 1 ? el("small", {}, ` (${g.n} em cada)`) : null], s: p.s }));
    const pe = Math.max(6 * (cols.length + 1), 5.2 * (nObs > 4 ? nObs / 2 + 2 : nObs + 1)) + 9, alto = 24, titulos = gs.length > 1 || f.individual;
    const bloco = g => (titulos ? 9.5 : 0) + 13 + 6.3 * linhas.length + 4.6 * linhas.filter(x => temMistura(f, x)).length + porSetor({ ...f, recintos: g.recs }).reduce((n, p) => n + 6.4 * Math.ceil(nomes(p, g).join(" ").length / 46), 0);
    const folhas = []; let livre = 0; gs.forEach(g => { const h = bloco(g); if (!folhas.length || h > livre) { folhas.push([]); livre = 191 - alto - pe; } folhas.at(-1).push(g); livre -= h; });
    const cab = g => g.t || rotGrupo(g)[0].toUpperCase() + rotGrupo(g).slice(1) + (g.n && g.recs.length > 1 ? " por recinto" : "");
    return folhas.map((l, k) => el("section", { cls: "folha", style: `--l:${Math.min(1, 192 / (alto + l.reduce((h, g) => h + bloco(g), 0) + pe)).toFixed(3)}` }, altoFolha(f, folhas.length > 1 ? `${k + 1} de ${folhas.length}` : ""),
      l.map(g => el("div", { cls: (titulos ? "bloco " : "") + "fdieta" + (linhas.some(x => x.nu) ? " nomes" : "") }, titulos ? el("h2", {}, cab(g)) : null, quadroOnde(pontos(g)), tabelaSemana(f, linhas.map(x => serve(x, x, x.refs[0].o, g)), V))),
      el("div", { cls: "fpe" }, quadroHoras(cols, V),
        el("div", { cls: "fobs" + (nObs > 4 ? " longa" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, (obs || "–").split("\n").map(l => el("p", {}, l))))),
      legenda(linhas, V),
      el("p", { cls: "frod" }, f.individual ? "Vale até a dieta ser liberada de novo ou a lista de animais mudar." : "Vale até a dieta ser liberada de novo ou o número de animais mudar.")));
  }
  // De segunda a domingo: a quantidade aparece só nos dias em que o item vai.
  const tabelaSemana = (f, linhas, V) => el("table", {}, el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Item"), el("th", { cls: "re" }, "Refeição"), el("th", { cls: "u" }, "Un"), DIAS.map(d => el("th", {}, d)), el("th", { cls: "ap" }, "Apresentação"))),
    el("tbody", {}, linhas.flatMap(x => { const [n, u] = partido(x), mx = mistura(f, x), par = x.parcial ? "parcial" : ""; return [el("tr", { cls: par + (mx ? " cmx" : "") }, el("td", {}, x.nome, medidor(f, x), x.med || x.pr ? el("small", { cls: x.pr ? "med pz" : "med" }, " " + uma(x)) : null),
      el("td", { cls: "re" }, x.refs.map((r, k) => [k ? ", " : "", r.o.tipo ? el("em", { cls: r.o.tipo }, curto(r.o)) : curto(r.o), r.ant ? V() : null])), el("td", { cls: "u" }, x.med && !x.nu ? el("small", {}, "med.") : x.pr ? el("b", { cls: "cod" }, u) : noPapel(u)), DIAS.map((_, d) => el("td", { cls: "n" }, x.dias.includes(d) ? n : "")), el("td", { cls: "ap" }, x.forma, x.un && !x.med ? [" ", el("small", {}, uma(x, true))] : null)), mx ? el("tr", { cls: par + " mx" }, el("td", { colspan: 11 }, mx)) : null].filter(Boolean); })));
  const quadroHoras = (cols, V) => el("table", {}, el("thead", {}, el("tr", {}, ["Refeição", "Preparo", "Oferta"].map(x => el("th", {}, x)))),
    el("tbody", {}, cols.map(o => el("tr", {}, el("td", {}, o.tipo ? el("em", { cls: o.tipo }, curto(o)) : el("b", {}, curto(o))), el("td", {}, el("b", {}, o.prep || "–"), o.vesp ? V() : null), el("td", {}, o.oferta || "–")))));
  /* Folha A4 em pé, para a semana toda, no desenho da planilha antiga: ao lado do alimento, em quais refeições ele entra; os horários ficam embaixo.
     Uma linha por alimento. Refeições com outra quantidade, outros dias ou outra forma ficam em outra linha, para nunca somar nem trocar porções. */
  function semana(f) {
    const cols = emOrdem(f.refeicoes), l = [];
    f.refeicoes.forEach(o => o.itens.forEach(i => {
      const igual = y => y.nome === i.nome && y.forma === i.forma && y.un === i.un, dias = String(i.dias), x = l.find(y => igual(y) && y.g === i.g && y.a === i.a && y.s === i.s && y.fx === i.fx && (!f.recintos || y.refs.every(r => !r.o.porAnimal === !o.porAnimal && r.o.vasilhas === o.vasilhas)) && String(y.dias) === dias && !y.refs.some(r => r.o === o));
      if (x) return x.refs.push({ o, ant: i.ant });
      const k = l.findLastIndex(igual), novo = { ...i, refs: [{ o, ant: i.ant }] }; if (k < 0) l.push(novo); else l.splice(k + 1, 0, novo);
    }));
    const comuns = cols.filter(o => !o.tipo);
    l.forEach(x => { x.refs.sort((a, b) => cols.indexOf(a.o) - cols.indexOf(b.o)); x.parcial = !comuns.every(o => x.refs.some(r => r.o === o)); });
    return { cols, linhas: naOrdem(f, l) };
  }
  // As vasilhas da dieta de um recinto só, com as refeições de mesmo número juntas.
  const vasDe = (cols, f) => { const l = []; cols.forEach(o => { const n = o.vasilhas === 1 && f.animais > 1 ? "1 (grupo)" : String(o.vasilhas), x = l.find(y => y.n === n); if (x) x.os.push(o); else l.push({ n, os: [o] }); }); return vasLinha(l); };
  function folha(f) {
    if (f.recintos) return folhasVarios(f);
    const { cols, linhas } = semana(f), V = () => el("i", { cls: "fv" }, "V"), obs = obsPapel(f), lObs = obs.reduce((n, t) => n + Math.max(1, Math.ceil(t.length / (obs.length > 4 ? 48 : 105))), 0);
    // Altura da folha em mm, com folga, para diminuir a letra só quando ela não caberia em uma folha A4.
    const alto = 46 + linhas.reduce((n, x) => n + (x.refs.filter(r => r.ant).length > 2 ? 11 : 6.35) + (temMistura(f, x) ? 4.8 : 0), 0) + 3 + Math.max(6 * (cols.length + 1), 5.2 * (obs.length > 4 ? lObs / 2 + 2 : lObs + 1)) + 11;
    return el("section", { cls: "folha", style: `--l:${Math.min(1, 192 / alto).toFixed(3)}` }, altoFolha(f),
      el("div", { cls: "fdieta" + (linhas.some(x => x.nu) ? " nomes" : "") }, quadroOnde([{ r: f.recinto, v: vasDe(cols, f), a: f.animais, s: f.setor }]),
        tabelaSemana(f, linhas, V)),
      el("div", { cls: "fpe" },
        quadroHoras(cols, V),
        el("div", { cls: "fobs" + (obs.length > 4 ? " longa" : "") }, el("b", {}, "Observações"), el("div", { cls: "ob" }, (obs.length ? obs : ["–"]).map(l => el("p", {}, l))))),
      legenda(linhas, V),
      el("p", { cls: "frod" }, "Vale até a dieta ser liberada de novo."));
  }
  // "1ª inteira · 2ª, 3ª: ração": as refeições com os mesmos alimentos ficam juntas.
  function pronto(feito) {
    const g = {}; feito.forEach(x => (g[x.tudo ? " inteira" : ": " + x.itens.map(i => i.nome).join(", ")] ||= []).push(curto(x.o)));
    return Object.entries(g).map(([o, l]) => l.join(", ") + (l.length > 1 ? o.replace("inteira", "inteiras") : o)).join(" · ");
  }
  // As refeições inteiras que ficaram prontas na véspera, por turno, cada animal uma vez. As que ainda levam algo do dia ficam só na ficha, porque não podem sair antes disso.
  const TURNOS = ["Dietas manhã", "Dietas tarde", "Sem horário preenchido"];
  function expede(lista, d) {
    const t = TURNOS.map(() => []);
    lista.forEach(f => {
      const g = {}; trabalho(f, d).feito.filter(x => x.tudo).forEach(x => { const h = x.o.prep || x.o.oferta; (g[!h ? 2 : h < "12:00" ? 0 : 1] ||= []).push(x); });
      Object.entries(g).forEach(([k, l]) => t[k].push({ f, l, h: l.map(x => x.o.prep || x.o.oferta || "").sort()[0] }));
    });
    t.forEach(l => l.sort((a, b) => a.h.localeCompare(b.h))); return t;
  }
  const quais = l => l.length > 1 || l[0].o.tipo ? l.map(x => curto(x.o)).join(" + ") : "";
  // Fichas ou folhas já montadas.
  function imprime(l) {
    document.getElementById("papel")?.remove();
    const papel = el("div", { id: "papel" }, l.map(x => x.nodeType ? x : folha(x))); document.body.append(papel);
    // Mede fora da tela: a ficha que ainda passar da altura do A4 (194 mm úteis) diminui mais um pouco a letra.
    papel.style.cssText = "display:block;position:absolute;left:-400mm;top:0;width:281mm"; const mm = papel.offsetWidth / 281;
    papel.querySelectorAll(".folha:has(.onde)").forEach(x => { for (let k = +x.style.getPropertyValue("--l"); x.offsetHeight > 193 * mm && k > .55; ) x.style.setProperty("--l", (k -= .02).toFixed(3)); });
    // A folha do dia com dieta de vários recintos que passa só um pouco da página encolhe até 10%, para a última linha não ir sozinha para outra folha.
    papel.querySelectorAll(".dia:has(.falt)").forEach(x => { const h = x.offsetHeight; for (let z = 1; x.offsetHeight * z > 193 * mm && h < 212 * mm && z > .9; ) x.style.zoom = z = +(z - .02).toFixed(2); });
    papel.querySelectorAll(".resumoT").forEach(x => { const h = x.offsetHeight; if (h > 193 * mm && h < 226 * mm) for (let z = 1; x.offsetHeight * z > 193 * mm && z > .82; ) x.style.zoom = z = +(z - .02).toFixed(2); });
    // As folhas da pasta encolhem até 12% quando isso poupa uma página.
    papel.querySelectorAll(".fsem:not(.dia)").forEach(x => { const h = x.offsetHeight; if (h > 193 * mm && h < 216 * mm) for (let z = 1; x.offsetHeight * z > 193 * mm && z > .88; ) x.style.zoom = z = +(z - .02).toFixed(2); });
    // Com espaço sobrando na página, a letra da tabela do bloco cresce até 20%.
    papel.querySelectorAll(".fsem:not(.dia) .semT").forEach(t => { const x = t.closest(".folha"); if (x.offsetHeight > 193 * mm || x.style.zoom) return; let z = 1.2; for (t.style.zoom = z; x.offsetHeight > 191 * mm && z > 1; ) t.style.zoom = z = +(z - .05).toFixed(2); });
    papel.removeAttribute("style");
    Promise.all([...document.querySelectorAll("#papel img")].map(i => i.decode().catch(() => {}))).then(() => print());
  }
  // A primeira hora do que se prepara no próprio dia; sem dia, na semana. O que fica pronto na véspera não conta. "99": sem hora. Nada: a dieta só tem o que adiantar para o dia seguinte.
  const cedo = l => l.map(o => o.prep || "99").sort()[0] || "";
  const horaDoDia = (f, d) => cedo(soCom(f, i => !i.ant && (d == null || i.dias.includes(d))));
  // Primeiro as que têm preparo no dia, com as da Veterinária na frente; por último, as que são só para adiantar. Em cada grupo: hora, setor e recinto.
  // Com blocos na bancada, a ordem é: Veterinária com preparo no dia; os blocos, na posição de Configurações, qualquer que seja a hora (Lucas); as dietas sem bloco e as do bloco Rações que têm algo no dia; e a Veterinária só para adiantar.
  function ordena(l, d) {
    const h = f => horaDoDia(f, d), v = f => h(f) || cedo(d == null ? f.refeicoes : adianta(f, d)), c = (a, b) => a.localeCompare(b, "pt", { numeric: true });
    const bl = f => f.vet || f.bloco === Blocos.RACOES ? "" : f.bloco || "", m = new Map(), com = Blocos.tem(l), g = f => !com ? 0 : f.vet ? h(f) ? 0 : 3 : bl(f) ? 1 : 2, n = f => bl(f) ? m.get(bl(f)) : 0;
    l.forEach(f => { if (bl(f)) m.set(bl(f), Math.min(m.get(bl(f)) ?? 999, f.blocoN ?? 999)); });
    const tt = f => titulo(f.parte ? { ...f, parte: null } : f).t; // as fichas da mesma dieta ficam juntas
    return l.slice().sort((a, b) => g(a) - g(b) || n(a) - n(b) || c(bl(a), bl(b)) || !h(a) - !h(b) || b.vet - a.vet || c(v(a), v(b)) || c(a.setor, b.setor) || c(a.recinto, b.recinto) || c(tt(a), tt(b)) || c(a.nome, b.nome) || (a.dieta && b.dieta ? c(a.dieta, b.dieta) || a.parte.k - b.parte.k : 0));
  }
  return { DIAS, VARIADOS, monta, emOrdem, sequencia, ordemDe, SECO, SEMENTE, vasNo, servidas, porAnimal, igual, versao, onde, lugares, soNomes, setorDe, chave, pesoBase, fator, setores, porSetor, separa, grupos, rotGrupo, vasRegras, vasTexto, porcao, serve, observacoes, doDia, temTrabalho, trabalho, refaz, emenda, pronto, TURNOS, expede, quais, curto, pesa, folha, imprime, ordena, horaDoDia, titulo, cabeca, chamada, data, quanto, partido, presa, conta, fracao, cada, uma, presaUma, NOMEDIA };
})();
