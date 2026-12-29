"use strict";
// Dietas padrão: modelos sem animal nem recinto, para começar uma dieta nova. Não são dietas: não entram em Minhas dietas, na bancada nem no histórico.
// Ficam em um arquivo só, na pasta de dados: { versao: 1, dietas: [{ id, nome, data, padrao: true, e os campos de uma dieta }], apagadas: { id: data } }.
// O peso da padrão serve só para ver e ajustar as quantidades dela; a dieta nova pede o peso do animal e calcula tudo de novo.
// A dieta nova guarda de onde veio: origem { id, nome, kcal, base }. base é a padrão como estava quando a dieta foi feita ou no último Ciente.
// Quando a padrão muda, ela fica diferente da base, e a dieta aparece para conferir. Nada muda na dieta sem o Ciente do formulador, e a bancada só recebe quando ela é liberada de novo.
// Na refeição, porAnimal: uma vasilha para cada animal. Na dieta nova, as vasilhas acompanham o número de animais até alguém digitar outro número.
const Padroes = (() => {
  const ARQUIVO = "Dietas-padrao.json";
  const tudo = () => ({ dietas: [], apagadas: {}, ...guarda.ler("padroes", {}) }), porNome = l => [...l].sort((a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }));
  const lista = leitura("padroes", {}, m => porNome((m.dietas || []).map(renomeia))), acha = id => lista().find(x => x.id === id);

  /* ---------- pasta de dados ---------- */
  const conteudo = () => { const { dietas, apagadas } = tudo(); return JSON.stringify({ versao: 1, dietas, apagadas }, null, 1); };
  // Em cada padrão vale a alteração mais recente, e apagar também é uma alteração. Se algo daqui for mais novo, fica para enviar.
  function junta(la, tag) {
    if (!Array.isArray(la?.dietas) || la.dietas.some(d => !d.id || !d.nome || !Array.isArray(d.itens))) throw new Error("formato");
    const m = tudo(), apagadas = { ...la.apagadas }, por = new Map(la.dietas.map(d => [d.id, d])); let pend = false;
    for (const d of m.dietas) if (!((por.get(d.id)?.data || "") >= (d.data || "")) && !((apagadas[d.id] || "") >= (d.data || ""))) { por.set(d.id, d); pend = true; }
    for (const [id, em] of Object.entries(m.apagadas)) if (em > (apagadas[id] || "")) { apagadas[id] = em; pend = true; }
    const dietas = [...por.values()].filter(d => !(apagadas[d.id] > (d.data || "")));
    if (!guarda.por("padroes", { dietas, apagadas, pend, tag })) throw new Error("sem espaço");
    const nova = D.padrao && !sujo && acha(D.id); if (nova && essencia(nova) !== essencia(D)) abre(nova); else pedeDesenho();
  }
  function enviado(texto, tag) { guarda.por("padroes", { ...tudo(), tag, pend: conteudo() !== texto }); }
  function grava(muda) {
    const m = tudo(); muda(m); m.pend = true;
    if (!guarda.por("padroes", m)) { toast("Não consegui salvar neste navegador."); return false; }
    Nuvem.sincronizar(); return true;
  }

  /* ---------- da dieta para a padrão, e da padrão para a dieta ---------- */
  // O que é do animal, e não da dieta.
  const DO_ANIMAL = ["animal", "bloco", "recintos", "individual", "plantel", "ficha", "elaborada", "fora", "origem", "padrao", "saiuDe", "semEtiqueta"];
  const semAnimal = d => { semGuardados(d); DO_ANIMAL.forEach(k => delete d[k]); return Object.assign(d, { id: Date.now().toString(36), animais: 1, setor: "", recinto: "", vet: false }); };
  function deDieta(x) {
    const d = arruma(x), n = +d.animais || 1, sps = (d.especie || "").split(/\),\s*/);
    d.refeicoes.forEach(o => { if (o.porAnimal || n > 1 && +o.vasilhas === n) { o.porAnimal = true; o.vasilhas = 1; } });
    Manejo.diretosPorAnimal(d, n);
    if (d.ficha) delete d.racaoVista; // como em Copiar a atual
    semAnimal(d); d.padrao = true; if (sps.length === 1 && d.especie) d.nome = d.especie.replace(/\s*\(.*/, "");
    return d;
  }
  function paraDieta(p) {
    const d = arruma(p); semAnimal(d);
    d.itens.forEach(i => delete i.revisto); // o peso muda, e o arredondamento precisa ser visto de novo
    return Object.assign(d, { nome: "", peso: "", kcalFixa: "", origem: origemDe(p) }) && Nomes.acerta(d);
  }
  const origemDe = p => { const d = arruma(p); return { id: p.id, nome: p.nome, ...(+d.kcalFixa > 0 && { kcal: +d.kcalFixa }), base: Object.fromEntries([...DA_PADRAO, "refeicoes", "itens"].map(k => [k, structuredClone(d[k])])) }; };

  /* ---------- a padrão mudou ---------- */
  const DA_PADRAO = ["especie", "bancada", "taxa", "tmb", "ajuste", "modelo", "recom", "precisao", "obs", "nuts", "ordem"];
  const NOMES_CAMPO = { especie: "espécie", bancada: "bancada", taxa: "gasto de energia", tmb: "taxa basal", ajuste: "ajuste de energia", modelo: "fórmula de energia", recom: "recomendação de nutrientes", precisao: "precisão da balança", obs: "observações", nuts: "nutrientes à vista", ordem: "ordem dos itens" };
  const DO_PREPARO_ITEM = ["corte", "tratador", "gUn", "un", "med", "presas", "precisao"], DOS_DIAS = ["grade", "parte", "vespera"], j = JSON.stringify, prod = i => Marcas.produto(i.alimento);
  // A dieta em partes que se comparam sozinhas. Marcas do mesmo produto contam como iguais: a troca de marca tem a tela dela.
  const composto = d => j(d.itens.map(i => [prod(i), +(+i.inc || 0).toFixed(3), +i.come || 100]).sort());
  const horarios = (d, so) => comDieta(d, () => j([d.refeicoes.map(o => [o.tipo || "", o.prep || "", o.oferta || ""]), d.itens.filter(i => so.has(prod(i))).map(i => [prod(i), Manejo.grade(i), (Manejo.partes(i) || []).map(v => +v.toFixed(3)), i.vespera || []]).sort()]));
  // Os alimentos em quantidade digitada, refeição por refeição.
  const diretos = d => j(d.refeicoes.map((o, k) => [o, k]).filter(([o]) => o.tipo || o.diretos?.length).map(([o, k]) => [o.tipo ? "" : k, (o.diretos || []).map(i => [prod(i), i.g || 0, !!i.grupo, i.dias, i.corte || "", !!i.vespera, !!i.tratador])]));
  const poeDiretos = (de, em) => { if (de?.diretos) em.diretos = structuredClone(de.diretos); else delete em.diretos; };
  const preparo = i => j(DO_PREPARO_ITEM.map(k => i[k] || "")), vasos = o => o.porAnimal ? "a" : +o.vasilhas || 1;
  const emComum = (...l) => new Set(l[0].itens.map(prod).filter(p => l.every(d => d.itens.some(i => prod(i) === p))));
  const cheia = b => Manejo.normaliza({ ...nova(), ...structuredClone(b) });
  // Junta a dieta x com a padrão p. O que a padrão mudou entra; o que foi ajustado à mão na dieta fica como está.
  // Devolve nada, se a padrão não mudou desde a base, ou { d: a dieta como ficaria, fica: [partes ajustadas à mão que a padrão também mudou] }.
  function junta3(x, p) {
    if (!x.origem?.base || !p) return null;
    const b = cheia(x.origem.base), n = arruma(p), d = arruma(x), fica = []; let mudou = false, refaz = false;
    // Para cada parte: mudou na padrão? Se sim, entra, a menos que a dieta já esteja igual ou tenha sido ajustada.
    const entra = (vb, vn, vd, nome) => { if (vb === vn) return false; mudou = true; if (vd === vn) return false; if (vd === vb) return true; fica.push(nome); return false; };
    for (const k of DA_PADRAO) if (entra(j(b[k] ?? ""), j(n[k] ?? ""), j(d[k] ?? ""), NOMES_CAMPO[k])) d[k] = structuredClone(n[k]);
    const comp = entra(composto(b), composto(n), composto(d), "composição");
    const mesmoTanto = b.refeicoes.length === n.refeicoes.length && d.refeicoes.length === n.refeicoes.length, bn = emComum(b, n), bd = emComum(b, d);
    let dias = horarios(b, bn) !== horarios(n, bn) && entra(horarios(b, bn), horarios(n, bn), horarios(d, bn) === horarios(b, bn) || horarios(d, bd) === horarios(b, bd) ? horarios(b, bn) : horarios(d, bn), "refeições, dias e horários");
    // Alimento que só existe nesta dieta não tem lugar em outro número de refeições.
    if (dias && !mesmoTanto && !comp && d.itens.some(i => !n.itens.some(y => prod(y) === prod(i)))) { dias = false; fica.push("refeições, dias e horários"); }
    const antes = d.itens, comD = i => antes.find(y => prod(y) === prod(i)), comB = i => b.itens.find(y => prod(y) === prod(i));
    const refB = d.refeicoes, DIR = "alimentos em quantidade fixa", dir = diretos(b) !== diretos(n) && entra(diretos(b), diretos(n), diretos(d), DIR);
    if (dir && !dias) { const { par } = Historico.pares(n.refeicoes, d.refeicoes); n.refeicoes.forEach((o, k) => { if (par[k] != null) poeDiretos(o, d.refeicoes[par[k]]); else if (o.diretos) fica.push(DIR); }); }
    if (dias) {
      const { par } = Historico.pares(b.refeicoes, n.refeicoes);
      d.refeicoes = n.refeicoes.map((o, z) => { const k = par.indexOf(z), de = k >= 0 && refB[k], r = structuredClone(o); delete r.semEtiqueta; if (de && de.semEtiqueta) r.semEtiqueta = true; if (de && !dir) poeDiretos(de, r); if (de && vasos(de) !== vasos(b.refeicoes[k])) { r.vasilhas = de.vasilhas; if (de.porAnimal) r.porAnimal = true; else delete r.porAnimal; } else if (r.porAnimal) r.vasilhas = d.recintos ? 1 : +d.animais || 1; return r; });
    }
    // Vasilhas: só as que a dieta não mudou.
    if (!dias && mesmoTanto) d.refeicoes.forEach((o, k) => { const y = n.refeicoes[k], z = b.refeicoes[k]; if (vasos(y) === vasos(z)) return; mudou = true; if (vasos(o) !== vasos(z)) { if (vasos(o) !== vasos(y)) fica.push("vasilhas"); return; } if (y.porAnimal) { o.porAnimal = true; o.vasilhas = d.recintos ? 1 : +d.animais || 1; } else { delete o.porAnimal; o.vasilhas = y.vasilhas; } });
    const poe = (de, em, ks) => ks.forEach(k => { if (de[k] == null) delete em[k]; else em[k] = structuredClone(de[k]); });
    if (comp) { refaz = true; d.itens = n.itens.map(i => { const y = comD(i), z = structuredClone(i); if (!y) { if (!dias && d.refeicoes.length !== n.refeicoes.length) DOS_DIAS.forEach(k => delete z[k]); return z; } return { ...structuredClone(y), inc: i.inc, come: i.come }; }); }
    if (dias) { refaz = true; d.itens.forEach(i => { const y = n.itens.find(y => prod(y) === prod(i)); if (y) poe(y, i, DOS_DIAS); }); }
    for (const i of d.itens) {
      const y = n.itens.find(y => prod(y) === prod(i)), z = comB(i), w = comD(i); if (!y || !z || !w) continue;
      if (entra(preparo(z), preparo(y), preparo(w), "preparo de " + comDieta(d, () => Manejo.nomeItem(i)))) { poe(y, i, DO_PREPARO_ITEM); refaz = true; }
    }
    if (refaz) d.itens.forEach(i => delete i.revisto);
    if ((x.origem.kcal || 0) !== (+n.kcalFixa || 0)) { mudou = true; fica.push("kcal pré-definida"); }
    Nomes.acerta(d); return mudou ? { d: comDieta(d, () => Manejo.normaliza(d)), fica: [...new Set(fica)] } : null;
  }
  const mudancas = x => x.origem && !x.fora ? junta3(x, acha(x.origem.id)) : null;
  const aConferir = id => salvas().filter(x => (!id || x.origem?.id === id) && mudancas(x));
  // Ciente: a mudança entra na dieta. Manter: a dieta não muda. Nos dois casos ela passa a comparar com a padrão de agora.
  function resolve(x, aceita, depois) {
    if (D.id === x.id && sujo) return depois("Esta dieta está aberta com mudanças não salvas. Salve antes.");
    const antes = salvas().find(y => y.id === x.id), m = antes && mudancas(antes); if (!m) return depois();
    const agora = new Date().toISOString(), poe = d => { if (!trocaNaLista(x.id, y => [{ ...d, od: y.od, fora: y.fora, data: new Date().toISOString(), pend: true }])) { toast("Não consegui salvar neste navegador."); return false; } if (D.id === x.id) abre(salvas().find(y => y.id === x.id)); Nuvem.sincronizar(); return true; };
    const muda = aceita && essencia(m.d) !== essencia(antes);
    if (!poe({ ...(muda ? { ...m.d, elaborada: agora } : antes), origem: origemDe(acha(x.origem.id)) })) return;
    depois(muda ? `${x.nome}: atualizada.${antes.ficha ? " Libere de novo para a bancada receber." : ""}` : `${x.nome}: ficou como estava.`, () => poe(antes));
  }
  // Recado dentro da janela, com Desfazer: o do pé da tela fica atrás dela.
  const recado = (t, desfaz) => el("div", { cls: "recado", role: "status" }, t ? [t, " ", desfaz && el("button", { cls: "lnk", onclick: desfaz }, "Desfazer")] : null);
  // As dietas feitas de uma padrão (ou de todas) que esperam o Ciente.
  function telaMudou(id) {
    const corpo = el("div", { cls: "corpo" }), p = id && acha(id);
    const mostra = (t, desfaz) => {
      const l = aConferir(id);
      corpo.replaceChildren(recado(t, desfaz && (() => { desfaz(); mostra(); })), el("p", { cls: "muted" }, l.length ? "Com o Ciente, a mudança entra na dieta. A bancada só recebe quando você liberar de novo." : "Nenhuma dieta esperando o seu Ciente."),
        ...l.map(x => { const m = mudancas(x), lin = Historico.compara(x, m.d), nada = essencia(m.d) === essencia(x); return el("div", { cls: "mudouP" }, el("b", {}, x.nome), el("small", {}, [!id && "Padrão: " + acha(x.origem.id).nome, Recintos.onde(x), Recintos.setores(x).join(", ")].filter(Boolean).join(" · ")),
          lin.length ? el("ul", {}, lin.map(t => el("li", {}, t))) : el("p", {}, nada ? "Nada muda nesta dieta." : "Mudam só as observações ou os nutrientes à vista."),
          m.fica.length ? el("div", { cls: "ficaP" }, `Fica como está nesta dieta, porque ela tem ajuste próprio: ${m.fica.join(", ")}.`) : null,
          el("div", { cls: "resp" }, el("button", { cls: "btn pri", "aria-label": "Ciente em " + x.nome, onclick: () => resolve(x, true, mostra) }, "Ciente"), nada ? null : el("button", { cls: "btn", "aria-label": `Manter ${x.nome} como está`, onclick: () => resolve(x, false, mostra) }, "Manter como está"))); }),
        el("div", { cls: "chips" }, el("button", { onclick: () => $("#dlg").close() }, l.length ? "Conferir depois" : "Pronto")));
    };
    mostra(); janela(p ? `A padrão ${p.nome} mudou` : "Dietas padrão que mudaram", null, corpo);
  }
  const comeca = d => { abre(d); animalAberto = true; sujo = true; desenha(); scrollTo(0, 0); };
  function usa(p) { comeca(paraDieta(p)); $('[data-f="nome"]').focus({ preventScroll: true }); }
  function criaDe(d) { comeca(deDieta(d)); toast("Confira o nome e as observações, e salve a dieta padrão."); }
  function salva() {
    const igual = lista().find(x => x.id !== D.id && limpa(x.nome) === limpa(D.nome));
    if (igual) { animalAberto = true; desenha(); $('[data-f="nome"]').focus(); return toast(`Já existe a dieta padrão ${igual.nome}. Use outro nome.`); }
    const d = { ...structuredClone(D), data: new Date().toISOString() };
    if (!grava(m => { m.dietas = [d, ...m.dietas.filter(x => x.id !== d.id)]; delete m.apagadas[d.id]; })) return;
    sujo = false; guarda.por("rascunho", D); desenha(); toast(`Dieta padrão ${D.nome} salva.`); if (aConferir(D.id).length) telaMudou(D.id); return true;
  }

  /* ---------- telas ---------- */
  const perde = () => sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?");
  const sai = f => () => { if (perde()) return; $("#dlg").close(); f(); };
  const comum = d => (d.especie || "").replace(/\s*\([^)]*\)/g, "").trim();
  const resumo = d => [limpa(comum(d)) !== limpa(d.nome) && comum(d), CATS.filter(c => d.itens.some(i => i.inc > 0 && ALIM[i.alimento]?.["Grupo alimentar"] === c.id)).map(c => c.nome).join(", ")].filter(Boolean).join(" · ");
  const vazia = () => ({ ...nova(), padrao: true });
  // + Nova dieta: em branco ou a partir de uma padrão. Sem nenhuma padrão, abre direto em branco. Quem chama já perguntou sobre o que não foi salvo.
  function novaDieta() {
    const l = lista(); if (!l.length) return abre(nova());
    const vai = f => () => { $("#dlg").close(); f(); }, achadas = el("div"), q = el("input", { type: "search", placeholder: "Procurar uma dieta padrão", "aria-label": "Procurar uma dieta padrão", autocomplete: "off", oninput: () => mostra() });
    const mostra = () => { const p = palavras(q.value), r = l.filter(d => { const t = palavras(d.nome + " " + (d.especie || "")); return p.every(x => t.some(w => w.startsWith(x))); });
      achadas.replaceChildren(...(r.length ? r.map(d => el("button", { cls: "op", onclick: vai(() => usa(d)) }, el("b", {}, d.nome), el("small", {}, resumo(d)))) : [el("p", { cls: "muted" }, "Nenhuma dieta padrão com este nome.")])); };
    mostra(); janela("Nova dieta", l.length > 6 ? q : null, el("div", { cls: "corpo" }, el("button", { cls: "btn emBranco", onclick: vai(() => abre(nova())) }, "Começar em branco"), el("h3", {}, "Ou começar por uma dieta padrão"), achadas));
  }
  function tela(t, desfaz) {
    const l = lista(), corpo = el("div", { cls: "corpo" }), atual = !D.padrao && D.itens.length > 0;
    const apaga = d => { if (grava(m => { m.dietas = m.dietas.filter(x => x.id !== d.id); m.apagadas[d.id] = new Date().toISOString(); })) { if (D.id === d.id) abre(nova()); tela(`Dieta padrão ${d.nome} apagada.`, () => { if (grava(m => { m.dietas.push({ ...d, data: new Date().toISOString() }); delete m.apagadas[d.id]; })) tela(); }); } };
    const linha = d => { const n = aConferir(d.id).length; return el("div", { cls: "salva" }, el("button", { cls: "op", onclick: sai(() => abre(d)) }, el("b", {}, d.nome), el("small", {}, resumo(d))),
      n ? el("button", { cls: "btn espera", onclick: () => telaMudou(d.id) }, `${n > 1 ? n + " dietas" : "1 dieta"} para conferir`) : null,
      el("button", { cls: "btn", "aria-label": "Usar " + d.nome + " em uma dieta nova", onclick: sai(() => usa(d)) }, "Usar"),
      el("button", { cls: "x", title: "Apagar", "aria-label": "Apagar " + d.nome, onclick: e => { const lin = e.currentTarget.closest(".salva"), p = pergunta([el("b", {}, `Apagar a dieta padrão ${d.nome}?`), " As dietas feitas a partir dela não mudam."], "Apagar", () => apaga(d), () => p.replaceWith(linha(d))); lin.replaceWith(p); focaPergunta(p); } }, "✕")); };
    corpo.append(el("div", { cls: "chips" }, atual ? el("button", { onclick: sai(() => criaDe(D)) }, `Criar a partir de ${D.nome || "a dieta aberta"}`) : "", el("button", { onclick: sai(() => comeca(vazia())) }, "Criar em branco"), el("button", { onclick: () => verLista() }, "Voltar")),
      recado(t, desfaz), ...(l.length ? l.map(linha) : [el("p", {}, "Nenhuma dieta padrão ainda. Abra uma dieta que sirva de modelo e volte aqui para criar a partir dela.")]));
    janela("Dietas padrão", null, corpo);
  }
  // No alto da etapa 1: o que é esta tela, na padrão; o que falta preencher, na dieta que começou por uma.
  function faixa() {
    if (D.padrao) return el("div", { cls: "modelo" }, el("span", {}, el("b", {}, "Dieta padrão. "), "Não vai para a bancada."), acha(D.id) ? el("button", { cls: "btn", "data-f": "usaPadrao", onclick: () => { if (!perde()) usa(acha(D.id)); } }, "Usar em uma dieta nova") : null);
    if (!D.origem || D.saiuDe && !D.saiuDe.em) return null;
    const x = olhaSalva(D.id);
    if (x) return mudancas(x) ? el("div", { cls: "modelo mudou" }, el("span", {}, el("b", {}, `A dieta padrão ${acha(x.origem.id).nome} mudou. `), "Esta dieta espera o seu Ciente."), el("button", { cls: "btn", "data-f": "verPadrao", onclick: () => telaMudou(x.origem.id) }, "Ver o que mudou")) : null;
    const falta = [!D.nome && "nome", !(+D.peso > 0) && "peso", ...pendencias(D)].filter(Boolean), kcal = D.origem.kcal && !(+D.kcalFixa > 0);
    return el("div", { cls: "modelo" }, el("div", {}, el("b", {}, `Dieta padrão: ${D.origem.nome}. `), falta.length ? "Falta: " + falta.join(", ") + "." : "Dados do animal preenchidos.",
      kcal ? el("div", {}, `A padrão usa ${nf(D.origem.kcal)} kcal pré-definidas. Confira a energia deste animal.`) : null,
      /\d\s*(g|kg|ml|gramas?|quilos?)\b/i.test(D.obs || "") ? el("div", {}, "As observações têm quantidades escritas, que não mudam com o peso. Confira.") : null));
  }
  return { ARQUIVO, lista, acha, conteudo, junta, enviado, pend: () => !!tudo().pend, tag: () => tudo().tag, salva, usa, deDieta, paraDieta, novaDieta, tela, faixa, mudancas, telaMudou };
})();
