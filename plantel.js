"use strict";
// Lê o relatório do sistema de gestão de plantel (.xls antigo ou .xlsx) no próprio navegador, sem enviar o arquivo para lugar nenhum.
// O relatório tem um animal por linha. Interessam: espécie, recinto atual, idade ("1Y,0M,10D") e, se houver, o número, o nome (House Name), o último peso do animal e a data dele.
const Plantel = (() => {
  /* ---------- .xls antigo (BIFF8, dentro de um arquivo OLE) ---------- */
  function fluxo(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf), tam = 1 << v.getUint16(30, true), mini = 1 << v.getUint16(32, true), corte = v.getUint32(56, true), FIM = 0xFFFFFFFA;
    const setor = n => (n + 1) * tam, ondeFat = []; // o cabeçalho ocupa o primeiro setor
    for (let k = 0; k < 109; k++) { const s = v.getUint32(76 + k * 4, true); if (s < FIM) ondeFat.push(s); }
    for (let s = v.getUint32(68, true), n = v.getUint32(72, true); s < FIM && n--;) { for (let k = 0; k < tam / 4 - 1; k++) { const x = v.getUint32(setor(s) + k * 4, true); if (x < FIM) ondeFat.push(x); } s = v.getUint32(setor(s) + tam - 4, true); }
    const fat = ondeFat.flatMap(s => Array.from({ length: tam / 4 }, (_, k) => v.getUint32(setor(s) + k * 4, true)));
    const cadeia = (s, tabela) => { const l = []; while (s < FIM && l.length <= tabela.length) { l.push(s); s = tabela[s]; } return l; };
    const junta = (l, onde, t, fonte) => { const o = new Uint8Array(l.length * t); l.forEach((s, k) => o.set(fonte.subarray(onde(s), onde(s) + t), k * t)); return o; };
    const dir = junta(cadeia(v.getUint32(48, true), fat), setor, tam, u8), dv = new DataView(dir.buffer), ent = [];
    for (let p = 0; p + 128 <= dir.length; p += 128) { const n = dv.getUint16(p + 64, true); if (n > 1) ent.push({ nome: new TextDecoder("utf-16le").decode(dir.subarray(p, p + n - 2)), ini: dv.getUint32(p + 116, true), tam: dv.getUint32(p + 120, true), raiz: dir[p + 66] === 5 }); }
    const w = ent.find(e => /^workbook$/i.test(e.nome)); if (!w) throw new Error("formato");
    if (w.tam >= corte) return junta(cadeia(w.ini, fat), setor, tam, u8).subarray(0, w.tam);
    const r = ent.find(e => e.raiz), miniU8 = junta(cadeia(r.ini, fat), setor, tam, u8), mf = junta(cadeia(v.getUint32(60, true), fat), setor, tam, u8), mv = new DataView(mf.buffer), mfat = Array.from({ length: mf.length / 4 }, (_, k) => mv.getUint32(k * 4, true));
    return junta(cadeia(w.ini, mfat), s => s * mini, mini, miniU8).subarray(0, w.tam);
  }
  // Textos do arquivo inteiro. Um texto pode continuar no bloco seguinte, que recomeça dizendo se as letras ocupam 1 ou 2 bytes.
  function textos(blocos) {
    let b = 0, p = 8, d = blocos[0]; const l = [], dv = () => new DataView(d.buffer, d.byteOffset, d.byteLength), total = dv().getUint32(4, true);
    const vira = () => { d = blocos[++b]; p = 0; if (!d) throw new Error("formato"); };
    const pula = n => { while (n > 0) { if (p >= d.length) vira(); const k = Math.min(n, d.length - p); p += k; n -= k; } };
    while (l.length < total) {
      if (p >= d.length) vira();
      let n = dv().getUint16(p, true), op = d[p + 2], s = ""; p += 3; let rico = 0, ext = 0;
      if (op & 8) { rico = dv().getUint16(p, true); p += 2; } if (op & 4) { ext = dv().getUint32(p, true); p += 4; }
      while (n > 0) { if (p >= d.length) { vira(); op = d[p++]; } const larga = op & 1, k = Math.min(n, larga ? (d.length - p) >> 1 : d.length - p); s += letras(d, p, k, larga); p += k * (larga ? 2 : 1); n -= k; }
      l.push(s); pula(rico * 4 + ext);
    }
    return l;
  }
  const letras = (d, p, n, larga) => { let s = ""; for (let k = 0; k < n; k++) s += String.fromCharCode(larga ? d[p + k * 2] | d[p + k * 2 + 1] << 8 : d[p + k]); return s; };
  function rk(x) { const n = x & 2 ? x >> 2 : (() => { const v = new DataView(new ArrayBuffer(8)); v.setInt32(0, x & ~3); return v.getFloat64(0); })(); return x & 1 ? n / 100 : n; }
  function lerXls(buf) {
    const u = fluxo(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength), linhas = []; let ss = [], abas = 0;
    const poe = (l, c, x) => (linhas[l] ||= [])[c] = x;
    for (let p = 0; p + 4 <= u.length;) {
      const t = v.getUint16(p, true), n = v.getUint16(p + 2, true), i = p + 4, d = u.subarray(i, i + n); p = i + n;
      if (t === 0x809 && v.getUint16(i + 2, true) === 0x10 && ++abas > 1) break; // só a primeira aba
      if (t === 0x809 && v.getUint16(i, true) !== 0x600) throw new Error("formato");
      if (t === 0x2F) throw new Error("senha");
      if (t === 0xFC) { const b = [d]; while (p + 4 <= u.length && v.getUint16(p, true) === 0x3C) { const k = v.getUint16(p + 2, true); b.push(u.subarray(p + 4, p + 4 + k)); p += 4 + k; } ss = textos(b); }
      if (![0xFD, 0x204, 0xD6, 0x203, 0x27E, 0xBD].includes(t)) continue;
      const l = v.getUint16(i, true), c = v.getUint16(i + 2, true);
      if (t === 0xFD) poe(l, c, ss[v.getUint32(i + 6, true)]);
      else if (t === 0x204 || t === 0xD6) poe(l, c, letras(d, 9, v.getUint16(i + 6, true), d[8] & 1));
      else if (t === 0x203) poe(l, c, v.getFloat64(i + 6, true));
      else if (t === 0x27E) poe(l, c, rk(v.getInt32(i + 6, true)));
      else for (let k = 0; k < (n - 6) / 6; k++) poe(l, c + k, rk(v.getInt32(i + 6 + k * 6, true)));
    }
    return Array.from(linhas, l => l || []);
  }

  /* ---------- colunas e contagem ---------- */
  const NAO = "Este arquivo não é o relatório do plantel. Ele precisa ter o recinto (Current Enclosure) e a idade (Age) de cada animal.";
  const txt = x => String(x ?? "").trim();
  const idade = t => { const p = u => { const m = new RegExp("(\\d+)\\s*" + u, "i").exec(t); return m ? +m[1] : null; }, a = p("[YA]"), m = p("M"); return a == null && m == null && p("D") == null ? null : (a || 0) * 12 + (m || 0); };
  // "[Fulano/ZOO]" vira "Fulano". Com mais de um, fica o primeiro.
  const dentro = t => { const m = /\[([^\]]*)\]/.exec(t); return (m ? m[1].replace(/\/[^/]*$/, "") : t).trim(); };
  const KG = [[/^(kg|kilo|quilo)/i, 1], [/^(g|gr|gram.*)$/i, .001], [/^(lb|pound|libra)/i, .45359237], [/^(oz|ounce|on[çc]a)/i, .028349523]];
  const quilos = (v, u) => { const n = typeof v === "number" ? v : parseFloat(txt(v).replace(",", ".")), k = KG.find(x => x[0].test(txt(u)))?.[1]; return n > 0 && k ? +(n * k).toFixed(4) : 0; };
  // A data da pesagem, em 2025-11-18: "Nov 18, 2025", "18/11/2025", 2025-11-18 ou o número de dias do Excel. Vazia, se não der para ler.
  const MESES = [["jan"], ["feb", "fev"], ["mar"], ["apr", "abr"], ["may", "mai"], ["jun"], ["jul"], ["aug", "ago"], ["sep", "set"], ["oct", "out"], ["nov"], ["dec", "dez"]];
  function dia(v) {
    const monta = (a, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31 && a > 1950 ? `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "", mes = t => MESES.findIndex(l => l.includes(limpa(t).slice(0, 3))) + 1;
    if (typeof v === "number") { if (!(v > 20000 && v < 80000)) return ""; const d = new Date(Math.round((Math.floor(v) - 25569) * 864e5)); return monta(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
    const t = txt(v); let m;
    if (m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)) return monta(+m[1], +m[2], +m[3]);
    if (m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/.exec(t)) return monta(+m[3], +m[2], +m[1]);
    if (m = /^([a-zç]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(t)) return monta(+m[3], mes(m[1]), +m[2]);
    if (m = /^(\d{1,2})[\s-]+(?:de\s+)?([a-zç]{3,})\.?[\s-]+(?:de\s+)?(\d{4})/i.exec(t)) return monta(+m[3], mes(m[2]), +m[1]);
    return "";
  }
  // [{ especie, recinto (como está no relatório), meses (nada: sem idade), i: número do animal, a: nome, kg: último peso, em: a data dele }]; i, a, kg e em só quando o relatório traz. Do mesmo modo, g: GAN, nasc: nascimento, sexo: M ou F, grupo: é uma colônia, morto.
  async function ler(buf) {
    const c = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)); let linhas;
    try { linhas = c[0] === 0xD0 && c[1] === 0xCF ? lerXls(buf) : c[0] === 0x50 && c[1] === 0x4B ? await Leitor.primeiraAba(buf) : null; }
    catch (e) { console.warn("relatório", e); throw new Error(e.message === "senha" ? "Este arquivo tem senha. Salve sem senha e tente de novo." : "Não consegui ler este arquivo. Ele é o relatório em Excel, sem alterações?"); }
    if (!linhas) throw new Error(NAO);
    const acha = (l, r) => l.findIndex(x => r.test(txt(x))), RE = /enclosure|recinto/i, ID = /^(age|idade)\b/i;
    const cab = linhas.findIndex(l => acha(l, RE) >= 0 && acha(l, ID) >= 0); if (cab < 0) throw new Error(NAO);
    const kr = acha(linhas[cab], RE), ki = acha(linhas[cab], ID), ke = acha(linhas[cab], /scientific|cient[íi]fico|esp[ée]cie|taxon/i), ka = acha(linhas[cab], /^house name|^nome (do animal|da casa)/i), kp = acha(linhas[cab], /weight.*value|^peso/i), kd = acha(linhas[cab], /weight.*date|^data.*(peso|pesagem)|^pesagem/i), ku = acha(linhas[cab], /weight.*(uom|unit)/i);
    const kb = acha(linhas[cab], /^(dob|birth|data de nascimento|nascimento)/i); // sem a data de nascimento, o relatório traz a idade zerada: não é filhote, é idade desconhecida
    const kgan = acha(linhas[cab], /\bgan\b/i), ks = acha(linhas[cab], /^(sex|sexo)\b/i), kt = acha(linhas[cab], /^animal type|^tipo/i), kv = acha(linhas[cab], /^status/i); // para o plantel guardado (populacao.js)
    const kn = [/^preferred id/i, /\bgan\b/i].map(r => acha(linhas[cab], r)).find(k => k >= 0) ?? -1;
    const extras = x => { const g = kgan < 0 ? "" : dentro(txt(x[kgan])), n = kb < 0 ? "" : dia(x[kb]), s = ks < 0 ? "" : /^(male|macho)$/i.test(txt(x[ks])) ? "M" : /^(female|f[êe]mea)$/i.test(txt(x[ks])) ? "F" : ""; return { ...(g && { g }), ...(n && { nasc: n }), ...(s && { sexo: s }), ...(kt >= 0 && /^group|^grupo/i.test(txt(x[kt])) && { grupo: true }), ...(kv >= 0 && /^(dead|mort)/i.test(txt(x[kv])) && { morto: true }) }; };
    const l = linhas.slice(cab + 1).filter(x => txt(x[kr]) || txt(x[ki])).map(x => {
      const i = kn < 0 ? "" : dentro(txt(x[kn])), a = ka < 0 ? "" : dentro(txt(x[ka])), kg = kp < 0 ? 0 : quilos(x[kp], ku < 0 ? "kg" : x[ku]), em = kg && kd >= 0 ? dia(x[kd]) : "";
      return { especie: ke < 0 ? "" : txt(x[ke]), recinto: txt(x[kr]), meses: kb >= 0 && !txt(x[kb]) && !idade(txt(x[ki])) ? null : idade(txt(x[ki])), ...(i && { i }), ...(a && { a }), ...(kg && { kg }), ...(em && { em }), ...extras(x) };
    });
    if (!l.length) throw new Error("O relatório não tem nenhum animal."); return l;
  }
  // Nome curto do recinto: "X1 (SETOR 10)" vira "Setor 10"; códigos como R-04 ficam como estão.
  function nome(z) {
    const n = /\(([^()]+)\)\s*$/.exec(z)?.[1].trim() || z;
    return n !== n.toUpperCase() ? n : n.toLowerCase().replace(/[a-zà-ÿ]+/g, (w, k) => k && /^(d[aeo]s?|e)$/.test(w) ? w : w.length > 2 ? w[0].toUpperCase() + w.slice(1) : w.toUpperCase());
  }
  // O mesmo recinto escrito de outro jeito: R05, R-05 e r 5.
  const chave = r => limpa(r).replace(/[^a-z0-9]+/g, " ").replace(/([a-z])(\d)/g, "$1 $2").trim().split(" ").map(p => /^\d+$/.test(p) ? String(+p) : p).join(" ");
  // Animais por recinto (l: quais são), a partir da idade mínima em meses. Sem idade no relatório, o animal conta: na dúvida, para mais.
  function conta(l, min) {
    const r = new Map(), fora = new Map(), soma = (m, z, a) => m.set(z, [...(m.get(z) || []), a]);
    l.forEach(a => soma(a.meses != null && a.meses < min ? fora : r, a.recinto || "Sem recinto", a));
    const c = (a, b) => nome(a.z).localeCompare(nome(b.z), "pt", { numeric: true }), lista = m => [...m].map(([z, l]) => ({ z, n: l.length, l })).sort(c);
    return { recintos: lista(r), jovens: lista(fora), semIdade: l.filter(a => a.meses == null).length };
  }
  return { ler, conta, nome, chave };
})();
