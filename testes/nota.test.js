"use strict";
// Leitura da nota fiscal, ligação dos nomes e preços gravados. Só dados inventados: a nota é montada aqui, em PDF.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js"), Nota = require("../nota.js"), M = require("../motor.js");
const iso = t => t.toLocaleDateString("sv"), br = d => d.split("-").reverse().join("/"), din = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const chave = () => { const c = "3526011111111100019155001" + "000000777" + "123456789"; let s = 0; for (let k = 0; k < 43; k++) s += c[42 - k] * (2 + k % 8); const r = s % 11; return c + (r < 2 ? 0 : 11 - r); };
const ITENS = [["7", "ACELGA", "KG", 10, 2.5], ["7", "NABO", "KG", 4, 5], ["1", "OVOS BRANCO EXTRA", "DZ", 3, 6], ["7", "SALSAO A", "KG", 2, 3], ["8", "PERA WILLIAMS 80 A", "KG", 5, 12], ["9", "PERA PORTUGUESA", "KG", 5, 10]];
// Os pedaços de texto da página, como o pdf.js entrega.
function pagina(itens, d, total) {
  const t = [["VALOR TOTAL DA NOTA", 20, 700], ["R$ " + din(total ?? itens.reduce((s, i) => s + i[3] * i[4], 0)), 20, 690], ["8205", 300, 720], [chave().match(/\d{4}/g).join(" "), 340, 720], [br(d), 20, 670], [`135260000000000 - ${br(d)} 14:59:35`, 300, 670], ["01/02/2020", 20, 660]]; let y = 600;
  itens.forEach(([c, n, u, q, v], k) => { t.push([String(k + 1), 20, y], [c, 40, y], [n, 70, y], ["08083000", 230, y], ["0.40 5.102", 280, y], [`${u} ${din(q)}`, 330, y], [din(v), 400, y], [din(q * v), 450, y], ["0,00", 500, y]); if (n.startsWith("PERA W")) t.push(["110", 70, y - 8]); y -= 18; });
  return t;
}
function pdf(t) {
  const c = "BT /F1 6 Tf " + t.map(([s, x, y]) => `1 0 0 1 ${x} ${y} Tm (${s.replace(/[()\\]/g, "\\$&")}) Tj`).join("\n") + " ET", o = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 841]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${c.length}>>stream\n${c}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  let s = "%PDF-1.4\n"; const p = o.map((x, k) => { const i = s.length; s += `${k + 1} 0 obj${x}endobj\n`; return i; }), x = s.length;
  return Buffer.from(s + `xref\n0 6\n0000000000 65535 f \n${p.map(i => String(i).padStart(10, "0") + " 00000 n \n").join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, "latin1");
}
// Um aparelho com o cadastro de alimentos e uma dieta liberada, porque o Painel vazio não abre os Preços.
async function comeca(t) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); const a = await s.aparelho(), EM = "EM Carnívoro"; a.p.setDefaultTimeout(6000);
  await a.p.evaluate(([em, col]) => {
    const l = (n, g) => [n, g, 20, 50, 1, 0, 1, .02, .04, .5, 0];
    prepara({ al: { cols: ["Alimento", "Grupo alimentar", "MS (%)", col, "PB (%MN)", "EE (%MN)", "FB (%MN)", "Ca (%MN)", "P (%MN)", "Relação Ca/P", "Lactose (%MN)"], linhas: [l("Banana", "Frutas"), l("Acelga", "Verduras"), l("Nabo", "Legumes")] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } });
    abre({ ...nova(), id: "a1", nome: "Bicho Um", especie: "Bicho exemplo (Exemplum fictum)", bancada: "Primatas", setor: "Colônia", peso: 1.3, kcalFixa: 137, modelo: em, precisao: 1, racaoVista: true, volumosoVisto: true, atVista: true, refeicoes: [{ prep: "08:00", oferta: "15:00", vasilhas: 1 }], itens: [{ alimento: "Banana", inc: 100, come: 100 }] }); D.ficha = { ...Ficha.monta(calcula()), liberada: new Date().toISOString() }; salvar();
  }, [EM, M.COLUNA_EM[EM]]); await a.quieto(); await a.p.evaluate(() => Painel.abre("precos")); await a.p.waitForSelector(".prBt"); return { s, ...a };
}
const le = (...a) => Nota.monta([pagina(...a).map(([s, x, y]) => ({ s, x, y }))]);

test("lê itens, nome em duas linhas, chave, número e data, e confere a soma", () => {
  const n = le(ITENS, "2026-01-05"); assert.equal(n.id, chave()); assert.equal(n.numero, "777"); assert.equal(n.data, "2026-01-05"); assert.equal(n.bate, true); assert.equal(n.total, 179);
  assert.deepEqual(n.itens[4], { nome: "PERA WILLIAMS 80 A 110", un: "KG", q: 5, v: 12, t: 60 }); assert.equal(n.itens[0].nome, "ACELGA");
  assert.equal(le(ITENS, "2026-01-05", 210).bate, false); assert.equal(Nota.monta([[{ s: "sem itens", x: 1, y: 1 }]]).itens.length, 0);
});

test("da nota aos preços: confere, grava, lembra os nomes e desfaz", async t => {
  const { s, p, sincroniza } = await comeca(t), d = iso(new Date());
  const envia = (b = pdf(pagina(ITENS, d))) => p.setInputFiles(".prBt input", { name: "nota.pdf", mimeType: "application/pdf", buffer: b });
  assert.deepEqual(await p.evaluate(() => { const n = ["Abóbora", "Abobrinha", "Batata", "Batata doce", "Laranja", "Pêra", "Salsa", "Alho", "Brócolis", "Coco", "Repolho branco", "Repolho roxo", "Mandioca branca"]; return ["ABOBORA SECA", "ABOBRINHA ITALIANA 3A", "BATATA DOCE ROSADA", "LARANJA PERA T. 09", "SALSA", "SALSAO A", "ALHO PORO A", "BROCOLOS RAMOSO", "COCO SECO", "COCO VERDE", "REPOLHO LISO", "MANDIOCA GRAUDA"].map(x => Object.values(Precos.liga(x, n, {})).join("|")); }),
    ["Abóbora|", "Abobrinha|", "Batata doce|", "Laranja|", "Salsa|", "Salsão|duvida", "Alho-poró|duvida", "Brócolis|duvida", "Coco|", "Coco verde|duvida", "|", "Mandioca branca|duvida"]);
  await envia(Buffer.from("nada")); await p.waitForSelector(".prRec.at"); assert.match(await p.textContent(".prRec.at"), /não abriu/);
  await envia(pdf([["só um texto", 20, 20]])); await p.waitForFunction(() => /Não achei os itens/.test(document.querySelector(".prRec.at")?.textContent));
  await envia(); await p.waitForSelector(".prNota");
  // Os que ficaram sem item: cada um recebe um nome ou "Não usar".
  await p.click("text=Confirmar os preços"); const faltam = await p.$$eval(".prN.falta select", l => l.map(x => x.getAttribute("aria-label")));
  if (faltam.length) assert.match(await p.textContent(".prFim .prRec"), /Falta/);
  for (const r of faltam) { const n = r.split(":")[0]; if (n === "NABO") { await p.selectOption(`[aria-label="${r}"]`, "-"); continue; } await p.selectOption(`[aria-label="${r}"]`, "+"); await p.fill(`[aria-label="${n}: nome do item novo"]`, n.startsWith("PERA") ? "Pera teste" : "Teste " + n); await p.keyboard.press("Tab"); await p.waitForTimeout(80); }
  await p.fill('[aria-label="Data da entrega"]', d); await p.waitForTimeout(80); await p.click("text=Confirmar os preços"); await p.waitForSelector("text=Nota lida");
  await sincroniza(); const pasta = () => JSON.parse(Object.values(s.itens).find(i => i.name === "Precos.json").c), e = pasta().entregas.feira[d]; for (const x of Object.values(e)) delete x.em;
  assert.deepEqual(e["Ovo de galinha"], { v: 6, un: "dúzia", q: 3 }); assert.deepEqual(e["Salsão"], { v: 3, un: "kg", q: 2 });
  assert.deepEqual(Object.values(e).find(x => x.q === 10 && x.v === 11), { v: 11, un: "kg", q: 10 }); // as duas peras, pela média do que chegou
  assert.equal(pasta().notas[chave()].n, "777"); assert.equal(Object.keys(pasta().nomes).length, 6);
  assert.equal(await p.evaluate(d => Precos.fecha({ entregas: { feira: { "2026-01-05": { Ovo: { v: 6, un: "dúzia" } } }, capim: {} }, medias: { feira: {}, capim: {} } }) && Precos.ultimo("feira", "Ovo de galinha", d).un, d), "dúzia");
  // Outra vez a mesma nota: avisa, e os nomes já vêm certos.
  await envia(); await p.waitForSelector(".prNota"); assert.match(await p.textContent(".pAt"), /já foi lida/); assert.equal(await p.locator(".prN.falta, .prN.duvida").count(), 0); await p.click(".prFim >> text=Cancelar");
});

test("desfazer tira os preços da nota, e a nota pode ser lida de novo sem aviso", async t => {
  const { p } = await comeca(t), d = iso(new Date());
  const envia = () => p.setInputFiles(".prBt input", { name: "nota.pdf", mimeType: "application/pdf", buffer: pdf(pagina(ITENS.slice(2, 4), d)) });
  await envia(); await p.waitForSelector(".prNota"); await p.fill('[aria-label="Data da entrega"]', d); await p.waitForTimeout(80); await p.click("text=Confirmar os preços"); await p.click(".prRec >> text=Desfazer");
  assert.equal(await p.evaluate(() => Precos.ultimo("feira", "Salsão")), null); await envia(); await p.waitForSelector(".prNota"); assert.equal(await p.locator(".pAt").count(), 0);
});
