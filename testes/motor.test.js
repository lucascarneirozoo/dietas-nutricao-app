"use strict";
// O cálculo das dietas (motor.js). Alimentos inventados, com números redondos: cada resultado esperado foi feito à mão e está explicado ao lado.
const { test } = require("node:test"), assert = require("node:assert/strict"), M = require("../motor.js");
const perto = (a, b, casas = 9) => assert.ok(Math.abs(a - b) < 10 ** -casas, `${a} devia ser ${b}`);
const EM = "EM Carnívoro", COL = M.COLUNA_EM[EM];
const al = (em, ms, x = {}) => ({ [COL]: em, "MS (%)": ms, ...x });
const BANCO = {
  "Ração exemplo": al(300, 90, { "PB (%MN)": 27, "Ca (%MN)": 0.9, "P (%MN)": 0.6 }), // 3 kcal/g
  "Fruta exemplo": al(50, 20, { "PB (%MN)": 1, "Ca (%MN)": 0.02, "P (%MN)": 0.04 }), // 0,5 kcal/g
  "Feixe exemplo": al(100, 25, { "PB (%MN)": 5 }),
  "Sem dados": {}
};
const base = x => ({ pesoKg: 10, animais: 1, kcal: 350, modeloEM: EM, precisao: 1, ...x });

test("energia necessária: peso em kg e em g, kJ e kcal, ajuste só na TMB", () => {
  const t = x => ({ "Unidade de Peso": "kg", Unidade: "kcal", Constante: 70, Expoente: 0.75, "Tipo de Taxa metabólica": "TMB", ...x });
  perto(M.requerimento(t(), 16, 2), 1120); // 16^0,75 = 8; 70 × 8 × 2
  perto(M.requerimento(t({ "Unidade de Peso": "g", Constante: 2, Expoente: 0.5 }), 0.4, 1), 40); // 400 g; raiz de 400 = 20
  perto(M.requerimento(t({ Unidade: "kJ" }), 16, 1), 560 * 0.239);
  perto(M.requerimento(t({ "Tipo de Taxa metabólica": "TMC" }), 16, 2), 560); // a taxa de campo já inclui a atividade
  assert.equal(M.requerimento(t(), 0, 2), 0); assert.equal(M.requerimento(t({ Constante: null }), 16, 2), 0); assert.equal(M.requerimento(t(), 16, undefined), 0);
});

test("arredonda sempre para cima, sem erro de ponto flutuante", () => {
  assert.equal(M.arredondaCima(101, 5), 105); assert.equal(M.arredondaCima(100, 5), 100); assert.equal(M.arredondaCima(0.1 + 0.2, 0.1), 0.3);
  assert.equal(M.arredondaCima(7.3, 0), 7.3); assert.equal(M.pesavel(0.01, 5), 5); assert.equal(M.pesavel(0, 5), 0); assert.equal(M.pesavel(-3, 5), 0);
});

test("feixe: pode ficar até 10% abaixo, nunca mais que isso, e nunca zero", () => {
  assert.equal(M.arredonda(1080, 1000, 0.1), 1000); // 7,4% abaixo
  assert.equal(M.arredonda(1200, 1000, 0.1), 2000); // 16,7% abaixo: vai o de cima
  assert.equal(M.arredonda(1080, 1000), 2000); // sem folga
  assert.equal(M.arredonda(1960, 1000, 0.1), 2000); assert.equal(M.arredonda(50, 1000, 0.1), 1000);
  assert.equal(M.arredonda(1000 / 0.9, 1000, 0.1), 1000); // exatamente no limite
});

test("porções: refeições, dias, vasilhas e partes diferentes", () => {
  assert.deepEqual(M.porcoes(100, [7], [1], 1), { porcoes: [100], media: 100 });
  assert.deepEqual(M.porcoes(100, [7, 7], [2, 1], 1), { porcoes: [25, 50], media: 100 }); // 50 g em cada refeição; a primeira em duas vasilhas
  assert.deepEqual(M.porcoes(60, [3], [1], 1), { porcoes: [140], media: 60 }); // 420 g na semana, em 3 dias
  assert.deepEqual(M.porcoes(90, [7, 7], [1, 1], 1, [1 / 3, 2 / 3]), { porcoes: [30, 60], media: 90 });
  assert.deepEqual(M.porcoes(100, [7, 0], [1, 1], 1), { porcoes: [100, 0], media: 100 });
  const r = M.porcoes(101, [7, 7], [1, 1], 5); assert.deepEqual(r, { porcoes: [55, 55], media: 110 }); // 50,5 vira 55 em cada uma
});

test("formular: gramas de cada alimento pela energia, com a proporção em qualquer escala", () => {
  // metade de cada: (3 + 0,5) / 2 = 1,75 kcal/g; 350 kcal = 200 g, 100 de cada
  for (const k of [0.5, 50, 3]) {
    const r = M.formular(base({ itens: [{ alimento: "Ração exemplo", inclusao: k }, { alimento: "Fruta exemplo", inclusao: k }] }), BANCO);
    r.itens.forEach(i => { perto(i.idealG, 100, 6); assert.equal(i.pesadoG, 100); }); perto(r.kcal, 350, 6); perto(r.ms, 110); perto(r.msPV, 0.011);
  }
});

test("formular: o grupo, a sobra (ingestão) e o que o animal come de fato", () => {
  // 1 kcal/g, 100 kcal por animal, 3 animais, come metade do que é oferecido: 600 g
  const r = M.formular(base({ kcal: 100, animais: 3, itens: [{ alimento: "Feixe exemplo", inclusao: 1, ingestao: 0.5 }] }), BANCO);
  perto(r.itens[0].idealG, 600); perto(r.itens[0].comidoG, 100); perto(r.kcal, 100);
});

test("formular: o arredondamento de cada item nunca entrega menos do que o ideal", () => {
  for (const passo of [1, 5, 10, 25]) for (const animais of [1, 2, 7]) {
    const r = M.formular(base({ kcal: 137, animais, precisao: passo, itens: [{ alimento: "Ração exemplo", inclusao: 13, vezes: [7, 3], vasilhas: [2, 1] }, { alimento: "Fruta exemplo", inclusao: 87, vezes: [5], vasilhas: [3] }] }), BANCO);
    r.itens.forEach(i => { assert.ok(i.pesadoG >= i.idealG - 1e-6); i.porcoes.forEach(p => perto(p % passo, 0)); }); assert.ok(r.kcal >= 137 - 1e-6);
  }
});

test("itens de quantidade fixa: somam na energia e nos nutrientes, sem mudar os outros", () => {
  const d = base({ kcal: 300, animais: 2, itens: [{ alimento: "Ração exemplo", inclusao: 1 }] }), sem = M.formular(d, BANCO), com = M.formular({ ...d, fixos: [{ alimento: "Fruta exemplo", g: 40, porcoes: [40] }] }, BANCO);
  assert.equal(com.itens[0].pesadoG, sem.itens[0].pesadoG); perto(com.kcal, 310); perto(com.ms, 94); // 20 g para cada um: 10 kcal e 4 g de MS
  perto(com.nutriente("PB (%MN)"), (27 + 0.2) / 94 * 100);
});

test("nutrientes na matéria seca, relação Ca/P e EM/PB", () => {
  const r = M.formular(base({ itens: [{ alimento: "Ração exemplo", inclusao: 1 }, { alimento: "Fruta exemplo", inclusao: 1 }] }), BANCO); // 100 g de cada; 110 g de MS
  perto(r.nutriente("PB (%MN)"), 28 / 110 * 100); perto(r.nutriente("Relação Ca/P"), 0.92 / 0.64); perto(r.nutriente("EM/PB"), 350 / 28);
  const s = M.formular(base({ itens: [{ alimento: "Feixe exemplo", inclusao: 1 }] }), BANCO); assert.equal(s.nutriente("Relação Ca/P"), 0); // sem fósforo no Banco
});

test("valores vazios ou zero: não calcula, em vez de dar um número errado", () => {
  const it = [{ alimento: "Ração exemplo", inclusao: 1 }], nada = x => assert.equal(M.formular(base({ itens: it, ...x }), BANCO), null);
  nada({ itens: [] }); nada({ itens: [{ alimento: "Ração exemplo", inclusao: 0 }] }); nada({ kcal: 0 }); nada({ kcal: undefined }); nada({ pesoKg: 0 }); nada({ pesoKg: null }); nada({ itens: [{ alimento: "Sem dados", inclusao: 1 }] });
  assert.throws(() => M.formular(base({ itens: [{ alimento: "Não existe", inclusao: 1 }] }), BANCO), /fora do banco/);
  nada({ itens: [...it, { alimento: "Fruta exemplo", inclusao: undefined }] }); // proporção ainda não preenchida
});
