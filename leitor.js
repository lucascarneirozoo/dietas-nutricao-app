// Lê o Banco (.xlsm) no próprio navegador, sem enviar o arquivo para lugar nenhum.
(function (raiz) {
  "use strict";
  async function abrirZip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf), txt = new TextDecoder();
    let f = buf.byteLength - 22;
    while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0) throw new Error("Este arquivo não é uma planilha do Excel.");
    const n = v.getUint16(f + 10, true); let p = v.getUint32(f + 16, true);
    const arq = {};
    for (let i = 0; i < n; i++) {
      const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true),
        el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
      arq[txt.decode(u8.subarray(p + 46, p + 46 + nl))] = { met, tam, loc };
      p += 46 + nl + el + cl;
    }
    return async nome => {
      const a = arq[nome]; if (!a) return null;
      const ini = a.loc + 30 + v.getUint16(a.loc + 26, true) + v.getUint16(a.loc + 28, true);
      const dados = u8.subarray(ini, ini + a.tam);
      if (a.met === 0) return txt.decode(dados);
      return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
  }
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const coluna = ref => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0); if (k < 65) break; n = n * 26 + k - 64; } return n - 1; };
  function valorTexto(t) { return /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(t) ? parseFloat(t.replace(",", ".")) : t.trim(); }

  async function lerBanco(buf) {
    const ler = await abrirZip(buf);
    const livro = await ler("xl/workbook.xml"), rel = await ler("xl/_rels/workbook.xml.rels"), ss = await ler("xl/sharedStrings.xml");
    if (!livro || !rel) throw new Error("Este arquivo não é uma planilha do Excel.");
    const alvo = {};
    for (const r of xml(rel).getElementsByTagName("Relationship")) alvo[r.getAttribute("Id")] = r.getAttribute("Target");
    const textos = ss ? [...xml(ss).getElementsByTagName("si")].map(s => [...s.getElementsByTagName("t")].filter(t => t.parentNode.nodeName !== "rPh").map(t => t.textContent).join("")) : [];
    const abas = {};
    for (const s of xml(livro).getElementsByTagName("sheet")) abas[s.getAttribute("name")] = alvo[s.getAttribute("r:id")];
    async function tabela(nome, cab, ultimaCol) {
      if (!abas[nome]) throw new Error("Não achei a aba \"" + nome + "\". Escolha o arquivo do Banco.");
      const doc = xml(await ler("xl/" + abas[nome].replace(/^\/?(xl\/)?/, "")));
      let cols = null; const linhas = [];
      for (const r of doc.getElementsByTagName("row")) {
        const n = +r.getAttribute("r"); if (n < cab) continue;
        const l = [];
        for (const c of r.children) {
          const k = coluna(c.getAttribute("r")); if (k >= ultimaCol) continue;
          const t = c.getAttribute("t"), v = [...c.children].find(x => x.nodeName === "v");
          if (t === "inlineStr") { l[k] = valorTexto(c.textContent); continue; }
          if (!v || t === "e") continue;
          l[k] = t === "s" ? (n === cab ? textos[+v.textContent] : valorTexto(textos[+v.textContent])) : t === "str" ? valorTexto(v.textContent) : parseFloat(v.textContent);
        }
        if (n === cab) { cols = Array.from({ length: ultimaCol }, (_, i) => String(l[i] == null ? "" : l[i]).replace(/\s+/g, " ").trim()); continue; }
        if (l[0] == null || l[0] === "" ) continue;
        if (nome === "Banco dados" && l[2] == null) break; // linha "Inserir antes desta linha"
        if (/^(Sempre inserir|Inserir antes)/i.test(l[0])) continue;
        linhas.push(Array.from({ length: ultimaCol }, (_, i) => l[i] == null ? null : l[i]));
      }
      return { cols, linhas };
    }
    const [al, req, tm] = await Promise.all([tabela("Banco dados", 11, 83), tabela("Requerimento", 1, 68), tabela("Taxa Metabólica", 1, 7)]);
    if (al.cols[0] !== "Alimento") throw new Error("O Banco mudou de formato: não achei a coluna Alimento na linha 11.");
    return { al, req, tm };
  }
  // Abas de um .xlsx, na ordem, como linhas de textos e números. quais: só as primeiras, em número, ou uma função que escolhe.
  async function abas(buf, quais = Infinity) {
    const ler = await abrirZip(buf), livro = xml(await ler("xl/workbook.xml")), rel = xml(await ler("xl/_rels/workbook.xml.rels")), ss = await ler("xl/sharedStrings.xml");
    const textos = ss ? [...xml(ss).getElementsByTagName("si")].map(s => [...s.getElementsByTagName("t")].filter(t => t.parentNode.nodeName !== "rPh").map(t => t.textContent).join("")) : [];
    const alvo = id => [...rel.getElementsByTagName("Relationship")].find(r => r.getAttribute("Id") === id).getAttribute("Target").replace(/^\/?(xl\/)?/, "");
    const linhas = async s => [...xml(await ler("xl/" + alvo(s.getAttribute("r:id")))).getElementsByTagName("row")].map(r => { const l = []; for (const c of r.children) { const v = [...c.children].find(x => x.nodeName === "v"), t = c.getAttribute("t"); l[coluna(c.getAttribute("r"))] = t === "inlineStr" ? c.textContent : !v ? "" : t === "s" ? textos[+v.textContent] : t === "str" ? v.textContent : parseFloat(v.textContent); } return l; });
    return Promise.all([...livro.getElementsByTagName("sheet")].filter((s, i) => typeof quais === "function" ? quais(s) : i < quais).map(linhas));
  }
  // Uma aba só, pelo nome: não abre as outras, que podem ser grandes.
  const aba = async (buf, nome) => (await abas(buf, s => s.getAttribute("name") === nome))[0];
  const primeiraAba = async buf => (await abas(buf, 1))[0];
  const objetos = t => t.linhas.map(l => { const o = {}; t.cols.forEach((c, i) => { if (c) o[c] = l[i]; }); return o; });
  raiz.Leitor = { lerBanco, objetos, primeiraAba, abas, aba };
})(window);
