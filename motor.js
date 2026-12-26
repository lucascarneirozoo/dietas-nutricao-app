// Motor de cálculo da formulação de dietas, igual às abas Dados individuais, Nutrientes e Energia da planilha.
(function (raiz) {
  "use strict";
  var COLUNA_EM = {
    "EM Ruminante": "EM Ruminante kcal/100gr MN",
    "EM Herb. Mono": "EM Herb. Monogástrico kcal/100gr MN",
    "EM Carnívoro": "EM Carnívoro kcal/100gr MN",
    "EM Primata c/ ferm.": "EM Primata C/ Ferm. kcal/100gr MN",
    "EM Primata": "EM Primata kcal/100gr MN",
    "Atwater": "Atwater"
  };
  function num(v) { return typeof v === "number" && isFinite(v) ? v : 0; }

  // Peso em kg. Retorna kcal/dia.
  function requerimento(taxa, pesoKg, ajusteTMB) {
    var g = String(taxa["Unidade de Peso"]).toLowerCase() === "g";
    var e = num(taxa["Constante"]) * Math.pow(g ? pesoKg * 1000 : pesoKg, num(taxa["Expoente"]));
    if (taxa["Tipo de Taxa metabólica"] === "TMB") e *= num(ajusteTMB);
    return String(taxa["Unidade"]).toLowerCase() === "kcal" ? e : e * 0.239;
  }

  // Arredonda para cima no múltiplo da precisão, sem erro de ponto flutuante.
  function arredondaCima(v, p) { return p > 0 ? +(Math.ceil(+(v / p).toFixed(9)) * p).toFixed(9) : v; }

  // Item contado em feixes, que variam de peso a cada entrega: vai o múltiplo mais perto, para cima ou para baixo, desde que não fique mais do que a folga abaixo do ideal (folga 0,1: até 10%). Se ficaria, vai o de cima.
  function arredonda(v, p, folga) {
    var c = arredondaCima(v, p), b = +(c - p).toFixed(9);
    return folga > 0 && p > 0 && b > 0 && v - b < c - v && b >= v * (1 - folga) - 1e-9 ? b : c;
  }

  // d: { itens:[{alimento, inclusao, ingestao, unidade, gPorUn, vezes, dias}], modeloEM, kcal, pesoKg, animais, vasilhas, precisao:{g,kg,Un} }
  function calcular(d, banco) {
    var itens = d.itens.map(function (i) {
      var a = banco[i.alimento];
      if (!a) throw new Error("Alimento fora do banco: " + i.alimento);
      return { ref: i, a: a, em: num(a[COLUNA_EM[d.modeloEM]]) / 100, ms: num(a["MS (%)"]) / 100 };
    });
    var emDieta = 0, msDieta = 0;
    itens.forEach(function (i) { emDieta += i.ref.inclusao * i.em; msDieta += i.ref.inclusao * i.ms; });
    var ingerido = d.kcal / emDieta, ofertado = 0;
    itens.forEach(function (i) {
      i.ingerido = ingerido * i.ref.inclusao;
      i.ofertado = i.ingerido / (i.ref.ingestao || 1);
      ofertado += i.ofertado;
      i.inclusaoMS = i.ref.inclusao * i.ms / msDieta;
      var div = i.ref.unidade === "kg" ? 1000 : i.ref.unidade === "Un" ? i.ref.gPorUn : 1;
      i.porVasilha = i.ref.vezes && i.ref.dias && div
        ? arredondaCima(i.ofertado * 7 / i.ref.dias * d.animais / i.ref.vezes / d.vasilhas / div, d.precisao[i.ref.unidade]) : null;
    });
    return {
      ingeridoMN: ingerido, ingeridoMS: ingerido * msDieta, ofertadoMN: ofertado,
      ingestaoMSpv: ingerido * msDieta / (d.pesoKg * 1000), msDieta: msDieta, emDieta: emDieta,
      itens: itens,
      // Teor do nutriente na matéria seca, na unidade do banco.
      nutriente: function (col) {
        return itens.reduce(function (s, i) { return s + i.ref.inclusao * num(i.a[col]); }, 0) / msDieta;
      }
    };
  }
  // O que será pesado: sempre para cima, igual à planilha. Em nutrição, o erro é para mais, nunca para menos. A exceção é o feixe, com a folga.
  function pesavel(v, p, folga) { return v > 0 ? arredonda(v, p, folga) : 0; }

  // g: média por dia para o grupo. Divide a semana igual entre as vezes em que o item é servido e arredonda a vasilha.
  // partes (opcional): quanto do total da semana vai em cada refeição, como [1/3, 2/3], no lugar da divisão igual.
  function porcoes(g, vezes, vasilhas, passo, partes, folga) {
    var n = vezes.reduce(function (s, v) { return s + v; }, 0);
    var l = vasilhas.map(function (v, k) { return vezes[k] ? pesavel(partes ? g * 7 * partes[k] / vezes[k] / v : g * 7 / n / v, passo, folga) : 0; });
    return { porcoes: l, media: l.reduce(function (s, p, k) { return s + p * vasilhas[k] * vezes[k]; }, 0) / 7 };
  }

  // Formulação: calcula o ideal, arredonda cada porção que sai da cozinha e recalcula a dieta com o que foi pesado.
  // d: { pesoKg, animais, kcal, modeloEM, precisao (g), itens:[{ alimento, inclusao, ingestao, precisao, vezes, vasilhas, partes, folga }] }
  // vezes: dias por semana em cada refeição, como [7, 3]. vasilhas: quantas em cada refeição, como [2, 1]. precisao do item: o passo dele, no lugar do geral.
  // fixos (opcional): [{ alimento, g (média por dia para o grupo), porcoes }], o que entra em quantidade digitada. Soma na energia e nos nutrientes, sem mudar os itens.
  // idealG e pesadoG são a média por dia para o grupo; porcoes é o que vai em cada vasilha, refeição por refeição.
  function formular(d, banco) {
    var soma = d.itens.reduce(function (s, i) { return s + num(i.inclusao); }, 0);
    if (!(soma > 0) || !(d.kcal > 0) || !(d.pesoKg > 0)) return null;
    var ideal = calcular({ itens: d.itens.map(function (i) { return { alimento: i.alimento, inclusao: i.inclusao / soma, ingestao: i.ingestao || 1 }; }),
      modeloEM: d.modeloEM, kcal: d.kcal, pesoKg: d.pesoKg, animais: 1, vasilhas: 1, precisao: {} }, banco);
    if (!(ideal.emDieta > 0)) return null;
    var animais = d.animais || 1, r = { ideal: ideal, soma: soma, pesado: 0, comido: 0, ms: 0, kcal: 0 };
    r.itens = ideal.itens.map(function (i, k) {
      var it = d.itens[k], g = i.ofertado * animais;
      var q = porcoes(g, it.vezes || [7], it.vasilhas || [1], it.precisao || d.precisao, it.partes, it.folga), p = q.media;
      var c = p / animais * (it.ingestao || 1);
      r.pesado += p; r.comido += c; r.ms += c * i.ms; r.kcal += c * i.em;
      return { a: i.a, em: i.em, ms: i.ms, idealG: g, pesadoG: p, porcoes: q.porcoes, comidoG: c, msG: c * i.ms };
    });
    r.fixos = (d.fixos || []).map(function (f) {
      var a = banco[f.alimento], em = num(a[COLUNA_EM[d.modeloEM]]) / 100, ms = num(a["MS (%)"]) / 100, c = f.g / animais;
      r.pesado += f.g; r.comido += c; r.ms += c * ms; r.kcal += c * em;
      return { a: a, em: em, ms: ms, idealG: f.g, pesadoG: f.g, porcoes: f.porcoes, comidoG: c, msG: c * ms };
    });
    r.todos = r.itens.concat(r.fixos);
    r.msPV = r.ms / (d.pesoKg * 1000);
    // Teor na matéria seca do que o animal come de fato, na unidade do Banco.
    r.parte = function (i, col) { return i.comidoG * num(i.a[col]) / r.ms; };
    r.nutriente = function (col) {
      if (col === "Relação Ca/P") { var p = r.nutriente("P (%MN)"); return p ? r.nutriente("Ca (%MN)") / p : 0; }
      if (col === "EM/PB") { var pb = r.nutriente("PB (%MN)"); return pb ? r.kcal / (r.ms * pb / 100) : 0; }
      return r.todos.reduce(function (s, i) { return s + r.parte(i, col); }, 0);
    };
    return r;
  }
  var api = { requerimento: requerimento, calcular: calcular, arredondaCima: arredondaCima, arredonda: arredonda, pesavel: pesavel, porcoes: porcoes, formular: formular, COLUNA_EM: COLUNA_EM };
  if (typeof module !== "undefined") module.exports = api; else raiz.Motor = api;
})(this);
