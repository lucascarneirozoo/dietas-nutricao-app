"use strict";
// Comparar duas dietas: os horários diferentes aparecem marcados, com a entrega do motorista de cada uma. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), M = require("../motor.js");
const EM = "EM Carnívoro";

test("compara duas dietas, marca o que é diferente e não muda nenhuma", async t => {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const a = await s.aparelho(), p = a.p;
  await p.evaluate(([em, col]) => {
    prepara({ al: { cols: ["Alimento", "Grupo alimentar", "MS (%)", col, "PB (%MN)", "EE (%MN)", "FB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P", "Lactose (%MN)"], linhas: [["Ração exemplo", "Ração", 90, 300, 27, 5, 3, .9, .6, 1.5, 0], ["Fruta exemplo", "Frutas", 20, 50, 1, 0, 1, .02, .04, .5, 0]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } });
    const faz = (id, nome, prep, itens) => { abre({ ...nova(), id, nome, especie: "Bicho exemplo (Exemplum fictum)", bancada: "Primatas", setor: "Colônia", peso: 1.3, kcalFixa: 137, modelo: em, precisao: 1, racaoVista: true, volumosoVisto: true, atVista: true, refeicoes: [{ prep, oferta: "15:00", vasilhas: 1 }], itens }); D.ficha = { ...Ficha.monta(calcula()), liberada: new Date().toISOString() }; salvar(); };
    faz("a1", "Bicho Um", "08:00", [{ alimento: "Ração exemplo", inc: 40, come: 100 }, { alimento: "Fruta exemplo", inc: 60, come: 100 }]);
    faz("b2", "Bicho Dois", "13:00", [{ alimento: "Ração exemplo", inc: 100, come: 100 }]);
  }, [EM, M.COLUNA_EM[EM]]);
  await a.quieto(); const antes = await a.dietas();
  await p.locator("[data-f=comparar]").click(); await p.locator("[data-f=cmp1]").click(); await p.locator("#dlg .op", { hasText: "Bicho Um" }).click();
  assert.equal(await p.locator("[data-f=cmp0] b").innerText(), "Bicho Dois");
  const linha = r => p.locator(".cmpL", { has: p.locator(".cmpR", { hasText: r }) });
  assert.match(await linha("Lista do motorista").innerText(), /Tarde, todo dia[\s\S]*Colônia[\s\S]*Manhã, todo dia/);
  assert.match(await linha("1ª refeição").getAttribute("class"), /dif/); assert.doesNotMatch(await linha("Bancada").first().getAttribute("class"), /dif/);
  assert.match(await linha("Fruta exemplo").innerText(), /não tem/);
  await p.locator("[data-f=cmpDif]").check(); assert.equal(await p.locator(".cmpR", { hasText: "Ponto de distribuição" }).count(), 0);
  assert.deepEqual(await a.dietas(), antes); assert.equal(await p.evaluate(() => D.id), "b2");
  await p.locator("#dlg .fechar").click(); await p.waitForFunction(() => !document.querySelector("#dlg.compara"));
});
