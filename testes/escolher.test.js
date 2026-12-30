"use strict";
// Escolher o recinto da dieta no plantel enviado em Configurações, sem pedir o arquivo de novo. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), { dieta } = monta;
const A = (g, e, z, x = {}) => ({ g, i: "X" + g, e, z, ...x }), ESP = "Primo (Primus albus)";
async function abre(t, animais, dietas, id = "a") {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  dietas.forEach((d, k) => s.poe("Z" + k, { name: `x [${d.id}].json`, file: {}, pai: "DI", c: JSON.stringify(d) }));
  if (animais) s.poe("PT", { name: "Plantel.json", file: {}, pai: "ROOT", c: JSON.stringify({ versao: 1, em: "2027-01-01T10:00:00Z", arq: "2027-01-01", animais, data: "2027-01-01T10:00:00Z" }) });
  const { p } = await s.aparelho(); await p.evaluate(id => { prepara({ al: { cols: ["Alimento", "Grupo alimentar"], linhas: [["Ração exemplo", "Rações"]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } }); window.abre(salvas().find(d => d.id === id)); animalAberto = true; desenha(); }, id);
  const lista = async () => { await p.locator("[data-f=doPlantel]").click(); return p.evaluate(() => [...document.querySelectorAll(".plLinha")].map(l => [l.querySelector("b").textContent, l.querySelector("input").checked, l.querySelector(".plSit").textContent])); };
  const marca = k => p.locator(".plLinha input[type=checkbox]").nth(k).click(), aplica = () => p.locator("#dlg button", { hasText: "Aplicar" }).click();
  return { p, lista, marca, aplica, D: () => p.evaluate(() => ({ r: D.recinto, n: D.animais, l: D.recintos?.map(x => [x.r, x.n, (x.an || []).map(a => a.i)]) })) };
}

test("dieta de um recinto: mostra quem já come outra dieta, mantém o número escrito e passa a dois recintos", async t => {
  const { lista, marca, aplica, D, p } = await abre(t, [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 1"), A("3", "Primus albus", "R 2"), A("4", "Primus albus", "R 3"), A("5", "Outrus niger", "R 4")],
    [dieta("a", { especie: ESP, recinto: "R1", animais: 3 }), dieta("b", { especie: ESP, recinto: "R 2" })]);
  const l = await lista(); assert.deepEqual(l.map(x => x.slice(0, 2)), [["R1", true], ["R 2", false], ["R 3", false]]);
  assert.match(l[0][2], /no ZIMS: 2/); assert.match(l[1][2], /já come: Dieta b/); assert.match(l[2][2], /sem dieta/);
  await aplica(); assert.deepEqual(await D(), { r: "R1", n: 3, l: undefined });
  await lista(); await marca(2); await aplica(); assert.deepEqual((await D()).l.map(x => x.slice(0, 2)), [["R1", 3], ["R 3", 1]]);
  await p.getByText("Desfazer", { exact: true }).click(); assert.deepEqual(await D(), { r: "R1", n: 3, l: undefined });
});

test("vale o recinto escrito: os animais ligados a outro recinto são trocados", async t => {
  const { lista, aplica, D } = await abre(t, [A("1", "Primus albus", "33"), A("2", "Primus albus", "33"), A("3", "Primus albus", "34"), A("4", "Primus albus", "34")],
    [dieta("a", { especie: ESP, recintos: [{ r: "34", n: 2, z: "33", an: [{ i: "X1" }, { i: "X2" }] }] }), dieta("b", { especie: ESP, recinto: "33" })]);
  assert.deepEqual(await lista(), [["33", false, "já comem: Dieta b"], ["34", true, "animais atualizados"]]);
  await aplica(); assert.deepEqual((await D()).l, [["34", 2, ["X3", "X4"]]]);
});

test("dieta nova já marca só os recintos sem dieta; sem plantel, continua pedindo o relatório", async t => {
  const an = [A("1", "Primus albus", "R 1"), A("2", "Primus albus", "R 2")], ds = [dieta("a", { especie: ESP }), dieta("b", { especie: ESP, recinto: "R 1" })];
  const { lista, aplica, D } = await abre(t, an, ds); assert.deepEqual((await lista()).map(x => x.slice(0, 2)), [["R 1", false], ["R 2", true]]); await aplica(); assert.deepEqual(await D(), { r: "R 2", n: 1, l: undefined });
  const b = await abre(t, null, [dieta("a", { especie: ESP, recintos: [{ r: "R 1", n: 1 }] })]); assert.equal(await b.p.locator("[data-f=doPlantel]").count(), 0); assert.equal(await b.p.getByText("Preencher com o relatório").count(), 1);
});

test("a porção sai pelo peso de referência; a média do plantel só entra quando se toca no botão", async t => {
  const { p } = await abre(t, null, [dieta("a", { especie: ESP, peso: 1.6, recintos: [{ r: "R 1", n: 3, an: [{ i: "X1", kg: 1.2 }, { i: "X2", kg: 1.3 }] }] })]);
  const peso = () => p.evaluate(() => D.peso), b = p.locator("[data-f=usaMedia]");
  assert.match(await p.locator("[data-f=modoIgual]").innerText(), /pelo peso de referência/); assert.equal(await peso(), 1.6); assert.equal(await b.innerText(), "Usar a média: 1,25 kg"); assert.equal(await p.locator(".recUm > small").innerText(), "Pesos de 1,2 a 1,3 kg, 2 de 3 animais");
  await b.click(); await b.waitFor({ state: "detached" }); assert.equal(await peso(), 1.25);
  await p.getByText("Desfazer", { exact: true }).click(); await b.waitFor(); assert.equal(await peso(), 1.6);
  await p.evaluate(() => mudou(() => D.kcalFixa = 100)); await p.getByText("pela kcal pré-definida").waitFor();
});
