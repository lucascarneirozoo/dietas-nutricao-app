"use strict";
// Ficha de preparo: o que a bancada precisa saber para montar as refeições de um animal ou grupo.
// Ao liberar uma dieta, o app guarda nela esta ficha pronta, com as quantidades já calculadas. A bancada só vê a ficha liberada:
// mudanças na dieta, no Banco ou na marca em uso só chegam lá quando o formulador libera de novo.
// Formato: { v: 1, nome, comum, setor, recinto, bancada, animais, vet, obs, elaborada, liberada,
//   refeicoes: [{ nome, tipo, prep, oferta, vasilhas, vesp (preparada um dia antes), itens: [{ nome, g (em cada vasilha), un (peso de uma unidade, se for contado),
//     forma, dias em que é servido (segunda é 0), ant (o item é preparado um dia antes) }] }] }
const Ficha = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], NOMEDIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
  const VARIADOS = { "Frutas": "Frutas variadas", "Legumes": "Legumes variados", "Verduras": "Folhas variadas" }; // na dieta, é a média da categoria
  const data = iso => iso ? new Date(iso).toLocaleDateString("pt-BR") : "–";
  // Na ficha, kg sempre com duas casas, para cima. O toFixed tira o resíduo da conta: 1,57 não vira 1,58.
  const acima = v => Math.ceil(+(v * 100).toFixed(4)) / 100;
  const pesa = g => g >= 1000 ? acima(g / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kg" : nf(acima(g), 2) + " g";
  const quanto = i => i.un ? nf(i.g / i.un, 1) + " un" : pesa(i.g);
  // Do nome da dieta só aparece o que diz algo além do nome comum: "Lobo Guará - Caju" vira "Lobo-guará" e "Caju".
  function resto(nome, comum) {
    const c = limpa(comum).match(/[a-z0-9]+/g) || []; let p = 0;
    for (const w of c) { const m = /^[^a-z0-9]*([a-z0-9]+)/.exec(limpa(nome.slice(p))); if (!m || m[1].replace(/s$/, "") !== w.replace(/s$/, "")) return nome; p += m[0].length; }
    return nome.slice(p).replace(/^[\s\-–:,]+/, "");
  }
  const titulo = f => f.comum && f.comum.split(",").length < 3 ? { t: f.comum, s: resto(f.nome.normalize("NFC"), f.comum) } : { t: f.nome, s: f.comum };

  // Monta a ficha da dieta aberta (D) com o resultado do cálculo.
  function monta(r) {
    const l = CATS.flatMap(c => r.itens.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id)), v = Manejo.vasilhas();
    const nome = i => { const c = CAT[ALIM[i.alimento]["Grupo alimentar"]]; return c.media === i.alimento && VARIADOS[c.id] || i.alimento; };
    return { v: 1, nome: D.nome, comum: (D.especie || "").replace(/\s*\([^)]*\)/g, "").trim(), setor: D.setor || "", recinto: D.recinto || "", bancada: D.bancada || "", animais: +D.animais || 1, vet: !!D.vet, obs: (D.obs || "").trim(),
      refeicoes: D.refeicoes.map((o, k) => ({ nome: Manejo.rot(k) + (o.tipo ? "" : " refeição"), tipo: o.tipo || "", prep: o.prep || "", oferta: o.oferta || "", vasilhas: v[k], ...(o.vespera && { vesp: 1 }),
        itens: l.flatMap(x => { const dias = Manejo.grade(x.item)[k]; return dias.length ? [{ nome: nome(x.item), g: +x.porcoes[k].toFixed(3), un: x.item.gUn > 0 ? x.item.gUn : 0, forma: Manejo.forma(x.item), dias, ...((o.vespera || x.item.vespera) && { ant: 1 }) }] : []; }) })).filter(o => o.itens.length) };
  }
  const igual = (a, b) => { const s = f => { const { elaborada, liberada, ...x } = f; return JSON.stringify(x); }; return s(a) === s(b); };
  // O que se serve no dia e o que se adianta nele para o dia seguinte: as refeições que têm algum item.
  const soCom = (f, vale) => f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(vale) })).filter(o => o.itens.length);
  const doDia = (f, d) => soCom(f, i => i.dias.includes(d));
  const adianta = (f, d) => soCom(f, i => i.ant && i.dias.includes((d + 1) % 7));
  const temTrabalho = (f, d) => doDia(f, d).length + adianta(f, d).length > 0;

  /* A tabela do tablet, igual em todas as fichas: um alimento por linha, uma refeição por coluna, na ordem do preparo.
     Sem o dia, vale para a semana toda. Cada linha: { nome, forma, un, cels: [item ou nada, em cada coluna] }. */
  function tabela(f, d) {
    const hoje = i => d == null || i.dias.includes(d), amanha = i => d != null && i.ant && i.dias.includes((d + 1) % 7), h = o => (o.vesp ? "0" : "1") + (o.prep || "99");
    const cols = f.refeicoes.filter(o => o.itens.some(i => hoje(i) || amanha(i))).map((o, k) => ({ o, k })).sort((a, b) => h(a.o).localeCompare(h(b.o)) || a.k - b.k).map(x => x.o);
    const linhas = vale => {
      const l = [];
      cols.forEach((o, k) => o.itens.filter(vale).forEach(i => {
        let x = l.find(y => y.nome === i.nome && y.forma === i.forma && y.un === i.un && !y.cels[k]); if (!x) l.push(x = { nome: i.nome, forma: i.forma, un: i.un, cels: cols.map(() => null) });
        x.cels[k] = i;
      })); return l;
    };
    return { cols, hoje: linhas(hoje), amanha: linhas(amanha) };
  }
  const vasilhas = (o, f) => o.vasilhas > 1 ? o.vasilhas + " vasilhas" : f.animais > 1 ? "1 para o grupo" : "1 vasilha";
  const cada = o => o.vasilhas > 1 ? `cada uma das ${o.vasilhas}` : "";
  const cabecalho = (o, f) => [el("b", {}, o.nome), el("span", { cls: "hp" }, o.vesp ? "Véspera " : o.tipo ? "Separado " : "Preparo ", el("b", {}, o.prep || "–")), el("span", {}, "Oferta ", el("b", {}, o.oferta || "–")), el("span", {}, vasilhas(o, f))];
  const apresenta = x => [el("span", { cls: "fo" }, x.forma), x.un ? el("small", {}, "un de " + pesa(x.un)) : null];

  /* Folha A4 em pé, para a semana toda, no desenho da planilha antiga: ao lado do alimento, em quais refeições ele entra; os horários ficam embaixo.
     Uma linha por alimento. Refeições com outra quantidade, outros dias ou outra forma ficam em outra linha, para nunca somar nem trocar porções. */
  function semana(f) {
    const { cols } = tabela(f), l = [];
    f.refeicoes.forEach(o => o.itens.forEach(i => {
      const igual = y => y.nome === i.nome && y.forma === i.forma && y.un === i.un, dias = String(i.dias), x = l.find(y => igual(y) && y.g === i.g && String(y.dias) === dias && !y.refs.some(r => r.o === o));
      if (x) return x.refs.push({ o, ant: i.ant });
      const k = l.findLastIndex(igual), novo = { ...i, refs: [{ o, ant: i.ant }] }; if (k < 0) l.push(novo); else l.splice(k + 1, 0, novo);
    }));
    const comuns = cols.filter(o => !o.tipo);
    l.forEach(x => { x.refs.sort((a, b) => cols.indexOf(a.o) - cols.indexOf(b.o)); x.parcial = !comuns.every(o => x.refs.some(r => r.o === o)); });
    return { cols, linhas: l };
  }
  function folha(f) {
    const { t, s } = titulo(f), { cols, linhas } = semana(f), curto = o => o.nome.replace(" refeição", ""), V = () => el("i", { cls: "fv" }, "V");
    const dado = (r, v, c = "") => el("div", { cls: c }, el("small", {}, r), el("b", {}, v || "–"));
    return el("section", { cls: "folha", style: `--l:${linhas.length > 24 ? .8 : 1}` },
      el("div", { cls: "fcab" }, el("img", { src: document.querySelector("header img")?.src || "logo.png", alt: "Zoo São Paulo" }), el("div", {}, el("small", {}, "Ficha de preparo"), el("b", {}, "Bancada " + (f.bancada || "–"))), f.vet ? el("div", { cls: "fvet" }, "VETERINÁRIA: preparar primeiro") : null),
      el("h1", {}, t, s ? el("small", {}, s) : null),
      el("div", { cls: "fdados" }, dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais), dado("Dieta elaborada em", data(f.elaborada)), dado("Liberada para o preparo em", f.liberada ? data(f.liberada) : "ainda não")),
      el("div", { cls: "fdieta" }, el("p", { cls: "ftit" }, el("b", {}, "Quantidade por vasilha"), ", em cada refeição indicada"),
        el("table", {}, el("thead", {}, el("tr", {}, el("th", { cls: "al" }, "Item"), el("th", { cls: "re" }, "Refeição"), el("th", { cls: "u" }, "Un"), DIAS.map(d => el("th", {}, d)), el("th", { cls: "ap" }, "Apresentação"))),
          el("tbody", {}, linhas.map(x => { const [n, u] = quanto(x).split(" "); return el("tr", { cls: x.parcial ? "parcial" : "" }, el("td", {}, x.nome),
            el("td", { cls: "re" }, x.refs.map((r, k) => [k ? ", " : "", r.o.tipo ? el("em", { cls: r.o.tipo }, curto(r.o)) : curto(r.o), r.ant ? V() : null])), el("td", { cls: "u" }, u), DIAS.map((_, d) => el("td", { cls: "n" }, x.dias.includes(d) ? n : "")), el("td", { cls: "ap" }, x.forma, x.un ? el("small", {}, "un de " + pesa(x.un)) : null)); })))),
      el("div", { cls: "fpe" },
        el("table", {}, el("thead", {}, el("tr", {}, ["Refeição", "Preparo", "Oferta", "Vasilhas"].map(x => el("th", {}, x)))),
          el("tbody", {}, cols.map(o => el("tr", {}, el("td", {}, o.tipo ? el("em", { cls: o.tipo }, curto(o)) : el("b", {}, curto(o))), el("td", {}, el("b", {}, o.prep || "–"), o.vesp ? V() : null), el("td", {}, o.oferta || "–"), el("td", {}, o.vasilhas === 1 && f.animais > 1 ? "1 (grupo)" : o.vasilhas))))),
        el("div", { cls: "fobs" }, el("b", {}, "Observações"), el("p", {}, f.obs || "–"))),
      linhas.some(x => x.refs.some(r => r.ant)) ? el("p", { cls: "fleg" }, V(), " Preparar um dia antes do dia marcado.") : null,
      el("p", { cls: "frod" }, `Impressa em ${data(new Date().toISOString())}. Vale até a dieta ser liberada de novo.`));
  }
  function imprime(l) {
    document.getElementById("papel")?.remove();
    document.body.append(el("div", { id: "papel" }, l.map(folha)));
    Promise.all([...document.querySelectorAll("#papel img")].map(i => i.decode().catch(() => {}))).then(() => print());
  }
  // Prontas antes das outras: as da Veterinária. Depois, pela primeira hora de preparo do dia (sem o que já foi feito na véspera), o setor e o recinto.
  function ordena(l, d) {
    const horas = f => d == null ? f.refeicoes : [...soCom(f, i => !i.ant && i.dias.includes(d)), ...adianta(f, d).filter(o => o.vesp)];
    const h = f => horas(f).map(o => o.prep || "99").sort()[0] || "99", c = (a, b) => a.localeCompare(b, "pt", { numeric: true });
    return l.slice().sort((a, b) => b.vet - a.vet || c(h(a), h(b)) || c(a.setor, b.setor) || c(a.recinto, b.recinto) || c(titulo(a).t, titulo(b).t) || c(a.nome, b.nome));
  }
  return { monta, igual, doDia, temTrabalho, tabela, cabecalho, apresenta, cada, folha, imprime, ordena, titulo, data, quanto, NOMEDIA };
})();
