"use strict";
// A pasta Comum, que os outros módulos leem: o plantel sem o peso e a instituição, mandados só pela conta do dono. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const PLANTEL = { versao: 1, em: "2026-12-30T10:00:00Z", arq: "2026-12-30", nome: "rel.xlsx", por: "Ana", data: "2026-12-30T10:00:00Z", mudou: { entraram: [], sairam: [], mudaram: [{ g: "G1", de: { kg: 7.7 } }] },
  animais: [{ g: "G1", a: "Bia", e: "Exemplum fictum", z: "R 1", s: "F", kg: 4.8, em: "2026-12-20" }, { g: "G2", e: "Grupus fictus", z: "R 2", c: 1 }] };

test("a cópia vai sem o peso, só quando muda, e volta se alguém apagar", async t => {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  s.poe("UP", { name: "Nutri", folder: {} }); s.poe("PL", { name: "Plantel.json", file: {}, pai: "ROOT", c: JSON.stringify(PLANTEL) }); s.poe("IN", { name: "Instituicao.json", file: {}, pai: "DI", c: JSON.stringify({ versao: 1, nome: "Zoo Exemplo", logo: "", data: "2026-12-26" }) });
  const comum = () => s.acha("UP", "Comum"), arq = n => comum() && s.acha(comum().id, n), envios = () => s.pedidos.filter(x => x.startsWith("PUT") && x.includes(comum().id + ":/")).length;
  const a = await s.aparelho(), c = arq("Plantel.json").c, p = JSON.parse(c);
  assert.deepEqual(Object.keys(p).sort(), ["animais", "arq", "data", "em", "versao"]); assert.doesNotMatch(c, /kg|7\.7|4\.8|2026-12-20|Ana/);
  assert.deepEqual(p.animais, [{ g: "G1", a: "Bia", e: "Exemplum fictum", z: "R 1", s: "F" }, { g: "G2", e: "Grupus fictus", z: "R 2", c: 1 }]);
  assert.equal(JSON.parse(arq("Instituicao.json").c).nome, "Zoo Exemplo"); assert.equal(envios(), 2);
  await a.sincroniza(); assert.equal(envios(), 2); // nada mudou
  s.grava(s.itens.PL, JSON.stringify({ ...PLANTEL, data: "2027-01-05T10:00:00Z", animais: PLANTEL.animais.slice(1) })); await a.sincroniza();
  assert.equal(JSON.parse(arq("Plantel.json").c).animais.length, 1); assert.equal(envios(), 3);
  delete s.itens[arq("Plantel.json").id]; await a.p.reload(); await a.quieto(); assert.ok(arq("Plantel.json")); assert.equal(envios(), 4);
  assert.equal(JSON.parse(s.itens.PL.c).animais.length, 1); assert.equal(Object.values(s.itens).filter(i => i.name === "Comum").length, 1); // o original fica como estava
});

test("quem não é dono, ou não tem plantel, não manda nada", async t => {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); s.poe("UP", { name: "Nutri", folder: {} });
  const a = await s.aparelho(); assert.equal(s.acha("UP", "Comum"), undefined);
  s.poe("PL", { name: "Plantel.json", file: {}, pai: "ROOT", c: JSON.stringify(PLANTEL) });
  await a.p.evaluate(() => { Acesso.dono = () => false; }); await a.sincroniza();
  assert.equal(await a.p.evaluate(() => Populacao.animais().length), 2); assert.equal(s.acha("UP", "Comum"), undefined);
});
