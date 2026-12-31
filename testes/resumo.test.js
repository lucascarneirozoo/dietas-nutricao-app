"use strict";
// O resumo técnico e o cinza dos nutrientes com poucos dados. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), M = require("../motor.js");
const EM = "EM Carnívoro", B5 = "Vitamina B5 (Acido Pantotenico) (mg/kg)";

// Ração 50% e fruta 50% em MN: 90 e 20 de MS, ou seja, a ração é 82% da matéria seca. O ferro só existe na fruta (18% dos dados); o zinco, só na ração (82%).
async function abre(t) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const { p } = await s.aparelho();
  await p.evaluate(([em, col, b5]) => {
    const cols = ["Alimento", "Grupo alimentar", "MS (%)", col, "PB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P", "Fe (mg/kg)", "Zn (mg/kg)", b5, "Lactose (%MN)"];
    prepara({ al: { cols, linhas: [["Ração exemplo", "Rações", 90, 300, 27, .9, .6, 1.5, null, 10, 9, 0], ["Fruta exemplo", "Frutas", 20, 50, 1, .02, .04, .5, 2, null, 1, 0]] }, tm: { cols: ["Grupo"], linhas: [] },
      req: { cols: ["Grupo", "PB", "Fe", "Zn"], linhas: [["Bicho", 10, 60, 85]] } });
    window.D0 = { ...nova(), id: "r1", nome: "Bicho exemplo", bancada: "Primatas", setor: Ajustes.setores()[0], recinto: "33", peso: 10, kcalFixa: 350, modelo: em, precisao: 1, recom: "Bicho", nuts: ["PB (%MN)", "Fe (mg/kg)", "Zn (mg/kg)"],
      refeicoes: [{ prep: "08:00", oferta: "09:00", vasilhas: 1 }], itens: [{ alimento: "Ração exemplo", inc: 50, come: 100 }, { alimento: "Fruta exemplo", inc: 50, come: 100 }] };
    window.abre(D0); desenha();
  }, [EM, M.COLUNA_EM[EM], B5]);
  return p;
}

test("Formulação: abaixo com poucos dados fica em cinza, mas continua contando como abaixo", async t => {
  const p = await abre(t), nut = c => p.locator(`[data-f="n${c}"]`);
  assert.match(await nut("Fe (mg/kg)").getAttribute("class"), /falta1 pouco1/); assert.match(await nut("Fe (mg/kg)").innerText(), /só 18% dos dados/);
  assert.equal(await nut("Zn (mg/kg)").getAttribute("class"), "nut falta1"); assert.equal(await nut("PB (%MN)").getAttribute("class"), "nut");
  assert.deepEqual(await p.evaluate(() => { const r = calcula(); return [nutsAvisados(r).map(n => n.nome), nutsBaixos(r)[0].t, !!Solver.botao(r)]; }), [["Ferro", "Zinco"], "2 nutrientes abaixo do recomendado", true]);
  // Só o de poucos dados: o botão de sugerir proporções continua aparecendo.
  assert.equal(await p.evaluate(() => { D.nuts = ["Fe (mg/kg)"]; return !!Solver.botao(calcula()); }), true);
});

test("janela: a escolha pronta fica marcada, some ao mexer à mão e vale para a dieta aberta", async t => {
  const p = await abre(t); await p.evaluate(() => Resumo.tela());
  const marcado = () => p.locator("#dlg .chips [aria-pressed=true]").allInnerTexts(), quantos = () => p.locator("#dlg h3").first().innerText();
  assert.deepEqual(await marcado(), ["Os da formulação"]);
  await p.locator("[data-f=resumo-dados]").click(); assert.deepEqual(await marcado(), ["Com 75% ou mais dos dados"]);
  assert.deepEqual(await p.evaluate(() => guarda.ler("resumoNuts").filter(c => /Fe|Zn/.test(c))), ["Zn (mg/kg)"]);
  await p.locator("#dlg .chk input").first().click(); assert.deepEqual(await marcado(), []); const n = await quantos();
  await p.evaluate(() => { $("#dlg").close(); Resumo.tela(); }); assert.deepEqual(await marcado(), []); assert.equal(await quantos(), n);
  await p.locator("[data-f=resumo-recom]").click(); await p.evaluate(() => { $("#dlg").close(); window.abre({ ...D0, recom: "" }); Resumo.tela(); }); assert.deepEqual(await marcado(), ["Os da formulação"]);
});

test("folha: faixa do alto, unidades, cinza e responsável no fim", async t => {
  const p = await abre(t), x = await p.evaluate(() => { const f = Resumo.folha(NUTS.map(n => n.col)), q = s => [...f.querySelectorAll(s)].map(e => e.textContent), de = n => [...f.querySelectorAll(".rtN tbody tr")].find(l => l.textContent.startsWith(n)); return { faixa: q(".rtI small"), h2: q("h2"), cab: q(".rtN th"), ferro: [de("Ferro").cells[0].textContent, de("Ferro").cells[1].textContent, de("Ferro").querySelector(".rtP").className], zinco: de("Zinco").querySelector(".rtP").className, b5: !!de("Vitamina B5 (Ácido Pantotênico)"), fim: q(".rtR")[0], rod: q(".frod")[0], tudo: f.textContent }; });
  assert.deepEqual(x.faixa, ["Recinto", "Animais", "Peso de cálculo", "Refeições por dia"]); assert.ok(x.h2.includes("Perfil nutricional, na matéria seca")); assert.ok(!x.h2.includes("Referências"));
  assert.equal(x.cab[0], "Nutriente"); assert.deepEqual(x.ferro, ["Ferro (mg/kg)", "1,82", "rtP pouco"]); assert.equal(x.zinco, "rtP baixo"); assert.ok(x.b5);
  assert.equal(x.fim, "Responsável: Ana Exemplo"); assert.match(x.rod, /Em cinza: .*menos de 75%/); assert.match(x.tudo, /Emitido em/); assert.doesNotMatch(x.tudo, /Liberada em|Elaborada em|Ponto de distribuição|NaN|undefined/);
});

test("zero do Banco: sem dado, menos os óbvios, os do cadastro e o 0,00001", async t => {
  const p = await abre(t), v = await p.evaluate(() => { const x = (g, c, v = 0, m = {}) => temDado({ Alimento: "Exemplo", "Grupo alimentar": g, [c]: v, ...m }, c), nome = n => ({ Alimento: n }); return {
    sim: [x("Carnes", "FB (%MN)"), x("Pescado", "FDN (%MN)"), x("Derivados OA", "FB (%MN)"), x("Frutas", "Vitamina B12 (Cobalamina) (mg/kg)"), x("Verduras", "Taurina (%MN)"), x("Gorduras", "PB (%MN)", 0, nome("Óleo de milho")), x("Ração", "Taurina (%MN)", 0, { novo: "n1" }), x("Carnes", "Taurina (%MN)", .00001), x("Ração", "Fe (mg/kg)", 5)],
    nao: [x("Carnes", "Taurina (%MN)"), x("Presa", "FB (%MN)"), x("Pescado", "FB (%MN)", 0, nome("Camarão")), x("Frutas", "FB (%MN)"), x("Ração", "Taurina (%MN)"), x("Gorduras", "PB (%MN)", 0, nome("Manteiga")), x("Carnes", "Fe (mg/kg)"), x("Carnes", "FB (%MN)", null), x("Ração", "Taurina (%MN)", null, { novo: "n1" })] }; });
  assert.ok(v.sim.every(x => x), JSON.stringify(v.sim)); assert.ok(v.nao.every(x => !x), JSON.stringify(v.nao));
  // Na dieta: com a fruta em zero de ferro, a dieta inteira fica sem dado de ferro.
  assert.equal(await p.evaluate(() => { ALIM["Fruta exemplo"]["Fe (mg/kg)"] = 0; return Resumo.dados(Real.de(calcula()).real, "Fe (mg/kg)"); }), 0);
});
