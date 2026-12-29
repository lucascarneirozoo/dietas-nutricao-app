"use strict";
// Um animal da dieta do grupo passa a ter a dieta só dele, já preenchida e com o histórico dele até ali.
// Na dieta nova: saiuDe { d: id da dieta do grupo, nome, i: número do animal, a: nome, em: quando foi liberada }.
// Até a dieta nova ser liberada, nada muda no grupo, e o animal continua comendo por ele. Na liberação, no mesmo salvamento, ele sai da lista e da ficha do grupo.
// Os outros animais ficam como estão: a ficha do grupo só perde a linha dele, não é calculada de novo nem recebe o que ainda espera liberação.
const Propria = (() => {
  const ch = Plantel.chave, mesmo = (p, q) => p.i && q.i ? p.i === q.i : !!p.a && ch(p.a) === ch(q.a || "");
  // Os nomes escritos em uma bandeja: "Fulano e Beltrano" são dois animais.
  const partes = t => t ? [...new Set([t, ...t.split(/, | e /)])] : [], junta = l => l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l.at(-1) : l[0] || "";
  // Os animais com nome de uma linha da lista: [{ i, a, kg }].
  function bichos(x) {
    if (!x.nome) return []; if (x.n > 1) return (x.an || []).filter(y => y.a);
    const y = x.an?.[0] || {}, a = x.a || y.a, kg = x.kg || y.kg; return a ? [{ ...(y.i && { i: y.i }), a, ...(kg && { kg }) }] : [];
  }
  // As dietas próprias em uso que saíram deste grupo. Com em, já liberadas.
  const filhas = id => salvas().filter(d => d.saiuDe?.d === id && !d.fora);
  const acha = (id, b, liberada) => filhas(id).find(d => !d.saiuDe.em === !liberada && mesmo(d.saiuDe, b));

  /* ---------- a linha do animal ---------- */
  // Serve para a linha da dieta e para a da ficha, em que r já é o que sai na bandeja. Primeiro pelo número, depois pelo nome e, se na bandeja sai o recinto, por ele.
  const ids = x => [x.i, ...(x.an || []).map(y => y.i)].filter(Boolean), rotulo = x => x.onde != null ? x.r : x.nome ? x.a : "";
  function qual(l, b, onde) {
    const nomes = x => [...partes(rotulo(x)), ...(x.an || []).map(y => y.a)].filter(Boolean).map(ch), testes = [x => b.i && ids(x).includes(b.i), x => !(b.i && ids(x).length) && nomes(x).includes(ch(b.a)), x => !rotulo(x) && !ids(x).length && onde && (x.z ? x.z === onde.z : ch(x.r) === ch(onde.r || ""))];
    for (const t of testes) { const k = l.findIndex(t); if (k >= 0) return k; } return -1;
  }
  // A lista sem ele. Quem divide o recinto com ele continua na linha.
  function tira(l, b, onde) {
    const k = qual(l, b, onde); if (k < 0) return l; const x = l[k]; if (x.n < 2) return l.filter((_, j) => j !== k);
    const an = (x.an || []).filter(y => !mesmo(y, b)), t = rotulo(x), sem = partes(t).slice(1).filter(p => ch(p) !== ch(b.a)), nome = t && (sem.length && sem.length < partes(t).length - 1 ? junta(sem) : junta(an.map(y => y.a).filter(Boolean)) || t), y = { ...x, n: x.n - 1 };
    if (x.an) y.an = an; if (x.onde != null) y.r = nome; else if (x.nome && x.a) y.a = nome;
    return l.map((z, j) => j === k ? y : z);
  }

  /* ---------- a dieta nova ---------- */
  // A dieta g para um animal só. x: a linha dele; b: o animal.
  function monta(g, x, b, kg) {
    const { recintos, individual, plantel, ficha, elaborada, saiuDe, ...d } = semGuardados(arruma(g)), n = +d.animais || 1;
    d.refeicoes.forEach(o => { if (o.porAnimal || n > 1 && +o.vasilhas === n) o.vasilhas = 1; delete o.porAnimal; });
    if (kg && kg !== +g.peso) d.itens.forEach(i => delete i.revisto); // o peso muda, e o arredondamento precisa ser visto de novo
    return Nomes.acerta(Object.assign(d, { id: Date.now().toString(36), nome: "", animal: b.a, fora: false, animais: 1, peso: kg || g.peso, recinto: x.onde ?? x.r ?? "", setor: x.setor || g.setor || "", obs: [g.obs, x.obs].filter(Boolean).join("\n") }));
  }
  function abreGrupo(id) { const g = salvas().find(x => x.id === id); if (!g) return; abre(g); animalAberto = true; desenha(); }
  function cria(x, b) {
    const g = salvas().find(y => y.id === D.id); if (sujo || !g) return toast("Salve esta dieta antes de separar um animal.");
    const ja = acha(D.id, b); if (ja) return abre(ja);
    const n = monta(D, x, b, b.kg); n.saiuDe = { d: g.id, nome: g.nome, ...(b.i && { i: b.i }), a: b.a };
    abre(n); animalAberto = true; mudou(); scrollTo(0, 0); toast(`Dieta de ${b.a} preenchida, com o histórico até aqui.`);
  }
  // O histórico dele no grupo até agora, e a dieta como ele a recebia, para a primeira liberação dizer o que mudou.
  function herda(d) {
    const s = d.saiuDe, g = salvas().find(x => x.id === s.d); if (!g) return {};
    const era = g.ref && { ...g, ...structuredClone(g.ref) }, l = era ? era.recintos || [] : [], x = l[qual(l, s, g.recintos?.[qual(g.recintos || [], s)])];
    return { herdado: { nome: g.nome, l: Historico.doAnimal(g, s) }, ...(x && { ref: Historico.resume(monta(era, x, s, era.individual && x.kg)) }) };
  }

  /* ---------- a saída do grupo, ao liberar ---------- */
  // l: as dietas guardadas. Devolve a lista com o grupo já sem ele e o que dizer, ou nada se o grupo não o tem mais.
  function sai(l, em) {
    const b = D.saiuDe, g = l.find(x => x.id === b.d), k = g?.recintos ? qual(g.recintos, b) : -1; if (k < 0) return null;
    const onde = g.recintos[k], recintos = tira(g.recintos, b, onde), f = g.ficha, h = Historico.leva(g), n = { ...g, ...h, recintos, data: em, pend: true };
    if (h.ref?.recintos) n.ref = { ...h.ref, recintos: tira(h.ref.recintos, b, onde) };
    if (h.historico?.length) n.historico = [...h.historico, { id: Date.now().toString(36) + "s", em, por: Nuvem.quem(), mudou: [`${b.a}: saiu e agora tem a dieta própria, ${D.nome}`], direto: "saiu" }];
    let velha, nova;
    if (f?.recintos) {
      const j = qual(f.recintos, b, onde); velha = f.recintos[j];
      if (j >= 0) {
        let fr = tira(f.recintos, b, onde); if (velha.n > 1) { nova = fr[j]; if (nova.n === 1 && nova.onde != null) { const y = recintos.find(y => y.n === 1 && y.an?.length === 1 && ch(y.a || "") === ch(nova.r)); nova = Recintos.naFicha({ ...nova, i: y?.an[0].i }); } fr = fr.map((x, q) => q === j ? nova : x); }
        n.ficha = { ...f, recintos: fr, animais: Recintos.total(fr), rec: Recintos.registro(f, fr, em) };
      }
    }
    // Era o último: a dieta do grupo não tem mais para quem ir.
    const vazio = !recintos.length || !!n.ficha?.recintos && !n.ficha.recintos.length; if (vazio) { delete n.ficha; if (!recintos.length) n.fora = true; }
    return { l: l.map(x => x.id === g.id ? n : x), msg: !recintos.length ? `Era o último da dieta ${g.nome}, que foi para Fora de uso.` : `${b.a} saiu da dieta ${g.nome}.`,
      internados: () => velha && Internados.saiu(b, { d: g.id, r: Recintos.deOnde(f, velha) }, D.id, nova && Recintos.deOnde(n.ficha, nova)) };
  }

  /* ---------- telas ---------- */
  // Ao lado do animal, na lista do grupo.
  function botao(x, k) {
    const l = bichos(x); if (!l.length || D.recintos.length < 2 && x.n < 2) return null;
    const prep = l.map(b => acha(D.id, b)).filter(Boolean), um = l.length === 1 && x.n === 1, a = junta(l.map(b => b.a));
    const vai = () => um ? cria(x, l[0]) : escolher("Qual animal vai ter a dieta própria?", l.map(b => ({ v: b, t: b.a, s: acha(D.id, b) ? "Já em preparo: abrir" : "" })), b => cria(x, b), true);
    return el("button", { cls: "lnk sep" + (prep.length ? " tem" : ""), "data-f": "recsep" + k, title: prep.length ? `Abrir a dieta própria de ${junta(prep.map(d => d.saiuDe.a))}, ainda não liberada` : `Criar uma dieta só para ${um ? a : "um destes animais"}`, "aria-label": prep.length ? `Abrir a dieta própria de ${a}` : `Criar uma dieta só para ${um ? a : "um animal de " + a}`, onclick: vai }, prep.length ? "Em preparo" : "Separar");
  }
  // Quem já tem a dieta própria e voltou para a lista comeria duas vezes.
  const emDobro = () => { const l = filhas(D.id).filter(d => d.saiuDe.em && qual(D.recintos.filter(x => x.nome), d.saiuDe) >= 0); return l.length ? el("div", { cls: "selo" }, `Em dobro: ${junta(l.map(d => d.saiuDe.a))} já tem a dieta própria (${junta(l.map(d => d.nome))}).`) : null; };
  // No alto da etapa 1 da dieta nova, até ela ser liberada.
  function faixa() {
    const s = D.saiuDe; if (!s || s.em) return null; const g = salvas().find(x => x.id === s.d), esta = g?.recintos && qual(g.recintos, s) >= 0;
    const desiste = () => { const x = salvas().find(y => y.id === D.id); if (x) apagaDieta(x); sujo = false; g ? abreGrupo(g.id) : abre(nova()); toast(`${s.a} continua na dieta do grupo. Nada mudou.`); Nuvem.sincronizar(); };
    return el("div", { cls: "modelo" }, el("div", {}, el("b", {}, `Dieta só de ${s.a}. `), esta ? `Enquanto esta não for liberada, ${s.a} continua na dieta ${g.nome}.` : `${s.a} não está mais na dieta ${s.nome}.`), el("button", { cls: "btn", "data-f": "desiste", onclick: desiste }, "Desistir"));
  }
  return { ch, partes, junta, bichos, mesmo, filhas, acha, herda, sai, botao, emDobro, faixa };
})();
