"use strict";
// Configurações do setor, em um lugar só: as pessoas e os perfis (acesso.js), os setores de entrega, as rações em uso (marcas.js), as presas e os pesos por unidade (medidas.js), os animais internados (internados.js) e o Banco de alimentos.
// Os setores ficam em "Configuracoes.json", na pasta de dados: { versao: 1, setores: ["Safari"], data }. Sem o arquivo, valem os de PADRAO; ele é criado na primeira mudança.
const Ajustes = (() => {
  const ARQUIVO = "Configuracoes.json", PADRAO_SETORES = ["Veterinária", "Extra aves", "Extra mamíferos", "Herpeto", "Safari", "Setor de aves", "Cozinha 23", "Alameda Lobos", "Chimpanzé", "Território 1", "Girafas", "Rinocerontes", "Colônia", "126", "Planície"];
  const ler = () => guarda.ler("config", {}), alfabeto = new Intl.Collator("pt", { numeric: true }), ordem = l => [...l].sort(alfabeto.compare);
  const emOrdem = leitura("config", {}, c => ordem(c.setores || PADRAO_SETORES)), setores = () => [...emOrdem()];
  const igual = (a, b) => limpa((a || "").trim()) === limpa((b || "").trim());
  // O nome como está na lista, mesmo que venha com outra maiúscula ou acento. Vazio: não está na lista.
  const oficial = s => s ? setores().find(x => igual(x, s)) || "" : "";
  const vet = s => igual(s, "Veterinária");

  /* ---------- pasta de dados ---------- */
  const valida = l => Array.isArray(l) && l.length > 0 && l.every(x => typeof x === "string" && x.trim());
  const conteudo = () => JSON.stringify({ versao: 1, setores: setores(), data: ler().data }, null, 1);
  // Vale a lista alterada por último.
  function junta(la, tag) {
    if (!valida(la?.setores)) throw new Error("formato");
    const c = ler(); if (c.pend && (c.data || "") > (la.data || "")) guarda.por("config", { ...c, tag }); else guarda.por("config", { setores: la.setores, data: la.data, tag });
    pedeDesenho();
  }
  function enviado(texto, tag) { guarda.por("config", { ...ler(), tag, pend: conteudo() !== texto }); }
  function grava(l) {
    if (!guarda.por("config", { ...ler(), setores: ordem(l), data: new Date().toISOString(), pend: true })) { toast("Não consegui guardar neste navegador."); return false; }
    Nuvem.sincronizar(); pedeDesenho(); return true;
  }

  /* ---------- trocar o setor nas dietas ---------- */
  // novo(setor de hoje, nome do recinto ou nada) devolve o setor certo. Muda a dieta e os recintos dela.
  function poe(d, novo) {
    const antes = d.setor || ""; d.setor = novo(antes);
    d.recintos?.forEach(x => { const s = novo(x.setor || antes, x.r); if (!s || igual(s, d.setor)) delete x.setor; else x.setor = s; });
    return d;
  }
  const escrito = d => JSON.stringify([d.setor || "", d.recintos?.map(x => x.setor || "")]);
  // A dieta guardada com o setor trocado, ou nada se não muda. Se ela já foi liberada, a ficha da bancada muda junto, sem liberar de novo, com registro no histórico:
  // o setor é só o lugar de entrega, e a dieta do animal continua a mesma.
  function trocaSetor(d, novo) {
    const n = poe(structuredClone(d.ficha ? Historico.comBase(d) : d), novo), f = d.ficha, em = new Date().toISOString(); let mexeu = escrito(n) !== escrito(d);
    if (f) {
      poe(n.ficha, novo); if (f.recintos) n.ficha.recintos = Recintos.daFicha(n.ficha.recintos, n.ficha.setor); // na ordem de sempre dos campos, para comparar igual
      if (n.ref) poe(n.ref, novo);
      if (escrito(n.ficha) !== escrito(f)) {
        mexeu = true; const g = n.ficha, mudou = [f.setor !== g.setor && `Ponto de distribuição: ${f.setor || "em branco"} para ${g.setor || "em branco"}`, ...(f.recintos ? Recintos.diferenca(f.recintos, g.recintos, f.setor, g.setor) : [])].filter(Boolean), s = f.recintos && { ...f.rec?.s };
        if (s) f.recintos.forEach(x => s[x.n] = { em, mudou });
        if (mudou.length) g.rec = { em, mudou, ...(s && { s }), setor: 1 }; // só maiúscula ou acento em um recinto: nada a avisar
        if (mudou.length) n.historico = [...(n.historico || []), { id: Date.now().toString(36), em, por: Nuvem.quem(), mudou, direto: "setor" }];
      }
    }
    return mexeu ? { ...n, data: em, pend: true } : null;
  }
  // Troca em todas as dietas guardadas. Devolve quantas mudaram, ou -1 se não deu para salvar.
  function trocaEmTodas(novo) {
    let n = 0; const l = salvas().map(d => { const x = trocaSetor(d, novo); if (x) n++; return x || d; });
    if (n && !guarda.por("lista", l)) return -1;
    poe(D, novo); const s = l.find(x => x.id === D.id); if (s?.ficha) D.ficha = structuredClone(s.ficha); // o que ainda não foi salvo na dieta aberta continua
    guarda.por("rascunho", D); return n;
  }

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo" }, ...f), nDietas = n => n === 1 ? "1 dieta" : n + " dietas";
  const usa = (d, s) => Recintos.setores(d).some(x => igual(x, s));
  function tela() {
    const inp = el("input", { type: "file", accept: ".xlsm,.xlsx", cls: "hidden", "aria-label": "Arquivo do Banco", onchange: e => { $("#dlg").close(); carregaBanco(e.target.files[0]); } });
    const op = (t, s, vai) => el("button", { cls: "op", onclick: vai }, el("b", {}, t), el("small", {}, s));
    janela("Configurações", null, corpo(op("Pessoas e perfis", Acesso.resumo(), () => Acesso.tela()), op("Pontos de distribuição", `${setores().length} pontos. Onde a cozinha deixa cada dieta`, () => telaSetores()), op("Rações em uso", "A marca que está sendo usada de cada produto do Estoque", () => Marcas.tela()),
      op("Tamanho das presas", Medidas.resumoPresas(), () => Medidas.telaPresas()), op("Pesos por unidade", "O nome e o peso: feixe, fardo, codorna, medida de suplemento", () => Medidas.telaPesos()),
      op("Animais internados", Internados.resumo(), () => Internados.tela()),
      op("Cópia de segurança", Copia.resumo(), () => Copia.tela()),
      op("Banco de alimentos", `Trocar o arquivo. Em uso: ${DB?.arquivo || "Banco"}`, () => inp.click()), inp));
  }
  let mudando = null; // o setor com o nome aberto para alterar
  function telaSetores(recado) {
    const l = setores(), emUso = salvas().filter(d => !d.fora), conta = s => emUso.filter(d => usa(d, s)).length, nome = v => v.trim().replace(/\s+/g, " ");
    const aviso = el("div", { cls: "recado", role: "status" }, recado), novoIn = el("input", { cls: "sel", "aria-label": "Nome do novo ponto de distribuição", placeholder: "Novo ponto de distribuição", autocomplete: "off", maxlength: 40 });
    const diz = t => aviso.replaceChildren(t), vale = (v, menos) => !v ? "Escreva o nome do ponto de distribuição." : l.some(x => x !== menos && igual(x, v)) ? `${v} já está na lista.` : "";
    const desfaz = (t, l0) => [t + " ", el("button", { cls: "lnk", onclick: () => { if (grava(l0)) telaSetores(); } }, "Desfazer")];
    const acrescenta = e => { e.preventDefault(); const v = nome(novoIn.value), p = vale(v); if (p) return diz(p); if (grava([...l, v])) telaSetores(desfaz(`${v}: na lista.`, l)); };
    function renomeia(s, v) {
      v = nome(v); if (v === s) { mudando = null; return telaSetores(); }
      const p = vale(v, s); if (p) return diz(p);
      const n = trocaEmTodas(x => igual(x, s) ? v : x); if (n < 0) return diz("Não consegui salvar neste navegador. Nada mudou.");
      mudando = null; if (grava(l.map(x => x === s ? v : x))) telaSetores(`${s} agora é ${v}${n ? `, também em ${nDietas(n)}` : ""}.`);
    }
    function tira(s, n, lin) {
      const vai = () => { if (grava(l.filter(x => x !== s))) telaSetores(desfaz(`${s}: fora da lista.`, l)); }; if (!n) return vai();
      const p = pergunta([el("b", {}, `Tirar ${s} da lista?`), ` ${nDietas(n)} ${n > 1 ? "usam" : "usa"} este ponto de distribuição. O nome continua escrito, e o app avisa para você escolher outro.`], "Tirar", vai, () => p.replaceWith(lin)); lin.replaceWith(p); focaPergunta(p);
    }
    function linha(s) {
      const n = conta(s);
      if (mudando === s) {
        const i = el("input", { cls: "sel", "aria-label": "Novo nome de " + s, value: s, autocomplete: "off", maxlength: 40 }); setTimeout(() => i.select(), 0);
        return el("form", { cls: "marca setor", onsubmit: e => { e.preventDefault(); renomeia(s, i.value); } }, i, el("button", { cls: "btn pri" }, "Salvar"), el("button", { cls: "btn", type: "button", onclick: () => { mudando = null; telaSetores(); } }, "Cancelar"));
      }
      const lin = el("div", { cls: "marca setor" }, el("div", {}, el("b", {}, s), el("small", {}, n ? nDietas(n) + " em uso" : "Nenhuma dieta")), el("button", { cls: "btn uso1", "aria-label": "Mudar o nome de " + s, onclick: () => { mudando = s; telaSetores(); } }, "Mudar o nome"), l.length > 1 && el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + s, onclick: () => tira(s, n, lin) }, "✕"));
      return lin;
    }
    const fora = emUso.filter(Recintos.foraDaLista).length;
    janela("Pontos de distribuição", null, corpo(el("p", { cls: "muted" }, "É onde a cozinha deixa a dieta para os tratadores. Nas dietas, só dá para escolher um destes."), fora ? el("div", { cls: "aviso" }, `${nDietas(fora)} com ponto de distribuição fora desta lista. `, el("button", { onclick: () => { naLista.filtro = "setor"; naLista.altura = 0; verLista(); } }, "Ver quais")) : null, aviso,
      el("form", { cls: "marca setor", onsubmit: acrescenta }, novoIn, el("button", { cls: "btn pri" }, "Acrescentar")), l.map(linha), el("div", { cls: "chips" }, el("button", { onclick: () => { mudando = null; tela(); } }, "Voltar"))));
  }
  return { ARQUIVO, setores, oficial, vet, trocaSetor, trocaEmTodas, tela, conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
