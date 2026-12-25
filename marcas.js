"use strict";
// Ligação entre o Estoque e o Banco. No Estoque o produto é genérico ("Ração para tucano"); no Banco cada marca é um alimento.
// Cada produto aponta para as suas marcas e tem uma "em uso". Trocar a marca só muda as dietas que a pessoa aprovar.
// Formato: { "001323": { nome, marcas: ["Megazoo, T19"], uso: "Megazoo, T19", data, trocas: [{ data, de, para, quem, dietas }], rende, peso, obs, falta } }
// rende: kg na dieta para cada kg do Estoque. peso: kg de uma unidade do Estoque. falta: marca usada hoje que ainda não está no Banco.
const Marcas = (() => {
  const VAZIO = { produtos: {} };
  const nomeia = m => { Object.values(m.produtos).forEach(p => { p.marcas = p.marcas.map(nomeAtual); p.uso = nomeAtual(p.uso); }); return m; }, tudo = () => nomeia(guarda.ler("marcas", VAZIO));
  const ligados = leitura("marcas", VAZIO, m => Object.entries(nomeia(m).produtos).filter(([, p]) => p.marcas.length).sort((a, b) => a[1].nome.localeCompare(b[1].nome))); // só para olhar
  const doAlimento = a => ligados().find(([, p]) => p.marcas.includes(a))?.[1];
  function grava(cod, muda) {
    const m = tudo(), p = m.produtos[cod] || { nome: cod, marcas: [], uso: null, trocas: [] };
    muda(p); p.data = new Date().toISOString(); m.produtos[cod] = p; m.pend = true;
    if (!guarda.por("marcas", m)) toast("Não consegui guardar a marca neste navegador.");
    Nuvem.sincronizar(); pedeDesenho();
  }
  // Junta com o que está na pasta: em cada produto vale a alteração mais recente. Se algo daqui for mais novo, fica para enviar.
  function junta(la, tag) {
    if (!la || typeof la.produtos !== "object" || Object.values(la.produtos).some(p => !Array.isArray(p.marcas))) throw new Error("formato");
    const m = tudo(), r = { ...la.produtos }; let pend = false;
    for (const [c, p] of Object.entries(m.produtos)) if (!r[c] || (p.data || "") > (r[c].data || "")) { r[c] = p; pend = true; }
    guarda.por("marcas", { produtos: r, pend, tag }); pedeDesenho();
  }
  // Só dá por enviado se nada mudou durante o envio.
  function enviado(texto, tag) { const m = tudo(); m.tag = tag; m.pend = conteudo() !== texto; guarda.por("marcas", m); }
  const conteudo = () => JSON.stringify({ versao: 1, produtos: tudo().produtos }, null, 1);

  /* ---------- produtos do Estoque ---------- */
  // Lidos do cadastro do app de Estoque, que fica no mesmo endereço. Só código, nome e embalagem.
  async function estoque() {
    try {
      const t = await (await fetch("../estoque-nutricao-app/produtos.js", { cache: "no-cache" })).text();
      const l = JSON.parse(/window\.PRODUTOS\s*=\s*(\[[\s\S]*\])/.exec(t)[1]).map(p => ({ c: p.c, n: p.n, emb: p.g ? "controlado por " + p.su : p.e ? `${p.t} de ${nf(p.e, 3)} ${p.su}` : p.t }));
      guarda.por("estoque", l); return l;
    } catch { return guarda.ler("estoque", []); }
  }

  /* ---------- troca ---------- */
  function trocaAlimento(d, de, para) {
    const novo = []; d = Manejo.normaliza(structuredClone(d));
    for (const i of d.itens) {
      const x = de.includes(i.alimento) ? { ...i, alimento: para } : i, ja = x.alimento === para && novo.find(y => y.alimento === para);
      if (ja) { ja.inc = +(ja.inc + x.inc).toFixed(4); ja.grade = Manejo.une(ja, x); Manejo.poeVespera(ja, [...(ja.vespera || []), ...(x.vespera || [])], ja.grade); if (!x.tratador) delete ja.tratador; delete ja.dias; delete ja.horas; } else novo.push(x === i ? { ...i } : x);
    }
    d.refeicoes.forEach(o => { if (!o.diretos) return; const l = []; o.diretos.forEach(i => { const x = de.includes(i.alimento) ? { ...i, alimento: para } : i, ja = l.find(y => y.alimento === x.alimento);
      if (!ja) return l.push(x); const um = y => y.grupo ? y.g / (+d.animais || 1) : y.g || 0; ja.g = +(um(ja) + um(x)).toFixed(2); delete ja.grupo; ja.dias = [...new Set([...ja.dias, ...x.dias])].sort(); }); o.diretos = l; });
    return { ...d, itens: novo, ...(d.ordem && { ordem: [...new Set(d.ordem.map(a => de.includes(a) ? para : a))] }) };
  }
  function compara(d, de, para) {
    const conta = x => comDieta(x, () => {
      const r = calcula(), ref = r ? NUTS.filter(n => D.nuts.includes(n.col) && !/Ca\/P|EM\/PB/.test(n.col) && refNut(n) > 0) : [];
      return r && energia() > 0 && { g: r.todos.filter(i => de.includes(i.item.alimento) || i.item.alimento === para).reduce((s, i) => s + i.pesadoG, 0), total: r.pesado, en: r.kcal / energia() * 100, semEM: r.todos.some(i => i.item.alimento === para && !(i.em > 0)), nut: ref.map(n => ({ n, p: r.nutriente(n.col) / refNut(n) * 100 })) };
    });
    const a = conta({ ...nova(), ...d }), b = conta(trocaAlimento({ ...nova(), ...d }, de, para));
    if (!a || !b) return null;
    const piora = b.nut.filter((x, k) => x.p < 99.5 && x.p < a.nut[k].p - .5).map(x => ({ ...x, antes: a.nut.find(y => y.n === x.n).p, vazio: !(ALIM[para][x.n.col] > 0) }));
    return { a, b, piora };
  }
  const usam = (p, para) => { const de = p.marcas.filter(m => m !== para); return salvas().filter(d => !d.fora && [...d.itens, ...d.refeicoes.flatMap(o => o.diretos || [])].some(i => de.includes(i.alimento))); };
  function aplica(cod, para, ids) {
    const p = tudo().produtos[cod], de = p.marcas.filter(m => m !== para), agora = new Date().toISOString();
    if (ids.length && !guarda.por("lista", salvas().map(d => ids.includes(d.id) ? { ...trocaAlimento(Historico.comBase(d), de, para), data: agora, pend: true } : d))) return toast("Não consegui salvar neste navegador. Nada foi trocado.");
    if (ids.includes(D.id)) { if (sujo) { D = trocaAlimento(D, de, para); guarda.por("rascunho", D); } else abre(salvas().find(d => d.id === D.id)); }
    grava(cod, x => { x.trocas = [...(x.trocas || []), { data: agora, de: x.uso, para, quem: Nuvem.quem(), dietas: ids.length }].slice(-20); x.uso = para; delete x.falta; });
    toast(ids.length ? `Marca trocada em ${ids.length === 1 ? "1 dieta" : ids.length + " dietas"}.` : "Marca em uso atualizada.");
  }

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo" }, ...f);
  // Só estes grupos trocam de marca; carnes, grãos e outros ficam recolhidos na lista.
  const deMarca = p => p.marcas.length > 1 || p.marcas.some(m => /^(Ração|Suplementos|Sucedâneo)$/.test(ALIM[m]?.["Grupo alimentar"]));
  function tela(todos) {
    estoque();
    const l = ligados(), falta = Object.entries(tudo().produtos).filter(([, p]) => p.falta && !p.uso), ids = falta.map(x => x[0]), outros = l.filter(([c, p]) => !deMarca(p) && !ids.includes(c));
    const linha = ([c, p]) => el("button", { cls: "op", onclick: () => produto(c) }, p.nome, p.uso ? el("small", {}, "Em uso: " + p.uso) : el("small", { cls: "baixo" }, p.falta ? "Falta no Banco: " + p.falta : "Escolha a marca em uso"));
    janela("Rações em uso", null, corpo(el("p", { cls: "muted" }, "No Estoque o produto é um só. Aqui você diz qual marca está sendo usada, porque a composição muda."),
      falta.length ? [el("h3", {}, "Falta cadastrar no Banco"), falta.map(linha), el("h3", {}, "Rações e suplementos")] : null,
      l.filter(([c, p]) => deMarca(p) && !ids.includes(c)).map(linha), !l.length && el("p", {}, "Nenhum produto ligado ainda."),
      outros.length ? todos === true ? [el("h3", {}, "Outros alimentos"), outros.map(linha)] : el("button", { cls: "lnk", onclick: () => tela(true) }, `Mostrar os outros ${outros.length} alimentos ligados`) : null,
      el("div", {}, el("button", { cls: "btn", style: "margin-top:14px", onclick: ligar }, "+ Ligar um produto do Estoque")), el("div", { cls: "chips" }, el("button", { onclick: () => Ajustes.tela() }, "Voltar"))));
  }
  async function ligar() {
    const l = await estoque(), ja = ligados().map(x => x[0]);
    if (!l.length) return toast("Não consegui ler os produtos do Estoque. Confira a internet.");
    escolher("Produto do Estoque", l.filter(p => !ja.includes(p.c)).map(p => ({ v: p, t: p.n, s: p.emb })), p => novaMarca(p.c, p.n), true);
  }
  function novaMarca(cod, nome) {
    const ops = Object.values(ALIM).filter(a => !/^(Frutas|Legumes|Verduras)$/.test(a["Grupo alimentar"]) && !doAlimento(a.Alimento)).map(a => ({ v: a.Alimento, t: a.Alimento, s: CAT[a["Grupo alimentar"]]?.nome }));
    escolher("Marca de " + nome, ops, a => { grava(cod, p => { p.nome = nome; p.marcas = [...p.marcas, a]; if (p.marcas.length === 1 && !p.falta) p.uso = a; }); produto(cod); }, true);
  }
  const numero = (cod, k, rot, p) => el("label", { cls: "c" }, rot, el("input", { inputmode: "decimal", autocomplete: "off", placeholder: k === "rende" ? "1" : "", value: p[k] ? nf(p[k], 3) : "", onchange: e => { const v = lerNum(e.target.value); grava(cod, x => { if (v > 0) x[k] = v; else delete x[k]; }); e.target.value = v > 0 ? nf(v, 3) : ""; } }));
  function produto(cod) {
    const p = tudo().produtos[cod], emb = guarda.ler("estoque", []).find(x => x.c === cod)?.emb;
    janela(p.nome, null, corpo(el("p", { cls: "muted" }, `Código ${cod}` + (emb ? ` · no Estoque: ${emb}` : "")),
      p.marcas.map(m => el("div", { cls: "marca" }, el("div", {}, el("b", {}, m), !ALIM[m] && el("small", { cls: "baixo" }, "Não está no Banco atual")),
        m === p.uso ? el("span", { cls: "uso" }, "Em uso") : [ALIM[m] && el("button", { cls: "btn", onclick: () => revisa(cod, m) }, "Usar esta"), el("button", { cls: "x", "aria-label": "Retirar " + m, onclick: () => { grava(cod, x => x.marcas = x.marcas.filter(y => y !== m)); produto(cod); } }, "✕")])),
      p.falta && el("div", { cls: "aviso" }, `A marca usada hoje ainda não está no Banco: ${p.falta}. Quando ela estiver, toque em "+ Outra marca" e depois em "Usar esta".`),
      p.obs && el("p", {}, p.obs),
      el("div", { cls: "campos", style: "margin:12px 0" }, numero(cod, "rende", "1 kg do Estoque rende na dieta (kg)", p), !/kg/.test(emb || "kg") && numero(cod, "peso", "Peso de 1 unidade do Estoque (kg)", p)),
      el("p", { cls: "muted" }, "Rendimento: 0,5 quando metade é casca ou osso, 2 quando dobra de peso ao cozinhar. Vai servir para prever o consumo do Estoque; não muda a dieta."),
      el("p", { cls: "muted" }, "Coloque só marcas do mesmo produto. Cru, cozido ou sem pele são preparos: a escolha é feita na dieta. Se duas marcas são usadas ao mesmo tempo, cadastre dois produtos no Estoque."),
      p.trocas?.length ? el("p", { cls: "muted" }, "Última troca: " + new Date(p.trocas.at(-1).data).toLocaleDateString("pt-BR") + (p.trocas.at(-1).de ? `, de ${p.trocas.at(-1).de} para ${p.trocas.at(-1).para}.` : `, ${p.trocas.at(-1).para}.`)) : null,
      el("div", { cls: "chips" }, el("button", { onclick: () => novaMarca(cod, p.nome) }, "+ Outra marca"), el("button", { onclick: () => tela() }, "Voltar"),
        el("button", { onclick: () => { if (confirm(`Desligar ${p.nome}? As dietas não mudam.`)) { grava(cod, x => { x.marcas = []; x.uso = null; }); tela(); } } }, "Desligar produto"))));
  }
  function revisa(cod, para) {
    const p = tudo().produtos[cod], de = p.marcas.filter(m => m !== para), l = usam(p, para), emb = guarda.ler("estoque", []).find(x => x.c === cod)?.emb, sim = new Set(l.map(d => d.id));
    const seta = (a, b) => a === b ? a : `${a} → ${b}`, bt = el("button", { cls: "btn pri", onclick: () => { $("#dlg").close(); aplica(cod, para, [...sim]); } });
    const rot = () => bt.textContent = !sim.size ? "Só marcar como em uso" : `Trocar em ${sim.size === 1 ? "1 dieta" : sim.size + " dietas"}`; rot();
    janela("Trocar para " + para, null, corpo(el("div", { cls: "aviso" }, "Troque quando a marca nova começar a ser servida, não quando a compra chegar." + (emb ? ` No Estoque está como "${emb}": se a embalagem nova for diferente, o cadastro de lá precisa ser corrigido.` : "")),
      el("p", {}, l.length ? "Dietas salvas que usam outra marca. Desmarque as que não devem mudar." : "Nenhuma dieta salva no app usa outra marca deste produto."),
      l.map(d => {
        const c = compara(d, de, para);
        return el("label", { cls: "chk troca" }, el("input", { type: "checkbox", checked: true, onchange: e => { sim[e.target.checked ? "add" : "delete"](d.id); rot(); } }), el("div", {}, el("b", {}, d.nome),
          !c ? el("small", {}, "Dieta incompleta: sem cálculo para comparar.") : [
            el("small", {}, "Esta ração: " + seta(peso(c.a.g), peso(c.b.g))), el("small", {}, "Total do dia: " + seta(peso(c.a.total), peso(c.b.total))), el("small", {}, "Energia atendida: " + seta(nf(c.a.en) + "%", nf(c.b.en) + "%")),
            c.b.semEM && el("small", { cls: "baixo" }, "A marca nova está sem energia no Banco para este animal. As quantidades não são confiáveis."),
            c.piora.map(x => el("small", { cls: "baixo" }, `${x.n.nome}: ${nf(x.antes)}% → ${nf(x.p)}% do recomendado` + (x.vazio ? " (sem valor no Banco para a marca nova)" : ""))),
            !c.b.nut.length ? el("small", {}, "Sem recomendação para comparar os nutrientes.") : !c.piora.length && el("small", {}, "A troca não aumenta nenhuma falta de nutriente.")]));
      }),
      el("div", { cls: "topo", style: "margin:16px 0 0" }, bt, el("button", { cls: "btn", onclick: () => produto(cod) }, "Voltar"))));
  }
  // Aviso na dieta aberta, quando o alimento é de uma marca que deixou de ser a em uso.
  function avisoMarca(i) {
    const p = doAlimento(i.alimento);
    if (!p?.uso || p.uso === i.alimento || !ALIM[p.uso]) return null;
    return aviso("marca " + i.alimento, `${p.nome}: marca diferente da em uso`, "Outra marca", `${p.nome}: a marca em uso é ${p.uso}, e esta dieta está com ${i.alimento}. `, el("button", { onclick: () => mudou(() => D = trocaAlimento(D, [i.alimento], p.uso)) }, "Trocar nesta dieta"));
  }
  const rotulo = a => { const p = doAlimento(a); return p?.uso ? p.uso === a ? " · marca em uso" : " · fora de uso" : ""; };
  const produto1 = a => ligados().find(([, p]) => p.marcas.includes(a))?.[0] || a; // o produto do Estoque, ou o próprio alimento
  return { produto: produto1, tela, aviso: avisoMarca, rotulo, conteudo, junta, enviado, pend: () => !!tudo().pend, tag: () => tudo().tag };
})();
