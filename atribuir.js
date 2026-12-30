"use strict";
// O que falta atribuir: compara o plantel (populacao.js) com as dietas em uso e sinaliza o animal sem dieta, o recinto que nenhuma dieta da espécie alcança e a dieta que não acha o animal no recinto dela. Só avisa: não muda nenhuma dieta.
// O recinto da dieta é digitado, então a comparação aceita outras escritas do mesmo lugar (T6 e TERRITÓRIO 6, 100K e AVES 100 K, 99 e 99 - PLANÍCIE). O número de animais não entra aqui.
// O que a pessoa marcou como certo fica em "Fora das dietas.json", na pasta de dados: { versao: 1, certos: { chave: "quando|até|motivo" }, data }. Até (2027-03-30) e motivo são opcionais: passado o dia, volta a avisar. Marca desfeita fica com "-" antes da hora, para não voltar de outro computador. As chaves:
//   "e|Nome científico": a espécie não recebe dieta. "z|RECINTO": ninguém deste recinto recebe. "ez|Nome científico|RECINTO": só esta espécie, neste recinto. "a|GAN": só este animal; se chegar outro ao recinto, avisa. "d|id da dieta|recinto da dieta": a dieta está certa, e o ZIMS é que não mostra o animal ali.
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
  const hoje = () => new Date().toLocaleDateString("sv"), ate = v => v.split("|")[1] || "", motivo = v => v.split("|").slice(2).join(" ");
  const vale = k => { const v = certos()[k]; return !!v && v[0] !== "-" && !(ate(v) && ate(v) <= hoje()); };
  function marca(ks, sim, dia = "", porque = "") {
    const em = new Date().toISOString(), c = { ...certos() }; ks.forEach(k => c[k] = (sim ? "" : "-") + em + (sim && (dia || porque) ? `|${dia}|${porque}` : ""));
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
    const agora = [Populacao.animais(), olhaSalvas(), ler(), guarda.ler("especies", {}).tag, hoje()]; if (pronto && agora.every((x, k) => x === visto[k])) return pronto; visto = agora;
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
    const soltos = gs.filter(g => !g.dietas.length).map(g => ({ ...g, l: g.l.filter(x => !g.feitos?.has(x) && !vale("a|" + x.g)) })).filter(g => g.l.length).map(g => ({ ...g, outras: [igual, parente].map(f => usadas.filter(x => x.sp.some(s => f(s, g.p))).map(x => x.d)).find(l => l.length) || [] }));
    const fora = g => vale("e|" + g.e) || vale("z|" + g.z) || vale(`ez|${g.e}|${g.z}`);
    const abertos = soltos.filter(g => !fora(g)), especies = new Map(); abertos.filter(g => !g.outras.length).forEach(g => especies.has(g.e) ? especies.get(g.e).push(g) : especies.set(g.e, [g]));
    // diz: a dieta diz esta espécie. semNome: não diz nenhuma do plantel ("Papagaios", sem o nome científico).
    const diz = (d, g) => cientificos(Especies.de(d)).some(s => igual(s, g.p)), semNome = d => !/\(/.test(Especies.de(d)) && !cientificos(Especies.de(d)).some(s => gZ.has(s.g));
    return pronto = { grupos: gs, diz, semNome, doTexto: t => { const sp = cientificos(t); const f = c => gs.filter(g => sp.some(s => c(s, g.p))).map(g => g.e), l = f(igual); return new Set(l.length ? l : f(parente)); }, especies: [...especies.values()], recintos: abertos.filter(g => g.outras.length), dietas: semAnimal.filter(x => !vale(x.k)) };
  }
  // As dietas em uso que já alcançam estes recintos: quem já come outra dieta aparece na escolha dos recintos (recintos.js).
  const comem = (es, z, menos) => [...new Set(confere().grupos.filter(g => g.z === z && es.includes(g.e)).flatMap(g => g.dietas))].filter(d => d.id !== menos);
  const semDieta = (es, z) => vale("z|" + z) || es.every(e => vale("e|" + e) || vale(`ez|${e}|${z}`) || (l => l.length > 0 && l.every(x => vale("a|" + x.g)))(confere().grupos.filter(g => g.e === e && g.z === z).flatMap(g => g.l))); // marcado: não recebe dieta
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
  const dmA = d => d.split("-").reverse().join("/"), idade = x => { const m = Populacao.meses(x); return m == null ? "" : m < 1 ? "menos de 1 mês" : m < 24 ? m === 1 ? "1 mês" : m + " meses" : Math.floor(m / 12) + " anos"; };
  const nomeDe = e => Populacao.comum(e) || e, daqui = m => { const d = new Date(), dia = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m); d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d.toLocaleDateString("sv"); };
  // O que estava aberto na lista, para voltar ao mesmo lugar.
  let ficou = null; const vista = () => $("#dlg").open && $("#dlg .atrib") ? { y: $("#dlg").scrollTop, abertas: [...document.querySelectorAll("#dlg .atrib details[data-p]")].filter(x => x.open).map(x => x.dataset.p) } : null;
  // Quem não recebe, por quê e até quando. gs: os grupos (espécie e recinto) da linha. Só estes animais: se chegar outro, o aviso aparece.
  function naoRecebe(gs, especie) {
    ficou = vista();
    const l = gs.flatMap(g => g.l), e = gs[0].e, z = gs[0].z, n = Populacao.conta(l), so = l.length === 1 ? "Só este animal" : `Só estes ${n}`;
    const quem = [especie && [["e|" + e], "A espécie toda", "Em qualquer recinto, também os que chegarem."], [l.map(x => "a|" + x.g), so, "Se chegar outro, o aviso aparece."], !especie && [[`ez|${e}|${z}`], `${nomeDe(e)}, neste recinto`, "Também os que chegarem."], gs.length === 1 && [["z|" + z], "Ninguém deste recinto", "Nenhuma espécie, também os animais que chegarem."]].filter(Boolean);
    let k = 0, m = "", dia = 0; const outro = el("input", { cls: "sel", "aria-label": "Qual motivo", placeholder: "Escreva o motivo", autocomplete: "off", maxlength: 80 });
    const chips = (rot, ops, qual, poe) => { const c = el("div", { cls: "chips", role: "group", "aria-label": rot }), pinta = () => [...c.children].forEach((b, i) => b.setAttribute("aria-pressed", String(ops[i][0] === qual()))); c.append(...ops.map(([v, t]) => el("button", { onclick: () => { poe(v); mostra(); } }, t))); c.pinta = pinta; return c; };
    const cM = chips("Motivo", [["Filhote", "Filhote"], ["Outro setor alimenta", "Outro setor alimenta"], ["Come a dieta de outro animal", "Come a dieta de outro animal"], ["outro", "Outro motivo"]], () => m, v => { if (v === m) { m = ""; return; } m = v; dia = v === "Filhote" ? 3 : 0; if (v === "outro") setTimeout(() => outro.focus(), 0); });
    const cD = chips("Voltar a avisar", [[1, "Em 1 mês"], [3, "Em 3 meses"], [6, "Em 6 meses"], [0, "Não avisar"]], () => dia, v => dia = v), quando = el("p", { cls: "muted" });
    function mostra() { cM.pinta(); cD.pinta(); outro.classList.toggle("hidden", m !== "outro"); quando.textContent = dia ? `O aviso volta em ${dmA(daqui(dia))}, se ainda não houver dieta.` : "O aviso não volta sozinho. Dá para desfazer em Já marcados."; }
    const guardaMarca = () => { const ks = quem[k][0], ok = marca(ks, true, dia ? daqui(dia) : "", (m === "outro" ? outro.value : m).replace(/[|\s]+/g, " ").trim()); tela(!ok ? "Não consegui guardar neste navegador. Nada mudou." : [`${nomeDe(e)}${especie ? "" : " em " + z}: não recebe dieta. `, el("button", { cls: "lnk", onclick: () => { marca(ks, false); tela("Desfeito."); } }, "Desfazer")]); };
    janela("Não recebe dieta", null, el("div", { cls: "corpo popu naoRec" }, el("h3", {}, Populacao.nomeE(e), `: ${n}`), el("p", { cls: "muted" }, lista([...new Set(gs.map(g => g.z))]), l.length <= 8 ? ". " + l.map(x => [x.a || x.i || x.g, idade(x)].filter(Boolean).join(", ")).join("; ") : ""),
      el("h4", {}, "Quem não recebe"), quem.map(([, t, s], i) => el("label", { cls: "chk" }, el("input", { type: "radio", name: "quemNao", checked: !i, onchange: () => k = i }), el("span", {}, el("b", {}, t), el("small", {}, s)))),
      el("h4", {}, "Motivo"), cM, outro, el("h4", {}, "Voltar a avisar"), cD, quando, el("div", { cls: "poFim" }, el("button", { cls: "btn", onclick: () => tela() }, "Cancelar"), el("button", { cls: "btn pri", "data-f": "naoRecebe", onclick: guardaMarca }, "Marcar"))), ["Falta atribuir", () => tela()]);
    mostra(); $("#dlg").scrollTop = 0;
  }
  // Põe o recinto em uma dieta que já existe. Quem entra: as espécies desse recinto ainda sem dieta que a pessoa deixar marcadas. A espécie que a dieta não diz entra no nome científico dela, senão o aviso continuaria.
  // A dieta abre com a mudança, e só vale depois de salva. zs: os outros recintos da mesma espécie, quando ela não tem dieta em nenhum.
  function aplicar(g, zs = []) {
    if ($("#dlg .atrib")) ficou = vista();
    const c = confere(), aqui = [...c.recintos, ...c.especies.flat()].filter(x => x.z === g.z), usadas = olhaSalvas().filter(d => !d.fora), dizR = d => d.recintos ? lista(d.recintos.map(x => x.r || x.a).filter(Boolean)) : d.recinto || "sem recinto";
    const daqui = usadas.filter(d => c.semNome(d) && (d.recintos ? d.recintos.map(x => x.z || x.r) : [d.recinto]).some(r => r && lugar(r, g.z))), suas = g.outras.filter(d => !daqui.includes(d));
    const vao = new Set(aqui.filter(x => x.e === g.e || daqui.length || x.outras.some(d => suas.includes(d)))), cabe = d => aqui.filter(x => vao.has(x) && c.diz(d, x)).length;
    const vai = d => {
      const l = aqui.filter(x => vao.has(x)), nesta = D.id === d.id && sujo; if (!l.length) return toast("Marque quem vai comer esta dieta."); if (!nesta && sujo && D.itens.length && !confirm("As mudanças da dieta aberta não foram salvas. Continuar mesmo assim?")) return;
      $("#dlg").close(); ficou = null; if (!nesta) abre(salvas().find(x => x.id === d.id)); if (D.id !== d.id) return; animalAberto = true;
      const de = new Set(l.flatMap(x => x.l.map(a => a.g))); Recintos.inclui(g.z, Populacao.lista(x => de.has(x.g)), l.filter(x => !c.diz(D, x)).map(x => ({ c: Populacao.comum(x.e), s: x.e }))); scrollTo(0, 0);
    };
    const op = (d, t) => el("button", { cls: "op", onclick: () => vai(d) }, el("b", {}, d.nome), t ? el("small", {}, t) : null, el("small", {}, [`Hoje em: ${dizR(d)}`, d.bancada && "Bancada " + d.bancada].filter(Boolean).join(" · ")));
    const achadas = el("div"), q = el("input", { type: "search", "aria-label": "Procurar outra dieta", placeholder: "Procurar outra dieta", autocomplete: "off", oninput: () => mostra() }), dietas = el("div");
    function mostra() {
      const l = q.value.trim() ? achaDietas(usadas, q.value).filter(d => !daqui.includes(d) && !suas.includes(d)) : [];
      dietas.replaceChildren(...daqui.map(d => op(d, "Já é deste recinto, mas está sem o nome científico. Ele entra junto.")), ...[...suas].sort((a, b) => cabe(b) - cabe(a) || alfabeto.compare(a.nome, b.nome)).map(d => op(d)));
      achadas.replaceChildren(...l.slice(0, 8).map(d => op(d)), q.value.trim() && !l.length ? el("p", { cls: "muted" }, "Nenhuma outra dieta em uso com esse nome.") : l.length > 8 ? el("p", { cls: "muted" }, `E mais ${l.length - 8}. Escreva mais uma parte do nome.`) : "");
    }
    mostra();
    janela("Aplicar uma dieta", null, el("div", { cls: "corpo popu naoRec" }, el("h3", {}, `Recinto ${g.z}`),
      zs.length > 1 ? el("div", { cls: "chips", role: "group", "aria-label": "Recinto" }, zs.map(x => el("button", { "aria-pressed": String(x === g), onclick: () => aplicar(x, zs) }, x.z))) : null,
      el("h4", {}, "Quem vai comer"), aqui.map(x => el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: vao.has(x), onchange: e => { e.target.checked ? vao.add(x) : vao.delete(x); mostra(); } }), el("span", {}, Populacao.conta(x.l), " de ", Populacao.nomeE(x.e)))),
      el("h4", {}, "Dieta"), el("p", { cls: "muted" }, "A dieta abre com a mudança, para você conferir, salvar e liberar."), dietas, q, achadas), ["Falta atribuir", () => tela()]);
    $("#dlg").scrollTop = 0;
  }
  function tela(recado) {
    Populacao.leComuns(); const c = confere(), v = vista() || ficou, y = v?.y || 0, abertas = v?.abertas || [], primeira = !v; ficou = null;
    const faz = (ks, sim, t) => { const ok = marca(ks, sim); tela(!ok ? "Não consegui guardar neste navegador. Nada mudou." : sim ? [t + " ", el("button", { cls: "lnk", onclick: () => { marca(ks, false); tela("Desfeito."); } }, "Desfazer")] : t); };
    const bot = (t, rot, ks, diz) => pode() ? el("button", { cls: "btn uso1", "aria-label": rot, onclick: () => faz(ks, true, diz) }, t) : null, lin = (a, b, ...bs) => el("div", { cls: "marca" }, el("div", {}, el("b", {}, a), el("small", {}, b)), ...bs);
    const parte = (p, t, nota, linhas, cheia = linhas.length <= 12) => linhas.length ? el("details", { cls: "poP", "data-p": p, open: primeira ? cheia || p !== "m" && [sp, rs, ds].filter(x => x.length).length === 1 : abertas.includes(p) }, el("summary", {}, `${t}: ${linhas.length}`), nota ? el("p", { cls: "muted" }, nota) : null, linhas) : null;
    const nome = nomeDe, nao = (gs, especie, rot) => pode() ? el("button", { cls: "btn uso1", "aria-label": rot + ": não recebe dieta", onclick: () => naoRecebe(gs, especie) }, "Não recebe dieta") : null, apl = gs => Acesso.formula() ? el("button", { cls: "btn aplD", "aria-label": `Aplicar uma dieta a ${nomeDe(gs[0].e)} em ${gs[0].z}`, onclick: () => aplicar(gs[0], gs) }, "Aplicar uma dieta") : null, ordem = (l, f) => [...l].sort((a, b) => alfabeto.compare(f(a), f(b)));
    const sp = ordem(c.especies, g => nome(g[0].e)).map(g => { const l = g.flatMap(x => x.l), z = ordem(g.map(x => x.z), x => x); return lin([Populacao.nomeE(g[0].e), ": " + Populacao.conta(l)], lista(z), nao(g, true, nome(g[0].e)), apl(ordem(g, x => x.z))); });
    const rs = ordem(c.recintos, g => g.z).map(g => lin([g.z, ": ", Populacao.conta(g.l), " de ", Populacao.nomeE(g.e)], `${g.outras.length > 1 ? "Dietas" : "Dieta"} em outro recinto: ${lista(g.outras.map(d => d.nome), 3)}`, nao([g], false, `${nome(g.e)} em ${g.z}`), apl([g])));
    const ds = ordem(c.dietas, x => x.d.nome).map(x => lin(x.d.nome, `Na dieta: ${x.r || "sem recinto"}. ${c.semNome(x.d) ? "A dieta está sem o nome científico" : `No ZIMS: ${x.onde.length ? lista(ordem(x.onde, z => z)) : "não tem este animal"}`}`, bot("Está certo", `${x.d.nome}, ${x.r}: está certo`, [x.k], `${x.d.nome}: marcada como certa.`)));
    const dietas = new Map(olhaSalvas().map(d => [d.id, d])), marcadas = Object.keys(certos()).filter(vale), diz = k => { const [t, a, b] = k.split("|"); return t === "e" ? [nome(a), "Espécie que não recebe dieta"] : t === "z" ? [a, "Recinto em que ninguém recebe dieta"] : t === "ez" ? [`${nome(a)} em ${b}`, "Marcado como certo"] : [dietas.get(a)?.nome || "Dieta apagada", `Marcada como certa em ${b || "sem recinto"}`]; };
    // Os animais marcados juntos voltam juntos.
    const bichos = new Map(Populacao.animais().map(x => [x.g, x])), porVez = new Map(); marcadas.filter(k => k.startsWith("a|")).forEach(k => { const v = certos()[k]; porVez.has(v) ? porVez.get(v).push(k) : porVez.set(v, [k]); });
    const extra = (t, v) => [t, motivo(v), ate(v) && "volta a avisar em " + dmA(ate(v))].filter(Boolean).join(" · "), linhasM = [...marcadas.filter(k => !k.startsWith("a|")).map(k => { const [a, b] = diz(k); return [[k], a, extra(b, certos()[k])]; }), ...[...porVez].map(([v, ks]) => { const l = ks.map(k => bichos.get(k.slice(2))).filter(Boolean); return [ks, l.length ? `${lista([...new Set(l.map(x => nomeDe(x.e)))])} em ${lista([...new Set(l.map(x => x.z))])}` : "Animal que saiu do plantel", extra(l.length ? `Só ${Populacao.conta(l)}` : "", v)]; })];
    const ms = ordem(linhasM, x => x[1]).map(([ks, a, b]) => lin(a, b, pode() ? el("button", { cls: "btn uso1", "aria-label": "Voltar a avisar sobre " + a, onclick: () => faz(ks, false, `${a}: volta a ser conferido.`) }, "Voltar a avisar") : null));
    janela("Plantel: o que falta atribuir", null, el("div", { cls: "corpo popu atrib" }, el("div", { cls: "recado", role: "status" }, recado), el("p", { cls: "muted" }, "Nada muda nas dietas sozinho. O número de animais não é conferido aqui." + (pode() ? "" : " Quem marca o que está certo é o responsável técnico.")),
      sp.length + rs.length + ds.length ? null : el("p", {}, "Tudo atribuído: todo animal do plantel tem dieta ou está marcado."),
      parte("r", "Recintos que a dieta não alcança", "A espécie tem dieta, mas nenhuma para este recinto. Aplique uma dieta ou marque quem não recebe.", rs), parte("d", "Dietas sem o animal no recinto", "O ZIMS não mostra a espécie no recinto da dieta. Pode ser mudança, escrita diferente ou ZIMS desatualizado.", ds), parte("e", "Espécies sem dieta", "Nenhuma dieta em uso diz esta espécie no nome científico. Aplique uma dieta ou marque quem não recebe.", sp), parte("m", "Já marcados", "", ms, false)), ["Plantel", () => Populacao.tela()]);
    $("#dlg").scrollTop = y;
  }
  return { ARQUIVO, confere, mesmoLugar, lugar, comem, semDieta, especiesDe, total, resumo, aviso, tela, marca, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
