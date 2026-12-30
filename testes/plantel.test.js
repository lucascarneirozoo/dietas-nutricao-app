"use strict";
// Plantel em Configurações: o envio do relatório, o que mudou, desfazer, a troca entre aparelhos e o aviso de uma semana. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const CAB = ["Animal GAN", "Preferred ID", "Animal Type", "Scientific Name", "Sex Type", "DOB/Established Date", "Status", "Current Enclosure", "Age", "House Name", "Last Weight Measurement Date", "Last Weight Measurement Value", "Last Weight Measurement UOM"];
const B = (n, z, x = {}) => [`GAN-${n}`, `[X${n}/CASA] `, x.tipo || "Individual", x.e || "Exemplum fictum", x.s || "Male", x.nasc ?? "May 06, 2023", x.st || "Alive", z, "3Y,7M,23D", x.a ? `[${x.a}/CASA]` : "", x.kg ? "Dec 20, 2026" : "", x.kg || "", x.kg ? "gram" : ""];
const BASE = [B(1, "R 1", { a: "Ana", kg: "4800" }), B(2, "R 1", { a: "Bia", s: "Female" }), B(3, "R 2"), B(4, "R 3 (LAGO)", { tipo: "Group of Animals", e: "Grupus fictus", nasc: "" })];

async function comeca(t) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); });
  const guardado = () => { const i = s.acha("ROOT", "Plantel.json"); return i && JSON.parse(i.c); };
  // Escolhe o arquivo na tela do plantel. quando: a data do arquivo.
  const envia = async (a, linhas, { cab = CAB, quando = Date.now() } = {}) => {
    await a.p.evaluate(() => Populacao.tela());
    await a.p.evaluate(async ([cab, linhas, quando]) => {
      const b = await Planilha.cria([{ nome: "Animal List", titulo: "", sub: "", cab, larg: cab.map(() => 1), tipos: cab.map(() => "texto"), linhas }]), dt = new DataTransfer(); dt.items.add(new File([b], "relatorio.xlsx", { lastModified: quando }));
      const i = document.querySelector('#dlg input[type=file]'); i.files = dt.files; i.dispatchEvent(new Event("change"));
    }, [cab, linhas, quando]);
    await a.p.waitForFunction(() => document.querySelector("[data-f=confirma]") || /\w/.test(document.querySelector("#dlg .recado")?.textContent.replace("Lendo o arquivo…", "") || ""));
  };
  const confirma = async a => { await a.p.click("[data-f=confirma]"); await a.p.waitForFunction(() => /Plantel atualizado/.test(document.querySelector("#dlg .recado")?.textContent)); await a.quieto(); };
  return { s, guardado, envia, confirma, texto: a => a.p.textContent("#dlg") };
}

test("primeiro envio: só grava depois de confirmar, e o arquivo vai para a pasta de dados", async t => {
  const { s, guardado, envia, confirma, texto } = await comeca(t), a = await s.aparelho();
  await envia(a, BASE); assert.match(await texto(a), /3animais3recintos2espécies/); assert.match(await texto(a), /E mais 1 grupo/); await a.quieto(); assert.equal(guardado(), undefined);
  await confirma(a); const g = guardado(); assert.equal(g.animais.length, 4);
  assert.deepEqual(g.animais[0], { g: "GAN-1", i: "X1", a: "Ana", e: "Exemplum fictum", z: "R 1", s: "M", n: "2023-05-06", kg: 4.8, em: "2026-12-20" });
  assert.equal(g.animais[3].z, "R 3 (LAGO)"); assert.equal(g.animais[3].c, 1); assert.deepEqual(g.mudou, { primeira: true }); assert.ok(!("tag" in g) && !("pend" in g));
  const b = await s.aparelho(); assert.equal(await b.p.evaluate(() => Populacao.animais().length), 4); // outro computador recebe
});

test("segundo envio: mostra só o que mudou, e desfazer volta ao anterior", async t => {
  const { s, guardado, envia, confirma, texto } = await comeca(t), a = await s.aparelho(); await envia(a, BASE); await confirma(a); const antes = guardado().animais;
  await envia(a, [B(1, "R 1", { a: "Ana", kg: "5000" }), B(2, "R 9", { a: "Bia", s: "Female" }), B(4, "R 3 (LAGO)", { tipo: "Group of Animals", e: "Grupus fictus", nasc: "" }), B(5, "R 1"), B(6, "R 1", { st: "Dead" })]);
  const x = await texto(a); for (const r of [/Entraram: 1 animal/, /Saíram: 1 animal/, /Trocaram de recinto: 1 animal/, /R 1 → R 9 · Bia/, /Recintos novos: 1/, /Recintos que ficaram vazios: 1/, /Pesos novos: 1/, /de 4,8 kg para 5 kg/, /Nenhuma dieta muda/]) assert.match(x, r); assert.doesNotMatch(x, /Outros dados/);
  await confirma(a); assert.deepEqual(guardado().animais.map(y => y.g), ["GAN-1", "GAN-2", "GAN-4", "GAN-5"]);
  await a.p.click("text=Ver o que mudou"); assert.match(await texto(a), /R 1 → R 9/); await a.p.click("#dlg .voltar");
  await a.p.click("text=Desfazer o último envio"); await a.p.click("#dlg .pergunta .faz"); await a.p.waitForFunction(() => /Desfeito/.test(document.querySelector("#dlg .recado").textContent)); await a.quieto();
  assert.deepEqual([...guardado().animais].sort((p, q) => p.g < q.g ? -1 : 1), antes); assert.equal(guardado().mudou, undefined);
});

test("arquivo com muito menos animais pergunta antes; cancelar não grava", async t => {
  const { s, guardado, envia, confirma, texto } = await comeca(t), a = await s.aparelho(), l = Array.from({ length: 60 }, (_, k) => B(k + 1, "R " + k)); await envia(a, l); await confirma(a);
  await envia(a, l.slice(0, 30)); assert.match(await texto(a), /Faltam 30 animais neste arquivo/); await a.p.click("[data-f=confirma]"); assert.match(await a.p.textContent("#dlg .pergunta"), /Tirar 30 animais do plantel/);
  await a.p.click("#dlg .pergunta [data-f=cancela]"); await a.quieto(); assert.equal(guardado().animais.length, 60); assert.equal(await a.p.locator("[data-f=confirma]").count(), 1);
});

test("arquivo errado ou sem o número do animal: diz o que falta e não muda nada", async t => {
  const { s, guardado, envia, texto } = await comeca(t), a = await s.aparelho();
  await envia(a, [["x", "y"]], { cab: ["Produto", "Quantidade"] }); assert.match(await texto(a), /não é o relatório do plantel/);
  await envia(a, [["Exemplum fictum", "R 1", "1Y,0M,0D"]], { cab: ["Scientific Name", "Current Enclosure", "Age"] }); assert.match(await texto(a), /Animal GAN/); assert.equal(guardado(), undefined);
});

test("o aviso aparece com sete dias, contados pelo dia do arquivo, e some depois do envio", async t => {
  const { s, envia, confirma } = await comeca(t), a = await s.aparelho(), av = () => a.p.evaluate(() => Populacao.aviso()?.textContent || ""), ha = n => ({ quando: Date.now() - n * 864e5 });
  assert.equal(await av(), ""); await envia(a, BASE, ha(6)); await confirma(a); assert.equal(await av(), "");
  await envia(a, BASE, ha(7)); assert.match(await a.p.textContent("#dlg"), /mais antigo/); await confirma(a); assert.match(await av(), /há 7 dias.*Atualizar agora/);
  await a.p.evaluate(() => Painel.abre()); assert.equal(await a.p.locator("#dlg .popuAv").count(), 1); await a.p.click(".popuAv button"); await a.p.waitForSelector("#dlg .popu");
  await a.p.evaluate(() => sessionStorage.setItem("verComo", "lider")); assert.match(await av(), /responsável técnico atualiza/); await a.p.evaluate(() => sessionStorage.removeItem("verComo"));
  await envia(a, BASE); assert.match(await a.p.textContent("#dlg"), /Nada mudou/); await confirma(a); assert.equal(await av(), "");
});

test("dois computadores: quem confirma por último confere de novo, com a lista nova", async t => {
  const { s, guardado, envia, confirma, texto } = await comeca(t), a = await s.aparelho(), b = await s.aparelho(); await envia(a, BASE); await confirma(a); await b.sincroniza();
  await envia(b, BASE.slice(0, 3)); await envia(a, [...BASE, B(7, "R 7")]); await confirma(a); await b.sincroniza();
  await b.p.click("[data-f=confirma]"); assert.match(await texto(b), /atualizado em outro computador/); assert.match(await texto(b), /Saíram: 1 animal e 1 grupo/); assert.equal(guardado().animais.length, 5);
});

test("a consulta acha por recinto, espécie e nome, e o texto do arquivo não vira página", async t => {
  const { s, envia, confirma } = await comeca(t), a = await s.aparelho(); await envia(a, [...BASE, B(8, "<img src=x onerror=alert(1)>")]); await confirma(a);
  const busca = async v => { await a.p.fill("#dlg input[type=search]", v); return a.p.$$eval("#dlg .poP>summary", l => l.map(x => x.textContent)); };
  assert.equal((await busca("bia")).length, 1); assert.match((await busca("bia"))[0], /^R 1/); assert.match(await a.p.textContent("#dlg .ach"), /Bia/); assert.equal((await busca("grupus")).length, 1); assert.equal((await busca("nada disso")).length, 0);
  await busca(""); assert.equal(await a.p.locator("#dlg img").count(), 0); await a.p.click("text=Por espécie"); assert.equal(await a.p.locator("#dlg .poP").count(), 2);
});
