"use strict";
// Os três nomes da dieta: do animal, comum e científico (Lucas, 28/12/2026).
// Na dieta, animal é o nome do animal, que pode ficar vazio, e especie traz os outros dois: "Nome comum (Nome científico)", separados por vírgula quando a dieta é de várias espécies.
// nome é o rótulo em uma linha, para listas e avisos, montado aqui: "Bugio-ruivo - Fulano" ou só "Bugio-ruivo". Se o nome do animal já começa pela espécie ("Arara casal"), ele basta. O nome científico sai só no resumo técnico, nunca na ficha.
// A dieta de antes não tem o campo animal: o que foi digitado em nome segue valendo inteiro, até alguém preencher o nome do animal.
const Nomes = (() => {
  const lista = t => (t || "").split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean);
  const partes = e => lista(e).map(t => { const m = /^([^(]*)(?:\((.*)\))?/.exec(t); return { c: m[1].trim(), s: (m[2] || "").trim() }; });
  const monta = l => l.filter(x => x.c || x.s).map(x => [x.c, x.s && `(${x.s})`].filter(Boolean).join(" ")).join(", ");
  const comum = d => partes(d.especie).map(x => x.c).filter(Boolean).join(", ");
  // Com várias espécies, a que está sem nome científico fica com um traço no lugar, para os outros não trocarem de dono.
  const cientifico = d => { const l = partes(d.especie); return l.some(x => x.s) ? l.map(x => x.s || "–").join(", ") : ""; };
  const antiga = d => !!d.nome && d.animal == null, plano = x => limpa(x).replace(/[^a-z0-9]+/g, " ").trim();
  function rotulo(d) {
    const c = lista(comum(d)), a = (d.animal || "").trim(), e = c.length > 2 ? `${c[0]} e mais ${c.length - 1}` : c.join(" e ");
    return !a ? e : !c.length || c.length > 2 || plano(a).split(" ")[0] === plano(c[0]).split(" ")[0] ? a : `${e} - ${a}`;
  }
  // Refaz o rótulo depois de mudar um dos nomes. As padrão têm nome próprio.
  const acerta = d => { if (!d.padrao && !antiga(d)) { d.animal ??= ""; d.nome = rotulo(d); } return d; };
  function poeAnimal(d, v) { d.animal = v.trim(); acerta(d); }
  // conhecidas: as espécies já usadas. Ao escolher um nome comum conhecido, o científico vem junto.
  function poeComum(d, v, conhecidas = []) {
    const era = partes(d.especie), novos = lista(v), sei = conhecidas.flatMap(partes).filter(x => x.c && x.s);
    d.especie = monta(novos.map((c, k) => { const igual = era.find(x => plano(x.c) === plano(c)), sabe = sei.find(x => plano(x.c) === plano(c)); return { c, s: igual?.s || sabe?.s || (era.length === novos.length && !novos.some(n => plano(n) === plano(era[k].c)) ? era[k].s : "") }; }));
    acerta(d);
  }
  function poeCientifico(d, v) {
    const c = partes(d.especie).map(x => x.c).filter(Boolean), s = lista(v).map(x => /^[–-]$/.test(x) ? "" : x.replace(/[()]/g, "")), n = Math.max(c.length, 1);
    d.especie = monta(Array.from({ length: n }, (_, k) => ({ c: c[k] || "", s: (k === n - 1 ? s.slice(k).filter(Boolean).join(" e ") : s[k]) || "" }))); acerta(d);
  }
  // novas: [{ c, s }], espécies que passam a comer a dieta. Em "Papagaios", sem nome científico, entram todas no mesmo nome, e o nome da dieta fica. A espécie sem nome comum conhecido vai junto da última.
  function inclui(d, novas) {
    const l = partes(d.especie), grupo = l.length === 1 && l[0].c && !l[0].s;
    novas.forEach(x => { const u = l.at(-1); if (u && (grupo || !x.c)) u.s = [u.s, x.s].filter(Boolean).join(" e "); else l.push({ ...x }); }); d.especie = monta(l); acerta(d);
  }
  const animal = d => d.animal ?? d.nome ?? "";
  return { comum, cientifico, animal, antiga, rotulo, acerta, poeAnimal, poeComum, poeCientifico, inclui };
})();
