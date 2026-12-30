"use strict";
// O que falta atribuir: compara o plantel (populacao.js) com as dietas em uso e sinaliza o animal sem dieta, o recinto que nenhuma dieta da espécie alcança e a dieta que não acha o animal no recinto dela. Só avisa: não muda nenhuma dieta.
// O recinto da dieta é digitado, então a comparação aceita outras escritas do mesmo lugar (T6 e TERRITÓRIO 6, 100K e AVES 100 K, 99 e 99 - PLANÍCIE). O número de animais não entra aqui.
// O que a pessoa marcou como certo fica em "Fora das dietas.json", na pasta de dados: { versao: 1, certos: { chave: quando }, data }. Marca desfeita fica com "-" antes da hora, para não voltar de outro computador. As chaves:
//   "e|Nome científico": a espécie não recebe dieta. "z|RECINTO": ninguém deste recinto recebe. "ez|Nome científico|RECINTO": só esta espécie, neste recinto. "d|id da dieta|recinto da dieta": a dieta está certa, e o ZIMS é que não mostra o animal ali.
const Atribuir = (() => {
  const ARQUIVO = "Fora das dietas.json", ler = leitura("foradieta", {}), certos = () => ler().certos || {};

  /* ---------- pasta de dados ---------- */
  const escreve = (c, data) => JSON.stringify({ versao: 1, certos: Object.fromEntries(Object.entries(c).sort(([a], [b]) => a < b ? -1 : 1)), data }, null, 1), conteudo = () => escreve(certos(), ler().data);
  const quando = v => v.replace(/^-/, ""); // "-hora": desfeita naquela hora
  // De cada marca vale a mais nova: duas pessoas podem conferir ao mesmo tempo.
  function junta(la, tag) {
    if (!la?.certos || typeof la.certos !== "object" || Array.isArray(la.certos) || !Object.values(la.certos).every(v => typeof v === "string")) throw new Error("formato");
    const c = { ...la.certos }; if (ler().pend) Object.entries(certos()).forEach(([k, v]) => { if (!(k in c) || quando(v) > quando(c[k])) c[k] = v; });
    guarda.exige("foradieta", { certos: c, data: la.data, tag, pend: escreve(c, la.data) !== escreve(la.certos, la.data) }); pedeDesenho();
  }
  function enviado(texto, tag) { guarda.exige("foradieta", { ...ler(), tag, pend: conteudo() !== texto }); }
  const vale = k => { const v = certos()[k]; return !!v && v[0] !== "-"; };
  function marca(ks, sim) {
    const em = new Date().toISOString(), c = { ...certos() }; ks.forEach(k => c[k] = (sim ? "" : "-") + em);
    if (!guarda.por("foradieta", { ...ler(), certos: c, data: em, pend: true })) return false; Nuvem.sincronizar(); return true;
  }

  /* ---------- o mesmo recinto, escrito de outro jeito ---------- */
  // Palavras e códigos: "AVES 100 K" tem a palavra aves e o código 100k; "V.B. 05", o código vb5; "T6", a palavra territorio e o código 6.
  function pedacos(t) {
    const l = limpa(t).replace(/\bt\.?\s*0*(\d+)/g, "territorio $1").match(/[a-z]+|\d+/g) || [], pal = [], cod = []; let c = "";
    const fecha = () => { if (c) cod.push(c); c = ""; };
    l.forEach(x => { if (/^[a-z]{3,}$/.test(x)) { fecha(); pal.push(x); } else if (/^\d+$/.test(x)) { if (/\d$/.test(c)) c += "-"; c += +x; } else c += x; }); fecha();
    return { pal, cod: cod.join(" ") };
  }
  // As formas de um nome: "C17 (MAMÍFEROS 07)" é o C17 e o Mamíferos 07; "33/34" e "23 a 31" são vários.
  const formas = (() => {
    const m = new Map();
    return t => {
      if (m.has(t)) return m.get(t); const p = /^(.*?)\(([^()]*\d[^()]*)\)\s*$/.exec(t), l = [t, ...(p ? [p[1], p[2]] : [])];
      l.slice().forEach(x => {
        const f = /^(.*?)(\d+)\s+a\s+(\d+)\s*$/i.exec(x); if (f && +f[3] > +f[2] && f[3] - f[2] < 60) for (let k = +f[2]; k <= +f[3]; k++) l.push(f[1] + k);
        if (/[\/,]|\s+e\s+/.test(x)) { const v = x.split(/[\/,]|\s+e\s+/).map(y => y.trim()).filter(y => /\d/.test(y)), pre = /^[^\d]*\s/.exec(v[0] || "")?.[0] || ""; v.forEach(y => l.push(/^\d/.test(y) ? pre + y : y)); }
      });
      const r = l.map(pedacos).filter(x => x.pal.length || x.cod); m.set(t, r); return r;
    };
  })();
  // a: o digitado na dieta; b: o do ZIMS. Com código, ele precisa ser igual, e as palavras de um, caber no outro. Sem código ("Planície", "CRC"), vale o começo da palavra.
  const casa = (a, b) => a.cod ? a.cod === b.cod && (a.pal.every(x => b.pal.includes(x)) || !b.pal.length) : a.pal.every(x => b.pal.some(y => y.startsWith(x)) || b.cod.split(" ").some(y => y.startsWith(x)));
  // "79" na dieta e só 79 A e 79 B no ZIMS: vale quando nada casa direito, e só para a mesma espécie.
  const quaseLugar = (r, z) => formas(r).some(x => x.cod && formas(z).some(y => casa({ ...x, cod: "" }, y) && y.cod.startsWith(x.cod) && /^[a-z]+$/.test(y.cod.slice(x.cod.length))));
  // "T14 - 11" e "T1 - Cambiamento": grupo ou parte de um recinto do ZIMS. Vale o que vem antes do traço, quando o nome inteiro não acha nada.
  const semParte = r => /^(.*\d.*?)\s+[-–]\s+\S/.exec(r)?.[1] || "";
  const mesmoLugar = (r, z) => { const a = formas(r), b = formas(z); return a.some(x => b.some(y => casa(x, y))); };

  const lugar = (r, z) => mesmoLugar(r, z) || !!semParte(r) && mesmoLugar(semParte(r), z);

  /* ---------- a mesma espécie ---------- */
  // Muda a terminação conforme o gênero (coronata e coronatus), e o gênero muda de nome (Aburria e Pipile). Vale o mesmo gênero, o mesmo segundo nome no mesmo recinto ou, se o gênero de cada um não existe do outro lado, o mesmo segundo nome.
  const raiz = s => (s || "").replace(/(us|um|is|os|a|e|i)$/, ""), partes = s => { const [g, e] = limpa(s).split(/[^a-z]+/); return { g, e: raiz(e) }; };
  const cientificos = t => { const l = [...(t || "").matchAll(/\(([^()]+)\)/g)].map(m => m[1]); return (l.length ? l : t ? [t] : []).flatMap(x => x.split(/\s+e\s+/)).map(partes).filter(x => x.g); };

  /* ---------- a comparação ---------- */
  let visto = [], pronto = null;
  function confere() {
    const agora = [Populacao.animais(), olhaSalvas(), ler(), guarda.ler("especies", {}).tag]; if (pronto && agora.every((x, k) => x === visto[k])) return pronto; visto = agora;
    const grupos = new Map(); Populacao.animais().forEach(x => { const k = x.e + "|" + x.z; (grupos.get(k) || grupos.set(k, { e: x.e, z: x.z, p: partes(x.e), l: [], dietas: [] }).get(k)).l.push(x); }); const gs = [...grupos.values()];
    const usadas = olhaSalvas().filter(d => !d.fora).map(d => ({ d, sp: cientificos(Especies.de(d)) })), gZ = new Set(gs.map(g => g.p.g)), gD = new Set(usadas.flatMap(x => x.sp.map(s => s.g)));
    const parente = (s, p) => s.g === p.g || !!s.e && s.e === p.e && !gZ.has(s.g) && !gD.has(p.g), igual = (s, p) => s.e === p.e && parente(s, p);
    const dono = new Map(gs.flatMap(g => g.l.filter(x => x.i).map(x => [x.i, g]))), semAnimal = [], feitos = new Set();
    usadas.forEach(({ d, sp }) => {
      const da = sp.length ? gs.filter(g => sp.some(s => parente(s, g.p))) : [];
      const lugares = d.recintos ? d.recintos.map(x => ({ r: x.r || "", z: x.z, an: x.an })) : [{ r: d.recinto || "" }];
      lugares.forEach(x => {
        const meus = (x.an || []).map(a => a.i && dono.get(a.i)).filter(Boolean); meus.forEach(g => { const l = x.an.map(a => a.i); g.feitos ||= new Set(); g.l.forEach(a => { if (l.includes(a.i)) g.feitos.add(a); }); });
        let la = gs.filter(g => (da.includes(g) || sp.some(s => s.e && s.e === g.p.e)) && (x.z && g.z === x.z || x.r && mesmoLugar(x.r, g.z))); if (!la.length && x.r) la = da.filter(g => sp.some(s => igual(s, g.p)) && quaseLugar(x.r, g.z)); if (!la.length && semParte(x.r)) la = da.filter(g => sp.some(s => igual(s, g.p)) && mesmoLugar(semParte(x.r), g.z)); la.forEach(g => g.dietas.push(d));
        const k = `d|${d.id}|${x.r}`; if (!la.length && !meus.length && sp.length && !feitos.has(k)) { feitos.add(k); const suas = da.filter(g => sp.some(s => igual(s, g.p))); semAnimal.push({ k, d, r: x.r, onde: [...new Set((suas.length ? suas : da).map(g => g.z))] }); }
      });
    });
    const soltos = gs.filter(g => !g.dietas.length).map(g => ({ ...g, l: g.l.filter(x => !g.feitos?.has(x)) })).filter(g => g.l.length).map(g => ({ ...g, outras: [igual, parente].map(f => usadas.filter(x => x.sp.some(s => f(s, g.p))).map(x => x.d)).find(l => l.length) || [] }));
    const fora = g => vale("e|" + g.e) || vale("z|" + g.z) || vale(`ez|${g.e}|${g.z}`);
    const abertos = soltos.filter(g => !fora(g)), especies = new Map(); abertos.filter(g => !g.outras.length).forEach(g => especies.has(g.e) ? especies.get(g.e).push(g) : especies.set(g.e, [g]));
    return pronto = { grupos: gs, doTexto: t => { const sp = cientificos(t); const f = c => gs.filter(g => sp.some(s => c(s, g.p))).map(g => g.e), l = f(igual); return new Set(l.length ? l : f(parente)); }, especies: [...especies.values()], recintos: abertos.filter(g => g.outras.length), dietas: semAnimal.filter(x => !vale(x.k)) };
  }
  // As dietas em uso que já alcançam estes recintos: quem já come outra dieta aparece na escolha dos recintos (recintos.js).
  const comem = (es, z, menos) => [...new Set(confere().grupos.filter(g => g.z === z && es.includes(g.e)).flatMap(g => g.dietas))].filter(d => d.id !== menos);
  const semDieta = (es, z) => vale("z|" + z) || es.every(e => vale("e|" + e) || vale(`ez|${e}|${z}`)); // marcado como certo sem dieta
  const especiesDe = t => confere().doTexto(t); // as espécies do plantel que o texto da dieta diz
  const total = () => { if (!Populacao.animais().length || !olhaSalvas().length) return 0; const c = confere(); return c.especies.length + c.recintos.length + c.dietas.length; };
  const resumo = () => {
    const c = confere(), t = (n, um, v) => n ? `${n} ${n === 1 ? um : v}` : ""; return [t(c.especies.length, "espécie sem dieta", "espécies sem dieta"), t(c.recintos.length, "recinto que a dieta não alcança", "recintos que a dieta não alcança"), t(c.dietas.length, "dieta sem o animal no recinto", "dietas sem o animal no recinto")].filter(Boolean).join(", ");
  };

  /* ---------- telas ---------- */
  const alfabeto = new Intl.Collator("pt", { numeric: true }), pode = () => Acesso.aprova();
  // Na Visão geral do Painel, para quem mexe nas dietas.
  const aviso = () => Acesso.formula() && total() ? el("div", { cls: "aviso popuAv" }, el("b", {}, "Falta atribuir no plantel: "), resumo() + ". ", el("button", { onclick: () => tela() }, "Conferir")) : null;
  const lista = (l, n = 4) => l.slice(0, n).join(", ") + (l.length > n ? ` e mais ${l.length - n}` : "");
  function tela(recado) {
    Populacao.leComuns(); const c = confere(), y = $("#dlg .atrib") ? $("#dlg").scrollTop : 0, abertas = [...document.querySelectorAll("#dlg .atrib details[data-p]")].filter(x => x.open).map(x => x.dataset.p), primeira = !$("#dlg .atrib");
    const faz = (ks, sim, t) => { const ok = marca(ks, sim); tela(!ok ? "Não consegui guardar neste navegador. Nada mudou." : sim ? [t + " ", el("button", { cls: "lnk", onclick: () => { marca(ks, false); tela("Desfeito."); } }, "Desfazer")] : t); };
    const bot = (t, rot, ks, diz) => pode() ? el("button", { cls: "btn uso1", "aria-label": rot, onclick: () => faz(ks, true, diz) }, t) : null, lin = (a, b, ...bs) => el("div", { cls: "marca" }, el("div", {}, el("b", {}, a), el("small", {}, b)), ...bs);
    const parte = (p, t, nota, linhas, cheia = linhas.length <= 12) => linhas.length ? el("details", { cls: "poP", "data-p": p, open: primeira ? cheia : abertas.includes(p) }, el("summary", {}, `${t}: ${linhas.length}`), nota ? el("p", { cls: "muted" }, nota) : null, linhas) : null;
    const nome = e => Populacao.comum(e) || e, ordem = (l, f) => [...l].sort((a, b) => alfabeto.compare(f(a), f(b)));
    const sp = ordem(c.especies, g => nome(g[0].e)).map(g => { const l = g.flatMap(x => x.l), z = ordem(g.map(x => x.z), x => x); return lin([Populacao.nomeE(g[0].e), ": " + Populacao.conta(l)], lista(z), g.length === 1 ? bot("Ninguém deste recinto", `Ninguém do recinto ${z[0]} recebe dieta`, ["z|" + z[0]], `${z[0]}: ninguém recebe dieta.`) : null, bot("Não recebe dieta", `${nome(g[0].e)} não recebe dieta`, ["e|" + g[0].e], `${nome(g[0].e)}: não recebe dieta.`)); });
    const rs = ordem(c.recintos, g => g.z).map(g => lin([g.z, ": ", Populacao.conta(g.l), " de ", Populacao.nomeE(g.e)], `${g.outras.length > 1 ? "Dietas" : "Dieta"} em outro recinto: ${lista(g.outras.map(d => d.nome), 3)}`, bot("Ninguém deste recinto", `Ninguém do recinto ${g.z} recebe dieta`, ["z|" + g.z], `${g.z}: ninguém recebe dieta.`), bot("Está certo", `${nome(g.e)} em ${g.z}: está certo`, [`ez|${g.e}|${g.z}`], `${nome(g.e)} em ${g.z}: marcado como certo.`)));
    const ds = ordem(c.dietas, x => x.d.nome).map(x => lin(x.d.nome, `Na dieta: ${x.r || "sem recinto"}. No ZIMS: ${x.onde.length ? lista(ordem(x.onde, z => z)) : "não tem este animal"}`, bot("Está certo", `${x.d.nome}, ${x.r}: está certo`, [x.k], `${x.d.nome}: marcada como certa.`)));
    const dietas = new Map(olhaSalvas().map(d => [d.id, d])), marcadas = Object.keys(certos()).filter(vale), diz = k => { const [t, a, b] = k.split("|"); return t === "e" ? [nome(a), "Espécie que não recebe dieta"] : t === "z" ? [a, "Recinto em que ninguém recebe dieta"] : t === "ez" ? [`${nome(a)} em ${b}`, "Marcado como certo"] : [dietas.get(a)?.nome || "Dieta apagada", `Marcada como certa em ${b || "sem recinto"}`]; };
    const ms = ordem(marcadas.map(k => [k, ...diz(k)]), x => x[1]).map(([k, a, b]) => lin(a, b, pode() ? el("button", { cls: "btn uso1", "aria-label": "Voltar a avisar sobre " + a, onclick: () => faz([k], false, `${a}: volta a ser conferido.`) }, "Voltar a avisar") : null));
    janela("Plantel: o que falta atribuir", null, el("div", { cls: "corpo popu atrib" }, el("div", { cls: "recado", role: "status" }, recado), el("p", { cls: "muted" }, "Só um aviso: nada muda nas dietas. O número de animais não é conferido aqui." + (pode() ? "" : " Quem marca o que está certo é o responsável técnico.")),
      sp.length + rs.length + ds.length ? null : el("p", {}, "Tudo atribuído: todo animal do plantel tem dieta ou está marcado."),
      parte("r", "Recintos que a dieta não alcança", "A espécie tem dieta, mas nenhuma para este recinto. Se falta, inclua o recinto na dieta.", rs), parte("d", "Dietas sem o animal no recinto", "O ZIMS não mostra a espécie no recinto da dieta. Pode ser mudança, escrita diferente ou ZIMS desatualizado.", ds), parte("e", "Espécies sem dieta", "Nenhuma dieta em uso é para esta espécie.", sp), parte("m", "Já marcados", "", ms, false)), ["Plantel", () => Populacao.tela()]);
    $("#dlg").scrollTop = y;
  }
  return { ARQUIVO, confere, mesmoLugar, lugar, comem, semDieta, especiesDe, total, resumo, aviso, tela, marca, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
