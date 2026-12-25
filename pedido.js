"use strict";
// Pedido semanal de capins e feijão guandu para a fazenda, no Painel, parte Volumosos. O Lucas pede na sexta-feira o que chega na segunda, na quarta e na sexta da semana seguinte.
// Cada entrega vale até a véspera da próxima. As contas são as da parte Volumosos (painel.js), já arredondadas para cima em cada ponto de distribuição.
// O pedido sai como imagem ou texto, para o WhatsApp. O app não envia nada sozinho.
// Só neste computador, em "pedidoFazenda": { sem: "2026-12-28", aj: { "2026-12-28|item": quantidade mudada na mão }, ex: [{ id: "2026-12-28", nome, q, m: motivo }], obs }.
// ex são os extras (enriquecimento e outras atividades): somam ao que as dietas pedem, e a fazenda vê o total com o motivo.
// O dia sem entrega (feriado) é o mesmo "nao" das entregas, em Painel.json: as fichas de entrega também passam a contar com ele.
const Pedido = (() => {
  const DA_FAZENDA = /^(capim|brachiaria|feijao guandu)/, daFazenda = n => DA_FAZENDA.test(limpa(n));
  let proxima = true; // a semana seguinte ou a atual
  const guardado = sem => { const g = guarda.ler("pedidoFazenda", {}); return { aj: {}, ex: [], obs: "", ...(g.sem === sem ? g : {}), sem }; };
  const maiuscula = t => t[0].toUpperCase() + t.slice(1), lista = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l[0] || "", semFeira = t => t.replace("-feira", "");

  // As três entregas da semana que começa em seg: { t: data, id, nao, dias: os dias em que o capim dela é usado }. nao(id): se o dia não terá entrega.
  function entregasDe(seg, P, nao) {
    return P.ENTREGAS.map(k => {
      const t = P.mais(seg, k), id = P.iso(t), dias = []; if (nao(id)) return { t, id, nao: true, dias };
      for (let x = t; dias.length < 30 && (x === t || !P.ENTREGAS.includes(P.semanaDe(x)) || nao(P.iso(x))); x = P.mais(x, 1)) dias.push(x); return { t, id, nao: false, dias };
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
      "", "*Total da semana*", ...p.itens.map(i => [i, totalDe(p, i)]).filter(x => x[1]).map(([i, q]) => `${i.nome}: ${quanto(i, q)}${i.un ? ` (${emKg(i, q)})` : ""}`), ...(obs ? ["", `Observação: ${obs}`] : []), "", "Nutrição Animal, Zoo de São Paulo"].join("\n");
  }

  /* ---------- a imagem ---------- */
  const LARG = 1080, M = 56, VERDE = "#30582F", OLIVA = "#767E45", CLARO = "#EEF0E1", CINZA = "#55604F";
  function desenha(cv, P, seg, p, obs) {
    const c = cv.getContext("2d"), F = (t, n = 400) => { c.font = `${n} ${t}px "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif`; };
    const quebra = (t, w) => t.split("\n").flatMap(par => { const r = [""]; par.split(/\s+/).forEach(s => { const v = r.at(-1) ? r.at(-1) + " " + s : s; if (c.measureText(v).width > w && r.at(-1)) r.push(s); else r[r.length - 1] = v; }); return r; });
    // Duas passadas: a primeira só mede a altura.
    const passa = pinta => {
      let y = 0; const caixa = (x, y, w, h, cor, r = 0) => { if (!pinta) return; c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }, diz = (t, x, y, cor, al = "left") => { if (!pinta) return; c.fillStyle = cor; c.textAlign = al; c.fillText(t, x, y); };
      caixa(0, 0, LARG, cv.height, "#fff"); const logo = document.querySelector("header img"); if (pinta && logo?.naturalWidth) c.drawImage(logo, LARG - M - 146, 34, 146, 146 * logo.naturalHeight / logo.naturalWidth);
      F(58, 800); diz("Pedido de capins", M, 92, VERDE); F(36, 600); diz(titulo(P, seg), M, 142, OLIVA); y = 176;
      p.es.forEach(e => {
        const l = e.l.filter(x => x.q), h = 80 + (l.length ? l.length * 104 : 76); caixa(M, y, LARG - 2 * M, h, CLARO, 18); caixa(M, y, LARG - 2 * M, 80, VERDE, [18, 18, 0, 0]);
        F(38, 800); diz(diaDe(P, e), M + 28, y + 53, "#fff"); if (!e.nao) { F(27); diz(uso(P, e), LARG - M - 28, y + 51, "#fff", "right"); } y += 80;
        if (!l.length) { F(32, 600); diz(e.nao ? "Sem entrega neste dia" : "Nada a entregar", M + 28, y + 49, CINZA); y += 76; }
        l.forEach((x, k) => { if (k) caixa(M + 28, y, LARG - 2 * M - 56, 2, "#C9CEBB"); F(36, 600); const nx = notaEx(x), tt = quebra(x.nome.replace(/, ramos$/i, ""), 560); tt.slice(0, nx ? 1 : 2).forEach((t, n, v) => diz(t, M + 28, y + (nx ? 48 : v.length > 1 ? 46 + n * 38 : 64), "#1E2A1D")); if (nx) { F(26, 600); const v = quebra(nx, 600); diz(v[0] + (v.length > 1 ? "…" : ""), M + 28, y + 86, OLIVA); } F(46, 800); diz(quanto(x), LARG - M - 28, y + 54, VERDE, "right"); F(27); diz(emKg(x), LARG - M - 28, y + 88, CINZA, "right"); y += 104; });
        y += 22;
      });
      const t = p.itens.map(i => [i, totalDe(p, i)]).filter(x => x[1]); if (t.length) { F(32, 800); diz("Total da semana", M, y + 42, VERDE); y += 58; t.forEach(([i, q]) => { F(30); diz(i.nome.replace(/, ramos$/i, ""), M, y + 32, "#1E2A1D"); F(30, 700); diz(`${quanto(i, q)}${i.un ? `, ${emKg(i, q)}` : ""}`, LARG - M, y + 32, "#1E2A1D", "right"); y += 46; }); }
      if (obs) { F(30, 600); const l = quebra(obs, LARG - 2 * M - 56), h = l.length * 40 + 66; y += 18; caixa(M, y, LARG - 2 * M, h, "#FFF4D6", 14); F(26, 800); diz("Observação", M + 28, y + 40, "#6B5200"); F(30, 600); l.forEach((x, k) => diz(x, M + 28, y + 80 + k * 40, "#1E2A1D")); y += h; }
      F(24); diz(`Nutrição Animal. Pedido de ${new Date().toLocaleDateString("pt-BR")}. ${pesos(p)}`, M, y + 54, CINZA); return y + 86;
    };
    cv.width = LARG; cv.height = 10; cv.height = passa(false); passa(true);
  }

  /* ---------- tela ---------- */
  function tela(P) {
    const hoje = new Date(), seg = P.mais(hoje, (proxima ? 7 : 0) - P.semanaDe(hoje)), sem = P.iso(seg), g = guardado(sem), p = monta(P, seg, g), poe = o => { if (!guarda.por("pedidoFazenda", { ...guardado(sem), ...o })) toast("Não consegui guardar neste navegador."); };
    const cv = el("canvas", { cls: "pdImg", role: "img", "aria-label": "Imagem do pedido" }), atual = () => guardado(sem).obs.trim(), redesenha = () => desenha(cv, P, seg, p, atual()); redesenha();
    const logo = document.querySelector("header img"); if (logo && !logo.complete) logo.addEventListener("load", redesenha, { once: true });
    const png = () => new Promise((ok, erro) => cv.toBlob(b => b ? ok(b) : erro(new Error("imagem")), "image/png")), nome = `Pedido de capins ${sem}.png`;
    const salva = async () => { const a = el("a", { href: URL.createObjectURL(await png()), download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); };
    const copia = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]); toast("Imagem copiada. No WhatsApp, abra a conversa e cole com Ctrl + V."); } catch { await salva(); toast("Não consegui copiar. A imagem foi salva em Downloads."); } };
    const envia = async () => { try { await navigator.share({ files: [new File([await png()], nome, { type: "image/png" })] }); } catch (e) { if (e.name !== "AbortError") { await salva(); toast("Não consegui abrir o WhatsApp. A imagem foi salva em Downloads."); } } };
    const copiaTexto = async () => { try { await navigator.clipboard.writeText(texto(P, seg, p, atual())); toast("Texto copiado. No WhatsApp, abra a conversa e cole."); } catch { toast("Não consegui copiar o texto."); } };
    const celular = matchMedia("(pointer:coarse)").matches && !!navigator.canShare?.({ files: [new File([""], nome, { type: "image/png" })] });
    const muda = (e, x, v) => { const aj = { ...guardado(sem).aj }, k = `${e.id}|${x.nome}`, n = Math.ceil(lerNum(v)); if (!String(v).trim() || n === x.conta || n < 0 || !/\d/.test(v)) delete aj[k]; else aj[k] = n; poe({ aj }); P.tela(); };
    const tem = (e, sim) => { const aj = Object.fromEntries(Object.entries(guardado(sem).aj).filter(([k]) => !k.startsWith(e.id) && !k.startsWith(p.es.slice(0, p.es.indexOf(e)).filter(x => !x.nao).at(-1)?.id))); poe({ aj }); P.anota(e.id, { nao: sim ? 0 : 1 }); P.tela(); };
    const poeEx = (k, o) => { const ex = guardado(sem).ex.map((x, n) => n === k ? { ...x, ...o } : x); poe({ ex }); P.tela(); }, novoEx = e => { const ex = [...guardado(sem).ex, { id: e.id, nome: "", q: 0, m: "" }]; poe({ ex }); P.tela(); document.querySelector(`#dlg [data-ex="${ex.length - 1}"] input`)?.focus(); }, tiraEx = k => { const antes = guardado(sem).ex; poe({ ex: antes.filter((_, n) => n !== k) }); P.tela(); };
    const linhaEx = ({ x, k }) => el("div", { cls: "pdX", "data-ex": k }, el("input", { cls: "sel", list: "pdItens", placeholder: "Item", "aria-label": "Item extra", autocomplete: "off", value: x.nome, onchange: v => poeEx(k, { nome: acha(v.target.value) }) }), el("input", { cls: "sel", placeholder: "Motivo: enriquecimento…", "aria-label": "Motivo do extra", maxlength: 40, value: x.m, onchange: v => poeEx(k, { m: v.target.value.trim() }) }), el("input", { cls: "sel n", inputmode: "numeric", autocomplete: "off", placeholder: "0", "aria-label": "Quantidade extra", value: x.q || "", onfocus: v => v.target.select(), onchange: v => poeEx(k, { q: Math.max(0, Math.ceil(lerNum(v.target.value))) }) }), el("span", {}, (x.nome && ALIM[x.nome] && Medidas.pesoPadrao(x.nome) ? Medidas.nome(x.nome) : "feixe") + "s"), el("button", { cls: "x", title: "Tirar o extra", "aria-label": "Tirar o extra", onclick: () => tiraEx(k) }, "✕"));
    const exDe = e => g.ex.map((x, k) => ({ x, k })).filter(y => y.x.id === e.id), foraEx = e => exDe(e).filter(y => y.x.nome && y.x.q > 0).length;
    const mudou = p.es.some(e => e.l.some(x => x.base !== x.conta)), semSeg = p.es[0].nao, jaFoi = e => P.iso(e.t) < P.iso(hoje);
    return [el("div", { cls: "pAcao" }, el("h3", { cls: "pdT" }, "Pedido de capins para a fazenda"), el("button", { cls: "btn", onclick: P.volta }, "Voltar aos volumosos")),
      el("div", { cls: "pSel", role: "group", "aria-label": "Semana do pedido" }, [true, false].map(k => el("button", { "aria-pressed": String(k === proxima), onclick: () => { proxima = k; P.tela(); } }, k ? "Próxima semana" : "Esta semana"))),
      !p.itens.length && !p.es.every(e => e.nao) ? el("p", { cls: "muted" }, "Nenhuma dieta em uso tem capim ou feijão guandu.") : el("div", { cls: "pdDuas" },
        el("div", {}, p.es.map(e => el("section", { cls: "pdE" }, el("div", { cls: "pdC" }, el("h4", {}, diaDe(P, e), e.nao ? null : el("small", {}, uso(P, e))), jaFoi(e) ? null : el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: !e.nao, onchange: v => tem(e, v.target.checked) }), "Tem entrega")),
          e.nao ? el("p", { cls: "muted" }, "Sem entrega neste dia." + (foraEx(e) ? " O extra deste dia ficou fora do pedido." : "")) : [e.l.filter(x => !x.so).map(x => el("label", { cls: "pdL" }, el("span", {}, x.nome, el("small", {}, x.base !== x.conta ? `As dietas pedem ${quanto(x, x.conta)}` : emKg(x, x.base))), el("input", { cls: "sel", inputmode: "numeric", autocomplete: "off", "aria-label": `${x.nome}, ${diaDe(P, e)}`, value: x.base, onfocus: v => v.target.select(), onchange: v => muda(e, x, v.target.value) }), x.un ? Medidas.nome(x.nome, x.un) + "s" : "kg")), exDe(e).map(linhaEx), el("button", { cls: "lnk", onclick: () => novoEx(e) }, "+ Incluir extra")])),
          el("datalist", { id: "pdItens" }, sugestoes().map(n => el("option", { value: n }))),
          semSeg ? el("div", { cls: "aviso" }, `Sem entrega na segunda, a anterior precisa durar até ${lista([P.DIAS[P.semanaDe(P.mais((p.es.find(e => !e.nao) || { t: P.mais(seg, 7) }).t, -1))]])}. Essa parte não está neste pedido.`) : null,
          mudou ? el("button", { cls: "lnk", onclick: () => { poe({ aj: {} }); P.tela(); } }, "Voltar às quantidades das dietas") : null,
          el("label", { cls: "pdO" }, "Observação para a fazenda", el("textarea", { cls: "sel", rows: 2, maxlength: 300, placeholder: "Opcional", oninput: v => { poe({ obs: v.target.value }); redesenha(); } }, g.obs)),
          el("p", { cls: "muted" }, pesos(p) + " O peso do feixe fica em Configurações.")),
        el("div", { cls: "pdV" }, el("div", { cls: "pdB" }, el("button", { cls: "btn pri", onclick: celular ? envia : copia }, celular ? "Enviar pelo WhatsApp" : "Copiar imagem"), el("button", { cls: "btn", onclick: salva }, "Salvar imagem"), el("button", { cls: "btn", onclick: copiaTexto }, "Copiar texto")), cv))];
  }
  return { tela, monta, entregasDe, texto, abre: () => { proxima = true; } };
})();
