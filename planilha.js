"use strict";
// Monta um arquivo .xlsx no próprio navegador, sem enviar nada para lugar nenhum. Sem macros.
// folhas: [{ nome, titulo, sub, cab: [títulos das colunas], larg: [larguras], tipos: ["texto" | "num" | "total" | "data"], linhas: [[valores]], retrato }].
// Número vazio (null) fica em branco. "total" soma, por fórmula, as colunas "num" da linha. "data" recebe "2026-12-31".
const Planilha = (() => {
  const esc = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = n => { let s = ""; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PAC = "http://schemas.openxmlformats.org/package/2006";
  // Estilos, na ordem do cellXfs. Inteiro e decimal são separados porque o formato com decimal opcional escreve "2," no lugar de "2".
  const E = { titulo: 1, sub: 2, cab: 3, texto: 4, int: 5, dec: 6, totInt: 7, totDec: 8, data: 9 };
  const xf = (num, fonte, fundo, borda, alinha) => `<xf numFmtId="${num}" fontId="${fonte}" fillId="${fundo}" borderId="${borda}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${alinha ? ` horizontal="${alinha}"` : ""}${fonte === 3 ? ' wrapText="1"' : ""}/></xf>`;
  const fonte = (tam, cor, forte) => `<font>${forte ? "<b/>" : ""}<sz val="${tam}"/><color rgb="FF${cor}"/><name val="Calibri"/><family val="2"/></font>`, lado = n => `<${n} style="thin"><color rgb="FFD5DAC8"/></${n}>`, fundo = c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  const ESTILOS = `${CAB}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0##"/></numFmts><fonts count="5">${fonte(11, "1E2A1D")}${fonte(16, "30582F", 1)}${fonte(10, "5F6459")}${fonte(11, "FFFFFF", 1)}${fonte(11, "1E2A1D", 1)}</fonts>` +
    `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fundo("30582F")}${fundo("EEF0E1")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${["left", "right", "top", "bottom"].map(lado).join("")}<diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(0, 1, 0, 0)}${xf(0, 2, 0, 0)}${xf(0, 3, 2, 1, "center")}${xf(49, 0, 0, 1)}${xf(3, 0, 0, 1, "center")}${xf(164, 0, 0, 1, "center")}${xf(3, 4, 3, 1, "center")}${xf(164, 4, 3, 1, "center")}${xf(14, 0, 0, 1, "center")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const arred = v => Math.round(v * 1000) / 1000, serial = d => Math.round((Date.parse(d + "T00:00Z") - Date.UTC(1899, 11, 30)) / 864e5);

  function folha(f) {
    const PRIM = 5, ult = col(f.cab.length - 1), nums = f.tipos.map((t, i) => t === "num" ? i : -1).filter(i => i >= 0), texto = (r, s, v) => `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    const celula = (l, v, i, n) => {
      const r = col(i) + n, t = f.tipos[i];
      if (t === "total") { const s = arred(nums.reduce((a, k) => a + (l[k] || 0), 0)); return `<c r="${r}" s="${Number.isInteger(s) ? E.totInt : E.totDec}"><f>SUM(${col(nums[0])}${n}:${col(nums.at(-1))}${n})</f><v>${s}</v></c>`; }
      if (t === "data") return `<c r="${r}" s="${E.data}"><v>${serial(v)}</v></c>`;
      if (t !== "num") return texto(r, E.texto, v ?? "");
      return v ? `<c r="${r}" s="${Number.isInteger(arred(v)) ? E.int : E.dec}"><v>${arred(v)}</v></c>` : `<c r="${r}" s="${E.int}"/>`;
    };
    return `${CAB}<worksheet xmlns="${NS}"><sheetPr><tabColor rgb="FF30582F"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      `<cols>${f.larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData><row r="1" ht="26" customHeight="1">${texto("A1", E.titulo, f.titulo)}</row><row r="2">${texto("A2", E.sub, f.sub)}</row><row r="4" ht="32" customHeight="1">${f.cab.map((t, i) => texto(col(i) + 4, E.cab, t)).join("")}</row>` +
      `${f.linhas.map((l, k) => `<row r="${PRIM + k}">${f.tipos.map((_, i) => celula(l, l[i], i, PRIM + k)).join("")}</row>`).join("")}</sheetData><autoFilter ref="A4:${ult}${Math.max(PRIM, 4 + f.linhas.length)}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${f.retrato ? "portrait" : "landscape"}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }

  // Zip sem compressão: os arquivos são pequenos.
  const TAB = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = TAB[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
  function zip(arqs) {
    const cod = new TextEncoder(), partes = [], indice = []; let pos = 0;
    const cab = (assina, tam, campos) => { const v = new DataView(new ArrayBuffer(tam)); v.setUint32(0, assina, true); campos.forEach(([o, x, l]) => l === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true)); return new Uint8Array(v.buffer); };
    for (const [nome, t] of Object.entries(arqs)) {
      const n = cod.encode(nome), b = cod.encode(t), c = crc(b), comum = o => [[o, 20], [o + 2, 0x800], [o + 8, 0x21], [o + 10, c, 4], [o + 14, b.length, 4], [o + 18, b.length, 4], [o + 22, n.length]];
      const l = cab(0x04034b50, 30, comum(4)); partes.push(l, n, b); indice.push(cab(0x02014b50, 46, [[4, 20], ...comum(6), [42, pos, 4]]), n); pos += l.length + n.length + b.length;
    }
    const tam = indice.reduce((s, x) => s + x.length, 0), q = Object.keys(arqs).length;
    return new Blob([...partes, ...indice, cab(0x06054b50, 22, [[8, q], [10, q], [12, tam, 4], [16, pos, 4]])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  function cria(folhas) {
    const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.", nome = f => esc(f.nome.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    return zip({
      "[Content_Types].xml": `${CAB}<Types xmlns="${PAC}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}styles+xml"/>${folhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}worksheet+xml"/>`).join("")}</Types>`,
      "_rels/.rels": `${CAB}<Relationships xmlns="${PAC}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `${CAB}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${folhas.map((f, i) => `<sheet name="${nome(f)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${folhas.map((f, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${nome(f).replace(/'/g, "''")}'!$4:$4</definedName>`).join("")}</definedNames></workbook>`,
      "xl/_rels/workbook.xml.rels": `${CAB}<Relationships xmlns="${PAC}/relationships">${folhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${folhas.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": ESTILOS, ...Object.fromEntries(folhas.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(f)]))
    });
  }
  return { cria };
})();
