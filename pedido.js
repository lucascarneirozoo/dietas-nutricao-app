"use strict";
// Pedido semanal de capins e feijão guandu a quem fornece, no Painel, parte Volumosos. Os dias de entrega são os da instituição (agenda, em painel.js). O Lucas pede na sexta-feira o que chega na segunda, na quarta e na sexta da semana seguinte.
// Cada entrega vale até a véspera da próxima. As contas são as da parte Volumosos (painel.js), já arredondadas para cima em cada ponto de distribuição.
// O pedido sai como imagem ou texto, para o WhatsApp. O app não envia nada sozinho.
// Só neste computador, em "pedidoFazenda": { sem: "2026-12-28", aj: { "2026-12-28|item": quantidade mudada na mão }, ex: [{ id: "2026-12-28", nome, q, m: motivo }], obs }.
// ex são os extras (enriquecimento e outras atividades): somam ao que as dietas pedem, e quem fornece vê o total com o motivo.
// O dia sem entrega (feriado) é o mesmo "nao" das entregas, em Painel.json: as fichas de entrega também passam a contar com ele.
const Pedido = (() => {
  const DA_FAZENDA = /^(capim|brachiaria|feijao guandu)/, daFazenda = n => DA_FAZENDA.test(limpa(n));
  let proxima = true; // a semana seguinte ou a atual
  const guardado = sem => { const g = guarda.ler("pedidoFazenda", {}); return { aj: {}, ex: [], obs: "", ...(g.sem === sem ? g : {}), sem }; };
  const maiuscula = t => t[0].toUpperCase() + t.slice(1), lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l[0] || "", semFeira = t => t.replace("-feira", "");

  // As entregas da semana que começa em seg: { t: data, id, nao, dias: os dias em que o capim dela é usado }. nao(id): se o dia não terá entrega.
  function entregasDe(seg, P, nao) {
    return Array.from({ length: 7 }, (_, k) => P.mais(seg, k)).filter(t => P.ehEntrega(t)).map(t => {
      const id = P.iso(t), dias = []; if (nao(id)) return { t, id, nao: true, dias };
      for (let x = t; dias.length < 30 && (x === t || !P.ehEntrega(x) || nao(P.iso(x))); x = P.mais(x, 1)) dias.push(x); return { t, id, nao: false, dias };
    });
  }
  // Os itens que podem entrar como extra: os ramos e capins em feixe. Outro nome também vale, sem o peso.
  const sugestoes = () => Object.keys(ALIM).filter(n => Manejo.volumoso(n) && Medidas.nome(n) === "feixe").sort((a, b) => daFazenda(b) - daFazenda(a) || a.localeCompare(b, "pt")), acha = t => Object.keys(ALIM).find(n => limpa(n) === limpa(t.trim())) || t.trim();
  // O pedido: { es: [{ …entrega, l: [{ nome, un, conta, base, q, extra, motivo }] }], itens: [{ nome, un }] }. conta: o que as dietas pedem; base: o mesmo ou o que a pessoa escreveu no lugar; q: base mais os extras.
  function monta(P, seg, g, nao = id => !!P.pasta().entregas[id]?.nao) {
    const vol = P.volumosos().map(x => ({ ...x, itens: x.itens.filter(i => daFazenda(i.nome)) })).filter(x => x.itens.length);
    const es = entregasDe(seg, P, nao).map(e => ({ ...e, l: e.nao ? [] : P.totais(P.setoresDe(vol, l => P.porDia(l, e.dias.map(P.semanaDe)))) }));
    const itens = [...new Map(es.flatMap(e => e.l).sort((a, b) => b.dia - a.dia).map(x => [x.nome, { nome: x.nome, un: x.un }])).values()];
    const ex = g.ex.filter(x => x.nome && x.q > 0), sai = es.map(e => {
      if (e.nao) return { ...e, l: [] };
      const l = itens.map(i => { const conta = e.l.find(x => x.nome === i.nome)?.q || 0, base = g.aj[`${e.id}|${i.nome}`] ?? conta; return { ...i, conta, base, q: base, extra: 0, motivo: "" }; });
      ex.filter(x => x.id === e.id).forEach(x => { let i = l.find(y => limpa(y.nome) === limpa(x.nome)); if (!i) l.push(i = { nome: x.nome, un: ALIM[x.nome] ? Medidas.pesoPadrao(x.nome) : 0, conta: 0, base: 0, q: 0, extra: 0, motivo: "", so: true }); i.q += x.q; i.extra += x.q; if (x.m && !i.motivo.split(", ").includes(x.m)) i.motivo += (i.motivo && ", ") + x.m; });
      return { ...e, l };
    });
    return { es: sai, itens: [...new Map(sai.flatMap(e => e.l).map(x => [limpa(x.nome), { nome: x.nome, un: x.un, so: x.so }])).values()] };
  }
  const unid = x => x.un ? Medidas.nome(x.nome, x.un) : x.so ? "feixe" : "", quanto = (x, q = x.q) => unid(x) ? Ficha.conta(q, unid(x)) : nf(q) + " kg", notaEx = x => !x.extra ? "" : x.base ? `Inclui ${nf(x.extra)} extra${x.extra > 1 ? "s" : ""}${x.motivo ? ": " + x.motivo : ""}` : `Extra${x.motivo ? ": " + x.motivo : ""}`, emKg = (x, q = x.q) => x.un ? `cerca de ${nf(Math.round(q * x.un / 1000))} kg` : "";
  const titulo = (P, seg) => `Semana de ${P.dm(seg)} a ${P.dm(P.mais(seg, 6))}`, diaDe = (P, e) => `${maiuscula(P.DIAS[P.semanaDe(e.t)])}, ${P.dm(e.t)}`, uso = (P, e) => `Para usar ${e.dias.length > 2 ? "de " : ""}${e.dias.length === 2 ? e.dias.map(d => semFeira(P.DIAS[P.semanaDe(d)])).join(" e ") : e.dias.length > 1 ? `${semFeira(P.DIAS[P.semanaDe(e.dias[0])])} a ${semFeira(P.DIAS[P.semanaDe(e.dias.at(-1))])}` : semFeira(P.DIAS[P.semanaDe(e.dias[0])])}${e.dias.length > 7 ? `, ${P.dm(e.dias.at(-1))}` : ""}`;
  const totalDe = (p, i) => p.es.reduce((s, e) => s + (e.l.find(x => x.nome === i.nome)?.q || 0), 0), pesos = p => { const l = [...new Set(p.itens.filter(i => i.un && Medidas.nome(i.nome, i.un) === "feixe").map(i => nf(i.un / 1000, 1)))]; return l.length ? `Conta feita com feixe de ${lista(l)} kg.` : ""; };

  function texto(P, seg, p, obs) {
    return ["*Pedido de capins*", titulo(P, seg), ...p.es.flatMap(e => ["", `*${diaDe(P, e)}*`, ...(e.nao ? ["Sem entrega"] : e.l.filter(x => x.q).map(x => `${x.nome}: *${quanto(x)}*${x.un ? ` (${emKg(x)})` : ""}${x.extra ? `. ${notaEx(x)}` : ""}`))]),
      "", "*Total da semana*", ...p.itens.map(i => [i, totalDe(p, i)]).filter(x => x[1]).map(([i, q]) => `${i.nome}: ${quanto(i, q)}${i.un ? ` (${emKg(i, q)})` : ""}`), ...(obs ? ["", `Observação: ${obs}`] : []), "", Instituicao.assina()].join("\n");
  }

  // O que vai na imagem (folheto.js).
  function modelo(P, seg, p, obs) {
    const semRamos = n => n.replace(/, ramos$/i, "");
    return { titulo: "Pedido de capins", sub: titulo(P, seg), obs, pe: pesos(p),
      blocos: p.es.map(e => ({ t: diaDe(P, e), uso: e.nao ? "" : uso(P, e), vazio: e.nao ? "Sem entrega neste dia" : "Nada a entregar", l: e.l.filter(x => x.q).map(x => ({ nome: semRamos(x.nome), nota: notaEx(x), q: quanto(x), sub: emKg(x) })) })),
      total: { t: "Total da semana", l: p.itens.map(i => [i, totalDe(p, i)]).filter(x => x[1]).map(([i, q]) => [semRamos(i.nome), `${quanto(i, q)}${i.un ? `, ${emKg(i, q)}` : ""}`]) } };
  }

  /* ---------- tela ---------- */
  function tela(P) {
    const hoje = new Date(), seg = P.mais(hoje, (proxima ? 7 : 0) - P.semanaDe(hoje)), sem = P.iso(seg), g = guardado(sem), p = monta(P, seg, g), poe = o => { if (!guarda.por("pedidoFazenda", { ...guardado(sem), ...o })) toast("Não consegui guardar neste navegador."); };
    const atual = () => guardado(sem).obs.trim(), folheto = Folheto.cria(() => modelo(P, seg, p, atual()), () => texto(P, seg, p, atual()), `Pedido de capins ${sem}.png`);
    const muda = (e, x, v) => { const aj = { ...guardado(sem).aj }, k = `${e.id}|${x.nome}`, n = Math.ceil(lerNum(v)); if (!String(v).trim() || n === x.conta || n < 0 || !/\d/.test(v)) delete aj[k]; else aj[k] = n; poe({ aj }); P.tela(); };
    const tem = (e, sim) => { const aj = Object.fromEntries(Object.entries(guardado(sem).aj).filter(([k]) => !k.startsWith(e.id) && !k.startsWith(p.es.slice(0, p.es.indexOf(e)).filter(x => !x.nao).at(-1)?.id))); poe({ aj }); P.anota(e.id, { nao: sim ? 0 : 1 }); P.tela(); };
    const poeEx = (k, o) => { const ex = guardado(sem).ex.map((x, n) => n === k ? { ...x, ...o } : x); poe({ ex }); P.tela(); }, novoEx = e => { const ex = [...guardado(sem).ex, { id: e.id, nome: "", q: 0, m: "" }]; poe({ ex }); P.tela(); document.querySelector(`#dlg [data-ex="${ex.length - 1}"] input`)?.focus(); }, tiraEx = k => { const antes = guardado(sem).ex; poe({ ex: antes.filter((_, n) => n !== k) }); P.tela(); };
    const linhaEx = ({ x, k }) => el("div", { cls: "pdX", "data-ex": k }, el("input", { cls: "sel", list: "pdItens", placeholder: "Item", "aria-label": "Item extra", autocomplete: "off", value: x.nome, onchange: v => poeEx(k, { nome: acha(v.target.value) }) }), el("input", { cls: "sel", placeholder: "Motivo: enriquecimento…", "aria-label": "Motivo do extra", maxlength: 40, value: x.m, onchange: v => poeEx(k, { m: v.target.value.trim() }) }), el("input", { cls: "sel n", inputmode: "numeric", autocomplete: "off", placeholder: "0", "aria-label": "Quantidade extra", value: x.q || "", onfocus: v => v.target.select(), onchange: v => poeEx(k, { q: Math.max(0, Math.ceil(lerNum(v.target.value))) }) }), el("span", {}, (x.nome && ALIM[x.nome] && Medidas.pesoPadrao(x.nome) ? Medidas.nome(x.nome) : "feixe") + "s"), el("button", { cls: "x", title: "Tirar o extra", "aria-label": "Tirar o extra", onclick: () => tiraEx(k) }, "✕"));
    const exDe = e => g.ex.map((x, k) => ({ x, k })).filter(y => y.x.id === e.id), foraEx = e => exDe(e).filter(y => y.x.nome && y.x.q > 0).length;
    const mudou = p.es.some(e => e.l.some(x => x.base !== x.conta)), primeira = p.es[0], semUma = primeira?.nao, jaFoi = e => P.iso(e.t) < P.iso(hoje);
    // A véspera da primeira entrega que vem depois da que faltou.
    const ateQuando = () => { let x = P.mais(primeira.t, 1); for (let k = 0; k < 30 && (!P.ehEntrega(x) || P.pasta().entregas[P.iso(x)]?.nao); k++) x = P.mais(x, 1); return P.DIAS[P.semanaDe(P.mais(x, -1))]; };
    return [el("div", { cls: "pAcao" }, el("h3", { cls: "pdT" }, "Pedido de capim"), el("button", { cls: "btn", onclick: P.volta }, "Voltar aos volumosos")),
      el("div", { cls: "pSel", role: "group", "aria-label": "Semana do pedido" }, [true, false].map(k => el("button", { "aria-pressed": String(k === proxima), onclick: () => { proxima = k; P.tela(); } }, k ? "Próxima semana" : "Esta semana"))),
      !p.itens.length && !p.es.every(e => e.nao) ? el("p", { cls: "muted" }, "Nenhuma dieta em uso tem capim ou feijão guandu.") : el("div", { cls: "pdDuas" },
        el("div", {}, p.es.map(e => el("section", { cls: "pdE" }, el("div", { cls: "pdC" }, el("h4", {}, diaDe(P, e), e.nao ? null : el("small", {}, uso(P, e))), jaFoi(e) ? null : el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: !e.nao, onchange: v => tem(e, v.target.checked) }), "Tem entrega")),
          e.nao ? el("p", { cls: "muted" }, "Sem entrega neste dia." + (foraEx(e) ? " O extra deste dia ficou fora do pedido." : "")) : [e.l.filter(x => !x.so).map(x => el("label", { cls: "pdL" }, el("span", {}, x.nome, el("small", {}, x.base !== x.conta ? `As dietas pedem ${quanto(x, x.conta)}` : emKg(x, x.base))), el("input", { cls: "sel", inputmode: "numeric", autocomplete: "off", "aria-label": `${x.nome}, ${diaDe(P, e)}`, value: x.base, onfocus: v => v.target.select(), onchange: v => muda(e, x, v.target.value) }), x.un ? Medidas.nome(x.nome, x.un) + "s" : "kg")), exDe(e).map(linhaEx), el("button", { cls: "lnk", onclick: () => novoEx(e) }, "+ Incluir extra")])),
          el("datalist", { id: "pdItens" }, sugestoes().map(n => el("option", { value: n }))),
          semUma ? el("div", { cls: "aviso" }, `Sem entrega ${P.semanaDe(primeira.t) > 4 ? "no" : "na"} ${P.DIAS[P.semanaDe(primeira.t)]}, a anterior precisa durar até ${ateQuando()}. Essa parte não está neste pedido.`) : null,
          p.es.length ? null : el("p", { cls: "muted" }, "Nenhuma entrega nesta semana, pelos dias escolhidos em Volumosos."),
          mudou ? el("button", { cls: "lnk", onclick: () => { poe({ aj: {} }); P.tela(); } }, "Voltar às quantidades das dietas") : null,
          el("label", { cls: "pdO" }, "Observação", el("textarea", { cls: "sel", rows: 2, maxlength: 300, placeholder: "Opcional", oninput: v => { poe({ obs: v.target.value }); folheto.redesenha(); } }, g.obs)),
          el("p", { cls: "muted" }, pesos(p) + " É o último peso registrado em Volumosos.")),
        folheto.no)];
  }
  return { tela, monta, entregasDe, texto, daFazenda, abre: () => { proxima = true; } };
})();
