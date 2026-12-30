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
  await a.p.evaluate(() => Atribuir.tela()); await a.p.click("#dlg [aria-label='Solus unicus: não recebe dieta']"); await a.p.click("[data-f=naoRecebe]"); await b.p.evaluate(() => Atribuir.marca(["d|a|R 1"], true)); await a.quieto(); await b.quieto(); await b.sincroniza(); await a.sincroniza();
  const fim = { e: [], r: ["Primus albus|R 2"], d: [] }; assert.deepEqual(await ve(a), fim); assert.deepEqual(await ve(b), fim);
  await a.p.click("#dlg [aria-label='Primo em R 2: não recebe dieta']"); await a.p.click("text=Primo, neste recinto"); await a.p.click("[data-f=naoRecebe]"); assert.equal(await a.p.evaluate(() => Atribuir.aviso()), null); assert.match(await a.p.textContent("#dlg"), /Tudo atribuído/);
  await a.p.click("#dlg details[data-p=m] summary"); await a.p.click("#dlg [aria-label='Voltar a avisar sobre Solus unicus']"); await a.quieto(); await b.sincroniza(); assert.deepEqual((await ve(b)).e, ["Solus unicus"]);
  const c = JSON.parse(s.acha("ROOT", "Fora das dietas.json").c).certos; assert.equal(Object.keys(c).length, 3); assert.match(c["e|Solus unicus"], /^-/);
});

test("Formulador vê e não marca; Líder não recebe o aviso; sem plantel não avisa", async t => {
  const { a } = await comeca(t, [A("1", "Solus unicus", "R 4")], [dieta("a", { especie: "Primo (Primus albus)", recinto: "R 1" })]), como = p => a.p.evaluate(p => { sessionStorage.setItem("verComo", p); Atribuir.tela(); return [!!Atribuir.aviso(), document.querySelectorAll("#dlg .atrib .uso1").length]; }, p);
  assert.deepEqual(await como("formulador"), [true, 0]); assert.equal((await como("lider"))[0], false);
  assert.equal(await a.p.evaluate(() => { sessionStorage.removeItem("verComo"); guarda.por("plantel", {}); return Atribuir.aviso(); }), null);
});

test("não recebe dieta: vale para estes animais, com motivo e dia para voltar a avisar; animal novo no recinto avisa", async t => {
  const { a, ve } = await comeca(t, [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 2"), A("3", "Primus albus", "R 2")], [dieta("a", { especie: "Primo (Primus albus)", recinto: "R 1" })]), p = a.p;
  await p.evaluate(() => Atribuir.tela()); await p.click("#dlg [aria-label='Primo em R 2: não recebe dieta']"); await p.click("text=Filhote"); assert.match(await p.locator("#dlg").innerText(), /O aviso volta em \d\d\/\d\d\/\d{4}/); await p.click("[data-f=naoRecebe]");
  assert.deepEqual((await ve()).r, []); assert.deepEqual(await p.evaluate(() => [Atribuir.semDieta(["Primus albus"], "R 2"), Atribuir.semDieta(["Primus albus"], "R 1")]), [true, false]);
  await p.click("#dlg details[data-p=m] summary"); assert.match(await p.locator("#dlg details[data-p=m]").innerText(), /Primo em R 2\s+Só 2 animais · Filhote · volta a avisar em/);
  await p.evaluate(() => guarda.por("plantel", { ...guarda.ler("plantel", {}), animais: [...Populacao.animais(), { g: "9", i: "X9", e: "Primus albus", z: "R 2" }] })); assert.deepEqual((await ve()).r, ["Primus albus|R 2"]); assert.equal(await p.evaluate(() => Atribuir.confere().recintos[0].l.length), 1);
  await p.evaluate(() => { const c = guarda.ler("foradieta", {}); guarda.por("foradieta", { ...c, certos: Object.fromEntries(Object.entries(c.certos).map(([k, v]) => [k, v.replace(/\|[^|]*\|/, "|2020-01-01|")])) }); });
  assert.equal(await p.evaluate(() => Atribuir.confere().recintos[0].l.length), 3); // passou o dia
});

test("aplicar uma dieta: entram as espécies que ela atende nesse recinto, e só vale depois de salva", async t => {
  const { a } = await comeca(t, [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 2", { kg: 2 }), A("3", "Primus niger", "R 2"), A("4", "Outrus albus", "R 2")], [dieta("a", { especie: "Primo (Primus albus), Negro (Primus niger)", recinto: "R 1", animais: 1 }), dieta("b", { especie: "Outro (Outrus albus)", recinto: "R 9" })]), p = a.p;
  await p.evaluate(() => { prepara({ al: { cols: ["Alimento", "Grupo alimentar"], linhas: [["Ração exemplo", "Rações"]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } }); Atribuir.tela(); });
  await p.click("#dlg [aria-label='Aplicar uma dieta a Primo em R 2']"); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#dlg .chk")].map(x => x.innerText.trim() + "|" + x.querySelector("input").checked)), ["1 animal de Primo Primus albus|true", "1 animal de Negro Primus niger|true", "1 animal de Outro Outrus albus|false"]); await p.click("#dlg .op");
  const D = () => p.evaluate(() => [D.id, D.recinto, D.recintos?.map(x => [x.r, x.n, x.z || "", (x.an || []).map(y => y.i)])]);
  assert.deepEqual(await D(), ["a", "", [["R 1", 1, "", []], ["R 2", 2, "R 2", ["X2", "X3"]]]]); assert.equal(await p.evaluate(() => olhaSalva("a").recintos), undefined);
  await p.getByText("Desfazer", { exact: true }).click(); assert.deepEqual((await D()).slice(0, 2), ["a", "R 1"]);
});

test("dieta com nome de grupo e sem nome científico: aparece, recebe as espécies do recinto e mantém o nome e o número", async t => {
  const { a, ve } = await comeca(t, [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 2"), A("3", "Novus parvus", "R 2")], [dieta("a", { especie: "Primo (Primus albus)", recinto: "R 1" }), dieta("g", { nome: "Bichos", animal: "Bichos", especie: "Bichos", recinto: "R2", animais: 5 })]), p = a.p;
  await p.evaluate(() => { prepara({ al: { cols: ["Alimento", "Grupo alimentar"], linhas: [["Ração exemplo", "Rações"]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } }); Atribuir.tela(); });
  assert.match(await p.locator("#dlg details[data-p=d]").innerText(), /A dieta está sem o nome científico/);
  await p.click("#dlg [aria-label='Aplicar uma dieta a Primo em R 2']"); assert.match(await p.locator("#dlg .op").first().innerText(), /Bichos\s+Já é deste recinto, mas está sem o nome científico/); await p.locator("#dlg .op").first().click();
  assert.deepEqual(await p.evaluate(() => [D.especie, D.nome, D.recinto, D.animais, D.recintos]), ["Bichos (Primus albus e Novus parvus)", "Bichos", "R2", 5, undefined]);
  await p.evaluate(() => guarda.por("lista", salvas().map(d => d.id === "g" ? { ...d, especie: D.especie } : d))); assert.deepEqual(await ve(), { e: [], r: [], d: [] });
  await p.getByText("Desfazer", { exact: true }).click(); assert.equal(await p.evaluate(() => D.especie), "Bichos");
});

test("aplicar uma dieta de outra espécie, pela procura: a espécie entra no nome científico", async t => {
  const { a, ve } = await comeca(t, [A("1", "Primus albus", "R 1"), A("2", "Novus parvus", "R 2")], [dieta("a", { nome: "Primo", animal: "", especie: "Primo (Primus albus)", recinto: "R 1" })]), p = a.p;
  await p.evaluate(() => { prepara({ al: { cols: ["Alimento", "Grupo alimentar"], linhas: [["Ração exemplo", "Rações"]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } }); Atribuir.tela(); });
  await p.click("#dlg [aria-label='Aplicar uma dieta a Novus parvus em R 2']"); assert.equal(await p.locator("#dlg .op").count(), 0); await p.fill("#dlg [aria-label='Procurar outra dieta']", "prim"); await p.click("#dlg .op");
  assert.deepEqual(await p.evaluate(() => [D.especie, D.recintos.map(x => x.r)]), ["Primo (Primus albus e Novus parvus)", ["R 1", "R 2"]]);
  await p.evaluate(() => guarda.por("lista", [{ ...salvas()[0], especie: D.especie, recinto: "", recintos: D.recintos }])); assert.deepEqual(await ve(), { e: [], r: [], d: [] });
});
