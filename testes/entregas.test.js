"use strict";
// A conferência da entrega: a marca de um aparelho chega aos outros, espera a internet e não some quando a pasta recusa.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const TODOS = [0, 1, 2, 3, 4, 5, 6], ref = (prep, dias = TODOS) => ({ nome: "Refeição", prep, vasilhas: 1, itens: [{ nome: "Banana", a: 100, g: 100, dias, un: 0, forma: "" }] });
const ficha = x => ({ v: 1, comum: "", bancada: "Aves", animais: 1, recinto: "1", obs: "", refeicoes: [ref("08:00"), ref("14:00")], ...x });

async function comeca(t, pasta = true) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  const hoje = new Date().toLocaleDateString("sv"), poe = (id, f) => s.poe("X" + id, { name: `${f.nome} [${id}].json`, file: {}, pai: "DI", c: JSON.stringify({ versao: 1, id, nome: f.nome, itens: [], ficha: ficha(f) }) });
  poe("a1", { nome: "Araras", setor: "Norte" }); poe("a2", { nome: "Corujas", setor: "Norte", refeicoes: [ref("")] }); poe("a3", { nome: "Cobras", setor: "Sul" });
  if (pasta) s.poe("ENT", { name: "Entregas", folder: {}, pai: "ROOT" });
  s.poe("LEV", { name: "Levar.json", file: {}, pai: "DI", c: JSON.stringify({ versao: 1, busca: ["sul"], dias: { [hoje]: [{ s: "Norte", l: [{ n: "Capim", q: "3 feixes" }] }] }, pasta: { drive: "D", id: "ENT" } }) });
  const novo = async () => { const a = await s.aparelho("preparo.html"); await a.p.evaluate(() => troca({ bancada: MOTORISTA })); return a; };
  const envia = a => a.p.evaluate(async () => { await Nuvem.entregas(); return [Entregas.faltam(), Object.keys(Entregas.marcas()).sort(), Entregas.recado()]; });
  return { s, novo, envia, hoje };
}

test("a lista: por turno e ponto, sem hora vai de manhã, quem busca na cozinha fica fora", async t => {
  const { novo } = await comeca(t), a = await novo(), l = await a.p.evaluate(() => asEntregas().map(x => [x.t, x.pontos.map(p => [p.s, p.l.map(i => i.nome + "|" + i.onde)])]));
  assert.deepEqual(l, [["Manhã", [["Norte", ["Araras|1", "Corujas|1"]]]], ["Tarde", [["Norte", ["Araras|1"]]]], ["Volumosos, rações e frutas do dia", [["Norte", ["Capim|3 feixes"]]]]]);
});

test("dois aparelhos: as marcas se juntam, e vale a mais nova", async t => {
  const { s, novo, envia } = await comeca(t), a = await novo(), b = await novo();
  await a.p.evaluate(() => Entregas.marca(["0|norte|a1"], true)); await b.p.evaluate(() => Entregas.marca(["0|norte|a2"], true));
  await envia(a); await envia(b); assert.deepEqual((await envia(a))[1], ["0|norte|a1", "0|norte|a2"]);
  await b.p.evaluate(() => Entregas.marca(["0|norte|a1"], false)); await envia(b); assert.deepEqual(await envia(a), [0, ["0|norte|a2"], ""]);
  assert.equal(Object.values(s.itens).filter(i => /^\d{4}-\d\d-\d\d \w+\.json$/.test(i.name)).length, 2);
});

test("sem a pasta Entregas a marca fica no aparelho e segue quando a pasta existe", async t => {
  const { s, novo, envia } = await comeca(t, false), a = await novo();
  await a.p.evaluate(() => Entregas.marca(["0|norte|a1"], true)); const [n, m, r] = await envia(a); assert.equal(n, 1); assert.deepEqual(m, ["0|norte|a1"]); assert.match(r, /só neste aparelho/);
  s.poe("ENT", { name: "Entregas", folder: {}, pai: "ROOT" }); assert.deepEqual(await envia(a), [0, ["0|norte|a1"], ""]);
});

test("a marca de ontem que não foi enviada segue hoje, no arquivo de ontem", async t => {
  const { s, novo, envia } = await comeca(t), a = await novo();
  await a.p.evaluate(() => { Entregas.marca(["0|norte|a1"], true); const e = guarda.ler("entregas"), d = new Date(); d.setDate(d.getDate() - 1); e.meus = { [Entregas.iso(d)]: Object.values(e.meus)[0] }; guarda.por("entregas", e); });
  assert.deepEqual(await envia(a), [0, [], ""]); assert.ok(Object.values(s.itens).some(i => /^\d{4}-\d\d-\d\d \w+\.json$/.test(i.name) && JSON.parse(i.c).m["0|norte|a1"]));
});
