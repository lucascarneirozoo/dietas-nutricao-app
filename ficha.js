"use strict";
// Ficha de preparo: o que a bancada precisa saber para montar as refeições de um animal ou grupo.
// Ao liberar uma dieta, o app guarda nela esta ficha pronta, com as quantidades já calculadas. A bancada só vê a ficha liberada:
// mudanças na dieta, no Banco ou na marca em uso só chegam lá quando o formulador libera de novo.
// Formato: { v: 1, nome, comum, setor, recinto, bancada, animais, vet, obs, elaborada, liberada,
//   refeicoes: [{ nome, tipo, prep, oferta, vasilhas, itens: [{ nome, g (em cada vasilha), un (peso de uma unidade, se for contado), forma, dias (segunda é 0) }] }] }
const Ficha = (() => {
  const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], NOMEDIA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
  const VARIADOS = { "Frutas": "Frutas variadas", "Legumes": "Legumes variados", "Verduras": "Folhas variadas" }; // na dieta, é a média da categoria
  const data = iso => iso ? new Date(iso).toLocaleDateString("pt-BR") : "–";
  const animais = n => n > 1 ? n + " animais" : "1 animal";
  const quanto = i => i.un ? nf(i.g / i.un, 1) + " un" : peso(i.g);
  const deCada = i => i.un ? `de ${peso(i.un)}` : "";
  const total = (i, v) => v > 1 ? "total " + (i.un ? nf(i.g * v / i.un, 1) + " un" : peso(i.g * v)) : "";
  // Do nome da dieta só aparece o que diz algo além do nome comum: "Lobo Guará - Caju" vira "Lobo-guará" e "Caju".
  function resto(nome, comum) {
    const c = limpa(comum).match(/[a-z0-9]+/g) || []; let p = 0;
    for (const w of c) { const m = /^[^a-z0-9]*([a-z0-9]+)/.exec(limpa(nome.slice(p))); if (!m || m[1].replace(/s$/, "") !== w.replace(/s$/, "")) return nome; p += m[0].length; }
    return nome.slice(p).replace(/^[\s\-–:,]+/, "");
  }
  const titulo = f => f.comum && f.comum.split(",").length < 3 ? { t: f.comum, s: resto(f.nome.normalize("NFC"), f.comum) } : { t: f.nome, s: f.comum };
  const vasilhas = (o, f) => o.vasilhas > 1 ? `${o.vasilhas} vasilhas${o.vasilhas === f.animais ? ", uma por animal" : " iguais"}. Em cada uma:` : f.animais > 1 ? `1 vasilha para os ${f.animais} animais` : "1 vasilha";

  // Monta a ficha da dieta aberta (D) com o resultado do cálculo.
  function monta(r) {
    const l = CATS.flatMap(c => r.itens.filter(x => ALIM[x.item.alimento]["Grupo alimentar"] === c.id)), v = Manejo.vasilhas();
    const nome = i => { const c = CAT[ALIM[i.alimento]["Grupo alimentar"]]; return c.media === i.alimento && VARIADOS[c.id] || i.alimento; };
    return { v: 1, nome: D.nome, comum: (D.especie || "").replace(/\s*\([^)]*\)/g, "").trim(), setor: D.setor || "", recinto: D.recinto || "", bancada: D.bancada || "", animais: +D.animais || 1, vet: !!D.vet, obs: (D.obs || "").trim(),
      refeicoes: D.refeicoes.map((o, k) => ({ nome: Manejo.rot(k) + (o.tipo ? "" : " refeição"), tipo: o.tipo || "", prep: o.prep || "", oferta: o.oferta || "", vasilhas: v[k],
        itens: l.flatMap(x => { const dias = Manejo.grade(x.item)[k]; return dias.length ? [{ nome: nome(x.item), g: +x.porcoes[k].toFixed(3), un: x.item.gUn > 0 ? x.item.gUn : 0, forma: Manejo.forma(x.item), dias }] : []; }) })).filter(o => o.itens.length) };
  }
  const igual = (a, b) => { const s = f => { const { elaborada, liberada, ...x } = f; return JSON.stringify(x); }; return s(a) === s(b); };
  // O que se serve no dia: as refeições que têm algum item, com o nome que têm na dieta.
  const doDia = (f, d) => f.refeicoes.map(o => ({ ...o, itens: o.itens.filter(i => i.dias.includes(d)) })).filter(o => o.itens.length);

  /* Folha A4 em pé. Vale para a semana toda, como a ficha em papel de hoje: só precisa de outra quando a dieta for liberada de novo. */
  function folha(f) {
    const { t, s } = titulo(f), linhas = f.refeicoes.reduce((n, o) => n + o.itens.length + 1.6, 0) + f.obs.split("\n").length;
    const dado = (r, v, c = "") => el("div", { cls: c }, el("small", {}, r), el("b", {}, v || "–"));
    return el("section", { cls: "folha", style: `--l:${linhas > 34 ? .8 : linhas > 26 ? .9 : 1}` },
      el("div", { cls: "fcab" }, el("img", { src: document.querySelector("header img")?.src || "logo.png", alt: "Zoo São Paulo" }), el("div", {}, el("small", {}, "Ficha de preparo"), el("b", {}, "Bancada " + (f.bancada || "–"))), f.vet ? el("div", { cls: "fvet" }, "VETERINÁRIA: preparar primeiro") : null),
      el("h1", {}, t, s ? el("small", {}, s) : null),
      el("div", { cls: "fdados" }, dado("Recinto", f.recinto), dado("Setor", f.setor), dado("Animais", f.animais), dado("Dieta elaborada em", data(f.elaborada)), dado("Liberada para o preparo em", f.liberada ? data(f.liberada) : "ainda não")),
      el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Item"), DIAS.map(d => el("th", {}, d)), el("th", {}, "Apresentação"))),
        f.refeicoes.map(o => el("tbody", { cls: o.tipo }, el("tr", { cls: "fref" }, el("th", { colspan: 9 }, el("b", {}, o.nome), o.tipo ? " (preparo separado)" : "", ` · Preparo ${o.prep || "–"} · Oferta ${o.oferta || "–"} · `, vasilhas(o, f))),
          o.itens.map(i => el("tr", {}, el("td", {}, i.nome, i.un ? el("small", {}, ` unidade ${deCada(i)}`) : null), DIAS.map((_, d) => el("td", { cls: "n" }, i.dias.includes(d) ? i.un ? nf(i.g / i.un, 1) + " un" : peso(i.g) : "–")), el("td", {}, i.forma)))))),
      f.obs ? el("div", { cls: "fobs" }, el("b", {}, "Observações"), el("p", {}, f.obs)) : null,
      el("p", { cls: "frod" }, `Impressa em ${data(new Date().toISOString())}. Vale até a dieta ser liberada de novo.`));
  }
  function imprime(l) {
    document.getElementById("papel")?.remove();
    document.body.append(el("div", { id: "papel" }, l.map(folha)));
    Promise.all([...document.querySelectorAll("#papel img")].map(i => i.decode().catch(() => {}))).then(() => print());
  }
  // Prontas antes das outras: as da Veterinária. Depois, pela primeira hora de preparo, o setor e o recinto.
  function ordena(l, d) {
    const h = f => (d == null ? f.refeicoes : doDia(f, d)).map(o => o.prep || "99").sort()[0] || "99", c = (a, b) => a.localeCompare(b, "pt", { numeric: true });
    return l.slice().sort((a, b) => b.vet - a.vet || c(h(a), h(b)) || c(a.setor, b.setor) || c(a.recinto, b.recinto) || c(titulo(a).t, titulo(b).t) || c(a.nome, b.nome));
  }
  return { monta, igual, doDia, folha, imprime, ordena, titulo, data, animais, quanto, deCada, total, vasilhas, NOMEDIA };
})();
