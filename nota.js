"use strict";
// Lê a nota fiscal (DANFE) em PDF no próprio navegador, sem enviar o arquivo para lugar nenhum. Serve para a nota de qualquer produto: quem usa decide o que fazer com os itens (precos.js, no hortifrúti).
// O PDF precisa ter texto: nota escaneada ou fotografada não traz itens. O leitor de PDF (pdf.js, da Mozilla) é grande e só é carregado na primeira nota.
// Sai { id: chave de acesso, numero, data: "2026-12-28" da emissão, itens: [{ nome, un: como na nota, q, v: preço de uma unidade, t }], total, bate: a soma dos itens está escrita na nota e cada linha confere }.
const Nota = (() => {
  const num = s => +s.replace(/\./g, "").replace(",", "."), MES = 12;
  // NCM, situação, CFOP, unidade, quantidade, preço e total, na ordem em que toda nota traz. As colunas seguintes são de impostos.
  const LINHA = /^(\d{8}) (?:.*? )?\d\.?\d{3} ([A-Za-z]{1,6}\d{0,3}) ([\d.]+,\d+) ([\d.]+,\d+) ([\d.]+,\d+)(?: |$)/;
  // O último número da chave de acesso confere os outros 43. O 55 é o modelo da nota, e o 5º e o 6º são o mês: um telefone ao lado da chave não pode se passar por ela.
  const chaveOk = c => { let s = 0; for (let k = 0; k < 43; k++) s += c[42 - k] * (2 + k % 8); const r = s % 11; return +c[43] === (r < 2 ? 0 : 11 - r) && c.slice(20, 22) === "55" && +c.slice(4, 6) >= 1 && +c.slice(4, 6) <= 12; };
  // paginas: uma lista por página, com os pedaços de texto { s, x, y }. O y cresce para cima.
  function monta(paginas) {
    const itens = [], fora = [];
    for (const pg of paginas) {
      const t = pg.map(i => ({ ...i, s: i.s.replace(/\s+/g, " ").trim() })).filter(i => i.s), usados = new Set(), achados = [];
      for (const n of t.filter(i => /^\d{8}\b/.test(i.s))) {
        const l = t.filter(i => Math.abs(i.y - n.y) < 3).sort((a, b) => a.x - b.x), k = l.indexOf(n), m = LINHA.exec(l.slice(k).map(i => i.s).join(" ")); if (!m) continue;
        const antes = l.slice(0, k); while (antes.length > 1 && /^\S*\d\S*$/.test(antes[0].s)) antes.shift(); // número do item e código do fornecedor
        achados.push({ y: n.y, x: antes[0]?.x, nome: antes.map(i => i.s).join(" "), un: m[2].toUpperCase(), q: num(m[3]), v: num(m[4]), t: num(m[5]) }); l.forEach(i => usados.add(i));
      }
      achados.sort((a, b) => b.y - a.y).forEach((a, k) => {
        // O nome comprido continua nas linhas de baixo, começando no mesmo lugar.
        let y = a.y; const fim = achados[k + 1]?.y ?? -Infinity;
        for (const c of t.filter(i => !usados.has(i) && Math.abs(i.x - a.x) < 3 && i.y < a.y && i.y > fim).sort((p, q) => q.y - p.y)) { if (y - c.y > MES) break; a.nome += " " + c.s; y = c.y; usados.add(c); }
        itens.push({ nome: a.nome, un: a.un, q: a.q, v: a.v, t: a.t });
      });
      fora.push(...t.filter(i => !usados.has(i)).map(i => i.s));
    }
    const texto = fora.join(" "), total = Math.round(itens.reduce((s, i) => s + i.t, 0) * 100) / 100, escrito = total.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
    const chave = [...texto.matchAll(/(?=(?<!\d)((?:\d{4} ?){11})(?!\d))/g)].map(m => m[1].replace(/ /g, "")).find(chaveOk) || "";
    // A data que mais aparece é a da emissão, repetida no protocolo e na saída.
    const ds = {}; for (const m of texto.matchAll(/(?<!\d)(\d{2})\/(\d{2})\/(20\d{2})(?!\d)/g)) { const d = `${m[3]}-${m[2]}-${m[1]}`; if (!isNaN(new Date(d + "T12:00"))) ds[d] = (ds[d] || 0) + 1; }
    const data = Object.keys(ds).sort((a, b) => ds[b] - ds[a] || (a < b ? -1 : 1))[0] || "", numero = chave ? String(+chave.slice(25, 34)) : "";
    return { id: chave || `${data} ${escrito}`, numero, data, itens, total, bate: itens.length > 0 && texto.split(/[ $]+/).includes(escrito) && itens.every(i => Math.abs(i.q * i.v - i.t) <= .011 + i.q * .00006) };
  }
  let leitor = null, tentativas = 0;
  const carrega = async () => { if (leitor) return leitor; try { const L = await import("./pdf.min.js" + (tentativas ? "?" + tentativas : "")); L.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js"; return leitor = L; } catch { tentativas++; throw new Error("Não consegui abrir o leitor de notas. Confira a internet e tente de novo."); } };
  async function le(arq) {
    if (arq.size > 2e7) throw new Error("Este arquivo é grande demais para ser uma nota.");
    const L = await carrega(); let doc;
    try { doc = await L.getDocument({ data: new Uint8Array(await arq.arrayBuffer()), verbosity: 0, isEvalSupported: false }).promise; } catch { throw new Error("Este arquivo não abriu. Escolha a nota em PDF."); }
    try {
      const ps = []; for (let k = 1; k <= Math.min(doc.numPages, 30); k++) ps.push((await (await doc.getPage(k)).getTextContent()).items.filter(i => i.str).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5] })));
      return monta(ps);
    } finally { doc.loadingTask.destroy(); }
  }
  return { le, monta };
})();
if (typeof module !== "undefined") module.exports = Nota;
