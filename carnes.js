"use strict";
// Carnes e presas, no Painel: o que separar para a bancada usar em outro dia. São duas listas, porque saem de lugares diferentes (Lucas):
//   carnes e peixes, a retirar do congelador para descongelar; presas, que saem do Biotério, contadas por tamanho, com os insetos à parte.
// O dia escolhido é o de uso na bancada: entra o que ela prepara nele, também o que adianta para o dia seguinte. O padrão é amanhã; outro dia, ou mais de um, serve para adiantar a retirada.
// Com mais de um dia, a carne de cada dia já é separada na retirada (Lucas): cada item mostra quanto é de cada dia. O arredondamento é por dia, e o total é a soma do que aparece.
// Regras do Lucas (25/12/2026): ovo não entra, um dia de descongelamento basta e a perda ao descongelar é desconsiderada. Quantidades sempre para cima.
// As contas vêm do painel.js (P): grupo, soma, cat, fazEm e os dados das dietas em uso, com os internados.
const Carnes = (() => {
  const INSETO = /^(barata|besouro|bicho-da-seda|grilo|larva|mosca|tenebrio|minhoca|tubifex)/;
  // "carne", "presa", "inseto" ou nada. O coelho inteiro está no Banco como carne, mas é presa. Enlatados e farinhas não descongelam.
  function tipo(nome, cat) {
    const n = limpa(nome), c = cat(nome); if (/enlatad/.test(n)) return "";
    if (Medidas.escala(nome)) return "presa"; if (c === "Carnes" || c === "Pescado" || /^camarao/.test(n) && c === "Presa") return "carne";
    return c !== "Presa" || /^farinha/.test(n) ? "" : INSETO.test(n) ? "inseto" : "presa";
  }
  // Com e sem suplemento é o mesmo peixe no congelador.
  const nomeCarne = n => n.replace(/, com sup$/, ""), cozida = n => /cozid|assad/.test(limpa(n));
  // De um item em cada vasilha: quantas presas e quanto pesa cada uma. Sem isso na dieta, n é 0.
  const presas = i => i.pr ? { n: i.pr.n, w: i.pr.w, c: i.pr.c } : i.un > 0 ? { n: i.g1 / i.un, w: i.un } : { n: 0, w: 0 };
  function tamanho(e, x) {
    if (!e || !x.w) return ""; if (x.c) return x.c; const l = Medidas.faixas(e); return e.ate && x.w > e.ate ? "" : l.findLast(y => y.de <= x.w)?.c || "";
  }
  // dias: os dias da semana de uso (segunda é 0). Devolve { carne, presa, inseto }, cada um com [{ nome, c: tamanho, g: total exato, tot: soma dos dias já arredondados, q: quantas, por: [{ g, q }] de cada dia, arredondados, w: [menor, maior], cozida, ds: [{ nome, b: bancada, forma, serve: dia em que é servido, d: dia de uso, g, q }] }].
  function monta(P, linhas, dias) {
    const l = dias.flatMap(d => linhas.flatMap(x => P.fazEm(x, d).map(i => ({ i, x, serve: i.ant ? (d + 1) % 7 : d, d })))), sai = { carne: [], presa: [], inseto: [] }, m = new Map();
    l.forEach(({ i, x, serve, d }) => {
      const t = tipo(i.nome, P.cat); if (!t) return; let nome = nomeCarne(i.nome), c = "", p = { n: 0, w: 0 };
      if (t === "presa") { const e = Medidas.escala(i.nome); p = presas({ ...i, g1: i.g / x.n }); c = tamanho(e, p); nome = e ? e.t : i.nome.split(",")[0]; }
      if (t === "inseto") nome = i.nome;
      const semTam = t === "presa" && !p.n, k = [t, nome, c, semTam, c ? "" : p.w].join("|"); let y = m.get(k);
      if (!y) { m.set(k, y = { nome, c, g: 0, tot: 0, q: 0, por: dias.map(() => ({ g: 0, q: 0 })), w: [Infinity, 0], semTam, cozida: cozida(nome), ds: [] }); sai[t].push(y); }
      const n = p.n * x.n, o = y.por[dias.indexOf(d)]; y.g += i.g; o.g += i.g; o.q += n; if (p.w) y.w = [Math.min(y.w[0], p.w), Math.max(y.w[1], p.w)];
      const kd = [x.id, i.forma, d, i.ant].join("|"); let z = y.ds.find(o => o.k === kd); if (!z) y.ds.push(z = { k: kd, nome: x.f.nome, b: x.f.bancada, forma: i.forma, serve, ant: i.ant, d, g: 0, q: 0 }); z.g += i.g; z.q += n;
    });
    const abc = (a, b) => a.nome.localeCompare(b.nome, "pt"); Object.entries(sai).forEach(([t, s]) => s.forEach(y => { y.por.forEach(o => { o.q = Math.ceil(+o.q.toFixed(4)); o.g = acima(o.g, passo(t)); y.q += o.q; y.tot += o.g; }); y.ds.sort((a, b) => b.g - a.g || abc(a, b)); }));
    sai.carne.sort((a, b) => b.g - a.g); sai.inseto.sort((a, b) => b.g - a.g); sai.presa.sort((a, b) => abc(a, b) || a.semTam - b.semTam || a.w[0] - b.w[0]);
    return sai;
  }
  // Para cima: de 100 em 100 g ou, abaixo de 1 kg, de 10 em 10 g. Inseto, de grama em grama.
  const passo = t => t === "inseto" ? 1 : 10, sobe = (g, p) => Math.ceil(+(g / p).toFixed(4)) * p, acima = (g, p) => { const v = sobe(g, p); return v < 1000 ? v : sobe(g, 100); };
  const escrito = g => g < 1000 ? nf(g) + " g" : nf(g / 1000, 3) + " kg", peso = (g, p = 10) => escrito(acima(g, p));
  const uma = x => !x.w[1] ? "" : x.w[0] === x.w[1] ? `${nf(x.w[0], 1)} g cada` : `${nf(x.w[0], 1)} a ${nf(x.w[1], 1)} g cada`, rot = x => x.c ? `${x.nome} ${x.c}` : x.nome;
  const nota = x => x.semTam ? "A dieta não diz o tamanho nem quantas são" : x.cozida ? "Peso depois de cozido: retire um pouco mais" : uma(x), conta = (x, t) => t === "presa" && !x.semTam;
  const quanto = (x, t) => conta(x, t) ? nf(x.q) : escrito(x.tot), noDia = (x, t, k) => { const o = x.por[k]; return !(conta(x, t) ? o.q : o.g) ? "" : conta(x, t) ? nf(o.q) : escrito(o.g); };

  /* ---------- tela ---------- */
  let ini = 1, dur = 1; // para usar daqui a quantos dias e para quantos dias
  const abre = () => { ini = 1; dur = 1; }, cima = t => t[0].toUpperCase() + t.slice(1), no = d => (d > 4 ? "no " : "na ") + Ficha.NOMEDIA[d];
  function tela(P, linhas, escolhe) {
    const hj = new Date(), datas = Array.from({ length: dur }, (_, k) => P.mais(hj, ini + k)), dias = datas.map(P.semanaDe), r = monta(P, linhas, dias), diz = t => `${P.DIAS[P.semanaDe(t)]}, ${P.dm(t)}`;
    const rotDia = t => `${P.DIAS[P.semanaDe(t)].slice(0, 3)} ${P.dm(t)}`, porDia = f => dur > 1 ? el("div", { cls: "pDias", style: `--n:${dur}` }, datas.map((t, k) => el("span", {}, el("small", {}, rotDia(t)), el("b", {}, f(k) || "—")))) : null;
    const para = dur === 1 ? diz(datas[0]) : `${diz(datas[0])}, até ${diz(datas.at(-1))}`, linha = (x, t, y) => el("p", {}, el("span", {}, y.nome, el("small", {}, " " + [y.b && "Bancada " + y.b, y.forma?.toLowerCase(), y.ant && `adiantado, servido ${no(y.serve)}`].filter(Boolean).join(" · "))), el("b", {}, conta(x, t) ? nf(y.q, 1) : P.gramas(y.g)));
    const det = (x, t) => dur === 1 ? x.ds.map(y => linha(x, t, y)) : datas.map((q, k) => { const l = x.ds.filter(y => y.d === dias[k]); return l.length ? [el("h5", {}, cima(diz(q))), l.map(y => linha(x, t, y))] : null; });
    const lista = (l, t) => l.map(x => el("details", { cls: "pAlim pCarne" }, el("summary", {}, el("b", {}, rot(x), nota(x) ? el("small", { cls: x.semTam || x.cozida ? "at" : "" }, nota(x)) : null), el("span", {}, dur > 1 ? el("small", {}, "total ") : null, el("strong", {}, quanto(x, t)), conta(x, t) ? el("small", {}, x.q > 1 ? "unidades" : "unidade") : null), porDia(k => noDia(x, t, k))), det(x, t)));
    const parte = (t, s, l, tp, folhas, vazio) => el("section", {}, el("div", { cls: "pAcao" }, el("div", {}, el("h3", {}, t), el("p", { cls: "muted" }, s)), l.length ? el("button", { cls: "btn", onclick: () => Ficha.imprime([folhas()]) }, "Imprimir lista") : null), l.length && dur > 1 ? el("div", { cls: "pTudo" }, porDia(k => tp === "carne" ? escrito(P.soma(l, x => x.por[k].g)) : nf(P.soma(l, x => conta(x, tp) ? x.por[k].q : 0)) + " un")) : null, l.length ? lista(l, tp) : el("p", { cls: "muted" }, vazio));
    const kgs = P.soma(r.carne, x => x.tot), un = P.soma(r.presa, x => conta(x, "presa") ? x.q : 0);
    return [el("p", { cls: "pPara" }, el("b", {}, "Para usar em")), escolhe("Dia de uso", Array.from({ length: 7 }, (_, k) => k ? cima(diz(P.mais(hj, k + 1))) : `Amanhã, ${P.dm(P.mais(hj, 1))}`), ini - 1, k => { ini = k + 1; P.tela(); }),
      el("p", { cls: "pPara" }, el("b", {}, "Quantos dias de uso")), escolhe("Quantos dias", ["1 dia", "2 dias", "3 dias", "4 dias"], dur - 1, k => { dur = k + 1; P.tela(); }),
      el("p", { cls: "muted" }, `O que as bancadas preparam ${dur === 1 ? "nesse dia" : "nesses dias"}, também o que adiantam para o dia seguinte. Toque em um item para ver as dietas.`),
      el("div", { cls: "pDuasL" }, parte("Carnes e peixes", `Do congelador, ${escrito(kgs)} no total. Uso: ${para}.`, r.carne, "carne", () => folha(P, "Carnes e peixes para descongelar", para, datas, [["Congelador", r.carne, "carne"]]), "Nenhuma carne ou peixe."),
        el("div", {}, parte("Presas", `Do Biotério, ${un === 1 ? "1 unidade" : nf(un) + " unidades"}. Uso: ${para}.`, r.presa, "presa", () => folha(P, "Presas do Biotério", para, datas, [["Presas", r.presa, "presa"], ["Insetos", r.inseto, "inseto"]]), "Nenhuma presa."),
          r.inseto.length ? [el("h4", {}, "Insetos"), lista(r.inseto, "inseto")] : null))];
  }
  // Com mais de um dia, a folha tem uma coluna por dia de uso, cada uma com o seu quadrinho.
  function folha(P, t, para, datas, bs) {
    const n = datas.length, varios = n > 1, larg = 34, un = (x, tp) => conta(x, tp) ? " un" : null, dia = (x, tp, k) => { const v = noDia(x, tp, k); return el("td", {}, v ? el("span", { cls: "pQ" }, P.quadrinho(), el("b", {}, v), un(x, tp)) : "—"); };
    const cols = varios ? [["Item", 64], ...datas.map(d => [`${P.DIAS[P.semanaDe(d)]} ${P.dm(d)}`, larg]), ["Total", 28], ["Observação", 189 - n * larg]] : [["Separado", 24], ["Item", 110], ["Quantidade", 45], ["Observação", 102]];
    const lin = (x, tp) => { const item = el("td", {}, el("b", {}, rot(x))), tot = el("td", {}, el("b", {}, quanto(x, tp)), un(x, tp)), obs = el("td", {}, nota(x)); return el("tr", {}, varios ? [item, datas.map((_, k) => dia(x, tp, k)), tot, obs] : [el("td", { cls: "c" }, P.quadrinho()), item, tot, obs]); };
    return P.folha(t, "Para usar: " + para, P.tabela(cols, bs.filter(b => b[1].length).flatMap(([s, l, tp]) => [...(bs.length > 1 ? [P.sub(s, cols.length)] : []), ...l.map(x => lin(x, tp))])));
  }
  return { abre, tela, monta, tipo, peso };
})();
