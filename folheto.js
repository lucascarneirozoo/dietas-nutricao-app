"use strict";
// A imagem de um pedido, para o WhatsApp, com os botões de copiar, salvar e enviar. Usada no pedido de capins (pedido.js) e no de hortifrúti (pedido-feira.js).
// O app não envia nada sozinho: a pessoa cola a imagem na conversa ou escolhe a conversa no celular.
// modelo: { titulo, sub, blocos: [{ t, uso, vazio: o que dizer sem itens, l: [{ nome, nota, q, sub, cx: [caixas, peso da caixa] }] }], total: { t, l: [[nome, quantidade]] }, obs, pe, baixa: linhas mais baixas, para listas compridas }. Se algum item tem cx, as caixas ganham uma coluna, e a quantidade fica ao lado.
const Folheto = (() => {
  const LARG = 1080, M = 56, VERDE = "#30582F", OLIVA = "#767E45", CLARO = "#EEF0E1", CINZA = "#55604F", ESCURO = "#1E2A1D";
  function desenha(cv, m) {
    const c = cv.getContext("2d"), F = (t, n = 400) => { c.font = `${n} ${t}px "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif`; };
    const quebra = (t, w) => t.split("\n").flatMap(par => { const r = [""]; par.split(/\s+/).forEach(s => { const v = r.at(-1) ? r.at(-1) + " " + s : s; if (c.measureText(v).width > w && r.at(-1)) r.push(s); else r[r.length - 1] = v; }); return r; });
    // Na lista comprida, só a linha com nota precisa da altura toda.
    const temCx = m.blocos.some(b => b.l.some(x => x.cx)), dirQ = LARG - M - 28 - (temCx ? 270 : 0), alta = x => !m.baixa || x.nota || x.sub, alto = x => alta(x) ? 104 : x.cx ? 88 : 66;
    // Duas passadas: a primeira só mede a altura.
    const passa = pinta => {
      let y = 0; const caixa = (x, y, w, h, cor, r = 0) => { if (!pinta) return; c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }, diz = (t, x, y, cor, al = "left") => { if (!pinta) return; c.fillStyle = cor; c.textAlign = al; c.fillText(t, x, y); };
      caixa(0, 0, LARG, cv.height, "#fff"); const logo = document.querySelector("header img"); if (pinta && logo?.naturalWidth) c.drawImage(logo, LARG - M - 146, 34, 146, 146 * logo.naturalHeight / logo.naturalWidth);
      F(58, 800); diz(m.titulo, M, 92, VERDE); F(36, 600); diz(m.sub, M, 142, OLIVA); y = 176;
      m.blocos.forEach(b => {
        const h = 80 + (b.l.length ? b.l.reduce((s, x) => s + alto(x), 0) : 76); caixa(M, y, LARG - 2 * M, h, CLARO, 18); caixa(M, y, LARG - 2 * M, 80, VERDE, [18, 18, 0, 0]);
        F(38, 800); diz(b.t, M + 28, y + 53, "#fff"); if (b.uso) { F(27); diz(b.uso, LARG - M - 28, y + 51, "#fff", "right"); } y += 80;
        if (!b.l.length) { F(32, 600); diz(b.vazio, M + 28, y + 49, CINZA); y += 76; }
        b.l.forEach((x, k) => {
          if (k) caixa(M + 28, y, LARG - 2 * M - 56, 2, "#C9CEBB"); F(36, 600); const tt = quebra(x.nome, temCx ? 420 : 560), a = alta(x), meio = y + alto(x) / 2;
          tt.slice(0, x.nota || !a ? 1 : 2).forEach((t, n, v) => diz(t, M + 28, y + (x.nota ? 48 : !a ? alto(x) / 2 + 13 : v.length > 1 ? 46 + n * 38 : 64), ESCURO));
          if (x.nota) { F(26, 600); const v = quebra(x.nota, temCx ? 660 : 600); diz(v[0] + (v.length > 1 ? "…" : ""), M + 28, y + 86, OLIVA); }
          F(m.baixa ? 40 : 46, 800); diz(x.q, dirQ, y + (a ? m.baixa ? 48 : 54 : alto(x) / 2 + 14), VERDE, "right"); if (x.cx) { F(40, 800); diz(x.cx[0], LARG - M - 28, meio + 2, VERDE, "right"); F(25); diz(x.cx[1], LARG - M - 28, meio + 32, CINZA, "right"); } else if (temCx) { F(30); diz("–", LARG - M - 28, meio + 11, CINZA, "right"); } if (x.sub) { F(27); diz(x.sub, dirQ, y + 88, CINZA, "right"); } y += alto(x);
        });
        y += 22;
      });
      const t = m.total.l; if (t.length) { F(32, 800); diz(m.total.t, M, y + 42, VERDE); y += 58; t.forEach(([n, q]) => { F(30); diz(n, M, y + 32, ESCURO); F(30, 700); diz(q, LARG - M, y + 32, ESCURO, "right"); y += 46; }); }
      if (m.obs) { F(30, 600); const l = quebra(m.obs, LARG - 2 * M - 56), h = l.length * 40 + 66; y += 18; caixa(M, y, LARG - 2 * M, h, "#FFF4D6", 14); F(26, 800); diz("Observação", M + 28, y + 40, "#6B5200"); F(30, 600); l.forEach((x, k) => diz(x, M + 28, y + 80 + k * 40, ESCURO)); y += h; }
      F(24); diz(`Nutrição Animal. Pedido de ${new Date().toLocaleDateString("pt-BR")}. ${m.pe || ""}`, M, y + 54, CINZA); return y + 86;
    };
    cv.width = LARG; cv.height = 10; cv.height = passa(false); passa(true);
  }
  // A coluna da imagem: { no: o que vai na tela, redesenha }. modelo e texto são funções, para valer o que está escrito na hora.
  function cria(modelo, texto, nome) {
    const cv = el("canvas", { cls: "pdImg", role: "img", "aria-label": "Imagem do pedido" }), redesenha = () => desenha(cv, modelo()); redesenha();
    const logo = document.querySelector("header img"); if (logo && !logo.complete) logo.addEventListener("load", redesenha, { once: true });
    const png = () => new Promise((ok, erro) => cv.toBlob(b => b ? ok(b) : erro(new Error("imagem")), "image/png"));
    const salva = async () => { const a = el("a", { href: URL.createObjectURL(await png()), download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); };
    const copia = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]); toast("Imagem copiada. No WhatsApp, abra a conversa e cole com Ctrl + V."); } catch { await salva(); toast("Não consegui copiar. A imagem foi salva em Downloads."); } };
    const envia = async () => { try { await navigator.share({ files: [new File([await png()], nome, { type: "image/png" })] }); } catch (e) { if (e.name !== "AbortError") { await salva(); toast("Não consegui abrir o WhatsApp. A imagem foi salva em Downloads."); } } };
    const copiaTexto = async () => { try { await navigator.clipboard.writeText(texto()); toast("Texto copiado. No WhatsApp, abra a conversa e cole."); } catch { toast("Não consegui copiar o texto."); } };
    const celular = matchMedia("(pointer:coarse)").matches && !!navigator.canShare?.({ files: [new File([""], nome, { type: "image/png" })] });
    return { redesenha, no: el("div", { cls: "pdV" }, el("div", { cls: "pdB" }, el("button", { cls: "btn pri", onclick: celular ? envia : copia }, celular ? "Enviar pelo WhatsApp" : "Copiar imagem"), el("button", { cls: "btn", onclick: salva }, "Salvar imagem"), el("button", { cls: "btn", onclick: copiaTexto }, "Copiar texto")), cv) };
  }
  return { cria };
})();
