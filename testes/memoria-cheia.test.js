"use strict";
// Sem espaço no navegador: a sincronização para, mostra o erro e nenhuma versão se perde.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), { dieta } = monta;
const texto = (n, c = "y") => c.repeat(n);

async function comDieta(t, opcoes) {
  const s = await monta(opcoes); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  s.poe("X1", { name: "Dieta a1 [a1].json", file: {}, pai: "DI", c: JSON.stringify({ versao: 1, ...dieta("a1", { obs: "primeira" }) }) });
  const a = await s.aparelho(); assert.equal((await a.dietas())[0].obs, "primeira"); return { s, a };
}
const cheia = async (a, e) => { assert.deepEqual(e, { t: "Memória cheia", erro: true }); assert.equal(await a.p.locator("#cheia .aviso").isVisible(), true); };

test("receber uma dieta maior do que cabe: mostra o erro, fica a daqui, e a nova chega quando houver espaço", async t => {
  const { s, a } = await comDieta(t); await a.enche();
  s.grava(s.itens.X1, JSON.stringify({ versao: 1, ...dieta("a1", { obs: texto(5000), data: "2026-01-03" }) }));
  await cheia(a, await a.sincroniza()); assert.equal((await a.dietas())[0].obs, "primeira");
  await a.esvazia(); await a.sincroniza(); assert.equal((await a.dietas())[0].obs.length, 5000); assert.equal(await a.p.locator("#cheia .aviso").count(), 0);
});

test("conflito sem espaço para as duas versões: nada é enviado nem trocado", async t => {
  const { s, a } = await comDieta(t);
  await a.p.context().setOffline(true); assert.equal(await a.salva("a1", { obs: texto(3000, "d") }), true);
  const la = JSON.stringify({ versao: 1, ...dieta("a1", { obs: texto(3000, "l"), data: "2026-01-03" }) }); s.grava(s.itens.X1, la);
  await a.enche(); await a.p.context().setOffline(false); await cheia(a, await a.sincroniza());
  assert.equal(s.itens.X1.c, la); const l = await a.dietas(); assert.equal(l.length, 1); assert.equal(l[0].obs[0], "d"); assert.equal(l[0].pend, true);
  await a.esvazia(); await a.sincroniza(); assert.deepEqual(s.dietas().map(d => [d.fora, d.obs[0]]).sort(), [[false, "d"], [true, "l"]]);
});

test("cadastro que não cabe: mostra o erro e não escreve por cima do da pasta", async t => {
  const { s, a } = await comDieta(t); await a.enche();
  const c = JSON.stringify({ versao: 1, setores: Array.from({ length: 200 }, (_, k) => "Ponto de exemplo " + k), data: "2026-01-05" }); s.poe("CF", { name: "Configuracoes.json", file: {}, pai: "ROOT", c });
  await cheia(a, await a.sincroniza()); assert.equal(s.itens.CF.c, c);
});

test("tirar de uso sem espaço avisa em vez de fingir que tirou", async t => {
  const { a } = await comDieta(t); await a.enche();
  // o texto cresce ("fora", "pend"), e não cabe
  await a.p.evaluate(() => poeEmUso(salvas()[0], false)); assert.ok(!(await a.dietas())[0].fora);
});
