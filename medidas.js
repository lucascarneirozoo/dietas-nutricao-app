"use strict";
// Medidas do setor, em Configurações: a escala de tamanho das presas, o peso padrão do que é servido por unidade, as medidas de suplemento e os medidores de ração.
// Ficam em "Medidas.json", na pasta de dados, criado só na primeira mudança. Sem ele, vale PADRAO:
//   { versao: 1, presas: [{ t: "Rato", ate (só se o maior tamanho tem limite), meia: 1 (também vai meia presa: o coelho, segundo o Lucas), l: [{ c: "D4", de: 130, d: "adulto jovem" }] }], pesos: { alimento: g }, suplemento: [2, 0.5], nomes: { alimento: "feixe" }, medidas: { "2": "colher" }, outras: { alimento: { n: "placa", g: 1500 } }, racao: { alimento: { PP: 25, P: 95 } }, data }
// racao: quantos gramas de cada ração cabem em um medidor cheio, por tamanho. Só com os tamanhos já pesados, de 5 em 5 g (Lucas). O formulador escolhe na etapa 3 os que aparecem para o preparador (medidores.js).
// outras: a unidade menor de um alimento que tem duas. O feno vai em fardos (inteiro, ½ ou ¼) e em placas, com os pesos que o Lucas estimou em 25/12/2026.
// nomes e medidas (o nome de cada medida de suplemento, pelo peso) só têm o que é diferente do comum: ver "comum".
// As faixas não têm espaço entre elas (Lucas): cada tamanho vai do seu "de" até o começo do próximo. Sem "de", o tamanho está na lista, mas não é sugerido.
// No item da dieta ficam só presas (quantas em cada porção, com o tamanho achado pelo peso) ou gUn (o peso da unidade).
// Cada peso tem um lugar só (Lucas, 26/12/2026): o do feixe é o último registrado no Painel, em Volumosos, porque é o que chegou da fazenda; o dos outros, daqui. O gUn guardado na dieta é o que valia quando ela foi salva: ao ser lida, ela passa ao peso de agora (acerta).
// Na oferta do tratador, o peso novo vale na hora, sem liberar de novo. Na ficha da cozinha, a dieta aparece como mudada até ser liberada.
const Medidas = (() => {
  const ARQUIVO = "Medidas.json";
  const e = (t, ate, l, meia) => ({ t, ...(ate && { ate }), ...(meia && { meia }), l: l.map(([c, de, d]) => ({ c, ...(de && { de }), ...(d && { d }) })) });
  const PADRAO = {
    presas: [
      e("Camundongo", 35, [["A", 1.4, "neonato, sem pelo, rosa"], ["B1", 3.5, "neonato, com penugem, olho fechado"], ["B2", 5, "bebê, com pelo, olho fechado"], ["C1", 7, "fase de desmame, com pelo, olho aberto (pipoquinha)"], ["C2", 12, "subadulto"], ["D1", 18, "subadulto"], ["E1", 22, "adulto jovem"], ["E2", 30, "adulto velho"]]),
      e("Rato", 500, [["A", 5.5, "neonato, sem pelo, rosa"], ["B1", 12, "neonato, com penugem, olho fechado"], ["B2", 22, "bebê, com pelo, olho fechado"], ["C1", 30, "fase de desmame, com pelo, olho aberto"], ["C2", 42, "subadulto"], ["C3", 50, "subadulto"], ["D1", 70, "subadulto"], ["D2", 90, "subadulto"], ["D3", 110, "adulto jovem"], ["D4", 130, "adulto jovem"], ["E1", 150, "adulto jovem"], ["E2", 250, "adulto velho"], ["E3", 400, "adulto velho"]]),
      e("Gerbil", 0, [["PP", 0, "neonato"], ["P", 14, "jovem"], ["M", 25, "subadulto"], ["G", 40, "adulto jovem"], ["GG", 60, "reprodutores"]]),
      e("Cobaia", 0, [["PP", 120], ["P", 200], ["M", 300], ["G", 400], ["GG", 500]]),
      e("Coelho", 0, [["P", 800], ["M", 1500], ["G", 3000]], 1)],
    // O peso mais usado nas dietas em 24/12/2026.
    pesos: { "Capim elefante roxo": 10000, "Feijão Guandú, ramos": 10000, "Hibiscus, ramos": 10000, "Alfafa, Fresca": 5000, "Alfafa, feno": 15000, "Tifton, feno": 12000, "Codorna inteira, 6 semanas": 120, "Pintainho, presa completa": 40, "Ovo de codorna, inteiro": 15, "Sardinha": 120, "Pimenta vermelha": 10 },
    outras: { "Alfafa, feno": { n: "placa", g: 1500 }, "Tifton, feno": { n: "placa", g: 800 } },
    suplemento: [2, .5]
  };
  const ler = () => guarda.ler("medidas", {}), le = leitura("medidas", {}), tudo = () => { const c = le(); return { presas: c.presas || PADRAO.presas, pesos: c.pesos || PADRAO.pesos, suplemento: c.suplemento || PADRAO.suplemento, nomes: c.nomes || {}, medidas: c.medidas || {}, outras: c.outras || PADRAO.outras, racao: c.racao || {} }; };
  // Os medidores de uma ração, { P: 95 }, ou nada.
  const racao = a => tudo().racao[a] || null;
  const suplemento = () => [...tudo().suplemento].sort((a, b) => b - a), pesoPadrao = a => Painel.pesoFeixe(a)?.g || tudo().pesos[a] || 0;
  // Como se chama uma unidade: fardo para fenos, feixe para os outros volumosos, medida para suplementos e unidade para o resto, se Configurações não disser outro nome.
  const comum = a => { const g = ALIM[a]?.["Grupo alimentar"]; return g === "Suplementos" ? "medida" : g !== "Volumosos" || /silagem|moida/.test(limpa(a)) ? "unidade" : /feno/.test(limpa(a)) ? "fardo" : "feixe"; };
  // A unidade menor e se o peso g é dela: o mais perto dos dois, em proporção, porque a dieta guardada pode ter um peso antigo.
  const outra = a => tudo().outras[a], ehOutra = (a, g) => { const o = outra(a); return !!o && g > 0 && g * g < o.g * (pesoPadrao(a) || o.g * 4); };
  // Lucas (26/12/2026): rato, camundongo e pintinho são sempre em unidade, nunca em gramas nem pela metade; rato e camundongo, com o código do tamanho.
  const soInteira = a => /^(ratos?|camundongos?|pintainhos?|pintinhos?)\b/.test(limpa(a || "")) && !/cozid|figado|rim/.test(limpa(a));
  // Em quantas partes uma unidade pode ser dividida: a medida de suplemento e o fardo, em quatro; a placa e o pintinho vão inteiros; o resto, ao meio.
  const divide = (a, g) => ALIM[a]?.["Grupo alimentar"] === "Suplementos" ? 4 : soInteira(a) ? 1 : !outra(a) ? 2 : ehOutra(a, g) ? 1 : 4;
  const nome = (a, g) => { const t = tudo(); return ehOutra(a, g) ? outra(a).n : ALIM[a]?.["Grupo alimentar"] === "Suplementos" ? t.medidas[g] || "medida" : t.nomes[a] || comum(a); };
  const ehFeixe = a => ALIM[a]?.["Grupo alimentar"] === "Volumosos" && nome(a) === "feixe";
  // Passa os itens em unidade da dieta d ao peso registrado. As medidas de suplemento são escolhidas na dieta. soFeixe: só o que vem do Painel.
  function acerta(d, soFeixe) {
    if (Object.keys(ALIM).length) d.itens.forEach(i => { if (!(i.gUn > 0) || ALIM[i.alimento]?.["Grupo alimentar"] === "Suplementos" || soFeixe && !ehFeixe(i.alimento)) return; const p = ehOutra(i.alimento, i.gUn) ? outra(i.alimento).g : pesoPadrao(i.alimento); if (p) i.gUn = p; });
    return d;
  }
  // Um peso mudou: a dieta aberta e a comparação com a versão salva acompanham.
  function segue() { acerta(D); guardada = {}; pedeDesenho(); }
  // De onde vem o peso, para mostrar na etapa 3.
  const fonte = a => { const f = Painel.pesoFeixe(a); return f ? `Painel, entrega de ${f.d.slice(8)}/${f.d.slice(5, 7)}` : "Configurações"; };
  // Os tamanhos com peso, do menor para o maior.
  const faixas = p => p.l.filter(x => x.de > 0).sort((a, b) => a.de - b.de);
  // A escala de um alimento do Banco: Rato "Grande" e Rato "Pequeno" são Rato. Do coelho, só o inteiro ou a carne, que é como ele está nas dietas; os miúdos não.
  const escala = a => { const n = limpa(a || ""); return /figado|rim|cozid/.test(n) ? null : tudo().presas.find(p => { const t = limpa(p.t); return n === t || n.startsWith(t + " ") || n.startsWith(t + ","); }) || null; };

  /* ---------- pasta de dados ---------- */
  const numero = v => typeof v === "number" && v > 0;
  const valida = o => Array.isArray(o?.presas) && o.presas.every(p => p.t && Array.isArray(p.l) && p.l.every(x => typeof x.c === "string" && x.c && (x.de == null || numero(x.de)))) && o.pesos && Object.values(o.pesos).every(numero) && Array.isArray(o.suplemento) && o.suplemento.length > 0 && o.suplemento.every(numero) && Object.values(o.outras || {}).every(x => typeof x?.n === "string" && x.n && numero(x.g)) && Object.values(o.racao || {}).every(x => x && typeof x === "object" && Object.values(x).every(numero)) && [o.nomes, o.medidas].every(m => m == null || Object.values(m).every(t => typeof t === "string" && t));
  const conteudo = () => JSON.stringify({ versao: 1, ...tudo(), data: ler().data }, null, 1);
  // Vale a versão alterada por último.
  function junta(la, tag) {
    if (!valida(la)) throw new Error("formato");
    const c = ler(); guarda.por("medidas", c.pend && (c.data || "") > (la.data || "") ? { ...c, tag } : { presas: la.presas, pesos: la.pesos, suplemento: la.suplemento, nomes: la.nomes, medidas: la.medidas, outras: la.outras, racao: la.racao, data: la.data, tag }); segue();
  }
  function enviado(texto, tag) { guarda.por("medidas", { ...ler(), tag, pend: conteudo() !== texto }); }
  function grava(muda) {
    const n = structuredClone(tudo()); muda(n);
    if (!guarda.por("medidas", { ...ler(), ...n, data: new Date().toISOString(), pend: true })) { toast("Não consegui guardar neste navegador."); return false; }
    Nuvem.sincronizar(); segue(); return true;
  }

  /* ---------- telas ---------- */
  const corpo = (...f) => el("div", { cls: "corpo" }, ...f), recado = t => el("div", { cls: "recado", role: "status" }, t);
  const g = v => v >= 1000 ? nf(v / 1000, 3) + " kg" : nf(v, 2) + " g", escreve = v => v > 0 ? nf(v, 2) : "";
  const faixa = (p, x) => { if (!(x.de > 0)) return "sem peso"; const l = faixas(p), n = l[l.indexOf(x) + 1]?.de || p.ate; return !n ? `a partir de ${g(x.de)}` : x.de < 1000 && n < 1000 ? `${nf(x.de, 2)} a ${g(n)}` : `${g(x.de)} a ${g(n)}`; };
  // Muda, mostra o que aconteceu e deixa desfazer.
  function faz(muda, t, tela) {
    const antes = structuredClone(tudo()); if (!grava(muda)) return;
    tela([t + " ", el("button", { cls: "lnk", onclick: () => { if (grava(n => Object.assign(n, antes))) tela(); } }, "Desfazer")]);
  }
  let especie = "Rato"; // a escala aberta
  function telaPresas(aviso) {
    const l = tudo().presas, p = l.find(x => x.t === especie) || l[0], k = l.indexOf(p), lista = [...p.l].sort((a, b) => (a.de || 0) - (b.de || 0)), tela = telaPresas;
    const rec = recado(aviso), diz = t => rec.replaceChildren(t), igualDe = (v, menos) => lista.find(x => x !== menos && x.de === v);
    const linha = x => el("div", { cls: "marca tam" }, el("b", {}, x.c), el("div", {}, el("b", {}, faixa(p, x)), el("small", {}, x.d)),
      el("label", {}, "A partir de", el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${p.t} ${x.c}: a partir de quantos gramas`, value: escreve(x.de), placeholder: "sem peso", onfocus: ev => ev.target.select(), onchange: ev => {
        const v = lerNum(ev.target.value), j = p.l.indexOf(x), o = v > 0 && igualDe(v, x); if (v === (x.de || 0)) return;
        if (o) { diz(`O ${o.c} já começa em ${g(v)}.`); ev.target.value = escreve(x.de); return; }
        if (p.ate && v >= p.ate) { diz(`O maior ${p.t.toLowerCase()} tem ${g(p.ate)}.`); ev.target.value = escreve(x.de); return; }
        faz(n => { const y = n.presas[k].l[j]; if (v > 0) y.de = v; else delete y.de; }, v > 0 ? `${p.t} ${x.c}: a partir de ${g(v)}.` : `${p.t} ${x.c}: sem peso, não será sugerido.`, tela); } }), "g"),
      el("button", { cls: "x", title: "Tirar da lista", "aria-label": `Tirar ${p.t} ${x.c}`, onclick: () => faz(n => n.presas[k].l.splice(p.l.indexOf(x), 1), `${p.t} ${x.c}: fora da lista.`, tela) }, "✕"));
    const cod = el("input", { cls: "sel", "aria-label": "Código do novo tamanho", placeholder: "Código", autocomplete: "off", maxlength: 12 }), de = el("input", { cls: "sel", "aria-label": "A partir de quantos gramas", placeholder: "A partir de (g)", inputmode: "decimal", autocomplete: "off" });
    const novo = ev => { ev.preventDefault(); const c = cod.value.trim(), v = lerNum(de.value); if (!c) return diz("Escreva o código do tamanho."); if (lista.some(x => limpa(x.c) === limpa(c))) return diz(`${c} já está na lista.`); if (v > 0 && igualDe(v)) return diz(`O ${igualDe(v).c} já começa em ${g(v)}.`); if (p.ate && v >= p.ate) return diz(`O maior ${p.t.toLowerCase()} tem ${g(p.ate)}.`);
      faz(n => n.presas[k].l.push({ c, ...(v > 0 && { de: v }) }), `${p.t} ${c}: na lista.`, tela); };
    janela("Tamanho das presas", null, corpo(el("div", { cls: "chips especies" }, l.map(x => el("button", { "aria-pressed": String(x === p), onclick: () => { especie = x.t; tela(); } }, x.t))),
      el("p", { cls: "muted" }, "Cada tamanho vai até o começo do próximo. As dietas já liberadas não mudam."), rec, lista.map(linha),
      el("form", { cls: "marca setor", onsubmit: novo }, cod, de, el("button", { cls: "btn pri" }, "Acrescentar"))));
  }

  const nDietas = n => n === 1 ? "1 dieta" : n + " dietas";
  function telaPesos(aviso) {
    const { pesos } = tudo(), sup = suplemento(), tela = telaPesos, rec = recado(aviso), diz = t => rec.replaceChildren(t), emUso = salvas().filter(d => !d.fora), cat = a => ALIM[a]?.["Grupo alimentar"];
    const nomes = Object.keys(pesos).sort((a, b) => CATS.findIndex(c => c.id === cat(a)) - CATS.findIndex(c => c.id === cat(b)) || a.localeCompare(b, "pt"));
    const uso = (a, o) => { const n = emUso.filter(d => d.itens.some(i => i.alimento === a && i.inc > 0 && i.gUn > 0 && ehOutra(a, i.gUn) === !!o)).length; return el("small", {}, (n ? nDietas(n) : "Nenhuma dieta") + (o ? " em " + o.n : " em unidade")); };
    // Depois de mudar um peso: a ficha da cozinha só muda ao liberar de novo.
    const mudouPeso = a => Manejo.volumoso(a) ? "Já vale nas dietas e na oferta do tratador." : "Já vale nas dietas. As que a cozinha prepara aparecem no Painel, em Conferir, para liberar de novo.";
    // O nome da unidade. Em branco, volta ao comum.
    const campo = (rot, atual, padrao, onde, chave) => el("input", { cls: "sel nomeUn", autocomplete: "off", autocapitalize: "none", maxlength: 24, "aria-label": "Nome da unidade: " + rot, value: atual, placeholder: padrao, onfocus: ev => ev.target.select(), onchange: ev => {
      const t = ev.target.value.trim().replace(/\s+/g, " ").toLowerCase() || padrao; if (/^[^a-zà-ÿ]/.test(t)) { ev.target.value = atual; return diz("Escreva só o nome, como feixe ou colher."); } if (t === atual) { ev.target.value = atual; return; }
      faz(n => { if (t === padrao) delete n[onde][chave]; else n[onde][chave] = t; }, `${rot}: ${[.5, 1, 2].map(q => Ficha.conta(q, t)).join(", ")}.`, tela); } });
    const linha = a => { const kg = pesos[a] >= 1000, f = Painel.pesoFeixe(a); return el("div", { cls: "marca tam" }, el("div", {}, el("b", {}, a), uso(a)), campo(a, nome(a), comum(a), "nomes", a),
      f ? el("div", { cls: "doPainel" }, el("b", {}, g(f.g)), el("small", {}, fonte(a).replace("entrega de ", ""))) : el("label", {}, "de", el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": "Peso de 1 unidade de " + a, value: nf(kg ? pesos[a] / 1000 : pesos[a], 3), onfocus: ev => ev.target.select(), onchange: ev => { const v = lerNum(ev.target.value) * (kg ? 1000 : 1); if (!(v > 0)) { ev.target.value = nf(kg ? pesos[a] / 1000 : pesos[a], 3); return diz("Escreva o peso. Para tirar da lista, use o ✕."); } if (v !== pesos[a]) faz(n => n.pesos[a] = v, `${a}: ${g(v)}. ${mudouPeso(a)}`, tela); } }), el("span", { cls: "med1" }, kg ? "kg" : "g")),
      el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + a, onclick: () => faz(n => { delete n.pesos[a]; delete n.nomes[a]; delete n.outras[a]; }, `${a}: fora da lista.`, tela) }, "✕")); };
    // A segunda unidade do mesmo alimento, como a placa do feno.
    const segunda = a => { const o = outra(a), kg = o.g >= 1000, un = kg ? 1000 : 1; return el("div", { cls: "marca tam menor" }, el("div", {}, el("b", {}, `${a}, em ${o.n}`), uso(a, o)), el("span", { cls: "nomeUn" }, o.n),
      el("label", {}, "de", el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `Peso de 1 ${o.n} de ${a}`, value: nf(o.g / un, 3), onfocus: ev => ev.target.select(), onchange: ev => { const v = lerNum(ev.target.value) * un; if (!(v > 0) || v * 4 > pesos[a]) { ev.target.value = nf(o.g / un, 3); return diz(`A ${o.n} precisa pesar menos que ¼ de ${nome(a)}.`); } if (v !== o.g) faz(n => n.outras[a] = { ...o, g: v }, `${a}: ${o.n} de ${g(v)}. ${mudouPeso(a)}`, tela); } }), el("span", { cls: "med1" }, kg ? "kg" : "g")), el("span", { cls: "x", style: "visibility:hidden" })); };
    const outro = () => escolher("Qual alimento?", Object.values(ALIM).filter(a => !pesos[a.Alimento] && !escala(a.Alimento) && a["Grupo alimentar"] !== "Suplementos").map(a => ({ v: a.Alimento, t: a.Alimento, s: CAT[a["Grupo alimentar"]]?.nome })), a => novoPeso(a), true);
    const nova = el("input", { cls: "sel", "aria-label": "Nova medida, em gramas", placeholder: "Outra medida (g)", inputmode: "decimal", autocomplete: "off" });
    let ultima; const cabeca = a => cat(a) === ultima ? null : el("h3", {}, CAT[ultima = cat(a)]?.nome || "Fora do Banco");
    janela("Pesos por unidade", null, corpo(el("p", { cls: "muted" }, "É o peso que as dietas usam. O do feixe é o último registrado no Painel, em Volumosos."), rec,
      nomes.map(a => [cabeca(a), linha(a), outra(a) ? segunda(a) : null]), el("button", { cls: "lnk", onclick: outro }, "+ Outro alimento"),
      el("h3", {}, "Medidas de suplemento"), el("p", { cls: "muted" }, "O app sugere a maior e usa a menor só em doses pequenas."),
      sup.map(m => el("div", { cls: "marca tam" }, el("div", {}, el("b", {}, g(m))), campo("medida de " + g(m), tudo().medidas[m] || "medida", "medida", "medidas", m), sup.length > 1 && el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar a medida de " + g(m), onclick: () => faz(n => { n.suplemento = n.suplemento.filter(x => x !== m); delete n.medidas[m]; }, `Medida de ${g(m)}: fora da lista.`, tela) }, "✕"))),
      el("form", { cls: "marca setor", onsubmit: ev => { ev.preventDefault(); const v = lerNum(nova.value); if (!(v > 0)) return diz("Escreva quantos gramas a medida tem."); if (sup.includes(v)) return diz(`A medida de ${g(v)} já está na lista.`); faz(n => n.suplemento.push(v), `Medida de ${g(v)}: na lista.`, tela); } }, nova, el("button", { cls: "btn pri" }, "Acrescentar"))));
  }
  const TAMANHOS = ["PP", "P", "M", "G"];
  const guardaRacao = (a, k, x) => faz(n => { const y = n.racao[a] ||= {}; if (x > 0) y[k] = x; else delete y[k]; if (!Object.keys(y).length) delete n.racao[a]; }, x > 0 ? `${a}, medidor ${k}: ${g(x)}.` : `${a}, medidor ${k}: sem peso.`, telaRacao);
  let novaRacao = ""; // a ração que acabou de entrar na lista, ainda sem peso
  function telaRacao(aviso) {
    const t = tudo().racao, tela = telaRacao, rec = recado(aviso), nomes = [...new Set([...Object.keys(t), novaRacao].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt"));
    const campo = (a, k) => { const v = t[a]?.[k] || 0; return el("label", {}, k, el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": `${a}: gramas no medidor ${k} cheio`, value: escreve(v), placeholder: "–", onfocus: ev => ev.target.select(), onchange: ev => {
      let x = lerNum(ev.target.value); if (x > 0) ev.target.value = x = Math.max(5, Math.round(x / 5) * 5); if (x === v) return; if (!(x > 0) && ev.target.value.trim()) { ev.target.value = escreve(v); return rec.replaceChildren("Escreva quantos gramas cabem no medidor cheio."); }
      guardaRacao(a, k, x); } })); };
    const outra = () => escolher("Qual ração?", Object.values(ALIM).filter(a => a["Grupo alimentar"] === "Ração" && !t[a.Alimento]).map(a => ({ v: a.Alimento, t: a.Alimento })), a => { novaRacao = a; tela(); }, true);
    janela("Medidores de ração", null, corpo(el("p", { cls: "muted" }, "Quantos gramas de ração cabem em cada medidor cheio, já sem o peso dele, de 5 em 5 g. Deixe em branco o que não é usado. O medidor de cada dieta é escolhido na etapa 3."), rec,
      nomes.map(a => el("div", { cls: "marca tam medR" }, el("div", {}, el("b", {}, a)), TAMANHOS.map(k => campo(a, k)), el("button", { cls: "x", title: "Tirar da lista", "aria-label": "Tirar " + a, onclick: () => { novaRacao = ""; if (t[a]) faz(n => delete n.racao[a], `${a}: fora da lista.`, tela); else tela(); } }, "✕"))),
      el("button", { cls: "lnk", onclick: outra }, "+ Outra ração")));
  }
  function novoPeso(a) {
    const v = el("input", { cls: "sel", inputmode: "decimal", autocomplete: "off", "aria-label": "Peso de 1 unidade" }), m = el("select", { cls: "sel", "aria-label": "Medida" }, ["g", "kg"].map(x => el("option", {}, x))), rec = recado();
    janela(a, null, corpo(rec, el("form", { cls: "marca setor", onsubmit: ev => { ev.preventDefault(); const p = lerNum(v.value) * (m.value === "kg" ? 1000 : 1); if (!(p > 0)) return rec.replaceChildren("Escreva o peso de 1 unidade."); faz(n => n.pesos[a] = p, `${a}: ${g(p)}.`, telaPesos); } }, "Peso de 1 unidade", v, m, el("button", { cls: "btn pri" }, "Acrescentar")), el("div", { cls: "chips" }, el("button", { onclick: () => telaPesos() }, "Voltar"))));
    v.focus();
  }
  return { ARQUIVO, racao, telaRacao: () => { novaRacao = ""; telaRacao(); }, resumoRacao: () => { const n = Object.keys(tudo().racao).length; return (n ? n > 1 ? n + " rações. " : "1 ração. " : "") + "Quantos gramas cabem em cada medidor"; }, escala, faixas, suplemento, pesoPadrao, nome, outra, ehOutra, ehFeixe, soInteira, divide, acerta, segue, fonte, telaPresas: () => telaPresas(), telaPesos: () => telaPesos(), resumoPresas: () => tudo().presas.map(p => p.t).join(", "), conteudo, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
