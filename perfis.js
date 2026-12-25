"use strict";
// Quais categorias mostrar primeiro em "Adicionar", conforme a recomendação de nutrientes escolhida.
// Aprende com as dietas salvas no app e com o Perfis.json da pasta de dados, que resume as fichas antigas sem nome nem quantidade.
// Formato do arquivo: { versao: 1, fichas: [{ r: recomendação, m: como digere, c: [categorias] }] }
const Perfis = (() => {
  const classe = r => (r || "").split(/[ ,]/)[0]; // Ave, Mamífero ou Réptil
  const cats = d => [...new Set(d.itens.filter(i => i.inc > 0).map(i => ALIM[i.alimento]?.["Grupo alimentar"]).filter(Boolean))];
  const ler = leitura("perfis", { fichas: [] }), fichas = () => [...ler().fichas, ...olhaSalvas().filter(d => d.id !== D.id && d.recom).map(d => ({ r: d.recom, m: d.modelo, c: cats(d) })).filter(f => f.c.length)];
  const comuns = (l, parte) => { const n = {}; l.forEach(f => f.c.forEach(c => n[c] = (n[c] || 0) + 1)); return Object.keys(n).filter(c => n[c] / l.length >= parte); };
  // Conjunto de categorias, ou null quando ainda não há como sugerir.
  function sugeridas() {
    if (!D.recom) return null;
    const t = fichas(), mesmo = t.filter(f => f.r === D.recom);
    if (mesmo.length >= 3) return new Set(comuns(mesmo, 1 / 3));
    const parecidas = [f => f.m === D.modelo && classe(f.r) === classe(D.recom), f => f.m === D.modelo].map(q => t.filter(q)).find(l => l.length >= 3);
    const s = [...comuns(mesmo, .01), ...(parecidas ? comuns(parecidas, .4) : [])];
    return s.length ? new Set(s) : null;
  }
  function recebe(p, tag) {
    if (!Array.isArray(p?.fichas) || p.fichas.some(f => !Array.isArray(f.c))) throw new Error("formato");
    guarda.por("perfis", { fichas: p.fichas, tag }); pedeDesenho();
  }
  return { sugeridas, recebe, tag: () => guarda.ler("perfis", {}).tag };
})();
