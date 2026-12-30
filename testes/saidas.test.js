"use strict";
// Saídas do Estoque: a soma por semana, o que não conta e o Excel, que é lido de volta pelo próprio leitor do app. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const PRODUTOS = [{ c: "000001", n: "RAÇÃO A", g: false, t: "Saco", e: 12.5, su: "kg" }, { c: "000002", n: "CARNE B", g: true, t: "", e: 0, su: "kg" }, { c: "000003", n: "UNIDADE C", g: false, t: "Unidade", e: 0.8, su: "und" }, { c: "000004", n: "PACOTE D", g: false, t: "Pacote", e: 0, su: "kg" }];
const CAB = "Id;Hora de início;Hora de conclusão;Email;Nome;Produto;Contar em;Quantidade;Quem lançou;Movimento;Nota fiscal;Lançado como;Validade", L = (id, feito, dia, n, q, mov = "Saída – Aves") => `${id};${feito} 08:00:00;${dia} 08:00:00;;;${n};x;${q};Ana;${mov};;;`;
const csv = (...l) => "\ufeff" + [CAB, ...l].join("\r\n");

async function comeca(t, arqs, x = {}) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  if (!x.semPasta) { s.poe("CE", { name: "Controle Estoque", folder: {}, pai: "UP" }); s.poe("LA", { name: "Lancamentos app", folder: {}, pai: "CE" }); Object.entries(arqs).forEach(([n, c], i) => s.poe("L" + i, { name: n, file: {}, pai: "LA", c })); }
  const a = await s.aparelho(); await a.p.route("**/estoque-nutricao-app/produtos.js", r => r.fulfill({ contentType: "text/javascript", body: "window.PRODUTOS = " + JSON.stringify(PRODUTOS) + ";" }));
  const abre = async mes => { await a.p.evaluate(() => Painel.abre("saidas")); await a.p.waitForSelector(".sMes select"); if (mes) await a.p.evaluate(m => { const c = document.querySelector(".sMes select"); if (![...c.options].some(o => o.value === m)) c.append(new Option(m, m)); c.value = m; c.dispatchEvent(new Event("change")); }, mes); await a.p.waitForSelector(".sTab, .sAviso, .pTela>p:not([role])"); };
  const tabela = () => a.p.$$eval(".sTab tbody tr", l => l.map(x => [...x.children].map(c => c.textContent)));
  return { s, a, abre, tabela };
}

test("soma pelo dia do movimento, na unidade do sistema, sem desfeito nem Id repetido", async t => {
  const { abre, tabela, a } = await comeca(t, {
    "000_modelo_nao_apagar.csv": CAB, "AB12_2027-01.csv": csv(L("1", "2027-01-07", "2027-01-07", "RAÇÃO A", "2"), L("2", "2027-01-08", "2027-01-08", "RAÇÃO A", "1"), L("3", "2027-01-20", "2027-01-31", "CARNE B", "2,5"), L("4", "2027-01-09", "2027-01-09", "CARNE B", "9"), L("4", "2027-01-09", "2027-01-09", "CARNE B", "9", "Desfeito – Saída – Aves"), L("5", "2027-01-09", "2027-01-09", "CARNE B", "50", "Entrada"), L("6", "2027-01-29", "2027-02-01", "CARNE B", "7")),
    "AB12_20270110-080000.csv": csv(L("2", "2027-01-08", "2027-01-08", "RAÇÃO A", "1"), L("7", "2027-01-10", "2027-01-10", "UNIDADE C", "1"), L("8", "2027-01-10", "2027-01-10", "PACOTE D", "3"), L("9", "2027-01-10", "2027-01-10", "FORA E", "1")),
    "CD34_2026-12.csv": csv(L("10", "2026-12-30", "2027-01-01", "RAÇÃO A", "1")), "CD34_2027-02.csv": csv(L("11", "2027-02-03", "2027-01-28", "CARNE B", "1"))
  });
  await abre("2027-01");
  assert.deepEqual(await tabela(), [["000002", "CARNE B", "kg", "–", "–", "–", "1", "2,5", "3,5"], ["–", "FORA E", "x", "–", "1", "–", "–", "–", "1"], ["000004", "PACOTE D", "pacote", "–", "3", "–", "–", "–", "3"], ["000001", "RAÇÃO A", "kg", "37,5", "12,5", "–", "–", "–", "50"], ["000003", "UNIDADE C", "un", "–", "1", "–", "–", "–", "1"]]);
  const av = await a.p.$$eval(".sAviso", l => l.map(x => x.textContent)); assert.equal(av.length, 2); assert.match(av[0], /FORA E/); assert.match(av[1], /PACOTE D/);
});

test("fevereiro com 28 dias tem quatro períodos; bissexto e meses maiores, cinco", async t => {
  const { a } = await comeca(t, {}), p = m => a.p.evaluate(m => Saidas.periodos(m).map(x => x.t), m);
  assert.deepEqual(await p("2027-02"), ["01 a 07/02", "08 a 14/02", "15 a 21/02", "22 a 28/02"]); assert.equal((await p("2028-02")).at(-1), "29/02"); assert.equal((await p("2027-04")).at(-1), "29 a 30/04"); assert.equal((await p("2027-01")).at(-1), "29 a 31/01");
});

test("o Excel abre, com o código em texto e o total somado", async t => {
  const { abre, a } = await comeca(t, { "AB12_2027-01.csv": csv(L("1", "2027-01-07", "2027-01-07", "RAÇÃO A", "2"), L("2", "2027-01-08", "2027-01-08", "RAÇÃO A", "1")) }); await abre("2027-01");
  const [d] = await Promise.all([a.p.waitForEvent("download"), a.p.click("text=Baixar em Excel")]); assert.equal(d.suggestedFilename(), "Saidas do estoque 2027-01.xlsx");
  const b64 = require("fs").readFileSync(await d.path()).toString("base64"), abas = await a.p.evaluate(async b => Leitor.abas(await (await fetch("data:;base64," + b)).arrayBuffer()), b64);
  assert.equal(abas.length, 3); assert.deepEqual(abas[0].at(-1), ["000001", "RAÇÃO A", "kg", 25, 12.5, "", "", "", 37.5]); assert.deepEqual(abas[1].at(-1).slice(2), ["Saco 12,5 kg", 2, 1, "", "", "", 3]); assert.equal(abas[2].length, 5);
});

test("dezembro de 2026 soma a planilha; sem ela, avisa que falta", async t => {
  const { s, abre, a, tabela } = await comeca(t, { "AB12_2026-12.csv": csv(L("1", "2026-12-22", "2026-12-22", "RAÇÃO A", "2")) });
  await abre("2026-12"); assert.match(await a.p.textContent(".sAviso"), /faltam as saídas de 1 a 21/);
  // Uma planilha com a aba SAÍDAS, feita pelo próprio app: os dados começam na linha 5.
  const b = Buffer.from(await a.p.evaluate(async () => { const f = nome => ({ nome, titulo: "", sub: "", cab: ["Data", "Bancada", "Produto", "Contar em", "Quantidade"], larg: [1, 1, 1, 1, 1], tipos: ["data", "texto", "texto", "texto", "num"], linhas: nome === "SAÍDAS" ? [["2026-12-02", "", "RAÇÃO A", "Saco", 1], ["2026-12-15", "", "CARNE B", "kg", 4]] : [] }); return [...new Uint8Array(await Planilha.cria([f("INÍCIO"), f("SAÍDAS")]).arrayBuffer())]; }));
  s.poe("PL", { name: "Controle de Estoque 2026-2027 (atual).xlsx", file: {}, pai: "CE", c: b }); await a.p.click("text=Buscar de novo"); await a.p.waitForSelector(".sTab"); await a.p.waitForFunction(() => !document.querySelector(".sAviso"));
  assert.deepEqual(await tabela(), [["000002", "CARNE B", "kg", "–", "–", "4", "–", "–", "4"], ["000001", "RAÇÃO A", "kg", "12,5", "–", "–", "25", "–", "37,5"]]);
});

test("conta sem acesso à pasta do Estoque: diz o que fazer", async t => {
  const { abre, a } = await comeca(t, {}, { semPasta: true }); await abre(); assert.match(await a.p.textContent(".sAviso"), /não abre a pasta do Estoque/);
});
