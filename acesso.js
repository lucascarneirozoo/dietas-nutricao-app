"use strict";
// Perfis de acesso: quem é cada pessoa do setor e o que ela abre e faz. Usado pela formulação (index.html) e pela página inicial (inicio.html).
// A lista fica em "Usuarios.json", na pasta de dados: { versao: 1, pessoas: [{ nome, conta: e-mail da conta Microsoft, perfil: "rt" }], data }. Nunca no repositório, que é público.
// O Estoque recebe só os nomes e os perfis, sem os e-mails, em "Perfis do estoque.json", na pasta "Controle Estoque" (nuvem.js envia).
// Os preparadores dividem uma conta só: uma linha para ela, e uma linha sem e-mail para cada um que lança no Estoque.
// O dono da pasta de dados é sempre responsável técnico, para ninguém ficar trancado do lado de fora. Quem abre a pasta por um link precisa estar na lista.
// Os perfis organizam as telas e evitam engano. Quem impede de verdade é a permissão de cada conta na pasta do OneDrive.
const Acesso = (() => {
  const ARQUIVO = "Usuarios.json", ARQ_ESTOQUE = "Perfis do estoque.json";
  const PERFIS = {
    rt: { nome: "Responsável técnico", faz: "Formula, aprova e libera as dietas, muda as Configurações e define os perfis. No Estoque, faz tudo.", abre: ["formulacao", "preparo", "estoque"] },
    formulador: { nome: "Formulador", faz: "Cria e altera dietas. A mudança só chega à bancada depois de aprovada. No Estoque, lança saídas e entradas.", abre: ["formulacao", "preparo", "estoque"] },
    lider: { nome: "Líder", faz: "No Estoque, faz tudo, também a contagem. Na Formulação, vê só o Painel, com os pedidos. Abre as fichas de preparo.", abre: ["formulacao", "preparo", "estoque"] },
    preparador: { nome: "Preparador de alimentos", faz: "Abre as fichas de preparo do dia. No Estoque, lança saídas e entradas.", abre: ["preparo", "estoque"] }
  };
  const ler = leitura("usuarios", {}), eu = leitura("acesso", null), pessoas = () => ler().pessoas || [];
  const mesma = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

  /* ---------- quem está usando ---------- */
  // Perfil verdadeiro desta conta. Vazio: a conta não está na lista. Sem nunca ter entrado, vale o acesso inteiro: não há dado nenhum da pasta aqui.
  const real = () => { const a = eu(); return !a || a.dono ? "rt" : pessoas().find(p => p.conta && mesma(p.conta, a.conta))?.perfil || ""; };
  // "Ver como": o responsável experimenta as telas de outro perfil. Vale só nesta aba, até voltar ou fechar.
  const vendo = () => { try { const v = sessionStorage.getItem("verComo"); return PERFIS[v] && real() === "rt" ? v : ""; } catch { return ""; } };
  const atual = () => vendo() || real(), aprova = () => atual() === "rt", formula = () => ["rt", "formulador"].includes(atual());
  function entrou(conta, dono) { const a = eu(), n = { conta: conta?.username || "", dono }; if (JSON.stringify(a) !== JSON.stringify(n)) guarda.por("acesso", n); }
  function verComo(p) { if (p) sessionStorage.setItem("verComo", p); else sessionStorage.removeItem("verComo"); location.href = "inicio.html"; }
  function faixa() {
    $("#vendo")?.remove(); const v = vendo(); if (!v) return;
    $("header").after(el("div", { id: "vendo", role: "status" }, el("span", {}, "Vendo como ", el("b", {}, PERFIS[v].nome)), el("button", { cls: "btn", onclick: () => verComo("") }, "Voltar ao meu perfil")));
  }

  /* ---------- pasta de dados ---------- */
  const conteudo = () => JSON.stringify({ versao: 1, pessoas: pessoas(), data: ler().data }, null, 1);
  const paraEstoque = () => JSON.stringify({ versao: 1, pessoas: Object.fromEntries(pessoas().map(p => [p.nome, p.perfil])) }, null, 1);
  function junta(la, tag) {
    if (!Array.isArray(la?.pessoas) || !la.pessoas.every(p => typeof p?.nome === "string" && PERFIS[p.perfil])) throw new Error("formato");
    const c = guarda.ler("usuarios", {}); guarda.por("usuarios", c.pend && (c.data || "") > (la.data || "") ? { ...c, tag } : { pessoas: la.pessoas, data: la.data, tag, ...(c.estoque && { estoque: c.estoque }) });
    pedeDesenho();
  }
  function enviado(texto, tag) { guarda.por("usuarios", { ...guarda.ler("usuarios", {}), tag, pend: conteudo() !== texto }); }
  const estoquePend = () => !!eu()?.dono && !!ler().data && ler().estoque !== paraEstoque();
  const estoqueEnviado = t => guarda.por("usuarios", { ...guarda.ler("usuarios", {}), estoque: t });
  function grava(l) {
    if (!guarda.por("usuarios", { ...guarda.ler("usuarios", {}), pessoas: l.sort((a, b) => a.nome.localeCompare(b.nome, "pt")), data: new Date().toISOString(), pend: true })) { toast("Não consegui guardar neste navegador."); return false; }
    Nuvem.sincronizar(); return true;
  }

  /* ---------- tela Pessoas e perfis, em Configurações ---------- */
  let equipe = null; // os nomes que podem lançar no Estoque: o perfil só vale lá se o nome for o mesmo
  async function leEquipe() { try { const t = await (await fetch("../estoque-nutricao-app/equipe.js", { cache: "no-cache" })).text(); equipe = [...t.replace(/^\s*\/\/.*$/gm, "").matchAll(/"([^"]+)"/g)].map(x => x[1].trim()); } catch { /* sem internet: não confere o nome */ } }
  const noEstoque = n => !equipe?.length || equipe.some(x => limpa(x) === limpa(n));
  const resumo = () => { const n = pessoas().length; return n ? `${n} ${n > 1 ? "pessoas" : "pessoa"}. Quem aprova, formula, cuida do estoque e prepara` : "Quem aprova, formula, cuida do estoque e prepara"; };
  function tela(recado, mudando = null) {
    if (!equipe) leEquipe().then(() => { if (equipe && $("#dlg").open && $("#dlg .pessoas") && !$("#dlg .pessoas").contains(document.activeElement)) tela(recado, mudando); });
    const diz = el("div", { cls: "recado", role: "status" }, recado), l = pessoas();
    const formulario = p => {
      const nome = el("input", { value: p?.nome || "", list: "equipe", autocomplete: "off", maxlength: 40 }), conta = el("input", { type: "email", value: p?.conta || "", autocomplete: "off", placeholder: "Só para abrir a Formulação" }), perfil = el("select", {}, el("option", { value: "" }, "Escolher"), Object.entries(PERFIS).map(([k, x]) => el("option", { value: k, selected: p?.perfil === k }, x.nome)));
      const vai = e => {
        e.preventDefault(); const n = nome.value.trim().replace(/\s+/g, " "), c = conta.value.trim(), outras = l.filter(x => x !== p);
        const erro = !n ? "Escreva o nome." : !perfil.value ? "Escolha o perfil." : outras.some(x => limpa(x.nome) === limpa(n)) ? `${n} já está na lista.` : c && outras.some(x => mesma(x.conta, c)) ? "Esta conta já é de outra pessoa da lista." : "";
        if (erro) return diz.replaceChildren(erro); if (grava([...outras, { nome: n, conta: c, perfil: perfil.value }])) tela(`${n}: ${PERFIS[perfil.value].nome}.`);
      };
      return el("form", { cls: "pessoa", onsubmit: vai }, el("label", { cls: "c" }, "Nome", nome), el("label", { cls: "c" }, "Conta Microsoft (e-mail)", conta), el("label", { cls: "c" }, "Perfil", perfil),
        el("div", { cls: "chips" }, el("button", { cls: "btn pri" }, p ? "Salvar" : "Acrescentar"), p && el("button", { cls: "btn", type: "button", onclick: () => tela() }, "Cancelar")));
    };
    const linha = p => {
      if (mudando === p.nome) return formulario(p);
      const lin = el("div", { cls: "marca" }, el("div", {}, el("b", {}, p.nome), el("small", {}, [PERFIS[p.perfil].nome, p.conta].filter(Boolean).join(" · ")), noEstoque(p.nome) || p.perfil === "preparador" && p.conta ? null : el("small", { cls: "baixo" }, "Este nome não está na equipe do Estoque: lá, o perfil não vale.")),
        el("button", { cls: "btn uso1", "aria-label": "Mudar " + p.nome, onclick: () => tela("", p.nome) }, "Mudar"),
        el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + p.nome, onclick: () => { const q = pergunta([el("b", {}, `Tirar ${p.nome} da lista?`), " Não abre mais a Formulação. No Estoque, continua lançando, como quem não tem perfil."], "Tirar", () => { if (grava(l.filter(x => x !== p))) tela(`${p.nome}: fora da lista.`); }, () => q.replaceWith(lin)); lin.replaceWith(q); focaPergunta(q); } }, "✕"));
      return lin;
    };
    janela("Pessoas e perfis", null, el("div", { cls: "corpo pessoas" }, el("datalist", { id: "equipe" }, (equipe || []).map(n => el("option", { value: n }))), diz, l.map(linha), mudando ? null : [el("h3", {}, "Acrescentar uma pessoa"), formulario()],
      el("h3", {}, "O que cada perfil faz"), Object.entries(PERFIS).map(([k, x]) => el("div", { cls: "marca" }, el("div", {}, el("b", {}, x.nome), el("small", {}, x.faz)), k === "rt" ? null : el("button", { cls: "btn uso1", "aria-label": "Ver como " + x.nome, onclick: () => { if (sujo && D.itens.length && !confirm("As mudanças desta dieta não foram salvas. Continuar mesmo assim?")) return; verComo(k); } }, "Ver como"))),
      el("p", { cls: "muted" }, "Ver como mostra as telas daquele perfil, para você experimentar. O que você salvar vale de verdade."),
      el("div", { cls: "chips" }, el("button", { onclick: () => Ajustes.tela() }, "Voltar"))));
  }

  /* ---------- telas de quem não formula ---------- */
  const centro = (t, ...f) => el("div", { cls: "card centro" }, el("h2", {}, t), ...f), inicio = () => el("p", {}, el("a", { cls: "lnk", href: "inicio.html" }, "Ir para a página inicial"));
  function semFormulacao() {
    if (atual() === "lider") return centro("Painel das dietas", el("p", {}, "O que as dietas usam por dia e os pedidos de hortifrúti e capins."), el("button", { cls: "btn pri", onclick: () => Painel.abre() }, "Abrir o Painel"), inicio());
    if (atual() === "preparador") return centro("As fichas ficam no Preparo", el("p", {}, "O seu perfil não abre a Formulação."), el("a", { cls: "btn pri", href: "preparo.html" }, "Abrir o Preparo"), inicio());
    return centro("Esta conta ainda não tem perfil", el("p", {}, `Peça ao responsável técnico para incluir a conta ${eu()?.conta || ""} em Pessoas e perfis.`), el("button", { cls: "btn", onclick: () => Nuvem.entrar() }, "Trocar de conta"), Nuvem.linkPasta() ? el("p", {}, el("button", { cls: "lnk", onclick: () => Nuvem.usaLink("") }, "Tirar o link e usar a pasta desta conta")) : null, inicio());
  }
  return { ARQUIVO, ARQ_ESTOQUE, PERFIS, pessoas, real, vendo, atual, aprova, formula, entrou, dono: () => !!eu()?.dono, faixa, conteudo, paraEstoque, junta, enviado, estoquePend, estoqueEnviado, pend: () => !!ler().pend, tag: () => ler().tag, resumo, tela, semFormulacao };
})();
