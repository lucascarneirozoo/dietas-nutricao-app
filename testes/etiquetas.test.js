"use strict";
// As etiquetas das vasilhas: a ordem é a da pasta de fichas, com um título por bloco, e a abreviatura do ponto de distribuição nunca se repete. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const TODOS = [0, 1, 2, 3, 4, 5, 6], item = (nome, ant) => ({ nome, a: 100, g: 100, s: 1, dias: TODOS, un: 0, forma: "", ...(ant && { ant: 1 }) });
const ref = (n, prep, itens) => ({ nome: n + "ª refeição", prep, vasilhas: 1, itens }), ficha = x => ({ v: 1, comum: "", bancada: "Primatas", animais: 1, recinto: "1", setor: "Norte", obs: "", secos: { "Ração": 1 }, liberada: "2026-01-01T00:00:00Z", refeicoes: [ref(1, "07:00", [item("Ração", true)]), ref(2, "10:30", [item("Banana")]), ref(3, "14:00", [item("Uva")])], ...x });
async function abre(t) { const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const a = await s.aparelho(); return { s, a, p: a.p }; }

test("a ordem é a da pasta: bloco, dieta, grupo de animais e refeição; as rações no fim, por ponto", async t => {
  const { p } = await abre(t), fs = [
    ficha({ id: "b", nome: "Beta", bloco: "Segundo", blocoN: 1 }),
    ficha({ id: "a", nome: "Alfa", bloco: "Primeiro", blocoN: 0, recinto: "", recintos: [{ r: "10", n: 4 }, { r: "11", n: 2, setor: "Leste" }] }),
    ficha({ id: "v", nome: "Vet", vet: true, setor: "Veterinária", refeicoes: [ref(1, "08:00", [item("Banana")])] })];
  const l = await p.evaluate(fs => Etiquetas.comTitulos(Etiquetas.doDia(fs, 3, fs)).map(e => e.titulo ? `# ${e.titulo} ${e.n}` : [e.t, e.r, e.o[0], e.s].join("|")), fs);
  assert.deepEqual(l, ["# Veterinária 1", "Vet|Recinto 1|1|Veterinária", "# Primeiro 4", "Alfa|Recinto 10|2|Norte", "Alfa|Recinto 10|3|Norte", "Alfa|Recinto 11|2|Leste", "Alfa|Recinto 11|3|Leste", "# Segundo 2", "Beta|Recinto 1|2|Norte", "Beta|Recinto 1|3|Norte",
    "# Rações 3", "Alfa|Recinto 11|1|Leste", "Alfa|Recinto 10|1|Norte", "Beta|Recinto 1|1|Norte"]);
});

test("sem blocos na bancada não há títulos", async t => {
  const { p } = await abre(t), f = ficha({ id: "a", nome: "Alfa" });
  assert.equal(await p.evaluate(f => Etiquetas.comTitulos(Etiquetas.doDia([f], 3, [f])).filter(e => e.titulo).length, f), 0);
});

test("abreviaturas: saem do nome, sem repetir, e um ponto novo não muda as que já existem", async t => {
  const { p } = await abre(t);
  const de = l => p.evaluate(l => { guarda.por("config", { setores: l }); return Ajustes.siglas(); }, l);
  assert.deepEqual(await de(["Cozinha 23", "126", "Extra aves", "Setor de aves", "Colônia", "Colina"]), { "126": "126", "Colina": "COL", "Colônia": "COLO", "Cozinha 23": "C23", "Extra aves": "EXAV", "Setor de aves": "SEAV" });
  await p.evaluate(() => { guarda.por("config", { setores: ["Colônia"] }); Ajustes.tela(); }); await p.getByText("Pontos de distribuição e blocos").click();
  await p.getByLabel("Nome do novo ponto de distribuição").fill("Colina"); await p.getByRole("button", { name: "Acrescentar" }).click();
  assert.deepEqual(await p.evaluate(() => Ajustes.siglas()), { "Colina": "COLI", "Colônia": "COL" });
  const muda = async v => { await p.getByLabel("Mudar o nome ou a abreviatura de Colina").click(); await p.getByLabel("Abreviatura na etiqueta").fill(v); await p.getByRole("button", { name: "Salvar" }).click(); };
  await muda("col"); assert.match(await p.locator("#dlg .recado").innerText(), /COL já é a abreviatura de Colônia/); await p.getByRole("button", { name: "Cancelar" }).click();
  await muda("lin"); assert.equal(await p.evaluate(() => Ajustes.sigla("Colina")), "LIN"); assert.equal(await p.evaluate(() => JSON.parse(Ajustes.conteudo()).siglas.Colina), "LIN");
});
