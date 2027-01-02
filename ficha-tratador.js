"use strict";
// A ficha da dieta para quem cuida do animal: o desenho da ficha do tablet do Preparo, com o que é oferecido direto pelo tratador na mesma folha (Lucas, 02/01/2027).
// Usa só o Resumo.json (formato em modulos.js) e ficha-tratador.css, e nada mais deste app: os outros módulos carregam os dois arquivos daqui, para a ficha ser a mesma em todo lugar.
//   fichas(resumo): uma por dieta e recinto, [{ d: dieta, x: recinto }]. doRecinto(resumo, z): as de um recinto do ZIMS. tem(f, dia): há algo a oferecer no dia? desenha(f, dia): o elemento pronto. dia: segunda é 0.
const FichaTratador = (() => {
  const no = (tag, cls, ...f) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...f.flat(9).filter(x => x != null && x !== "")); return e; };
  const vai = dia => i => !i.dias || i.dias.includes(dia), curta = iso => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const fichas = r => r.dietas.flatMap(d => d.recintos.map(x => ({ d, x }))), doRecinto = (r, z) => fichas(r).filter(f => f.x.z.includes(z));
  const tem = ({ x }, dia) => x.refeicoes.some(o => o.itens.some(vai(dia))) || !!x.tratador?.some(vai(dia));
  const quanto = (i, vezes) => no("span", "ft-qt", vezes > 1 ? no("i", "", vezes + " × ") : null, no("b", "", i.quantidade), i.unidade ? [" ", no("small", "", i.unidade)] : null);
  function desenha({ d, x }, dia) {
    const [nome, comum] = [d.nome, (d.especie || "").replace(/\s*\([^)]*\)/g, "").trim()], dado = (r, v) => no("span", "", r + " ", no("b", "", String(v || "–")));
    const ondeZ = x.z.length ? x.z.join(", ") : x.r, mudou = (d.mudou || []).filter(m => !m.r || m.r === x.r);
    const alto = no("div", "ft-quem", no("h3", "", nome, comum && !nome.toLowerCase().startsWith(comum.toLowerCase()) ? no("small", "", comum) : null), d.internado ? no("span", "ft-vet", "VETERINÁRIA") : null,
      no("div", "ft-dados", dado("Recinto", ondeZ), x.animal && x.r !== ondeZ && x.r !== nome ? dado("Nome", x.r) : null, dado("Animais", x.n), dado("Ponto", x.ponto), d.liberada ? dado("Liberada em", new Date(d.liberada).toLocaleDateString("pt-BR")) : null),
      mudou.map(m => no("p", "ft-muda", `Mudou em ${curta(m.em)}: ${m.item}, `, m.antes && m.agora ? [`de ${m.antes} para `, no("b", "", m.agora)] : m.agora ? ["entrou, ", no("b", "", m.agora)] : no("b", "", "não oferecer mais"))));
    // Uma linha por alimento, uma coluna por refeição do dia, pela hora em que é oferecida. O que é direto pelo tratador vem primeiro, e o da cozinha embaixo, nas mesmas colunas (Lucas, 02/01/2027); a refeição que só tem itens dele também é uma coluna.
    const cols = x.refeicoes.map(o => ({ ...o, itens: o.itens.filter(vai(dia)), trat: [] })).filter(o => o.itens.length);
    (x.tratador || []).filter(vai(dia)).forEach(i => { let o = cols.find(o => o.nome === i.refeicao); if (!o) cols.push(o = { nome: i.refeicao, tipo: i.tipo, hora: i.hora, itens: [], trat: [] }); o.trat.push(i); });
    cols.sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
    const junta = campo => { const l = []; cols.forEach((o, k) => o[campo].forEach(i => { let y = l.find(y => y.item === i.item && y.forma === i.forma && y.nota === i.nota && !y.cels[k]); if (!y) l.push(y = { item: i.item, forma: i.forma, nota: i.nota, cels: [] }); y.cels[k] = i; })); return l; };
    const ord = n => { const k = (d.ordem || []).indexOf(n); return k < 0 ? 999 : k; }, linhas = junta("itens").sort((a, b) => ord(a.item) - ord(b.item)), trat = junta("trat"), cada = cols.some(o => o.vasilhas > 1);
    const alimento = l => no("td", "ft-al", no("b", "", l.item), " ", no("small", "", [l.forma, l.nota].filter(Boolean).join(", ")));
    // "3 feixes (24 kg)": o que oferecer em destaque, e o peso menor, embaixo.
    const dele = i => { const k = i.quantidade.indexOf(" ("); return k < 0 ? no("span", "ft-qt", no("b", "", i.quantidade)) : no("span", "ft-qt", no("b", "", i.quantidade.slice(0, k)), " ", no("small", "ft-peso", i.quantidade.slice(k + 1))); };
    // ks: as refeições desta tabela.
    const tabela = ks => { const tipo = k => "ft-q ft-" + (cols[k].tipo || "comum"), daqui = l => l.filter(y => ks.some(k => y.cels[k])), coz = daqui(linhas), seu = daqui(trat), faixa = (cls, nome, s) => { const c = no("th", "", nome, s ? no("small", "", s) : null); c.colSpan = ks.length + 1; return no("tr", "ft-faixa " + cls, c); };
      const corpo = (l, cel) => l.map(y => no("tr", "", alimento(y), ks.map(k => no("td", tipo(k), y.cels[k] ? cel(y.cels[k], cols[k]) : null))));
      return no("table", "ft-tab",
        no("thead", "", no("tr", "", no("th", "ft-al", "Horário"), ks.map(k => no("th", tipo(k), no("b", "", cols[k].hora || "–"), no("span", "", cols[k].nome))))),
        seu.length ? no("tbody", "ft-trat", faixa("ft-seu", "Direto pelo tratador", "quantidade no recinto"), corpo(seu, dele)) : null,
        coz.length ? no("tbody", "", faixa("ft-coz", "Da cozinha", cada ? "quantidade em cada vasilha" : ""), no("tr", "ft-vas", no("th", "", "Vasilhas"), ks.map(k => no("td", "", String(cols[k].vasilhas || "–")))), corpo(coz, (i, o) => quanto(i, o.vasilhas))) : null); };
    // No celular, de duas em duas refeições, uma tabela embaixo da outra: nenhuma refeição fica escondida ao lado.
    const ks = cols.map((_, k) => k), partes = ks.filter(k => k % 2 === 0).map(k => ks.slice(k, k + 2));
    const tab = !cols.length ? no("p", "ft-nada", "Nada a oferecer neste dia.") : cols.length < 3 ? tabela(ks) : [no("div", "ft-largo", tabela(ks)), no("div", "ft-estreito", partes.map(p => tabela(p)))];
    const obs = [...(d.obs || []), ...(x.obs ? [x.obs] : [])];
    return no("article", "ft", alto, d.incompleta ? no("p", "ft-muda", no("b", "", "Falta a parte do tratador: "), "confira com a Nutrição.") : null, tab, obs.length ? no("div", "ft-obs", no("b", "", "Observações"), obs.map(t => no("p", "", t))) : null);
  }
  return { fichas, doRecinto, tem, desenha };
})();
