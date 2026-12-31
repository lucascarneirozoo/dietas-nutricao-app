"use strict";
// As partes da mistura, no papel, somam o total da linha. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");

test("as partes da mistura somam o total escrito na linha", async t => {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const { p } = await s.aparelho();
  // O que a ficha impressa mostra: o total da linha e a linha das partes.
  const papel = (g, mix = "mamão, banana, maçã e goiaba, em partes iguais") => p.evaluate(([g, mix]) => {
    const f = { v: 1, id: "x", nome: "Bicho exemplo", bancada: "Exemplo", animais: 1, obs: "", mix: { "Frutas variadas": mix }, refeicoes: [{ nome: "1ª refeição", tipo: "", vasilhas: 1, itens: [{ nome: "Frutas variadas", g, un: 0, forma: "Picado", dias: [0, 1, 2, 3, 4, 5, 6] }] }] };
    const n = Ficha.folha(f), nu = x => x.replace(/\u00a0/g, " "); return [Ficha.pesa(g), nu(n.querySelector("tr.mx").textContent)].map(nu);
  }, [g, mix]);
  const gramas = x => { const [, n, u] = /([\d.,]+) (k?g)$/.exec(x); return +n.replace(/\./g, "").replace(",", ".") * (u === "kg" ? 1000 : 1); };
  assert.deepEqual(await papel(10), ["10 g", "mamão 3 g · banana 3 g · maçã 2 g · goiaba 2 g"]);
  assert.deepEqual(await papel(40), ["40 g", "mamão 10 g · banana 10 g · maçã 10 g · goiaba 10 g"]);
  assert.equal((await papel(3))[1], "mamão 1 g · banana 1 g · maçã 1 g"); // não há 0 g na ficha
  assert.equal((await papel(10, "mamão 40%, banana 33,3% e goiaba 26,7%"))[1], "mamão 4 g · banana 3 g · goiaba 3 g");
  for (const mix of [undefined, "mamão, banana e maçã, em partes iguais", "mamão 40%, banana 33,3% e goiaba 26,7%"]) for (const g of [1, 2.5, 7, 0.75, 10.4, 33, 130, 999, 1000, 1234, 4321.5, 12350]) {
    const [total, partes] = await papel(g, mix), soma = partes.split(" · ").reduce((n, x) => n + gramas(x), 0); assert.ok(Math.abs(soma - gramas(total)) < 1e-6, `${total}: ${partes}`);
  }
});
