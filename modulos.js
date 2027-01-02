"use strict";
// O resumo das dietas para os outros módulos (Lucas, 02/01/2027): quem só visualiza vê a dieta por ele, dentro do manejo, sem abrir a pasta das dietas.
// Vai só o que foi liberado para a bancada, já calculado e escrito como a cozinha e o tratador leem. Não vão fórmula, nutriente, energia, preço, peso do animal nem quem mudou.
// A conta do dono grava em "Trocas/Dietas/Resumo.json", ao lado da pasta de dados (poeResumo, em nuvem.js). Os outros módulos só leem, e aqui nada é lido de lá. Na tela, é a parte Para os módulos do Painel.
// Formato: { versao: 1, em, dietas: [{ id, nome, especie, liberada, internado (1: dieta de animal internado), incompleta (1: não deu para calcular o que o tratador oferece),
//   recintos: [{ z: [o recinto como está no ZIMS, pode ser mais de um ou nenhum], r: como está na dieta, animal: GAN, só na dieta de um animal, n: animais, ponto: onde a cozinha deixa,
//     refeicoes: [{ nome, tipo ("enriquecimento" ou "condicionamento"), hora da oferta, vasilhas, itens: [{ item, quantidade e unidade (em cada vasilha: "2" e "unidades"), nota ("unidade de 50 g"), forma, dias }] }], tratador: [{ item, refeicao, tipo, hora, quantidade (no recinto, naquela refeição), dias }], obs }],
//   ordem: [os alimentos da cozinha, na ordem da ficha], obs: [as observações, uma por linha, com a proporção dos variados], mudou: [{ em, r, item, antes, agora }], o que mudou para o tratador nos últimos 7 dias }] }
// O desenho da ficha, igual para todos os módulos, está em ficha-tratador.js.
// dias: segunda é 0; sem ele, é todo dia. Campo vazio não aparece.
const Modulos = (() => {
  const PASTA = "Trocas", SUB = "Dietas", ARQUIVO = "Resumo.json", escrito = t => t.replace(/\u00a0/g, " "), emDias = ds => ds.length < 7 && { dias: ds };
  const quantidade = i => { const [n, u] = Ficha.partido(i), nota = i.med ? "" : Ficha.uma(i); return { quantidade: escrito(n), unidade: escrito(i.med ? `${u} de ${Ficha.pesa(i.un)}` : u), ...(nota && { nota: escrito(nota) }) }; };
  // O recinto do ZIMS: o que veio do plantel ou, se foi digitado, os que têm a espécie da dieta e o mesmo nome escrito de outro jeito.
  function noPlantel(x, d, bicho, grupos) {
    if (bicho) return [bicho.z]; if (x.z) return [x.z]; const r = x.onde ?? x.r, g = grupos.get(d?.id) || [], l = r ? g.filter(y => Atribuir.lugar(r, y.z)) : [];
    return [...new Set((l.length || d?.recintos?.length > 1 ? l : g).map(y => y.z))].filter(Boolean);
  }
  function monta({ trat, usadas, semConta }) {
    const grupos = new Map(); Atribuir.confere().grupos.forEach(g => g.dietas.forEach(d => { if (!grupos.has(d.id)) grupos.set(d.id, []); grupos.get(d.id).push(g); }));
    const bichos = new Map(Populacao.animais().filter(a => a.i).map(a => [a.i, a])), chave = (id, r) => id + "|" + r, doTrat = new Map(), mudou = new Map();
    // Cada refeição à parte: o que a dieta divide em mais de uma alimentação aparece dividido (Lucas, 02/01/2027).
    const refs = new Map(); trat.forEach(x => refs.has(x.o.nome) ? refs.get(x.o.nome).push(x) : refs.set(x.o.nome, [x]));
    [...refs].forEach(([refeicao, l]) => Painel.oferta(l).forEach(x => { const o = l.find(y => y.id === x.id).o; const k = chave(x.id, x.r); doTrat.set(k, [...(doTrat.get(k) || []), ...x.itens.flatMap(i => i.ps.map(p => ({ item: i.nome, refeicao, ...(o.tipo && { tipo: o.tipo }), ...(o.oferta && { hora: o.oferta }), quantidade: escrito(Painel.quantoT(i, p.g)), ...emDias(p.ds) })))]); }));
    Painel.mudancasT(usadas).forEach(t => { if (!mudou.has(t.id)) mudou.set(t.id, []); mudou.get(t.id).push({ em: t.em, ...(t.r && { r: t.r }), item: t.nome, ...(t.a && { antes: escrito(t.a) }), ...(t.b && { agora: escrito(t.b) }) }); });
    return usadas.map(({ d, f }) => {
      const recintos = (f.recintos ? Ficha.grupos(f) : [null]).flatMap(g => (g ? g.recs : [{ r: f.recinto || "", n: +f.animais || 1 }]).map(x => {
        const a = x.i && bichos.get(x.i), ponto = Painel.setorDe(f, x), t = d && doTrat.get(chave(d.id, x.r || ""));
        return { z: noPlantel(x, d, a, grupos), r: x.r || "", ...(a && { animal: a.g }), n: x.n, ponto,
          refeicoes: f.refeicoes.map(o => ({ nome: o.nome, ...(o.tipo && { tipo: o.tipo }), ...(o.oferta && { hora: o.oferta }), vasilhas: g ? Ficha.vasNo(o, x.n) : o.vasilhas, itens: o.itens.map(i => g ? Ficha.serve(i, i, o, g) : i).map(i => ({ item: i.nome, ...quantidade(i), ...(i.forma && { forma: i.forma }), ...emDias(i.dias) })) })),
          ...(t && { tratador: t }), ...(x.obs && { obs: x.obs }) };
      }));
      const obs = Ficha.observacoes({ ...f, recintos: null }).filter(Boolean);
      return { id: d ? d.id : "internado " + f.de, nome: Ficha.titulo(f).t, ...(d && Especies.de(d) && { especie: Especies.de(d) }), ...(f.liberada && { liberada: f.liberada }), ...(!d && { internado: 1 }), ...(d && semConta.includes(d.nome) && { incompleta: 1 }), recintos, ordem: Ficha.ordemDe(f), ...(obs.length && { obs }), ...(d && mudou.has(d.id) && { mudou: mudou.get(d.id) }) };
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt", { numeric: true }) || (a.id < b.id ? -1 : 1));
  }
  // A conta acompanha a do Painel, que só é refeita quando muda o dia, uma dieta ou uma configuração, e também o plantel.
  let feito = null;
  function dietas() { const r = Painel.reunido(); if (!r) return null; const p = Populacao.animais(); if (feito?.r !== r || feito.p !== p) feito = { r, p, l: monta(r) }; return feito.l; }
  // O texto que vai para a pasta, sem a hora do envio, e a marca curta dele, para saber se mudou. Sem nenhuma dieta, não há o que mandar: o arquivo de antes fica.
  function conteudo() { const l = dietas(); if (!l?.length) return null; const t = JSON.stringify(l); let h = 5381; for (let k = 0; k < t.length; k++) h = (h * 33 ^ t.charCodeAt(k)) >>> 0; return { t, h: h + "-" + t.length }; }
  const arquivo = (t, em) => `{"versao":1,"em":"${em}","dietas":${t}}`;
  const ler = () => guarda.ler("modulos", {}), enviado = (h, em) => guarda.por("modulos", { h, em });

  /* ---------- tela, no Painel: a mesma ficha que os outros módulos mostram (ficha-tratador.js) ---------- */
  const quando = em => new Date(em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(", ", " às "), animais = n => n === 1 ? "1 animal" : nf(n) + " animais";
  const semLugar = d => !d.internado && d.recintos.some(x => !x.z.length), onde = x => x.z.length ? x.z.join(", ") : x.r || "sem recinto";
  let busca = "", dia = nDia(new Date()), aberta = null;
  function tela() {
    const l = dietas(); if (!l) return [el("p", { cls: "muted" }, "Falta o Banco de alimentos para montar as fichas.")];
    const corpo = el("div"), fs = FichaTratador.fichas({ dietas: l }), chave = f => f.d.id + "|" + f.x.r, chaves = new Map(fs.map(f => [f, palavras([f.d.nome, f.d.especie, f.x.r, ...f.x.z].filter(Boolean).join(" "))]));
    const acha = () => { const p = palavras(busca); return fs.filter(f => p.every(w => chaves.get(f).some(t => t.startsWith(w)))); };
    const poe = k => { aberta = k; desenha(); const d = $("#dlg"); if (d.open) d.scrollTop = 0; };
    function ficha(f) {
      const v = acha(), k = v.indexOf(f), passa = (t, g) => el("button", { cls: "btn", disabled: !g, onclick: () => poe(chave(g)) }, t);
      return [el("div", { cls: "mTopo" }, el("button", { cls: "btn", "data-f": "mLista", onclick: () => poe(null) }, "‹ Lista"), el("span", {}), passa("Anterior", v[k - 1]), passa("Próxima", v[k + 1])),
        el("div", { cls: "pSel", role: "group", "aria-label": "Dia da semana" }, Ficha.NOMEDIA.map((t, n) => el("button", { "aria-pressed": String(n === dia), onclick: () => { dia = n; desenha(); } }, t[0].toUpperCase() + t.slice(1)))), FichaTratador.desenha(f, dia)];
    }
    function lista() {
      const { em, h } = ler(), c = conteudo(), faltam = Populacao.animais().length ? l.filter(semLugar) : [], achados = el("div");
      const mostra = () => { const v = acha(); achados.replaceChildren(...v.slice(0, 60).map(f => el("button", { cls: "op mFic", onclick: () => poe(chave(f)) }, el("b", {}, f.d.nome), el("small", {}, [f.d.internado && "Internado", "Recinto " + onde(f.x).replace(/^recinto /i, ""), animais(f.x.n)].filter(Boolean).join(" · ")))), el("p", { cls: "muted" }, v.length > 60 ? `E mais ${v.length - 60}. Escreva o nome ou o recinto para achar.` : v.length ? "" : "Nenhuma ficha com esse nome.")); };
      mostra();
      return [el("p", { cls: "muted" }, "As fichas que os outros módulos mostram: o que chega da cozinha e o que é direto pelo tratador. Não vão fórmula, nutrientes, preços nem pesos dos animais."),
        el("p", { "data-f": "mEnvio" }, el("b", {}, l.length === 1 ? "1 dieta. " : `${nf(l.length)} dietas. `), !Acesso.dono() ? "O envio é feito pela conta dona da pasta, quando ela abre a Formulação ou o Painel." : !em ? "Ainda não enviado." : c && c.h !== h ? `Enviado em ${quando(em)}. Há mudanças para enviar: vão na próxima sincronização.` : `Enviado em ${quando(em)} e em dia.`),
        faltam.length ? el("details", { cls: "aviso", "data-f": "mFalta" }, el("summary", {}, faltam.length === 1 ? "1 dieta tem recinto que não achei no plantel" : `${nf(faltam.length)} dietas têm recinto que não achei no plantel`), el("p", {}, "Nos outros módulos, a dieta fica sem recinto certo. Corrija o recinto na dieta ou envie o plantel atual."), faltam.map(d => el("div", {}, `${d.nome}: ${d.recintos.filter(x => !x.z.length).map(x => x.r || "sem recinto").join(", ")}`))) : null,
        el("input", { type: "search", "data-f": "mBusca", placeholder: "Nome do animal, espécie ou recinto", "aria-label": "Procurar ficha", autocomplete: "off", value: busca, oninput: e => { busca = e.target.value; mostra(); } }), achados];
    }
    function desenha() { const f = aberta && fs.find(x => chave(x) === aberta); corpo.replaceChildren(...[f ? ficha(f) : lista()].flat().filter(Boolean)); }
    desenha(); return [corpo];
  }
  return { PASTA, SUB, ARQUIVO, dietas, conteudo, arquivo, ler, enviado, tela, abre: () => { busca = ""; aberta = null; dia = nDia(new Date()); } };
})();
