"use strict";
// Separar um recinto do grupo, mesmo sem o nome dos animais: a dieta nova já nasce preenchida e, até ser liberada, nada muda no grupo. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), M = require("../motor.js");
const EM = "EM Carnívoro", ESP = "Bicho exemplo (Exemplum fictum)";

// Em cima, o cadastro de alimentos inventado; embaixo, a dieta de dois recintos, já liberada.
async function grupo(t, muda = {}) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const a = await s.aparelho(), p = a.p;
  await p.evaluate(([em, nome, col, esp, muda]) => {
    prepara({ al: { cols: ["Alimento", "Grupo alimentar", "MS (%)", col, "PB (%MN)", "EE (%MN)", "FB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P", "Lactose (%MN)"], linhas: [["Ração exemplo", "Rações", 90, 300, 27, 5, 3, .9, .6, 1.5, 0], ["Fruta exemplo", "Frutas", 20, 50, 1, 0, 1, .02, .04, .5, 0]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } });
    const an = (...kg) => kg.map((kg, k) => ({ i: `${kg}${k}`, kg }));
    abre({ ...nova(), id: "g1", nome: "Bicho exemplo", animal: "", especie: esp, bancada: "Primatas", setor: Ajustes.setores()[0], peso: 1.3, kcalFixa: 137, modelo: em, precisao: 1, racaoVista: true, volumosoVisto: true, atVista: true, refeicoes: [{ prep: "08:00", oferta: "09:00", vasilhas: 1, porAnimal: true }, { prep: "14:00", oferta: "15:00", vasilhas: 1 }],
      itens: [{ alimento: "Ração exemplo", inc: 40, come: 100 }, { alimento: "Fruta exemplo", inc: 60, come: 100 }], recintos: [{ r: "33", n: 2, an: an(1.2, 1.3), obs: "Só no 33" }, { r: "34", n: 2, an: an(1.4, 1.5) }], ...muda });
    animalAberto = true; mudou();
  }, [EM, "", M.COLUNA_EM[EM], ESP, muda]);
  const libera = async () => { await p.evaluate(() => { animalAberto = false; fechadas = {}; desenha(); }); await p.locator("[data-f=libera]").click(); await a.quieto(); assert.equal(await p.evaluate(() => !!olhaSalva(D.id)?.ficha), true, "devia ter liberado"); };
  const dieta = id => p.evaluate(id => salvas().find(d => d.id === id), id);
  return { s, a, p, libera, dieta };
}
const separa = async (p, k) => { await p.locator(`[data-f=recsep${k}]`).click(); return p.evaluate(() => structuredClone(D)); };
const gramas = (p, f, r) => p.evaluate(([f, r]) => { const q = f.recintos ? Ficha.grupos(f).find(g => g.recs.some(x => x.r === r)) : null; return f.refeicoes.map(o => [q ? Ficha.vasNo(o, q.recs[0].n) : o.vasilhas, o.itens.map(i => [i.nome, q ? Ficha.porcao(i, o, q) : i.g])]); }, [f, r]);

test("separa um recinto sem nome: a dieta nova nasce preenchida e o grupo só muda na liberação", async t => {
  const { p, a, libera, dieta } = await grupo(t); await libera(); const g0 = await dieta("g1"); assert.ok(g0.ficha);
  await p.evaluate(() => { animalAberto = true; desenha(); }); assert.equal(await p.locator(".sep").count(), 2);
  const n = await separa(p, 0); assert.deepEqual([n.nome, n.animal], ["Bicho exemplo", ""]); assert.deepEqual([n.recinto, n.animais, n.peso, n.obs, n.recintos], ["33", 2, 1.25, "Só no 33", undefined]);
  assert.deepEqual(n.refeicoes.map(o => [o.vasilhas, o.porAnimal]), [[2, undefined], [1, undefined]]); // uma por animal vira duas
  assert.deepEqual(await dieta("g1"), g0); assert.match(await p.locator(".modelo").first().innerText(), /Dieta só do recinto 33\. .*o recinto 33 continua na dieta Bicho exemplo/s);
  await libera(); const g1 = await dieta("g1"), f = await dieta(n.id);
  assert.deepEqual(g1.recintos.map(x => x.r), ["34"]); assert.deepEqual(g1.ficha.recintos.map(x => x.r), ["34"]); assert.equal(g1.ficha.animais, 2); assert.equal(g1.fora, false);
  assert.deepEqual(g1.historico.at(-1).mudou, ["33: saiu e agora tem a dieta própria, Bicho exemplo"]); assert.deepEqual(await gramas(p, g1.ficha, "34"), await gramas(p, g0.ficha, "34"));
  assert.deepEqual(await gramas(p, f.ficha), await gramas(p, g0.ficha, "33")); // com kcal fixa, a porção do 33 é a mesma de antes
  assert.equal(await p.evaluate(f => Ficha.chamada(f), f.ficha), "Bicho exemplo, Recinto 33"); // o recinto distingue as duas
  assert.ok(f.saiuDe.em); assert.equal(f.herdado.nome, "Bicho exemplo");
  await a.sincroniza(); assert.equal((await a.dietas()).some(d => d.pend), false);
});

test("desistir não muda nada, e o botão reabre a que já está em preparo", async t => {
  const { p, a, libera, dieta } = await grupo(t); await libera(); const g0 = await dieta("g1"); await p.evaluate(() => { animalAberto = true; desenha(); });
  const n = await separa(p, 1); await p.evaluate(() => salvar()); await a.quieto(); await p.evaluate(() => { abre(salvas().find(d => d.id === "g1")); animalAberto = true; desenha(); });
  assert.equal(await p.locator("[data-f=recsep1]").innerText(), "Em preparo"); assert.equal(await p.locator("[data-f=recsep0]").innerText(), "Separar");
  assert.equal((await separa(p, 1)).id, n.id); await p.locator("[data-f=desiste]").click(); await a.quieto();
  assert.equal(await dieta(n.id), undefined); assert.deepEqual(await dieta("g1").then(g => [g.recintos, g.ficha]), [g0.recintos, g0.ficha]);
});

test("o relatório não devolve os animais do recinto separado", async t => {
  const { p, libera } = await grupo(t); await libera(); await p.evaluate(() => { animalAberto = true; desenha(); }); await separa(p, 0); await libera();
  await p.evaluate(() => { abre(salvas().find(d => d.id === "g1")); animalAberto = true; desenha(); Recintos.confere(["33", "33", "34", "34", "40"].map((r, k) => ({ especie: "Exemplum fictum", recinto: "SETOR " + r, meses: 50, i: "z" + k }))); });
  const x = await p.locator("#dlg").innerText(); assert.match(x, /Fora da lista, com dieta própria: Recinto 33/); assert.deepEqual(await p.locator(".plLista b").allInnerTexts(), ["Setor 34", "Setor 40"]);
});

test("com nomes na bandeja, dá para escolher um animal ou o recinto todo", async t => {
  const { p, libera, dieta } = await grupo(t, { recintos: [{ r: "33", n: 2, nome: true, a: "Ana e Bia", an: [{ i: "1", a: "Ana" }, { i: "2", a: "Bia" }] }, { r: "34", n: 1 }] }); await libera(); await p.evaluate(() => { animalAberto = true; desenha(); });
  await p.locator("[data-f=recsep0]").click(); assert.deepEqual(await p.locator("#dlg .op").allInnerTexts(), ["Ana", "Bia", "Recinto 33, com os 2 animais"]);
  await p.locator("#dlg .op").nth(2).click(); assert.deepEqual(await p.evaluate(() => [D.recinto, D.animais]), ["33", 2]); await libera(); assert.deepEqual((await dieta("g1")).ficha.recintos.map(x => x.r), ["34"]);
});

test("um animal com nome continua saindo sozinho, e o outro fica no recinto", async t => {
  const { p, libera, dieta } = await grupo(t, { recintos: [{ r: "33", n: 2, nome: true, a: "Ana e Bia", an: [{ i: "1", a: "Ana" }, { i: "2", a: "Bia" }] }, { r: "34", n: 1 }] }); await libera(); await p.evaluate(() => { animalAberto = true; desenha(); });
  await p.locator("[data-f=recsep0]").click(); await p.locator("#dlg .op").first().click(); assert.deepEqual(await p.evaluate(() => [D.nome, D.animais]), ["Bicho exemplo - Ana", 1]); await libera();
  assert.deepEqual((await dieta("g1")).ficha.recintos.map(x => [x.r, x.n]), [["Bia", 1], ["34", 1]]);
});

test("dieta sem nome comum: a do recinto fica com o nome da dieta de onde saiu", async t => {
  const { p } = await grupo(t, { animal: "Casal exemplo", especie: "" }); await p.evaluate(() => { Nomes.acerta(D); salvar(); animalAberto = true; desenha(); });
  assert.equal((await separa(p, 0)).nome, "Casal exemplo");
});

test("vários recintos, todos na Veterinária: a prioridade liga e a marca aparece", async t => {
  const { p, libera, dieta } = await grupo(t), marca = p.locator("[data-f=vet]"), espera = v => p.waitForFunction(v => (document.querySelector("[data-f=vet]")?.checked ?? null) === v, v);
  await espera(null); await p.evaluate(() => mudou(() => { D.recintos[0].setor = "Veterinária"; })); await p.waitForTimeout(200); assert.equal(await marca.count(), 0); // parque e Veterinária: segue sem a marca
  await p.evaluate(() => { salvar(); }); await p.waitForTimeout(300);
  const so = await separa(p, 0); assert.deepEqual([so.setor, so.vet], ["Veterinária", true]);
  await p.evaluate(() => { sujo = false; abre(salvas().find(d => d.id === "g1")); animalAberto = true; desenha(); });
  await p.locator("[data-f=setor]").selectOption("Veterinária"); await espera(true);
  await marca.uncheck(); await espera(false); await marca.check(); await espera(true); // dá para mudar à mão, e ela não some
  await libera(); const d = await dieta("g1"); assert.deepEqual([d.vet, d.ficha.vet, d.ficha.recintos.length], [true, true, 2]);
  await p.evaluate(() => { animalAberto = true; mudou(() => { D.setor = "Safari"; D.recintos.forEach(x => delete x.setor); }); }); await espera(null);
});

test("um recinto só, ou a dieta individual sem nomes: sem botão", async t => {
  const { p } = await grupo(t, { recintos: [{ r: "33", n: 2 }] }); assert.equal(await p.locator(".sep").count(), 0);
  await p.evaluate(() => { D.individual = true; D.recintos = [{ r: "33", n: 1, nome: true }, { r: "34", n: 1, nome: true }]; desenha(); }); assert.equal(await p.locator(".sep").count(), 0);
});
