"use strict";
// Plantel da instituição: os animais e os recintos que existem, enviados de tempos em tempos em Configurações, com o relatório do ZIMS (plantel.js lê o arquivo).
// É a lista única do sistema: a nutrição e, depois, o enriquecimento leem daqui. Por enquanto só é guardada e consultada: nenhuma dieta muda por causa dela.
// Fica em "Plantel.json", na pasta de dados. Nunca no repositório, que é público:
//   { versao: 1, em: quando foi enviado, arq: dia do arquivo (2026-12-30), nome: nome do arquivo, por: quem enviou, animais: [...], mudou, antes, data }.
//   animal: { g: GAN, o número que o animal leva a vida toda, i: número da casa, a: nome, e: nome científico, z: recinto, exatamente como no ZIMS, s: "M" ou "F", n: nascimento, m: idade em meses no dia do arquivo (só sem o nascimento), c: 1 se é um grupo (colônia), que o ZIMS não diz quantos animais tem, kg: último peso, em: dia da pesagem }.
//   mudou: a diferença para o envio anterior, que mostra o que mudou e permite desfazer: { primeira: true } ou { entraram: [g], sairam: [animais], mudaram: [{ g, de: { só os campos que mudaram, como eram } }] }. antes: { em, arq, nome, por } do envio anterior.
// O peso é para a nutrição: o enriquecimento não deve mostrá-lo (Lucas, 30/12/2026).
const Populacao = (() => {
  const ARQUIVO = "Plantel.json", TITULO = "Plantel: animais e recintos", SEMANA = 7, CAMPOS = ["i", "a", "e", "z", "s", "n", "m", "c", "kg", "em"];
  const ler = leitura("plantel", {}), animais = () => ler().animais || [], tem = () => animais().length > 0;
  const iso = t => t.toLocaleDateString("sv"), dm = d => d ? d.slice(0, 4) === iso(new Date()).slice(0, 4) ? `${d.slice(8)}/${d.slice(5, 7)}` : d.split("-").reverse().join("/") : "";
  // Dias inteiros desde o dia do arquivo.
  const dias = () => Math.max(0, Math.round((Date.parse(iso(new Date())) - Date.parse(ler().arq)) / 864e5)), velho = () => tem() && dias() >= SEMANA;
  const ha = n => n === 0 ? "de hoje" : n === 1 ? "de ontem" : `de ${dm(ler().arq)}, há ${n} dias`;
  const alfabeto = new Intl.Collator("pt", { numeric: true }), junto = (l, f) => { const m = new Map(); l.forEach(x => { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); }); return m; };
  const nRec = n => n === 1 ? "1 recinto" : nf(n) + " recintos", recintos = l => new Set(l.map(x => x.z));
  // "3 animais", "1 grupo" ou "3 animais e 1 grupo": de um grupo não se sabe o número.
  function conta(l) { const g = l.filter(x => x.c).length, n = l.length - g; return [n && (n === 1 ? "1 animal" : nf(n) + " animais"), g && (g === 1 ? "1 grupo" : nf(g) + " grupos")].filter(Boolean).join(" e ") || "nenhum animal"; }

  /* ---------- pasta de dados ---------- */
  const conteudo = () => { const { tag, pend, ...x } = ler(); return JSON.stringify({ versao: 1, ...x }); };
  // A cópia para os outros módulos (pasta Comum, nuvem.js): os animais de agora, sem o peso, que é só da nutrição, e sem a diferença para o envio anterior, que também traz pesos.
  const paraComum = () => { const c = ler(); return c.data && !c.pend ? JSON.stringify({ versao: 1, em: c.em, arq: c.arq, animais: animais().map(({ kg, em, ...x }) => x), data: c.data }) : ""; };
  // Vale o envio mais novo.
  function junta(la, tag) {
    if (!Array.isArray(la?.animais) || !la.animais.every(x => x && typeof x.g === "string" && typeof x.z === "string" && typeof x.e === "string")) throw new Error("formato");
    const c = ler(), { versao, ...x } = la; guarda.exige("plantel", c.pend && (c.data || "") > (la.data || "") ? { ...c, tag } : { ...x, tag });
  }
  function enviado(texto, tag) { guarda.exige("plantel", { ...ler(), tag, pend: conteudo() !== texto }); }
  function grava(o) {
    const { tag } = ler(); if (!guarda.por("plantel", { ...o, data: new Date().toISOString(), tag, pend: true })) return false;
    Nuvem.sincronizar(); return true;
  }

  /* ---------- o arquivo e a diferença ---------- */
  // Do que plantel.js lê para o que é guardado. Sem o número, não dá para saber quem é quem no envio seguinte.
  function arruma(l) {
    const m = new Map();
    l.filter(x => !x.morto).forEach(x => {
      const g = x.g || x.i; if (!g) throw new Error("O relatório precisa ter o número de cada animal (Animal GAN). Inclua essa coluna no ZIMS e tente de novo."); if (m.has(g)) return;
      m.set(g, Object.fromEntries(Object.entries({ g, i: x.i, a: x.a, e: x.especie, z: x.recinto, s: x.sexo, n: x.nasc, m: x.nasc ? null : x.meses, c: x.grupo ? 1 : 0, kg: x.kg, em: x.em }).filter(([k, v]) => ["g", "e", "z"].includes(k) || v != null && v !== "" && (v !== 0 || k === "m"))));
    });
    const r = [...m.values()]; if (!r.length) throw new Error("O relatório não tem nenhum animal."); if (!r.some(x => x.e)) throw new Error("O relatório precisa ter a espécie de cada animal (Scientific Name). Inclua essa coluna no ZIMS e tente de novo."); return r;
  }
  function compara(a, b) {
    const de = new Map(a.map(x => [x.g, x])), para = new Map(b.map(x => [x.g, x]));
    const mudaram = b.flatMap(x => { const y = de.get(x.g), k = y ? CAMPOS.filter(c => c !== "m" && x[c] !== y[c]) : []; return k.length ? [{ g: x.g, de: Object.fromEntries(k.map(c => [c, y[c] ?? null])) }] : []; }); // m anda sozinho com o tempo
    return { entraram: b.filter(x => !de.has(x.g)).map(x => x.g), sairam: a.filter(x => !para.has(x.g)), mudaram };
  }
  // A lista como era antes de mudou.
  function volta(l, { primeira, entraram, sairam, mudaram }) {
    if (primeira) return []; const novos = new Set(entraram), de = new Map(mudaram.map(x => [x.g, x.de]));
    return [...l.filter(x => !novos.has(x.g)).map(x => de.has(x.g) ? Object.fromEntries(Object.entries({ ...x, ...de.get(x.g) }).filter(([, v]) => v != null)) : x), ...sairam];
  }
  // Saiu gente demais de uma vez: costuma ser um relatório filtrado ou incompleto.
  const faltaMuito = (m, total) => !m.primeira && m.sairam.length >= 20 && m.sairam.length >= total / 20;

  /* ---------- nomes ---------- */
  // O nome comum vem das dietas, "Lhama (Lama glama)": o ZIMS só traz o científico e o nome em inglês.
  let comuns = new Map(); const especie = e => limpa(e).split(/\s+/).slice(0, 2).join(" ");
  const leComuns = () => { comuns = new Map(Especies.todas().flatMap(t => t.split(/,(?![^(]*\))/)).flatMap(t => { const m = /^([^(]+)\(([^)]+)\)/.exec(t.trim()); return m ? [[especie(m[2]), m[1].trim()]] : []; })); };
  const comum = e => comuns.get(especie(e)) || "", nomeE = e => comum(e) ? [comum(e), " ", el("i", {}, e)] : e ? el("i", {}, e) : "Sem espécie";
  const rotulo = x => x.a || x.i || x.g, peso1 = kg => peso(kg * 1000, kg < .1 ? .1 : 1), quem = l => l.length > 3 ? "" : l.map(rotulo).join(", ");
  function idade(x) {
    if (!x.n) return x.m == null ? "" : anos(x.m); const h = new Date(), [a, m, d] = x.n.split("-").map(Number); return anos(Math.max(0, (h.getFullYear() - a) * 12 + h.getMonth() + 1 - m - (h.getDate() < d ? 1 : 0)));
  }
  const anos = m => m >= 24 ? Math.floor(m / 12) + " anos" : m === 1 ? "1 mês" : m ? m + " meses" : "menos de 1 mês";

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo popu" }, ...f), quadro = l => el("div", { cls: "poN" }, l.map(([n, t]) => el("div", {}, el("b", {}, nf(n)), t)));
  const resumo = () => tem() ? `${conta(animais())} em ${nRec(recintos(animais()).size)}. Arquivo ${ha(dias())}` : "Ainda não enviado. A lista vem do ZIMS";
  // No alto da Visão geral do Painel, depois de uma semana.
  const aviso = () => velho() ? el("div", { cls: "aviso popuAv" }, el("b", {}, `O plantel não é atualizado há ${dias()} dias.`), ` O último arquivo do ZIMS é de ${dm(ler().arq)}. `, Acesso.aprova() ? el("button", { onclick: () => tela() }, "Atualizar agora") : "O responsável técnico atualiza em Configurações.") : null;

  // O que mudou, em partes que abrem e fecham. l: a lista de agora. Cada linha junta os animais da mesma espécie no mesmo recinto.
  function partes(m, l) {
    const para = new Map(l.map(x => [x.g, x])), lin = (a, b) => el("div", { cls: "marca" }, el("div", {}, el("b", {}, a), b ? el("small", {}, b) : null));
    const parte = (t, linhas, nota) => linhas.length ? el("details", { cls: "poP", open: linhas.length <= 12 }, el("summary", {}, t), nota ? el("p", { cls: "muted" }, nota) : null, linhas.map(f => f())) : null;
    const grupos = (v, k) => [...junto(v, k).values()].sort((a, b) => alfabeto.compare(a[0].z, b[0].z)), novos = m.entraram.map(g => para.get(g)).filter(Boolean), mud = m.mudaram.map(({ g, de }) => ({ ...para.get(g), de })).filter(x => x.g);
    const poe = v => grupos(v, x => x.z + "|" + x.e).map(q => () => lin([nomeE(q[0].e), ": " + conta(q)], [q[0].z || "Sem recinto", quem(q)].filter(Boolean).join(" · ")));
    const troca = mud.filter(x => "z" in x.de), pesos = mud.filter(x => "kg" in x.de || "em" in x.de), outros = mud.filter(x => ["i", "a", "e", "s", "n", "c"].some(k => k in x.de)), OUTRO = { i: "número", a: "nome", e: "espécie", s: "sexo", n: "nascimento", c: "grupo ou indivíduo" };
    const antes = recintos(volta(l, m)), agora = recintos(l), novosR = [...agora].filter(z => !antes.has(z)).sort(alfabeto.compare), vazios = [...antes].filter(z => !agora.has(z)).sort(alfabeto.compare);
    return [parte(`Entraram: ${conta(novos)}`, poe(novos)), parte(`Saíram: ${conta(m.sairam)}`, poe(m.sairam)),
      parte(`Trocaram de recinto: ${conta(troca)}`, grupos(troca, x => [x.de.z, x.z, x.e].join("|")).map(q => () => lin([nomeE(q[0].e), ": " + conta(q)], [`${q[0].de.z || "Sem recinto"} → ${q[0].z || "Sem recinto"}`, quem(q)].filter(Boolean).join(" · ")))),
      parte(`Recintos novos: ${novosR.length}`, novosR.map(z => () => lin(z || "Sem recinto"))), parte(`Recintos que ficaram vazios: ${vazios.length}`, vazios.map(z => () => lin(z || "Sem recinto"))),
      parte(`Pesos novos: ${pesos.length}`, pesos.sort((a, b) => alfabeto.compare(a.z, b.z)).map(x => () => lin([rotulo(x), ", ", nomeE(x.e)], `${"kg" in x.de ? `${x.de.kg ? "de " + peso1(x.de.kg) + " para " : ""}${x.kg ? peso1(x.kg) : "nenhum"}` : peso1(x.kg) + ", o mesmo peso"}${x.em ? `, pesado em ${dm(x.em)}` : ""} · ${x.z}`)), "Só aviso. A quantidade da dieta não muda sozinha."),
      parte(`Outros dados corrigidos: ${conta(outros)}`, outros.map(x => () => lin([rotulo(x), ", ", nomeE(x.e)], `${Object.keys(OUTRO).filter(k => k in x.de).map(k => OUTRO[k]).join(", ")} · ${x.z}`)))].filter(Boolean);
  }

  const botaoArquivo = (t, diz, pri = true) => { // o arquivo é lido aqui mesmo, no navegador
    const inp = el("input", { type: "file", accept: ".xls,.xlsx", cls: "hidden", "aria-label": "Arquivo do ZIMS", onchange: async e => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return; diz("Lendo o arquivo…"); await new Promise(r => setTimeout(r, 30));
      try { const l = arruma(await Plantel.ler(await f.arrayBuffer())); if (inp.isConnected) confere({ l, nome: f.name, arq: iso(new Date(Math.min(f.lastModified || Date.now(), Date.now()))) }); } catch (x) { diz(x.message || "Não consegui ler este arquivo."); }
    } });
    return [el("button", { cls: "btn" + (pri ? " pri" : ""), onclick: () => inp.click() }, t), inp];
  };

  // Antes de gravar: o que vai mudar. novo: { l, nome, arq }.
  function confere(novo, recado) {
    leComuns(); const base = ler(), primeira = !tem(), m = primeira ? { primeira: true } : compara(animais(), novo.l), muito = faltaMuito(m, animais().length), nada = !primeira && !m.entraram.length && !m.sairam.length && !m.mudaram.length, g = novo.l.filter(x => x.c).length, diz = el("div", { cls: "recado", role: "status" }, recado);
    const aplica = () => {
      if (ler().data !== base.data) return confere(novo, "O plantel foi atualizado em outro computador neste intervalo. Confira de novo.");
      const { em, arq, nome, por } = base;
      if (!grava({ em: new Date().toISOString(), arq: novo.arq, nome: novo.nome, por: Nuvem.quem(), animais: novo.l, mudou: m, ...(!primeira && { antes: { em, arq, nome, por } }) })) return diz.replaceChildren("Não coube na memória deste navegador. Nada mudou.");
      tela("Plantel atualizado.");
    };
    const fim = el("div", { cls: "poFim preso" }, el("button", { cls: "btn", onclick: () => tela() }, "Cancelar"), el("button", { cls: "btn pri", "data-f": "confirma", onclick: () => {
      if (!muito) return aplica(); const p = pergunta([el("b", {}, `Tirar ${conta(m.sairam)} do plantel?`), " Se o arquivo estiver incompleto, cancele e gere o relatório de novo no ZIMS."], "Atualizar mesmo assim", aplica, () => p.replaceWith(fim)); fim.replaceWith(p); focaPergunta(p);
    } }, primeira ? "Confirmar e guardar" : "Confirmar e atualizar"));
    janela(primeira ? "Plantel: conferir o arquivo" : "Plantel: o que mudou", null, corpo(diz, el("p", { cls: "muted" }, `${novo.nome}, de ${dm(novo.arq)}. ${primeira ? "" : "Comparado com o arquivo de " + dm(base.arq) + ". "}Nenhuma dieta muda com esta atualização.`),
      !primeira && novo.arq < base.arq ? el("div", { cls: "aviso" }, `Este arquivo é mais antigo que o que está em uso, de ${dm(base.arq)}.`) : null,
      muito ? el("div", { cls: "aviso" }, el("b", {}, `Faltam ${conta(m.sairam)} neste arquivo.`), " Ele pode estar incompleto ou ter só uma parte do plantel.") : null,
      primeira ? [quadro([[novo.l.length - g, "animais"], [recintos(novo.l).size, "recintos"], [new Set(novo.l.map(x => x.e)).size, "espécies"]]), g ? el("p", {}, `E mais ${g === 1 ? "1 grupo" : g + " grupos"}, como as colônias. O ZIMS não diz quantos animais há em cada um.`) : null]
        : nada ? el("p", {}, "Nada mudou desde o último arquivo. Confirme para registrar a data.") : [quadro([[m.entraram.length, "entrou", "entraram"], [m.sairam.length, "saiu", "saíram"], [m.mudaram.filter(x => "z" in x.de).length, "trocou de recinto", "trocaram de recinto"]].map(([n, um, t]) => [n, n === 1 ? um : t])), partes(m, novo.l)], fim), [TITULO.split(":")[0], () => tela()]);
    $("#dlg").scrollTop = 0;
  }

  let por = "z"; // a consulta: por recinto ou por espécie
  function tela(recado) {
    leComuns(); const c = ler(), diz = el("div", { cls: "recado", role: "status" }, recado), dizT = t => diz.replaceChildren(t), mostra = () => janela(TITULO, null, corpo(diz, partesTela()));
    const desfaz = () => {
      const p = pergunta([el("b", {}, c.antes ? `Voltar ao arquivo de ${dm(c.antes.arq)}?` : "Tirar o plantel do sistema?"), c.antes ? " O arquivo de agora sai." : " Você pode enviar o arquivo de novo."], "Desfazer", () => {
        if (ler().data !== c.data) return tela("O plantel foi atualizado em outro computador neste intervalo."); tela(grava({ ...c.antes, animais: volta(animais(), c.mudou) }) ? "Desfeito." : "Não consegui guardar neste navegador. Nada mudou.");
      }, () => p.replaceWith(acoes)); acoes.replaceWith(p); focaPergunta(p);
    };
    const acoes = el("div", { cls: "poFim" }, c.mudou && !c.mudou.primeira ? el("button", { cls: "btn", onclick: () => janela("Plantel: última atualização", null, corpo(el("p", { cls: "muted" }, `Arquivo de ${dm(c.arq)} comparado com o de ${dm(c.antes?.arq)}.`), partes(c.mudou, animais()).concat(c.mudou.entraram.length + c.mudou.sairam.length + c.mudou.mudaram.length ? [] : el("p", {}, "Nada mudou."))), ["Plantel", () => tela()]) }, "Ver o que mudou") : null, c.mudou ? el("button", { cls: "btn", onclick: desfaz }, "Desfazer o último envio") : null, botaoArquivo("Enviar arquivo novo", dizT));
    function partesTela() {
      if (!tem()) return [el("p", {}, "A lista de animais e recintos da instituição, para todas as partes do sistema. No ZIMS, gere o relatório de animais em Excel e envie aqui, de preferência uma vez por semana."), el("p", { cls: "muted" }, "O relatório precisa ter: Animal GAN, Scientific Name, Current Enclosure e Age. Se tiver, o sistema usa também nome, número, sexo, nascimento e peso."), el("div", { cls: "poFim" }, botaoArquivo("Escolher o arquivo do ZIMS", dizT))];
      const l = animais(), g = l.filter(x => x.c).length;
      return [velho() ? el("div", { cls: "aviso" }, el("b", {}, `O plantel não é atualizado há ${dias()} dias.`), " Envie um arquivo novo do ZIMS.") : null,
        quadro([[l.length - g, "animais"], [recintos(l).size, "recintos"], [new Set(l.map(x => x.e)).size, "espécies"]]),
        el("p", { cls: "muted" }, `${g ? `E mais ${g === 1 ? "1 grupo" : g + " grupos"}, sem o número de animais no ZIMS. ` : ""}Arquivo ${ha(dias())}${c.por ? `, enviado por ${c.por}` : ""}.`), Atribuir.total() ? el("button", { cls: "op cfg poFalta", onclick: () => Atribuir.tela() }, icone("conferir", "28"), el("span", {}, el("b", {}, "Falta atribuir"), el("small", {}, Atribuir.resumo())), icone("seta", "20")) : el("button", { cls: "lnk", onclick: () => Atribuir.tela() }, "Tudo atribuído. Ver o que está marcado"), acoes, consulta(l)];
    }
    mostra(); $("#dlg").scrollTop = 0;
  }

  function consulta(l) {
    const txts = new Map(l.map(x => [x, palavras([x.z, x.e, comum(x.e), x.a, x.i, x.g].filter(Boolean).join(" "))])), lista = el("div"), q = el("input", { type: "search", "aria-label": "Procurar no plantel", placeholder: "Procurar recinto, espécie ou animal", autocomplete: "off", oninput: () => mostra() });
    const linha = (x, sim) => el("div", { cls: "marca" + (sim ? " ach" : "") }, el("div", {}, el("b", {}, x.c ? `Grupo ${rotulo(x)}` : rotulo(x)), el("small", {}, por === "z" ? nomeE(x.e) : x.z || "Sem recinto", [x.s === "M" ? "macho" : x.s === "F" ? "fêmea" : "", idade(x), x.a && x.i].filter(Boolean).map(t => " · " + t))), x.kg ? el("small", { cls: "poKg" }, el("b", {}, peso1(x.kg)), x.em ? "em " + dm(x.em) : "sem data") : null);
    // Os animais só são desenhados quando a parte é aberta: são milhares.
    function parte([k, v], achou, abre) {
      const dentro = el("div"), ordem = [...v].sort((a, b) => achou.has(b) - achou.has(a) || alfabeto.compare(comum(a.e) || a.e, comum(b.e) || b.e) || alfabeto.compare(rotulo(a), rotulo(b))), destaca = achou.size && !v.every(x => achou.has(x));
      const enche = (n = 50) => dentro.replaceChildren(...ordem.slice(0, n).map(x => linha(x, destaca && achou.has(x))), ordem.length > n ? el("button", { cls: "lnk", onclick: () => enche(Infinity) }, `Mostrar os outros ${ordem.length - n}`) : "");
      const sub = por === "z" ? [...junto(v, x => x.e)].sort((a, b) => b[1].length - a[1].length).map(([e]) => comum(e) || e || "Sem espécie") : [...recintos(v)].sort(alfabeto.compare).map(z => z || "Sem recinto");
      const d = el("details", { cls: "poP", ontoggle: () => { if (d.open && !dentro.firstChild) enche(); } }, el("summary", {}, por === "z" ? k || "Sem recinto" : nomeE(k), el("small", {}, `${conta(v)} · ${sub.slice(0, 4).join(", ")}${sub.length > 4 ? ` e mais ${sub.length - 4}` : ""}`)), dentro); if (abre) { d.open = true; enche(); } return d;
    }
    function mostra() {
      const p = palavras(q.value), achou = new Set(p.length ? l.filter(x => p.every(w => txts.get(x).some(t => t.startsWith(w)))) : []), nome = k => por === "z" ? k : comum(k) || k;
      const gs = [...junto(l, x => x[por])].filter(([, v]) => !p.length || v.some(x => achou.has(x))).sort((a, b) => alfabeto.compare(nome(a[0]), nome(b[0])));
      lista.replaceChildren(p.length ? el("p", { cls: "muted" }, gs.length ? por === "z" ? nRec(gs.length) : gs.length === 1 ? "1 espécie" : gs.length + " espécies" : "Nada encontrado.") : "", ...gs.map(x => parte(x, achou, p.length && gs.length <= 2)));
    }
    const chips = el("div", { cls: "chips", role: "group", "aria-label": "Organizar" }, [["z", "Por recinto"], ["e", "Por espécie"]].map(([k, t]) => el("button", { "aria-pressed": String(por === k), onclick: e => { por = k; [...chips.children].forEach(b => b.setAttribute("aria-pressed", String(b === e.target))); mostra(); } }, t)));
    mostra(); return [el("h3", {}, "Consultar"), q, chips, lista];
  }
  // O plantel como a lista que plantel.js lê do arquivo: serve à escolha dos recintos na dieta. A idade é a de hoje.
  const mesesDe = x => { if (!x.n) return x.m ?? null; const [a, m, d] = x.n.split("-"), h = new Date(); return Math.max(0, (h.getFullYear() - a) * 12 + h.getMonth() + 1 - m - (h.getDate() < +d ? 1 : 0)); };
  const comoArquivo = (f = () => true) => animais().filter(f).map(x => ({ especie: x.e, recinto: x.z, meses: mesesDe(x), ...(x.i && { i: x.i }), ...(x.a && { a: x.a }), ...(x.kg && { kg: x.kg }), ...(x.em && { em: x.em }), ...(x.c && { grupo: true }) }));
  return { ARQUIVO, tem, lista: comoArquivo, meses: mesesDe, dia: () => ler().arq || "", animais, conta, comum, nomeE, leComuns, resumo, aviso, velho, tela, compara, volta, conteudo, paraComum, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
