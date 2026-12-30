"use strict";
// O que falta atribuir: a mesma escrita do recinto e da espécie, os três avisos e o que é marcado como certo. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), { dieta } = monta;
const A = (g, e, z, x = {}) => ({ g, i: "X" + g, e, z, ...x });
async function comeca(t, animais, dietas) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  dietas.forEach((d, k) => s.poe("Z" + k, { name: `x [${d.id}].json`, file: {}, pai: "DI", c: JSON.stringify(d) })); s.poe("PT", { name: "Plantel.json", file: {}, pai: "ROOT", c: JSON.stringify({ versao: 1, em: "2027-01-01T10:00:00Z", arq: "2027-01-01", animais, data: "2027-01-01T10:00:00Z" }) });
  const a = await s.aparelho(), ve = (b = a) => b.p.evaluate(() => { const c = Atribuir.confere(); return { e: c.especies.map(g => g[0].e), r: c.recintos.map(g => g.e + "|" + g.z), d: c.dietas.map(x => x.d.id + "|" + x.r) }; }); return { s, a, ve };
}

test("o mesmo recinto escrito de outro jeito, e o que é outro recinto", async t => {
  const { a } = await comeca(t, [], []), lugar = l => a.p.evaluate(l => l.filter(([r, z, sim]) => Atribuir.mesmoLugar(r, z) !== sim), l);
  assert.deepEqual(await lugar([["T6", "TERRITÓRIO 6", true], ["T.6", "TERRITÓRIO 6", true], ["T6", "T.6(Na Floresta)", false], ["100K", "AVES 100 K", true], ["VB 05", "V.B. 05", true], ["99", "99 - PLANÍCIE", true], ["99", "99 B", false], ["99 B1", "99 B1", true], ["9", "99 - PLANÍCIE", false], ["Planície", "99 - PLANÍCIE", true], ["60B", "60B Solário", true], ["Mamíferos 07", "C17 (MAMÍFEROS 07)", true], ["C17/C18", "C18 (MAMÍFEROS 08)", true], ["Mamíferos 23 a 31", "MAMÍFEROS 27", true], ["Mamíferos 23 a 31", "MAMÍFEROS 32", false], ["Aves 09", "MAMÍFEROS 09", false], ["Vet", "VETERINARIA", true], ["85/86", "85/86", true], ["Ilha - 71", "71", true], ["70", "70 (LAGO)", true], ["", "", false]]), []);
});

test("espécie sem dieta, recinto fora da dieta e dieta sem o animal; gênero que mudou de nome não avisa", async t => {
  const { ve } = await comeca(t, [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 2"), A("3", "Novus coronatus", "R 3"), A("4", "Solus unicus", "R 4"), A("5", "Primus niger", "R 1"), A("6", "Letra dupla", "79 A"), A("7", "Outrus albus", "R 9")],
    [dieta("a", { especie: "Primo (Primus albus)", recinto: "R1" }), dieta("b", { especie: "Novo (Velhus coronata)", recinto: "R 3" }), dieta("c", { especie: "Sumido (Sumidus totalis)", recinto: "R 7" }), dieta("d", { especie: "Letra (Letra dupla)", recinto: "79" }), dieta("e", { especie: "Solo (Solus unicus)", recinto: "R 4", fora: true })].filter(d => d.id !== "e"));
  assert.deepEqual(await ve(), { e: ["Solus unicus", "Outrus albus"], r: ["Primus albus|R 2"], d: ["c|R 7"] });
});

test("grupos de um recinto, separados na dieta com traço, acham o recinto; a letra depois do traço continua valendo", async t => {
  const { ve } = await comeca(t, [A("1", "Primus albus", "TERRITÓRIO 14"), A("2", "Primus albus", "100 - A")], [dieta("a", { especie: "Primo (Primus albus)", recintos: [{ r: "T14 - 11", n: 11 }, { r: "T14 - 4", n: 4 }, { r: "100 - D", n: 1 }] })]);
  assert.deepEqual(await ve(), { e: [], r: ["Primus albus|100 - A"], d: ["a|100 - D"] });
});

test("animal ligado pelo número conta mesmo em outro recinto; dieta fora de uso não conta", async t => {
  const { ve, a } = await comeca(t, [A("1", "Primus albus", "R 5"), A("2", "Primus albus", "R 5")], [dieta("a", { especie: "Primo (Primus albus)", recintos: [{ r: "R 1", n: 1, an: [{ i: "X1" }] }] })]);
  assert.deepEqual(await ve(), { e: [], r: ["Primus albus|R 5"], d: [] }); assert.equal(await a.p.evaluate(() => Atribuir.confere().recintos[0].l.length), 1);
  await a.p.evaluate(() => guarda.por("lista", salvas().map(d => ({ ...d, fora: true })))); assert.deepEqual((await ve()).e, ["Primus albus"]);
});

test("marcar como certo some do aviso, vai para a pasta e outro computador recebe; dá para voltar", async t => {
  const { s, a, ve } = await comeca(t, [A("1", "Solus unicus", "R 4"), A("2", "Primus albus", "R 2")], [dieta("a", { especie: "Primo (Primus albus)", recinto: "R 1" })]), b = await s.aparelho();
  assert.match(await a.p.evaluate(() => Atribuir.aviso().textContent), /1 espécie sem dieta, 1 recinto que a dieta não alcança, 1 dieta sem o animal no recinto/);
  await a.p.evaluate(() => Atribuir.tela()); await a.p.click("text=Não recebe dieta"); await b.p.evaluate(() => Atribuir.marca(["d|a|R 1"], true)); await a.quieto(); await b.quieto(); await b.sincroniza(); await a.sincroniza();
  const fim = { e: [], r: ["Primus albus|R 2"], d: [] }; assert.deepEqual(await ve(a), fim); assert.deepEqual(await ve(b), fim);
  await a.p.click("#dlg [aria-label='Primus albus em R 2: está certo'], #dlg [aria-label='Primo em R 2: está certo']"); assert.equal(await a.p.evaluate(() => Atribuir.aviso()), null); assert.match(await a.p.textContent("#dlg"), /Tudo atribuído/);
  await a.p.click("#dlg details[data-p=m] summary"); await a.p.click("#dlg [aria-label='Voltar a avisar sobre Solus unicus']"); await a.quieto(); await b.sincroniza(); assert.deepEqual((await ve(b)).e, ["Solus unicus"]);
  const c = JSON.parse(s.acha("ROOT", "Fora das dietas.json").c).certos; assert.equal(Object.keys(c).length, 3); assert.match(c["e|Solus unicus"], /^-/);
});

test("Formulador vê e não marca; Líder não recebe o aviso; sem plantel não avisa", async t => {
  const { a } = await comeca(t, [A("1", "Solus unicus", "R 4")], [dieta("a", { especie: "Primo (Primus albus)", recinto: "R 1" })]), como = p => a.p.evaluate(p => { sessionStorage.setItem("verComo", p); Atribuir.tela(); return [!!Atribuir.aviso(), document.querySelectorAll("#dlg .atrib .uso1").length]; }, p);
  assert.deepEqual(await como("formulador"), [true, 0]); assert.equal((await como("lider"))[0], false);
  assert.equal(await a.p.evaluate(() => { sessionStorage.removeItem("verComo"); guarda.por("plantel", {}); return Atribuir.aviso(); }), null);
});
