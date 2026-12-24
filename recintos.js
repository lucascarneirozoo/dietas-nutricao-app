"use strict";
// Uma dieta para vários recintos da mesma espécie. A formulação e o manejo mostram os valores de 1 animal; a porção de cada recinto é calculada na ficha.
// Na dieta: recintos [{ r: nome, n: animais, obs, z: como está no relatório do plantel }]. Sem este campo, a dieta é de um recinto só, com recinto e animais.
//   Com ele, animais é 1 e recinto fica vazio. Na refeição, porAnimal: uma vasilha para cada animal (sem ele, vasilhas é por recinto).
//   plantel { sp: espécie no relatório, min: idade mínima em meses, em: quando foi aplicado, fora: [recintos do relatório deixados de fora] }.
// Mudança só na lista (recinto ou número de animais) vai direto para a ficha que já está na bancada, sem liberar de novo, porque a dieta de cada animal não muda.
const Recintos = (() => {
  const nAnimais = n => n === 1 ? "1 animal" : `${nf(n)} animais`, total = l => l.reduce((s, x) => s + x.n, 0), nRec = n => n === 1 ? "1 recinto" : n + " recintos";
  const resumo = l => `${nAnimais(total(l))} em ${nRec(l.length)}`;
  const validos = l => l.filter(x => x.r);
  // Onde o animal está, para as listas e a busca.
  const onde = d => d.recintos ? nRec(d.recintos.length) : d.recinto ? "Recinto " + d.recinto : "";
  const nomes = d => d.recintos ? d.recintos.map(x => x.r).join(" ") : d.recinto || "";
  const falta = d => d.recintos ? !validos(d.recintos).length || d.recintos.some(x => !x.r) : !d.recinto;

  /* ---------- o que mudou na lista ---------- */
  function diferenca(a, b) {
    const casa = (l, x) => l.find(y => x.z && y.z === x.z) || l.find(y => Plantel.chave(y.r) === Plantel.chave(x.r)), l = [];
    b.forEach(x => { const y = casa(a, x); if (!y) l.push(`${x.r}: entrou, ${nAnimais(x.n)}`); else { if (y.r !== x.r) l.push(`${y.r}: agora é ${x.r}`); if (y.n !== x.n) l.push(`${x.r}: de ${y.n} para ${nAnimais(x.n)}`); } });
    a.forEach(x => { if (!casa(b, x)) l.push(`${x.r}: saiu`); }); return l;
  }
  const daFicha = l => validos(l).map(({ r, n, z, obs }) => ({ r, n, ...(z && { z }), ...(obs && { obs }) }));
  // d: a dieta como vai ser guardada; antes: como estava. Devolve os campos que mudam quando só a lista mudou depois de liberada, ou nada.
  // A observação do recinto é instrução para a cozinha: só chega lá quando a dieta é liberada.
  function direto(d, antes) {
    const f = d.ficha; if (!f?.recintos || !d.recintos || falta(d)) return null;
    const l = daFicha(d.recintos).map(({ obs, ...x }) => { const v = f.recintos.find(y => x.z && y.z === x.z || Plantel.chave(y.r) === Plantel.chave(x.r))?.obs; return { ...x, ...(v && { obs: v }) }; });
    const mudou = diferenca(f.recintos, l); if (!mudou.length) return null;
    const em = new Date().toISOString(), h = Historico.leva(antes);
    return { mudou, ficha: { ...f, recintos: l, animais: total(l), rec: { em, mudou } },
      historico: { ...h, historico: [...(h.historico || []), { id: Date.now().toString(36), em, por: Nuvem.quem(), mudou, direto: true }], ...(h.ref && { ref: { ...h.ref, recintos: structuredClone(l) } }) } };
  }

  /* ---------- etapa 1 ---------- */
  function liga(sim) {
    const antes = JSON.stringify([D.recintos, D.recinto, D.animais, D.refeicoes, D.plantel]), id = D.id;
    mudou(() => {
      if (sim) {
        const n = +D.animais || 1; D.recintos = [{ r: D.recinto || "", n }]; D.recinto = ""; D.animais = 1;
        D.refeicoes.forEach(o => { if (n > 1 && +o.vasilhas === n) { o.porAnimal = true; o.vasilhas = 1; } });
      } else {
        const x = D.recintos[0]; D.recinto = x?.r || ""; D.animais = x?.n || 1; delete D.recintos; delete D.plantel;
        D.refeicoes.forEach(o => { if (o.porAnimal) { o.vasilhas = D.animais; delete o.porAnimal; } });
      }
    });
    if (!sim) toast("A dieta voltou a ser de um recinto só: " + (D.recinto || "sem nome") + ".", () => { if (D.id === id) mudou(() => { [D.recintos, D.recinto, D.animais, D.refeicoes, D.plantel] = JSON.parse(antes).map(x => x ?? undefined); if (!D.plantel) delete D.plantel; }); });
  }
  const marca = () => el("label", { cls: "chk varios larga" + (D.recintos ? " sim" : "") }, el("input", { type: "checkbox", "data-f": "varios", checked: !!D.recintos, onchange: e => liga(e.target.checked) }), "Esta dieta vai para mais de um recinto");
  const notas = new Map(); // observações que o formulador abriu ou escondeu: "id da dieta|k" → aberta. Sem escolha, a preenchida aparece.
  function quadro() {
    const l = D.recintos, rep = l.filter((x, k) => x.r && l.findIndex(y => Plantel.chave(y.r) === Plantel.chave(x.r)) !== k);
    const inp = el("input", { type: "file", accept: ".xls,.xlsx", cls: "hidden", "aria-label": "Relatório do plantel", onchange: e => abreRelatorio(e.target.files[0]) });
    const linha = (x, k) => { const qual = D.id + "|" + k, nota = notas.get(qual) ?? !!x.obs, n = x.r || "recinto " + (k + 1);
      return el("div", { cls: "recinto" }, el("input", { cls: "sel" + (x.r ? "" : " falta"), "data-f": "rec" + k, "aria-label": "Nome do recinto " + (k + 1), placeholder: "Recinto", autocomplete: "off", value: x.r, onchange: e => mudou(() => x.r = e.target.value.trim()) }),
        el("input", { cls: "sel", "data-f": "recn" + k, "aria-label": "Quantos animais em " + n, inputmode: "numeric", autocomplete: "off", value: x.n, onfocus: e => e.target.select(), onchange: e => mudou(() => x.n = Math.max(1, Math.round(lerNum(e.target.value)))) }),
        el("button", { cls: "lnk" + (x.obs && !nota ? " tem" : ""), "data-f": "recnota" + k, "aria-expanded": String(nota), "aria-label": (nota ? "Esconder a observação de " : "Observação para ") + n, onclick: () => { notas.set(qual, !nota); desenha(); if (!nota) $(`[data-f="recobs${k}"]`).focus(); } }, nota ? "Esconder" : x.obs ? "Obs. ✓" : "Obs."),
        el("button", { cls: "x", "aria-label": "Tirar " + n, onclick: () => { const tirado = x, id = D.id; notas.clear(); mudou(() => l.splice(k, 1)); toast(`${n}: fora da lista.`, () => { if (D.id === id) { notas.clear(); mudou(() => D.recintos.splice(k, 0, tirado)); } }); } }, "✕"),
        nota ? el("input", { cls: "sel nota", "data-f": "recobs" + k, "aria-label": "Observação só para " + n, placeholder: "Observação só para este recinto", autocomplete: "off", value: x.obs || "", onchange: e => { notas.delete(qual); mudou(() => { if (e.target.value.trim()) x.obs = e.target.value.trim(); else delete x.obs; }); } }) : null); };
    return el("div", { cls: "recintos larga" }, el("div", { cls: "recTopo" }, el("b", {}, l.length ? resumo(l) : "Nenhum recinto na lista"), D.plantel?.em ? el("span", { cls: "muted" }, "Relatório de " + Ficha.data(D.plantel.em)) : null),
      l.length ? el("div", { cls: "recLista" }, l.map(linha)) : null,
      rep.length ? el("div", { cls: "selo" }, "Repetido na lista: " + rep.map(x => x.r).join(", ")) : null,
      el("div", { cls: "recBotoes" }, el("button", { cls: "btn", "data-f": "maisRec", onclick: () => { mudou(() => l.push({ r: "", n: 1 })); setTimeout(() => $(`[data-f="rec${l.length - 1}"]`)?.focus(), 30); } }, "+ Recinto"), inp, el("button", { cls: "btn", "data-f": "relatorio", onclick: () => inp.click() }, "Preencher com o relatório")));
  }

  /* ---------- relatório do plantel ---------- */
  const especies = l => [...new Set(l.map(a => a.especie))].sort();
  // Compara pelo segundo nome científico, que se mantém quando o gênero muda (Aus bus e Cus bus).
  const epiteto = s => limpa(s).split(/\s+/)[1] || "", daDieta = () => [...(D.especie || "").matchAll(/\(([^)]+)\)/g)].map(m => epiteto(m[1])).filter(Boolean);
  async function abreRelatorio(arq) {
    if (!arq) return;
    try { confere(await Plantel.ler(await arq.arrayBuffer())); } catch (e) { toast(e.message || "Não consegui ler este arquivo."); }
  }
  function confere(animais) {
    const sps = especies(animais), minha = daDieta(), p = D.plantel || {}, id = D.id;
    let sp = sps.length === 1 ? sps[0] : sps.includes(p.sp) ? p.sp : sps.find(s => minha.includes(epiteto(s))) || "", min = p.min ?? 3, linhas = [], todas = false;
    const corpo = el("div", { cls: "corpo plantel" });
    // Cada linha: { z, r, n, de (quantos havia), sim (fica na lista), por }.
    function monta() {
      const c = Plantel.conta(animais.filter(a => a.especie === sp), min), usados = new Set();
      linhas = c.recintos.map(({ z, n }) => {
        const v = D.recintos.find(x => x.z === z) || D.recintos.find(x => !x.z && x.r && Plantel.chave(x.r) === Plantel.chave(Plantel.nome(z))); if (v) usados.add(v);
        return { v, z, r: v ? v.r : Plantel.nome(z), n, de: v?.n, sim: !!v || !p.fora?.includes(z) };
      });
      const jovem = z => c.jovens.some(x => x.z === z);
      D.recintos.filter(x => !usados.has(x) && x.r).forEach(x => linhas.push({ v: x, z: x.z, r: x.r, n: x.n, de: x.n, sim: !x.z, sumiu: true, por: x.z ? jovem(x.z) ? "só tem animais mais novos" : "saiu do relatório" : "não está no relatório" }));
      return c;
    }
    let c = monta();
    const situ = x => x.sumiu ? x.por : x.de == null ? "novo" : x.de === x.n ? "" : `de ${x.de} para ${x.n}`;
    function mostra() {
      const igual = x => x.sim && !situ(x), primeira = !D.recintos.some(x => x.z), calados = primeira || todas ? [] : linhas.filter(igual), vistas = linhas.filter(x => !calados.includes(x)), fica = linhas.filter(x => x.sim), jovens = c.jovens.reduce((s, x) => s + x.n, 0);
      const estranha = sp && minha.length && !minha.includes(epiteto(sp));
      corpo.replaceChildren(
        el("div", { cls: "plTopo" }, sps.length > 1 ? el("label", { cls: "c" }, "Espécie no relatório", el("select", { cls: "sel", "aria-label": "Espécie no relatório", onchange: e => { sp = e.target.value; c = monta(); mostra(); } }, [sp ? null : el("option", { value: "" }, "Escolher"), sps.map(s => el("option", { value: s, selected: s === sp }, s || "Sem espécie"))])) : null,
          el("label", { cls: "c" }, "Idade mínima (meses)", el("input", { "aria-label": "Idade mínima em meses", inputmode: "numeric", value: min, onchange: e => { min = Math.max(0, Math.round(lerNum(e.target.value))); c = monta(); mostra(); } }))),
        jovens ? el("p", { cls: "muted" }, `Fora da lista: ${nAnimais(jovens)} com menos de ${min} ${min === 1 ? "mês" : "meses"} (${c.jovens.map(x => Plantel.nome(x.z)).join(", ")}).`) : "",
        estranha ? el("div", { cls: "aviso" }, `O relatório é de ${sp}, e esta dieta é de ${D.especie}. Confira antes de aplicar.`) : "",
        c.semIdade ? el("div", { cls: "aviso" }, `${nAnimais(c.semIdade)} sem idade no relatório: ${c.semIdade > 1 ? "foram contados" : "foi contado"}.`) : "",
        el("div", { cls: "plLista" }, vistas.map(x => el("div", { cls: "plLinha" + (x.sim ? "" : " nao") }, el("label", { cls: "chk" }, el("input", { type: "checkbox", checked: x.sim, onchange: e => { x.sim = e.target.checked; mostra(); } }), el("span", {}, el("b", {}, x.r), x.z && x.z !== x.r && limpa(x.z) !== limpa(x.r) ? el("small", {}, " " + x.z) : null)), el("span", { cls: "plSit" }, primeira && !x.sumiu ? "" : situ(x)),
          el("input", { cls: "sel", "aria-label": "Quantos animais em " + x.r, inputmode: "numeric", value: x.n, onchange: e => { x.n = Math.max(1, Math.round(lerNum(e.target.value))); mostra(); } })))),
        !linhas.length ? el("p", { cls: "muted" }, sp || sps.length === 1 ? "Nenhum animal com esta idade no relatório." : "Escolha a espécie.") : !vistas.length ? el("p", {}, "Nada mudou nos recintos.") : "",
        calados.length ? el("button", { cls: "lnk", onclick: () => { todas = true; mostra(); } }, `Sem mudança: ${nRec(calados.length)}. Mostrar`) : "",
        el("div", { cls: "plFim" }, el("b", {}, fica.length ? resumo(fica) : "Nenhum recinto marcado"), el("button", { cls: "btn pri", disabled: !fica.length, onclick: aplica }, "Aplicar")));
    }
    function aplica() {
      if (D.id !== id) return;
      notas.clear(); const l = linhas.filter(x => x.sim).map(x => ({ r: x.r, n: x.n, ...(x.z && { z: x.z }), ...(x.v?.obs && { obs: x.v.obs }) }));
      const plantel = { sp, min, em: new Date().toISOString(), fora: linhas.filter(x => !x.sim && !x.sumiu).map(x => x.z) }; $("#dlg").close();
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
    mostra(); janela("Conferir os recintos", null, corpo);
  }
  const curto = l => l.length > 3 ? l.slice(0, 2).join("; ") + ` e mais ${l.length - 2}` : l.join("; ");
  return { nAnimais, total, resumo, onde, nomes, falta, diferenca, daFicha, direto, curto, marca, quadro, confere };
})();
