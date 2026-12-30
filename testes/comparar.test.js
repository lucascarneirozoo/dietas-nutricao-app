"use strict";
// Comparar dietas: a Formulação inteira de cada lado. Mexer e salvar de um lado não toca no outro, e as diferenças acompanham a tela. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), M = require("../motor.js");
const EM = "EM Carnívoro";

async function duas(t) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const a = await s.aparelho(), p = a.p;
  await p.evaluate(([em, col]) => {
    const b = { al: { cols: ["Alimento", "Grupo alimentar", "MS (%)", col, "PB (%MN)", "EE (%MN)", "FB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P", "Lactose (%MN)"], linhas: [["Ração exemplo", "Ração", 90, 300, 27, 5, 3, .9, .6, 1.5, 0], ["Fruta exemplo", "Frutas", 20, 50, 1, 0, 1, .02, .04, .5, 0]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } };
    prepara(b);
    const faz = (id, nome, prep, itens) => { abre({ ...nova(), id, nome, especie: "Bicho exemplo (Exemplum fictum)", bancada: "Primatas", setor: "Colônia", peso: 1.3, kcalFixa: 137, modelo: em, precisao: 1, racaoVista: true, volumosoVisto: true, atVista: true, refeicoes: [{ prep, oferta: "15:00", vasilhas: 1 }], itens }); D.ficha = { ...Ficha.monta(calcula()), liberada: new Date().toISOString() }; salvar(); };
    faz("a1", "Bicho Um", "08:00", [{ alimento: "Ração exemplo", inc: 40, come: 100 }, { alimento: "Fruta exemplo", inc: 60, come: 100 }]);
    faz("b2", "Bicho Dois", "13:00", [{ alimento: "Ração exemplo", inc: 70, come: 100 }, { alimento: "Fruta exemplo", inc: 30, come: 100 }]);
  }, [EM, M.COLUNA_EM[EM]]);
  await a.quieto();
  const compara = async () => { await p.locator("[data-f=comparar]").click(); await p.locator(".pergunta.calma .faz").click(); };
  await p.locator("[data-f=comparar]").click(); assert.equal(await p.locator("#cmp").count(), 0); await p.locator(".pergunta.calma [data-f=cancela]").click(); assert.equal(await p.locator(".pergunta").count() + await p.locator("#cmp").count(), 0); // clique errado
  await compara();
  const e = p.frameLocator("#cmp iframe >> nth=0"), d = p.frameLocator("#cmp iframe >> nth=1");
  await d.locator("#dlg .op", { hasText: "Bicho Um" }).click(); await d.locator(".card.dieta").waitFor();
  const nome = n => p.locator(".cmpN b").nth(n).innerText(), salva = async id => (await a.dietas()).find(x => x.id === id);
  return { s, a, p, e, d, nome, salva, compara };
}
const linha = (p, r) => p.locator(".cmpL", { has: p.locator(".cmpR", { hasText: r }) });

test("ver diferenças: horários, motorista e alimentos, sem mudar nenhuma dieta", async t => {
  const { a, p, nome } = await duas(t), antes = await a.dietas();
  assert.equal(await nome(0), "Bicho Dois"); assert.equal(await nome(1), "Bicho Um");
  await p.locator("[data-f=cmpVer]").click();
  assert.match(await linha(p, "Lista do motorista").innerText(), /Tarde, todo dia[\s\S]*Colônia[\s\S]*Manhã, todo dia/);
  assert.match(await linha(p, "1ª refeição").getAttribute("class"), /dif/); assert.doesNotMatch(await linha(p, "Bancada").first().getAttribute("class"), /dif/);
  await p.locator("[data-f=cmpDif]").check(); assert.equal(await p.locator(".cmpR", { hasText: "Ponto de distribuição" }).count(), 0);
  assert.deepEqual(await a.dietas(), antes);
  await p.locator("#cmp .fechar").click(); await p.waitForFunction(() => !document.querySelector("#cmp")); assert.equal(await p.evaluate(() => D.id + sujo), "b2false");
});

test("ajusta e salva de um lado; o outro e a ficha da bancada não mudam, e a mudança chega ao OneDrive", async t => {
  const { s, a, p, d, salva } = await duas(t), um = await salva("a1"), dois = await salva("b2");
  assert.ok(await p.locator("[data-f=cmpSalva1]").isDisabled());
  await d.locator('[data-f="pctRação"]').fill("70"); await d.locator('[data-f="pctRação"]').press("Tab"); await d.locator('[data-f="pctFrutas"]').fill("30"); await d.locator('[data-f="pctFrutas"]').press("Tab");
  await p.locator(".cmpN .sujo", { hasText: "Não salva" }).waitFor(); assert.deepEqual(await salva("a1"), um);
  await p.locator("[data-f=cmpVer]").click(); assert.doesNotMatch(await linha(p, "Ração exemplo").getAttribute("class"), /dif/); // equiparou, ainda sem salvar
  await p.locator("[data-f=cmpEditar]").click(); await p.locator("[data-f=cmpSalva1]").click(); await a.quieto();
  const x = await salva("a1"); assert.deepEqual(x.itens.map(i => i.inc), [70, 30]); assert.deepEqual(x.ficha, um.ficha); assert.deepEqual(await salva("b2"), dois);
  assert.deepEqual(s.dietas().find(y => y.id === "a1").itens.map(i => i.inc), [70, 30]); assert.ok(!x.pend);
});

test("a dieta de trás leva para a comparação o que não foi salvo, e volta como ficou", async t => {
  const { p, e, salva, compara } = await duas(t);
  await e.locator('[data-f="maisRação"]').click(); await p.locator(".cmpN .sujo", { hasText: "Não salva" }).waitFor();
  assert.equal(await p.evaluate(() => guarda.ler("rascunho").itens[0].inc), 71);
  await p.locator("#cmp .fechar").click(); await p.waitForFunction(() => !document.querySelector("#cmp"));
  assert.deepEqual(await p.evaluate(() => [D.id, sujo, D.itens[0].inc]), ["b2", true, 71]); assert.equal((await salva("b2")).itens[0].inc, 70);
  await compara(); await p.waitForFunction(() => [...document.querySelectorAll(".cmpN b")].map(x => x.textContent).join() === "Bicho Dois,Bicho Um");
  assert.equal(await p.frameLocator("#cmp iframe >> nth=0").locator('[data-f="pctRação"]').inputValue(), "71%");
});

test("a mesma dieta não abre dos dois lados", async t => {
  const { p, d, nome } = await duas(t);
  await p.locator("[data-f=cmpTroca1]").click(); await d.locator("#dlg .op", { hasText: "Bicho Dois" }).click();
  await d.locator("#toast", { hasText: "já está aberta do outro lado" }).waitFor(); assert.equal(await nome(1), "Bicho Um");
});

test("o que chega do OneDrive aparece na metade sem mudanças e não apaga o que está sendo mexido", async t => {
  const { s, a, p, e, d } = await duas(t);
  await e.locator('[data-f="maisRação"]').click();
  for (const id of ["a1", "b2"]) { const i = Object.values(s.itens).find(x => x.name.includes(`[${id}]`)), x = JSON.parse(i.c); x.itens[0].inc = 55; x.data = new Date(Date.now() + 6e4).toISOString(); s.grava(i, JSON.stringify(x)); }
  await a.sincroniza();
  await d.locator('[data-f="pctRação"]').and(d.locator('[value="55%"]')).waitFor();
  assert.equal(await e.locator('[data-f="pctRação"]').inputValue(), "71%");
  p.removeAllListeners("dialog"); const falou = []; p.on("dialog", x => { falou.push(x.message()); x.dismiss(); });
  await d.locator('[data-f="maisRação"]').click(); await p.locator(".cmpN .sujo", { hasText: "Não salva" }).nth(1).waitFor();
  await p.locator("#cmp .fechar").click(); assert.match(falou[0], /Bicho Um: as mudanças não foram salvas/); assert.equal(await p.locator("#cmp").count(), 1);
});
