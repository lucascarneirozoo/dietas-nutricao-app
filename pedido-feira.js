"use strict";
// Pedido de hortifrúti como imagem ou texto para o WhatsApp, no Painel, parte Hortifrúti. O Lucas pede no domingo (chega na segunda) e na quarta (chega na quinta).
// As quantidades são as da parte Hortifrúti (painel.js), com a perda, o que já tem, o peso da caixa e a proporção dos variados.
// Só neste computador, em "pedidoFeira", um registro por pedido: { "2026-12-27": { aj: { item: kg mudado na mão }, ex: [{ nome, q: kg, m: motivo }], obs } }.
// ex são os extras (enriquecimento e outras atividades): somam ao que as dietas pedem, e quem recebe vê o total com o motivo.
const PedidoFeira = (() => {
  const guardado = id => ({ aj: {}, ex: [], obs: "", ...guarda.ler("pedidoFeira", {})[id] }), decimo = v => Math.ceil(+(Math.max(0, v) * 10).toFixed(3)) / 10;
  // O próximo dia de fazer este pedido, contando hoje, e o dia em que ele chega.
  const datas = (P, p, hoje = new Date()) => { const t = P.mais(hoje, (p.pede - P.semanaDe(hoje) + 7) % 7); return { t, id: P.iso(t), chega: P.mais(t, 1) }; };
  // l: a lista da parte Hortifrúti, [{ n, c, g, falta: kg sem arredondar, q: kg a pedir, cx: kg da caixa }]. Sai { cs: [{ t, l: [{ nome, conta, base, q, extra, motivo, cx, n: caixas }] }], total }.
  function monta(P, l, g) {
    const xs = l.map(x => ({ nome: x.n, c: x.c, g: x.g, conta: x.q, real: g.aj[x.n] ?? x.falta, base: g.aj[x.n] ?? x.q, cx: x.cx, extra: 0, motivo: "" }));
    g.ex.filter(x => x.nome && x.q > 0).forEach(x => {
      let i = xs.find(y => limpa(y.nome) === limpa(x.nome)); if (!i) xs.push(i = { nome: x.nome, c: P.catDe(x.nome), g: 0, conta: 0, real: 0, base: 0, cx: P.caixaDe(x.nome), extra: 0, motivo: "", so: true });
      i.extra += x.q; if (x.m && !i.motivo.split(", ").includes(x.m)) i.motivo += (i.motivo && ", ") + x.m;
    });
    xs.forEach(x => { x.q = decimo(+(x.base + x.extra).toFixed(4)); x.n = P.caixas((x.real + x.extra) * 1000, 0, 0, x.cx); });
    return { cs: [...P.CATF, ["", "Outros"]].map(([c, t]) => ({ t, l: xs.filter(x => x.c === c) })).filter(x => x.l.length), total: xs.reduce((s, x) => s + x.q, 0) };
  }
  const emKg = q => nf(q, 1) + " kg", caixasDe = n => `${nf(n)} ${n > 1 ? "caixas" : "caixa"}`, notaEx = x => !x.extra ? "" : x.base ? `Inclui ${emKg(x.extra)} extra${x.motivo ? ": " + x.motivo : ""}` : `Extra${x.motivo ? ": " + x.motivo : ""}`;
  const entrega = (P, d) => `Entrega na ${P.DIAS[P.semanaDe(d.chega)]}, ${P.dm(d.chega)}`, pedidos = p => p.cs.map(c => ({ t: c.t, l: c.l.filter(x => x.q) })).filter(c => c.l.length);
  // A ficha sai em caixas ou em kg, como a pessoa escolher (Lucas); a escolha fica neste computador, em "pedidoFeiraEm". Em caixas, o item sem o peso da caixa continua em kg, para não sumir do pedido.
  const emCx = () => guarda.ler("pedidoFeiraEm", "cx") !== "kg", vaiCx = x => emCx() && x.n > 0, deQuanto = x => vaiCx(x) ? `de ${nf(x.cx, 1)} kg` : "", quanto = x => vaiCx(x) ? caixasDe(x.n) : emKg(x.q);
  const somaDe = l => { const c = l.filter(vaiCx), k = l.filter(x => !vaiCx(x)); return [c.length ? caixasDe(c.reduce((s, x) => s + x.n, 0)) : "", k.length ? emKg(k.reduce((s, x) => s + x.q, 0)) : ""].filter(Boolean).join(" e "); }, totalDe = p => somaDe(pedidos(p).flatMap(c => c.l));
  const texto = (P, d, p, obs) => ["*Pedido de hortifrúti*", entrega(P, d), ...pedidos(p).flatMap(c => ["", `*${c.t}*`, ...c.l.map(x => `${x.nome}: *${quanto(x)}*${vaiCx(x) ? " " + deQuanto(x) : ""}${x.extra ? `. ${notaEx(x)}` : ""}`)]), "", `Total: ${totalDe(p)}`, ...(obs ? ["", `Observação: ${obs}`] : []), "", "Nutrição Animal, Zoo de São Paulo"].join("\n");
  const modelo = (P, d, p, obs) => ({ titulo: "Pedido de hortifrúti", sub: entrega(P, d), obs, baixa: true, total: { t: "Total do pedido", l: p.total ? [["Todos os itens", totalDe(p)]] : [] },
    blocos: pedidos(p).map(c => ({ t: c.t, uso: somaDe(c.l), l: c.l.map(x => ({ nome: x.nome, nota: notaEx(x), q: quanto(x), sub: deQuanto(x) })) })) });

  // P: o que vem do Painel. p: o pedido escolhido; l: a lista dele; escolha: os botões de domingo e quarta.
  function tela(P, p, l, escolha) {
    const d = datas(P, p), g = guardado(d.id), m = monta(P, l, g), atual = () => guardado(d.id).obs.trim(), folheto = Folheto.cria(() => modelo(P, d, m, atual()), () => texto(P, d, m, atual()), `Pedido de hortifruti ${d.id}.png`);
    // Ficam guardados só os pedidos de hoje em diante.
    const poe = o => { const v = Object.fromEntries(Object.entries(guarda.ler("pedidoFeira", {})).filter(([k]) => k >= P.iso(new Date()))); if (!guarda.por("pedidoFeira", { ...v, [d.id]: { ...guardado(d.id), ...o } })) toast("Não consegui guardar neste navegador."); };
    // O campo seguinte continua escolhido depois de a conta ser refeita.
    const refaz = () => setTimeout(() => { const a = document.activeElement?.closest?.(".pdDuas") && document.activeElement.getAttribute("aria-label"); if (!folheto.no.isConnected) return; P.tela(); if (a) { const c = document.querySelector(`#dlg .pdDuas [aria-label="${CSS.escape(a)}"]`); c?.focus({ preventScroll: true }); c?.select?.(); } });
    const muda = (x, v) => { const aj = { ...guardado(d.id).aj }, n = decimo(lerNum(v)); if (!/\d/.test(v) || n === x.conta) delete aj[x.nome]; else aj[x.nome] = n; poe({ aj }); refaz(); };
    const poeEx = (k, o) => { poe({ ex: guardado(d.id).ex.map((x, n) => n === k ? { ...x, ...o } : x) }); refaz(); }, tiraEx = k => { poe({ ex: guardado(d.id).ex.filter((_, n) => n !== k) }); P.tela(); };
    const novoEx = () => { const ex = [...guardado(d.id).ex, { nome: "", q: 0, m: "" }]; poe({ ex }); P.tela(); document.querySelector(`#dlg [data-ex="${ex.length - 1}"] input`)?.focus(); }, nomes = P.nomes(), acha = t => nomes.find(n => limpa(n) === limpa(t.trim())) || t.trim();
    // O peso da caixa é o da parte Hortifrúti: vale para os próximos pedidos e em qualquer computador.
    const caixa = (nome, cx, rot) => el("input", { cls: "sel cx", inputmode: "decimal", autocomplete: "off", placeholder: "–", disabled: !nome, "aria-label": rot, value: cx ? nf(cx, 1) : "", onfocus: v => v.target.select(), onchange: v => { P.poeCaixa(nome, Math.max(0, lerNum(v.target.value))); refaz(); } });
    const linhaEx = (x, k) => el("div", { cls: "pdX", "data-ex": k }, el("input", { cls: "sel", list: "pdItens", placeholder: "Item", "aria-label": `Item extra ${k + 1}`, autocomplete: "off", value: x.nome, onchange: v => poeEx(k, { nome: acha(v.target.value) }) }), el("input", { cls: "sel", placeholder: "Motivo: enriquecimento…", "aria-label": `Motivo do extra ${k + 1}`, maxlength: 40, value: x.m, onchange: v => poeEx(k, { m: v.target.value.trim() }) }), el("input", { cls: "sel n", inputmode: "decimal", autocomplete: "off", placeholder: "0", "aria-label": `Quantidade do extra ${k + 1}, em kg`, value: x.q ? nf(x.q, 1) : "", onfocus: v => v.target.select(), onchange: v => poeEx(k, { q: decimo(lerNum(v.target.value)) }) }), el("span", {}, "kg"), caixa(x.nome, x.nome && P.caixaDe(x.nome), `Peso da caixa do extra ${k + 1}, em kg`), el("button", { cls: "x", title: "Tirar o extra", "aria-label": `Tirar o extra ${k + 1}`, onclick: () => tiraEx(k) }, "✕"));
    const mudou = m.cs.some(c => c.l.some(x => x.base !== x.conta)), linha = x => el("div", { cls: "pdL" }, el("span", {}, x.nome, el("small", {}, [x.base !== x.conta ? `As dietas pedem ${emKg(x.conta)}` : "", x.extra ? `Com o extra, ${emKg(x.q)}` : ""].filter(Boolean).join(" · "))), el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${x.nome}, em kg`, value: nf(x.base, 1), onfocus: v => v.target.select(), onchange: v => muda(x, v.target.value) }), el("i", {}, "kg"), caixa(x.nome, x.cx, `${x.nome}: peso da caixa, em kg`), el("b", {}, x.n ? caixasDe(x.n) : "–"));
    const cab = el("div", { cls: "pdL pdN" }, ["", "Pedir", "", "Caixa de (kg)", "Caixas"].map(t => el("small", {}, t))), semCx = m.cs.flatMap(c => c.l).filter(x => x.q && !x.cx).length;
    folheto.no.prepend(el("div", { cls: "pdEm", role: "group", "aria-label": "Na ficha, mostrar em" }, el("span", {}, "Mostrar em"), [["cx", "Caixas"], ["kg", "Kg"]].map(([k, t]) => el("button", { "aria-pressed": String((k === "cx") === emCx()), onclick: () => { guarda.por("pedidoFeiraEm", k); P.tela(); } }, t))));
    return [el("div", { cls: "pAcao" }, el("h3", { cls: "pdT" }, "Pedido de hortifrúti"), el("button", { cls: "btn", onclick: P.volta }, "Voltar ao cálculo")), escolha, el("p", {}, `Pedido de ${P.DIAS[P.semanaDe(d.t)]}, ${P.dm(d.t)}: ${p.s}.`),
      el("div", { cls: "pdDuas pdCx" }, el("div", {}, emCx() && semCx ? el("p", { cls: "muted" }, `${semCx > 1 ? `${semCx} itens saem` : "1 item sai"} em kg porque falta o peso da caixa. Ao preencher, ele fica guardado para os próximos pedidos.`) : null, m.cs.map(c => [c, c.l.filter(x => !x.so)]).filter(([, v]) => v.length).map(([c, v]) => el("section", { cls: "pdE" }, el("div", { cls: "pdC" }, el("h4", {}, c.t)), cab.cloneNode(true), v.map(linha))),
        el("section", { cls: "pdE" }, el("div", { cls: "pdC" }, el("h4", {}, "Extras", el("small", {}, "Para enriquecimento e outras atividades. Somam ao que as dietas pedem."))), g.ex.length ? el("div", { cls: "pdX pdN" }, ["Item", "Motivo", "Pedir", "", "Caixa de (kg)", ""].map(t => el("small", {}, t))) : null, g.ex.map(linhaEx), el("button", { cls: "lnk", onclick: novoEx }, "+ Incluir extra")),
        el("datalist", { id: "pdItens" }, nomes.map(n => el("option", { value: n }))),
        mudou ? el("button", { cls: "lnk", onclick: () => { poe({ aj: {} }); P.tela(); } }, "Voltar às quantidades das dietas") : null,
        el("label", { cls: "pdO" }, "Observação", el("textarea", { cls: "sel", rows: 2, maxlength: 300, placeholder: "Opcional", oninput: v => { poe({ obs: v.target.value }); folheto.redesenha(); } }, g.obs))), folheto.no)];
  }
  return { tela, monta, datas, texto };
})();
