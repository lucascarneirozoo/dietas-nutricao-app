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
    // Uma linha por alimento, uma coluna por refeição do dia, pela hora em que é oferecida.
    const cols = x.refeicoes.map(o => ({ ...o, itens: o.itens.filter(vai(dia)) })).filter(o => o.itens.length).sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99")), linhas = [];
    cols.forEach((o, k) => o.itens.forEach(i => { let l = linhas.find(y => y.item === i.item && y.forma === i.forma && y.nota === i.nota && !y.cels[k]); if (!l) linhas.push(l = { item: i.item, forma: i.forma, nota: i.nota, cels: [] }); l.cels[k] = i; }));
    const ord = n => { const k = (d.ordem || []).indexOf(n); return k < 0 ? 999 : k; }; linhas.sort((a, b) => ord(a.item) - ord(b.item));
    const trat = (x.tratador || []).filter(vai(dia)), cada = cols.some(o => o.vasilhas > 1), alimento = l => no("td", "ft-al", no("b", "", l.item), " ", no("small", "", [l.forma, l.nota].filter(Boolean).join(", ")));
    // ks: as refeições desta tabela; comT: com a parte do tratador embaixo.
    const tabela = (ks, comT) => { const n = Math.max(1, ks.length), c = e => { e.colSpan = n; return e; }, faixa = no("th", "", "Direto pelo tratador", no("small", "", "total do recinto no dia")); faixa.colSpan = n + 1;
      return no("table", "ft-tab",
        ks.length ? no("thead", "", no("tr", "", no("th", "ft-al", "Da cozinha", cada ? no("small", "", "quantidade em cada vasilha") : null), ks.map(k => cols[k]).map(o => no("th", "ft-q ft-" + (o.tipo || "comum"), no("b", "", o.hora || "–"), no("span", "", o.nome)))), no("tr", "ft-vas", no("th", "", "Vasilhas"), ks.map(k => no("td", "", String(cols[k].vasilhas))))) : null,
        ks.length ? no("tbody", "", linhas.filter(l => ks.some(k => l.cels[k])).map(l => no("tr", "", alimento(l), ks.map(k => no("td", "ft-q ft-" + (cols[k].tipo || "comum"), l.cels[k] ? quanto(l.cels[k], cols[k].vasilhas) : null))))) : null,
        comT && trat.length ? no("tbody", "ft-trat", no("tr", "ft-faixa", faixa), trat.map(i => no("tr", "", no("td", "ft-al", no("b", "", i.item)), c(no("td", "ft-q", quanto({ quantidade: i.quantidade })))))) : null); };
    // No celular, de duas em duas refeições, uma tabela embaixo da outra: nenhuma refeição fica escondida ao lado.
    const ks = cols.map((_, k) => k), partes = ks.filter(k => k % 2 === 0).map(k => ks.slice(k, k + 2));
    const tab = !cols.length && !trat.length ? no("p", "ft-nada", "Nada a oferecer neste dia.") : cols.length < 3 ? tabela(ks, true) : [no("div", "ft-largo", tabela(ks, true)), no("div", "ft-estreito", partes.map((p, n) => tabela(p, n === partes.length - 1)))];
    const obs = [...(d.obs || []), ...(x.obs ? [x.obs] : [])];
    return no("article", "ft", alto, d.incompleta ? no("p", "ft-muda", no("b", "", "Falta a parte do tratador: "), "confira com a Nutrição.") : null, tab, obs.length ? no("div", "ft-obs", no("b", "", "Observações"), obs.map(t => no("p", "", t))) : null);
  }
  return { fichas, doRecinto, tem, desenha };
})();
