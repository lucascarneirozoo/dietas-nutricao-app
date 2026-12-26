"use strict";
// Planejado e real, para comparar com o recomendado no Resultado. Não muda a dieta nem a ficha.
// Planejado: a dieta com as gramas exatas da formulação, antes de qualquer arredondamento. As quantidades fixas entram como foram digitadas.
// Real: o que sai pesado, depois do passo da balança, das unidades (feixe, fardo, medida, presa) e da divisão por grupo e por vasilha.
//   Dieta de um recinto só: é o resultado de calcula(), mais o que os medidores de ração dão a mais. Em vários recintos, calcula() dá os valores de 1 animal sem arredondar; aqui, cada recinto é arredondado como na ficha,
//   e o real é a média de todos os animais. casos: um para cada número de animais ou, na dieta individual, para cada animal, com quanto da energia dele é atendida.
// As duas contas têm os mesmos campos do resultado que a tela usa: todos, kcal, nutriente, parte e porAnimal (g por dia de 1 animal), e energia (o atendimento, em que 1 é 100%).
const Real = (() => {
  // g(x): gramas oferecidas por dia a 1 animal.
  function conta(l, g, pede) {
    const todos = l.map(x => { const o = g(x), c = o * (x.item.direto ? 1 : (x.item.come || 100) / 100); return { ...x, ofertaG: o, comidoG: c, msG: c * x.ms }; });
    const soma = f => todos.reduce((s, x) => s + f(x), 0), ms = soma(x => x.msG), kcal = soma(x => x.comidoG * x.em);
    const parte = (x, col) => ms ? x.comidoG * (+x.a[col] || 0) / ms : 0;
    const nutriente = col => {
      if (col === "Relação Ca/P") { const p = nutriente("P (%MN)"); return p ? nutriente("Ca (%MN)") / p : 0; }
      if (col === "EM/PB") { const pb = nutriente("PB (%MN)"); return pb ? kcal / (ms * pb / 100) : 0; }
      return soma(x => parte(x, col));
    };
    return { todos, ms, kcal, porAnimal: soma(x => x.ofertaG), energia: pede > 0 ? kcal / pede : 0, parte, nutriente };
  }
  // As gramas que uma vasilha recebe: na ração servida com medidores (medidores.js, quando existe), o que os medidores escolhidos dão, que nunca é menos do que a ficha pede.
  const serve = (i, g) => typeof Medidores !== "undefined" ? Medidores.real(i, g) : g;
  // O que cada grupo de recintos recebe, com as porções da ficha: por animal, em média na semana.
  function dosRecintos(r) {
    const rs = Recintos.daFicha(D.recintos, D.setor, D.individual); if (!rs.length) return null;
    const ops = D.refeicoes.map(o => ({ vasilhas: +o.vasilhas || 1, porAnimal: o.porAnimal })), base = energia(), vz = new Map(r.todos.map(x => [x, Manejo.vezes(x.item)]));
    const casos = Ficha.grupos({ recintos: rs, refeicoes: ops, ...(D.individual && { individual: Ficha.pesoBase() }) }, ops).map(g => {
      const n = g.n || 1, f = g.p || 1, um = new Map(r.todos.map(x => [x, ops.reduce((s, o, k) => s + (vz.get(x)[k] && x.porcoes[k] > 0 ? serve(x.item, Ficha.porcao(Ficha.porAnimal(x, k), o, g)) * (o.porAnimal ? n : o.vasilhas) * vz.get(x)[k] : 0), 0) / 7 / n]));
      return { t: g.t || (g.n ? `recinto com ${Ficha.rotGrupo(g)}` : "cada animal"), n: g.recs.reduce((s, x) => s + x.n, 0), f, um, pede: base * f, energia: conta(r.todos, x => um.get(x), base * f).energia };
    });
    const n = casos.reduce((s, c) => s + c.n, 0), media = f => casos.reduce((s, c) => s + f(c) * c.n, 0) / n;
    const pede = media(c => c.pede), f = media(c => c.f); // na dieta individual, o planejado também acompanha o peso de cada animal
    return { plano: conta(r.todos, x => x.idealG * (x.item.direto ? 1 : f), pede), real: { ...conta(r.todos, x => media(c => c.um.get(x)), pede), casos } };
  }
  function deUm(r) {
    const an = +D.animais || 1, pede = energia(), v = Manejo.vasilhas(), extra = x => Manejo.vezes(x.item).reduce((s, n, k) => s + (n && x.porcoes[k] > 0 ? (serve(x.item, x.porcoes[k]) - x.porcoes[k]) * n * v[k] : 0), 0) / 7;
    return { plano: conta(r.todos, x => x.idealG / an, pede), real: conta(r.todos, x => (x.pesadoG + extra(x)) / an, pede) };
  }
  const feitas = new WeakMap(); // a conta é pedida várias vezes por desenho, sempre para o mesmo resultado
  // r: o resultado de calcula() da dieta aberta (D). Devolve { plano, real }.
  function de(r) {
    let c = feitas.get(r); if (!c) feitas.set(r, c = D.recintos && dosRecintos(r) || deUm(r));
    return c;
  }
  // Os itens em que o real se afasta do planejado: [{ x, de, para, p }], g por dia de 1 animal e a diferença (0,1 é 10% a mais).
  // Primeiro o que mais muda a dieta, em matéria seca: 1 g de pimenta que vira 3 g não passa na frente do capim.
  const desvios = ({ plano, real }, min) => plano.todos.map((x, k) => ({ x, de: x.ofertaG, para: real.todos[k].ofertaG })).filter(o => o.de > 0).map(o => ({ ...o, p: o.para / o.de - 1 })).filter(o => Math.abs(o.p) >= min).sort((a, b) => Math.abs(b.para - b.de) * b.x.ms - Math.abs(a.para - a.de) * a.x.ms);
  return { de, desvios };
})();
