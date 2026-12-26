"use strict";
// Blocos de preparo: em cada bancada, as dietas parecidas, de itens e de animais, são feitas em sequência, com os mesmos itens já na bancada (Lucas, 26/12/2026).
// O bloco é escolhido na etapa 1 da formulação, depois da bancada (campo `bloco`, o nome). A lista de cada bancada fica em Configurações (ajustes.js).
// Na ficha vão `bloco` e `blocoN`, a posição dele na lista, porque o tablet só lê as fichas. A ordem é de Ficha.ordena: a hora do bloco é a da dieta que começa mais cedo no dia, e a posição desempata.
// A Veterinária continua na frente, fora dos blocos. As dietas que só têm o que adiantar continuam no fim, também por bloco. Sem blocos, tudo segue como antes.
const Blocos = (() => {
  // Os trechos da lista do dia, já na ordem: [{ k, t: título, bloco, so: só para adiantar, l: fichas }]. As dietas sem bloco que ficam juntas são um trecho só.
  function trechos(l, d) {
    const r = []; l.forEach(f => { const so = !Ficha.horaDoDia(f, d), b = f.vet ? "" : f.bloco || "", c = [so ? 1 : 0, f.vet ? "vet" : "", b].join("|"), u = r[r.length - 1]; if (u?.c === c) u.l.push(f); else r.push({ c, so, bloco: b, t: f.vet ? "Veterinária" : b || "Dietas sem bloco", l: [f] }); });
    r.forEach((x, n) => x.k = x.bloco ? x.c : x.c + "|" + n); return r;
  }
  const tem = l => l.some(f => f.bloco && !f.vet);
  /* O que separar para um grupo de fichas no dia d: uma linha para cada alimento e forma de preparo, [{ nome, forma, hoje, am }], com hoje e am (o que se adianta para o dia seguinte) já escritos, ou nada.
     Soma o que vai em todas as vasilhas, depois do arredondamento de cada uma, para bater com o que a pessoa pesa. O mesmo alimento fica junto, e o de maior peso vem antes. */
  function itens(l, d) {
    const m = new Map(), total = new Map();
    l.forEach(f => (f.recintos ? Ficha.grupos(f) : [null]).forEach(g => f.refeicoes.forEach(o => o.itens.forEach(i => {
      const q = i.ant ? "am" : "hoje"; if (!i.dias.includes(i.ant ? (d + 1) % 7 : d)) return;
      const x = g ? Ficha.serve(i, i, o, g) : i, n = !g ? o.vasilhas : g.recs.reduce((s, r) => s + (o.porAnimal ? r.n : o.vasilhas), 0), tam = i.pr ? Ficha.presa(x).c : "", un = i.med || i.pr ? 0 : i.un, k = [i.nome, i.forma, i.pr ? "presa" : un ? un + "|" + (i.nu || "") : "", tam].join("|");
      let y = m.get(k); if (!y) m.set(k, y = { nome: i.nome, forma: i.forma || "", un, nu: i.nu, tam, pr: i.pr, s: {} }); const z = y.s[q] ||= { g: 0, n: 0 }; z.g += x.g * n; z.n += (x.pr?.n || 0) * n; total.set(i.nome, (total.get(i.nome) || 0) + x.g * n);
    }))));
    const escreve = (y, z) => !z ? "" : y.pr ? Ficha.quanto({ g: z.g, pr: { t: y.pr.t, n: z.n, c: y.tam } }) : y.un ? `${Ficha.quanto({ g: +z.g.toFixed(3), un: y.un, nu: y.nu })} (${inteiro(z.g)})` : inteiro(z.g);
    const peso = y => (y.s.hoje?.g || 0) + (y.s.am?.g || 0);
    return [...m.values()].sort((a, b) => total.get(b.nome) - total.get(a.nome) || a.nome.localeCompare(b.nome, "pt") || peso(b) - peso(a)).map(y => ({ nome: y.nome, forma: y.forma, hoje: escreve(y, y.s.hoje), am: escreve(y, y.s.am) }));
  }
  const inteiro = g => Ficha.pesa(g < 1000 ? Math.ceil(+g.toFixed(4)) : g); // no total, a grama inteira basta
  // A mesma tabela na tela e no papel. t: os nomes das duas colunas; sem eles, os dias da semana. r: as linhas, quando a tela divide a tabela em duas.
  function tabela(l, d, t = [Ficha.NOMEDIA[d].replace(/^./, x => x.toUpperCase()), "Para " + Ficha.NOMEDIA[(d + 1) % 7]], r = itens(l, d)) {
    const cols = [["hoje", t[0]], ["am", t[1]]].filter(([k]) => r.some(x => x[k]));
    return el("table", { cls: "blItens" }, el("thead", {}, el("tr", {}, el("th", {}, "Item"), cols.map(([, t]) => el("th", {}, t)))),
      el("tbody", {}, r.map((x, n) => el("tr", { cls: r[n - 1]?.nome === x.nome ? "mesmo" : "" }, el("td", {}, el("b", {}, x.nome), x.forma ? el("small", {}, " " + x.forma) : null), cols.map(([k]) => el("td", { cls: x[k] ? k : "" }, x[k]))))));
  }
  // A ficha f com o bloco da ficha de origem.
  const acerta = (f, de) => { if (!f || f.bloco === de.bloco && f.blocoN === de.blocoN) return f; const { bloco, blocoN, ...x } = f; return { ...x, ...(de.bloco && { bloco: de.bloco, ...(de.blocoN != null && { blocoN: de.blocoN }) }) }; };
  return { trechos, tem, itens, tabela, acerta };
})();
