"use strict";
// O resumo das dietas para os outros módulos: o que vai, o que não vai, quando é mandado e a tela. Só dados inventados.
const { test } = require("node:test"), assert = require("node:assert/strict"), monta = require("./pasta-falsa.js");
const HOJE = new Date().toISOString(), TODOS = [0, 1, 2, 3, 4, 5, 6];
const item = (nome, x) => ({ nome, un: 0, forma: "Cru", dias: TODOS, ...x }), ref = (nome, itens, x = {}) => ({ nome, tipo: "", prep: "08:00", oferta: "09:30", vasilhas: 1, itens, ...x });
const ficha = x => ({ v: 1, comum: "Bicho", setor: "Norte", recinto: "", bancada: "Aves", animais: 1, obs: "Cortar fino", liberada: "2027-01-01T10:00:00Z", ...x });
const D = {
  a: { nome: "Bicho A", especie: "Bicho (Exemplum fictum)", recinto: "R-01", ficha: ficha({ nome: "Bicho A", recinto: "R-01", animais: 2, mix: { "Frutas variadas": "banana e mamão" }, refeicoes: [ref("1ª refeição", [item("Frutas variadas", { g: 120 }), item("Ovo", { g: 100, un: 50, forma: "Cozido", dias: [0, 3] })], { vasilhas: 2 })] }),
    historico: [{ id: "h1", em: HOJE, por: "Ana", mudou: ["x"], motivo: "Segredo do motivo", trat: [{ nome: "Capim", a: "1 feixe", b: "2 feixes" }] }] },
  b: { nome: "Bicho B", especie: "Outro (Alterus fictus)", recintos: [{ r: "R 2", n: 3, z: "R 2" }, { r: "R 9", n: 1 }], ficha: ficha({ nome: "Bicho B", animais: 4, recintos: [{ r: "R 2", n: 3, z: "R 2", kg: 7.7 }, { r: "R 9", n: 1, setor: "Sul" }], refeicoes: [ref("1ª refeição", [item("Ração exemplo", { a: 10, s: 1 })])] }) },
  c: { nome: "Sem ficha", especie: "Bicho (Exemplum fictum)", recinto: "R 1" }
};
async function comeca(t) {
  const s = await monta(); t.after(async () => { await s.fim(); assert.deepEqual(s.erros, []); }); s.poe("UP", { name: "Nutri", folder: {} });
  Object.entries(D).forEach(([id, d]) => s.poe("X" + id, { name: `${d.nome} [${id}].json`, file: {}, pai: "DI", c: JSON.stringify({ versao: 1, id, itens: [], refeicoes: [], data: "2027-01-01T10:00:00Z", ...d }) }));
  s.poe("PL", { name: "Plantel.json", file: {}, pai: "ROOT", c: JSON.stringify({ versao: 1, em: HOJE, arq: "2027-01-01", data: HOJE, animais: [{ g: "G1", e: "Exemplum fictum", z: "R 01 (LAGO)", kg: 4.8 }, { g: "G2", e: "Alterus fictus", z: "R 2" }] }) });
  const arq = () => { const p = s.acha("UP", "Trocas"), q = p && s.acha(p.id, "Dietas"); return q && s.acha(q.id, "Resumo.json"); }, envios = () => s.pedidos.filter(x => /^PUT.*:\/Resumo\.json:/.test(x)).length;
  const banco = a => a.p.evaluate(() => prepara({ al: { cols: ["Alimento", "Grupo alimentar", "MS (%)"], linhas: [["Ração exemplo", "Ração", 90]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } }));
  const a = await s.aparelho(); assert.equal(arq(), undefined); await banco(a); return { s, a, arq, envios, banco }; // sem o Banco, nada é mandado
}

test("vai só a dieta liberada, por recinto, sem peso nem motivo", async t => {
  const { a, arq } = await comeca(t); await a.sincroniza(); const c = arq().c, x = JSON.parse(c);
  assert.deepEqual(x.dietas.map(d => d.nome), ["Bicho A", "Bicho B"]); assert.doesNotMatch(c, /Segredo|7\.7|4\.8|Ana|"kg"/);
  const [A, B] = x.dietas; assert.deepEqual(A.recintos, [{ z: ["R 01 (LAGO)"], r: "R-01", n: 2, ponto: "Norte", refeicoes: [{ nome: "1ª refeição", hora: "09:30", vasilhas: 2, itens: [{ item: "Frutas variadas", quantidade: "120", unidade: "g", forma: "Cru" }, { item: "Ovo", quantidade: "2", unidade: "unidades", nota: "unidade de 50 g", forma: "Cozido", dias: [0, 3] }] }] }]);
  assert.deepEqual(A.obs, ["Cortar fino", "Frutas variadas: banana e mamão"]); assert.deepEqual(A.ordem, ["Frutas variadas", "Ovo"]); assert.deepEqual(A.mudou, [{ em: HOJE, item: "Capim", antes: "1 feixe", agora: "2 feixes" }]); assert.equal(A.liberada, "2027-01-01T10:00:00Z");
  assert.deepEqual(B.recintos.map(r => [r.z, r.r, r.n, r.ponto, r.refeicoes[0].itens[0].quantidade]), [[["R 2"], "R 2", 3, "Norte", "30"], [[], "R 9", 1, "Sul", "10"]]);
});

test("só manda quando muda, volta se alguém apagar, e só a conta do dono manda", async t => {
  const { s, a, arq, envios, banco } = await comeca(t); await a.sincroniza(); assert.equal(envios(), 1); await a.sincroniza(); assert.equal(envios(), 1);
  const b = await s.aparelho(); await b.p.evaluate(() => { Acesso.dono = () => false; }); await banco(b); await b.sincroniza(); assert.equal(envios(), 1);
  await a.salva("b", { fora: true }); await a.sincroniza(); await a.sincroniza(); assert.equal(envios(), 2); assert.equal(JSON.parse(arq().c).dietas.length, 1);
  delete s.itens[arq().id]; await a.p.reload(); await a.quieto(); await banco(a); await a.sincroniza(); assert.ok(arq()); assert.equal(envios(), 3);
});

test("a tela mostra o que vai, avisa o recinto que não está no plantel e procura", async t => {
  const { a } = await comeca(t); await a.sincroniza(); await a.p.evaluate(() => Painel.abre("modulos")); await a.quieto(); const ve = s => a.p.locator(s).innerText();
  assert.match(await ve("[data-f=mEnvio]"), /^2 dietas\. Enviado em .* e em dia\.$/); assert.match(await ve("[data-f=mFalta]"), /1 dieta tem recinto/);
assert.equal(await a.p.locator(".mFic").count(), 3); await a.p.fill("[data-f=mBusca]", "fictum"); assert.equal(await a.p.locator(".mFic").count(), 1); if (process.env.FOTO) { await a.p.setViewportSize({ width: 1100, height: 800 }); await a.p.fill("[data-f=mBusca]", ""); await a.p.screenshot({ path: process.env.FOTO + "-lista.png" }); await a.p.fill("[data-f=mBusca]", "fictum"); }
  await a.p.click(".mFic"); const seg = a.p.locator(".pSel button"); await seg.nth(0).click(); let x = await ve(".ft");
  assert.match(x, /Bicho A[\s\S]*Recinto R 01 \(LAGO\)[\s\S]*Mudou em [\s\S]*Capim, de 1 feixe para 2 feixes[\s\S]*09:30[\s\S]*Vasilhas\s+2[\s\S]*Ovo[\s\S]*unidade de 50 g[\s\S]*2 × 2 unidades[\s\S]*Cortar fino[\s\S]*banana e mamão/);
  await seg.nth(1).click(); x = await ve(".ft"); assert.doesNotMatch(x, /Ovo/); assert.match(x, /Frutas variadas/); await a.p.click("[data-f=mLista]"); assert.equal(await a.p.inputValue("[data-f=mBusca]"), "fictum");
});

test("o que o tratador oferece vai separado do que chega da cozinha", async t => {
  const { a } = await comeca(t), x = await a.p.evaluate(() => {
    prepara({ al: { cols: ["Alimento", "Grupo alimentar", "MS (%)", Motor.COLUNA_EM["EM Carnívoro"]], linhas: [["Ração exemplo", "Ração", 90, 300], ["Capim exemplo", "Volumosos", 90, 300]] }, tm: { cols: ["Grupo"], linhas: [] }, req: { cols: ["Grupo"], linhas: [] } });
    const um = { v: 1, nome: "Bicho T", comum: "", setor: "Norte", recinto: "R 2", bancada: "Aves", animais: 2, obs: "", liberada: "2027-01-01T10:00:00Z", refeicoes: [{ nome: "1ª refeição", tipo: "", prep: "08:00", oferta: "09:00", vasilhas: 1, itens: [{ nome: "Ração exemplo", g: 100, un: 0, forma: "", dias: [0, 1, 2, 3, 4, 5, 6] }] }] };
    guarda.por("lista", [{ ...nova(), id: "t1", nome: "Bicho T", data: um.liberada, especie: "Outro (Alterus fictus)", setor: "Norte", recinto: "R 2", animais: 2, peso: 10, kcalFixa: 600, modelo: "EM Carnívoro", precisao: 1, refeicoes: [{ prep: "08:00", oferta: "09:00", vasilhas: 1 }, { prep: "", oferta: "16:00", vasilhas: 1 }], itens: [{ alimento: "Ração exemplo", inc: 50, come: 100 }, { alimento: "Capim exemplo", inc: 50, come: 100, tratador: true, grade: [[0, 1, 2, 3, 4, 5, 6], [0, 1]], parte: [.75, .25] }], ficha: um }]);
    return Modulos.dietas()[0].recintos[0];
  });
  assert.deepEqual(x.refeicoes[0].itens.map(i => i.item), ["Ração exemplo"]); assert.deepEqual(x.tratador, [{ item: "Capim exemplo", refeicao: "1ª refeição", hora: "09:00", quantidade: "150 g" }, { item: "Capim exemplo", refeicao: "2ª refeição", hora: "16:00", quantidade: "175 g", dias: [0, 1] }]); // na semana, 7 × 150 + 2 × 175 = 7 × 200 g: 75% e 25%
});

test("a ficha só precisa dos dois arquivos dela: outro módulo desenha com o Resumo.json", async t => {
  const { chromium } = require("playwright"), path = require("path"), nav = await chromium.launch(); t.after(() => nav.close()); const p = await nav.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width"><body style="font-family:system-ui,sans-serif;margin:16px">'); for (const f of ["ficha-tratador.css"]) await p.addStyleTag({ path: path.join(__dirname, "..", f) }); await p.addScriptTag({ path: path.join(__dirname, "..", "ficha-tratador.js") });
  const q = (item, quantidade, unidade, x) => ({ item, quantidade, unidade, forma: "Cubos médios", ...x }), R = { dietas: [{ id: "x", nome: "Anta - Exemplo", especie: "Anta (Exemplum fictum)", liberada: "2026-12-30T10:00:00Z", ordem: ["Ração exemplo", "Frutas variadas", "Cenoura", "Ovo"], obs: ["Espalhar em dois pontos do recinto", "Frutas variadas: banana, mamão e maçã, em partes iguais"], mudou: [{ em: "2026-12-30T10:00:00Z", item: "Capim exemplo", antes: "3 feixes (24 kg) por dia", agora: "4 feixes (32 kg) por dia" }],
    recintos: [{ z: ["R 01 (LAGO)"], r: "R-01", n: 2, ponto: "Ponto Norte", refeicoes: [{ nome: "1ª refeição", hora: "09:30", vasilhas: 2, itens: [q("Frutas variadas", "750", "g"), q("Ração exemplo", "1,20", "kg", { forma: "Peletizada" }), q("Ovo", "2", "unidades", { forma: "Cozido", nota: "unidade de 50 g", dias: [0, 3] })] }, { nome: "2ª refeição", hora: "15:00", vasilhas: 2, itens: [q("Cenoura", "400", "g"), q("Ração exemplo", "1,20", "kg", { forma: "Peletizada" })] }, { nome: "Enriquecimento", tipo: "enriquecimento", hora: "11:00", vasilhas: 1, itens: [q("Frutas variadas", "300", "g")] }],
      tratador: [{ item: "Capim exemplo", refeicao: "1ª refeição", hora: "09:30", quantidade: "1,5 feixe (12 kg)" }, { item: "Feno exemplo", refeicao: "1ª refeição", hora: "09:30", quantidade: "½ fardo (6 kg)", dias: [0, 2] }, { item: "Capim exemplo", refeicao: "2ª refeição", hora: "15:00", quantidade: "1,5 feixe (12 kg)" }, { item: "Capim exemplo", refeicao: "3ª refeição", hora: "17:00", quantidade: "1 feixe (8 kg)" }] }] }] };
  const ver = d => p.evaluate(([R, d]) => { document.body.replaceChildren(FichaTratador.desenha(FichaTratador.doRecinto(R, "R 01 (LAGO)")[0], d)); return document.body.innerText; }, [R, d]);
  const x = await ver(0); assert.match(x, /09:30[\s\S]*11:00[\s\S]*15:00[\s\S]*17:00[\s\S]*Direto pelo tratador[\s\S]*1,5 feixe[\s\S]*1,5 feixe[\s\S]*1 feixe[\s\S]*Feno exemplo[\s\S]*Da cozinha[\s\S]*Vasilhas[\s\S]*Ração exemplo[\s\S]*Ovo/); assert.doesNotMatch(await ver(1), /Ovo|Feno/); await ver(0);
  const cabe = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert.ok(await cabe()); if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + "-tablet.png" });
  await p.setViewportSize({ width: 390, height: 820 }); assert.ok(await cabe()); assert.equal(await p.locator(".ft-tab:visible").count(), 2); assert.match(await p.locator(".ft-estreito").innerText(), /09:30[\s\S]*Capim exemplo[\s\S]*15:00[\s\S]*Capim exemplo/); if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + "-celular.png", fullPage: true });
});
