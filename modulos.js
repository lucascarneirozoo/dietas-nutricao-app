"use strict";
// O resumo das dietas para os outros módulos (Lucas, 02/01/2027): quem só visualiza vê a dieta por ele, dentro do manejo, sem abrir a pasta das dietas.
// Vai só o que foi liberado para a bancada, já calculado e escrito como a cozinha e o tratador leem. Não vão fórmula, nutriente, energia, preço, peso do animal, observação nem quem mudou.
// A conta do dono grava em "Trocas/Dietas/Resumo.json", ao lado da pasta de dados (poeResumo, em nuvem.js). Os outros módulos só leem, e aqui nada é lido de lá. Na tela, é a parte Para os módulos do Painel.
// Formato: { versao: 1, em, dietas: [{ id, nome, especie, liberada, internado (1: dieta de animal internado), incompleta (1: não deu para calcular o que o tratador oferece),
//   recintos: [{ z: [o recinto como está no ZIMS, pode ser mais de um ou nenhum], r: como está na dieta, animal: GAN, só na dieta de um animal, n: animais, ponto: onde a cozinha deixa,
//     refeicoes: [{ nome, hora, vasilhas, itens: [{ item, quantidade (em cada vasilha), forma, dias }] }], tratador: [{ item, quantidade (no recinto, por dia), dias }] }],
//   mistura: { "Frutas variadas": texto }, mudou: [{ em, r, item, antes, agora }], o que mudou para o tratador nos últimos 7 dias }] }
// dias: segunda é 0; sem ele, é todo dia. Campo vazio não aparece.
const Modulos = (() => {
  const PASTA = "Trocas", SUB = "Dietas", ARQUIVO = "Resumo.json", escrito = t => t.replace(/\u00a0/g, " "), emDias = ds => ds.length < 7 && { dias: ds };
  const quantidade = i => { const u = Ficha.uma(i); return escrito(Ficha.quanto(i) + (u ? ` (${u})` : "")); };
  // O recinto do ZIMS: o que veio do plantel ou, se foi digitado, os que têm a espécie da dieta e o mesmo nome escrito de outro jeito.
  function noPlantel(x, d, bicho, grupos) {
    if (bicho) return [bicho.z]; if (x.z) return [x.z]; const r = x.onde ?? x.r, g = grupos.get(d?.id) || [], l = r ? g.filter(y => Atribuir.lugar(r, y.z)) : [];
    return [...new Set((l.length || d?.recintos?.length > 1 ? l : g).map(y => y.z))].filter(Boolean);
  }
  function monta({ trat, usadas, semConta }) {
    const grupos = new Map(); Atribuir.confere().grupos.forEach(g => g.dietas.forEach(d => { if (!grupos.has(d.id)) grupos.set(d.id, []); grupos.get(d.id).push(g); }));
    const bichos = new Map(Populacao.animais().filter(a => a.i).map(a => [a.i, a])), chave = (id, r) => id + "|" + r, doTrat = new Map(), mudou = new Map();
    Painel.oferta(trat).forEach(x => { const k = chave(x.id, x.r); doTrat.set(k, [...(doTrat.get(k) || []), ...x.itens.flatMap(i => i.ps.map(p => ({ item: i.nome, quantidade: escrito(Painel.quantoT(i, p.g)), ...emDias(p.ds) })))]); });
    Painel.mudancasT(usadas).forEach(t => { if (!mudou.has(t.id)) mudou.set(t.id, []); mudou.get(t.id).push({ em: t.em, ...(t.r && { r: t.r }), item: t.nome, ...(t.a && { antes: escrito(t.a) }), ...(t.b && { agora: escrito(t.b) }) }); });
    return usadas.map(({ d, f }) => {
      const recintos = (f.recintos ? Ficha.grupos(f) : [null]).flatMap(g => (g ? g.recs : [{ r: f.recinto || "", n: +f.animais || 1 }]).map(x => {
        const a = x.i && bichos.get(x.i), ponto = Painel.setorDe(f, x), t = d && doTrat.get(chave(d.id, x.r || ""));
        return { z: noPlantel(x, d, a, grupos), r: x.r || "", ...(a && { animal: a.g }), n: x.n, ponto,
          refeicoes: f.refeicoes.map(o => ({ nome: o.nome, ...(o.oferta && { hora: o.oferta }), vasilhas: g ? Ficha.vasNo(o, x.n) : o.vasilhas, itens: o.itens.map(i => g ? Ficha.serve(i, i, o, g) : i).map(i => ({ item: i.nome, quantidade: quantidade(i), ...(i.forma && { forma: i.forma }), ...emDias(i.dias) })) })),
          ...(t && { tratador: t }) };
      }));
      return { id: d ? d.id : "internado " + f.de, nome: Ficha.titulo(f).t, ...(d && Especies.de(d) && { especie: Especies.de(d) }), ...(f.liberada && { liberada: f.liberada }), ...(!d && { internado: 1 }), ...(d && semConta.includes(d.nome) && { incompleta: 1 }), recintos, ...(f.mix && { mistura: f.mix }), ...(d && mudou.has(d.id) && { mudou: mudou.get(d.id) }) };
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }) || (a.id < b.id ? -1 : 1));
  }
  // A conta acompanha a do Painel, que só é refeita quando muda o dia, uma dieta ou uma configuração, e também o plantel.
  let feito = null;
  function dietas() { const r = Painel.reunido(); if (!r) return null; const p = Populacao.animais(); if (feito?.r !== r || feito.p !== p) feito = { r, p, l: monta(r) }; return feito.l; }
  // O texto que vai para a pasta, sem a hora do envio, e a marca curta dele, para saber se mudou. Sem nenhuma dieta, não há o que mandar: o arquivo de antes fica.
  function conteudo() { const l = dietas(); if (!l?.length) return null; const t = JSON.stringify(l); let h = 5381; for (let k = 0; k < t.length; k++) h = (h * 33 ^ t.charCodeAt(k)) >>> 0; return { t, h: h + "-" + t.length }; }
  const arquivo = (t, em) => `{"versao":1,"em":"${em}","dietas":${t}}`;
  const ler = () => guarda.ler("modulos", {}), enviado = (h, em) => guarda.por("modulos", { h, em });

  /* ---------- tela, no Painel ---------- */
  const rotDias = i => i.dias ? Manejo.rotDias(i.dias) : "", quando = em => new Date(em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(", ", " às ");
  const linhaDe = i => el("p", {}, el("span", {}, i.item, el("small", {}, [i.forma, rotDias(i)].filter(Boolean).join(" · "))), el("b", {}, i.quantidade));
  const rotulo = x => [x.r && (/^recinto/i.test(x.r) || x.animal ? x.r : "Recinto " + x.r), x.n === 1 ? "1 animal" : nf(x.n) + " animais", x.ponto].filter(Boolean).join(" · "), semLugar = d => !d.internado && d.recintos.some(x => !x.z.length);
  const umRecinto = x => [el("h4", {}, rotulo(x), x.z.length && !(x.z.length === 1 && x.z[0] === x.r) ? el("small", {}, " No plantel: " + x.z.join(", ")) : null),
    x.refeicoes.flatMap(o => [el("p", { cls: "mRef" }, el("span", {}, [o.nome, o.hora].filter(Boolean).join(", ")), o.vasilhas > 1 ? el("small", {}, `${nf(o.vasilhas)} vasilhas, em cada uma:`) : null), o.itens.map(linhaDe)]), x.tratador ? [el("p", { cls: "mRef" }, el("span", {}, "O tratador oferece")), x.tratador.map(linhaDe)] : null];
  let busca = "";
  function tela() {
    const l = dietas(); if (!l) return [el("p", { cls: "muted" }, "Falta o Banco de alimentos para montar o resumo.")];
    const { em, h } = ler(), c = conteudo(), dono = Acesso.dono(), faltam = Populacao.animais().length ? l.filter(semLugar) : [], lista = el("div"), chaves = new Map(l.map(d => [d, palavras([d.nome, d.especie, ...d.recintos.flatMap(x => [x.r, ...x.z])].filter(Boolean).join(" "))]));
    const mostra = () => { const p = palavras(busca), v = l.filter(d => p.every(w => chaves.get(d).some(t => t.startsWith(w)))), corta = v.slice(0, 60);
      lista.replaceChildren(...corta.map(d => { const x = el("details", { cls: "pAlim mDie" }, el("summary", {}, el("b", {}, d.nome), el("span", {}, d.internado ? "Internado" : d.recintos.length === 1 ? rotulo(d.recintos[0]).split(" · ").slice(0, -1).join(" · ") : d.recintos.length + " recintos")));
        x.addEventListener("toggle", () => { if (x.open && x.children.length === 1) x.append(el("div", {}, d.incompleta ? el("div", { cls: "aviso" }, "Não consegui calcular o que o tratador oferece nesta dieta.") : null, d.recintos.map(umRecinto), d.mistura ? Object.entries(d.mistura).map(([n, t]) => el("small", { cls: "mMix" }, `${n}: ${t}`)) : null)); }); return x; }),
        el("p", { cls: "muted" }, v.length ? v.length > corta.length ? `E mais ${v.length - corta.length}. Escreva o nome para achar.` : "" : "Nenhuma dieta com esse nome.")); };
    mostra();
    return [el("p", { cls: "muted" }, "É isto que os outros módulos recebem: as dietas liberadas, com o que chega da cozinha e o que o tratador oferece. Não vão fórmula, nutrientes, preços, pesos dos animais nem observações."),
      el("p", { "data-f": "mEnvio" }, el("b", {}, l.length === 1 ? "1 dieta. " : `${nf(l.length)} dietas. `), !dono ? "O envio é feito pela conta dona da pasta, quando ela abre a Formulação ou o Painel." : !em ? "Ainda não enviado." : c && c.h !== h ? `Enviado em ${quando(em)}. Há mudanças para enviar: vão na próxima sincronização.` : `Enviado em ${quando(em)} e em dia.`),
      faltam.length ? el("details", { cls: "aviso", "data-f": "mFalta" }, el("summary", {}, faltam.length === 1 ? "1 dieta tem recinto que não achei no plantel" : `${nf(faltam.length)} dietas têm recinto que não achei no plantel`), el("p", {}, "Nos outros módulos, a dieta fica sem recinto certo. Corrija o recinto na dieta ou envie o plantel atual."), faltam.map(d => el("div", {}, `${d.nome}: ${d.recintos.filter(x => !x.z.length).map(x => x.r || "sem recinto").join(", ")}`))) : null,
      el("input", { type: "search", "data-f": "mBusca", placeholder: "Nome do animal, espécie ou recinto", "aria-label": "Procurar dieta", autocomplete: "off", value: busca, oninput: e => { busca = e.target.value; mostra(); } }), lista];
  }
  return { PASTA, SUB, ARQUIVO, dietas, conteudo, arquivo, ler, enviado, tela, abre: () => busca = "" };
})();
