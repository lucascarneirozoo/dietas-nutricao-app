"use strict";
// Duas pessoas salvam quase juntas: as duas versões continuam existindo. Vale com e sem o If-Match na gravação direta (a Microsoft não o documenta).
const { test, describe } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), { dieta } = monta;
const arq = x => JSON.stringify({ versao: 1, ...x }), CASOS = [["gravação direta com condição", {}], ["sessão de envio, sem If-Match na direta", { ifMatch: false }], ["sessão de envio, sem recusar nome repetido", { nomeRepetido: false }]];

for (const [nome, opcoes] of CASOS) describe(nome, { concurrency: 2 }, () => {
  const comeca = async (t, ini = true) => {
    const s = await monta(opcoes); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
    if (ini) s.poe("X1", { name: "Dieta a1 [a1].json", file: {}, pai: "DI", c: arq(dieta("a1", { obs: "primeira" })) });
    return { s, a: await s.aparelho() };
  };
  const sobrou = s => s.dietas().map(d => [d.fora, d.obs]).sort(), semTeste = s => assert.equal(Object.values(s.itens).some(i => /^Teste/.test(i.name)), false);

  test("a mesma dieta, com outra pessoa gravando no intervalo", async t => {
    const { s, a } = await comeca(t); await a.salva("a1", { obs: "daqui", data: "2026-01-04T10:00:00.000Z" });
    s.est.antesDeGravar = () => s.grava(s.itens.X1, arq(dieta("a1", { obs: "de lá", data: "2026-01-03T10:00:00.000Z" })));
    await a.sincroniza(); assert.equal(s.est.antesDeGravar, null); assert.deepEqual(sobrou(s), [[false, "daqui"], [true, "de lá"]]);
    assert.equal((await a.dietas()).some(d => d.pend), false); semTeste(s);
    assert.equal(await a.p.evaluate(() => guarda.ler("gravaDireta").ok), !Object.keys(opcoes).length);
  });

  test("dois aparelhos de verdade, ao mesmo tempo", async t => {
    const { s, a } = await comeca(t), b = await s.aparelho();
    await a.salva("a1", { obs: "A", data: "2026-01-04T10:00:00.000Z" }); await b.salva("a1", { obs: "B", data: "2026-01-04T10:00:01.000Z" });
    s.est.antesDeGravar = () => new Promise(r => setTimeout(r, 300));
    await Promise.all([a.sincroniza(), b.sincroniza()]); await a.sincroniza(); await b.sincroniza();
    assert.deepEqual(sobrou(s), [[false, "B"], [true, "A"]]);
    for (const x of [a, b]) assert.deepEqual((await x.dietas()).map(d => [!!d.fora, d.obs]).sort(), [[false, "B"], [true, "A"]]);
  });

  test("dieta que muda de nome e de pasta enquanto outra pessoa grava", async t => {
    const { s, a } = await comeca(t); await a.salva("a1", { nome: "Nome novo", obs: "daqui", fora: true, data: "2026-01-04T10:00:00.000Z" });
    s.est.antesDeGravar = () => s.grava(s.itens.X1, arq(dieta("a1", { obs: "de lá", data: "2026-01-03T10:00:00.000Z" })));
    await a.sincroniza(); assert.deepEqual(sobrou(s), [[true, "daqui"], [true, "de lá"]]);
    assert.equal(s.itens.X1.name, "Nome novo [a1].json"); assert.equal(s.itens.X1.pai, "DF");
  });

  test("dieta apagada aqui e mudada lá no intervalo: volta, com a mudança", async t => {
    const { s, a } = await comeca(t); await a.p.evaluate(() => apagaDieta(salvas()[0]));
    s.est.antesDeGravar = () => s.grava(s.itens.X1, arq(dieta("a1", { obs: "de lá", data: "2026-01-03" })));
    await a.sincroniza(); assert.deepEqual(sobrou(s), [[false, "de lá"]]); assert.equal((await a.dietas())[0].obs, "de lá");
  });

  test("dieta apagada aqui, sem mudança lá: sai da pasta e não volta", async t => {
    const { s, a } = await comeca(t); await a.p.evaluate(() => apagaDieta(salvas()[0])); await a.sincroniza(); assert.deepEqual([sobrou(s), await a.dietas()], [[], []]);
  });

  test("cadastro: as marcas das duas pessoas se juntam, no arquivo que existe e no novo", async t => {
    const { s, a } = await comeca(t), marca = (n, d) => ({ nome: n, marcas: [n], uso: n, data: d }), poe = (c, m) => a.p.evaluate(([c, m]) => { const x = guarda.ler("marcas", { produtos: {} }); guarda.por("marcas", { ...x, produtos: { ...x.produtos, [c]: m }, pend: true }); }, [c, m]);
    await poe("1", marca("Daqui", "2026-01-02"));
    s.est.antesDeGravar = () => s.poe("M", { name: "Marcas.json", file: {}, pai: "ROOT", c: arq({ produtos: { 2: marca("De lá", "2026-01-02") } }) }); // o arquivo não existia quando o app olhou
    await a.sincroniza(); assert.deepEqual(Object.keys(JSON.parse(s.itens.M.c).produtos).sort(), ["1", "2"]);
    await poe("3", marca("Daqui 3", "2026-01-03"));
    s.est.antesDeGravar = () => s.grava(s.itens.M, arq({ produtos: { ...JSON.parse(s.itens.M.c).produtos, 4: marca("De lá 4", "2026-01-03") } }));
    await a.sincroniza(); assert.deepEqual(Object.keys(JSON.parse(s.itens.M.c).produtos).sort(), ["1", "2", "3", "4"]);
    assert.equal(Object.values(s.itens).filter(i => i.name === "Marcas.json").length, 1); assert.ok(!(await a.p.evaluate(() => Marcas.pend()))); semTeste(s);
  });
});

test("recusa que não acaba: para e mostra o erro, com a dieta ainda por enviar", async t => {
  const s = await monta(); t.after(s.fim); s.poe("X1", { name: "Dieta a1 [a1].json", file: {}, pai: "DI", c: arq(dieta("a1", { obs: "primeira" })) });
  const a = await s.aparelho(); await a.salva("a1", { obs: "daqui" });
  const outra = () => { s.grava(s.itens.X1, s.itens.X1.c); s.est.antesDeGravar = outra; }; s.est.antesDeGravar = outra;
  assert.deepEqual(await a.sincroniza(), { t: "Não consegui sincronizar", erro: true }); assert.equal((await a.dietas())[0].pend, true);
});
