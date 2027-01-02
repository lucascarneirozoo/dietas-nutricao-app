"use strict";
// A instituição que usa o sistema: o nome e a logo, escolhidos em Configurações, na mesma tela das pessoas (acesso.js). Ficam em destaque no alto das páginas, das fichas e de tudo o que é impresso, e na imagem dos pedidos.
// O Bradypus, que é o sistema, aparece de forma discreta e só nas telas. Nada que é impresso ou enviado para uso na instituição (fichas, folhas, pedidos) o menciona (Lucas, 26/12/2026, 15h47). Por isso ele também não está no título de index.html e preparo.html, que o navegador põe no papel e no nome do PDF.
// Na página, <img class="inst"> recebe a logo e <span class="instN">, o nome. O nome aparece se não há logo ou, com a classe "sempre", junto dela.
// Fica em "Instituicao.json", na pasta "Dietas", porque a bancada só lê essa pasta: { versao: 1, nome, logo: a imagem em data:, ou "" para nenhuma, data }. O arquivo não tem [id] no nome, para não ser confundido com uma dieta. O app não traz nenhuma instituição pronta: enquanto falta a logo, o responsável técnico vê no alto da página o espaço para inserir (class="instV"), que nunca vai para o papel.
const Instituicao = (() => {
  const ARQUIVO = "Instituicao.json", LARG = 480, ALT = 240, LIMITE = 2e5;
  const ler = leitura("instituicao", {}), nome = () => ler().nome || "", logo = () => ler().logo || "", alt = () => nome() || "Logo da instituição";
  let pode = false; // só o responsável técnico, e onde dá para abrir Configurações
  function convida(sim) { pode = sim; aplica(); }
  function aplica() {
    document.querySelectorAll("img.inst").forEach(i => { const s = logo(); i.hidden = !s; i.alt = alt(); if (s && i.getAttribute("src") !== s) i.src = s; });
    document.querySelectorAll(".instN").forEach(e => { e.textContent = nome(); e.hidden = !nome() || !!logo() && !e.classList.contains("sempre"); });
    document.querySelectorAll(".instV").forEach(e => { e.hidden = !pode || !!logo(); });
  }
  const img = () => logo() ? el("img", { src: logo(), alt: alt() }) : null;
  // O começo do cabeçalho de toda folha impressa.
  const cabeca = () => el("div", { cls: "finst" }, img(), nome() ? el("b", {}, nome()) : null);
  // Quem assina os pedidos: "Nutrição Animal, Zoológico Tal".
  const assina = () => ["Nutrição Animal", nome()].filter(Boolean).join(", ");
  // Para desenhar na imagem dos pedidos: a do alto da página, que já está carregada.
  const naTela = () => logo() ? $("header img.inst") : null;

  /* ---------- pasta de dados ---------- */
  const campos = c => ({ nome: c.nome, logo: c.logo }), limite = 60;
  const valida = l => l === undefined || l === "" || typeof l === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(l);
  const conteudo = () => JSON.stringify({ versao: 1, ...campos(ler()), data: ler().data });
  const paraComum = () => ler().data && !ler().pend ? conteudo() : ""; // a cópia para os outros módulos (nuvem.js)
  // Vale o que foi alterado por último. O campo que nunca foi preenchido neste aparelho vem sempre da pasta, para não apagar o de lá.
  function junta(la, tag) {
    if (!la || !valida(la.logo) || la.nome !== undefined && typeof la.nome !== "string") throw new Error("formato");
    const c = ler(); guarda.exige("instituicao", c.pend && (c.data || "") > (la.data || "") ? { ...c, nome: c.nome ?? la.nome, logo: c.logo ?? la.logo, tag } : { ...campos(la), data: la.data, tag }); aplica();
  }
  function enviado(texto, tag) { guarda.exige("instituicao", { ...ler(), tag, pend: conteudo() !== texto }); }
  function grava(o) {
    if (!guarda.por("instituicao", { ...ler(), ...o, data: new Date().toISOString(), pend: true })) return false;
    aplica(); Nuvem.sincronizar(); pedeDesenho(); return true;
  }

  /* ---------- a imagem escolhida ---------- */
  // Diminui para o tamanho em que é usada e tira a margem vazia, transparente ou branca, que deixaria a logo miúda.
  async function prepara(arquivo) {
    const url = URL.createObjectURL(arquivo), im = new Image(); im.src = url;
    try { await im.decode(); } finally { URL.revokeObjectURL(url); }
    const w0 = im.naturalWidth, h0 = im.naturalHeight; if (!w0 || !h0) throw new Error("sem tamanho");
    const k = Math.min(1, 1600 / Math.max(w0, h0)), a = el("canvas", { width: Math.max(1, Math.round(w0 * k)), height: Math.max(1, Math.round(h0 * k)) }), c = a.getContext("2d", { willReadFrequently: true });
    c.imageSmoothingQuality = "high"; c.drawImage(im, 0, 0, a.width, a.height);
    const p = c.getImageData(0, 0, a.width, a.height).data; let x0 = a.width, y0 = a.height, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < a.height; y++) for (let x = 0; x < a.width; x++, i += 4) if (p[i + 3] > 12 && Math.min(p[i], p[i + 1], p[i + 2]) < 244) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) throw new Error("vazia"); // toda branca ou transparente: não apareceria na página
    const w = x1 - x0 + 1, h = y1 - y0 + 1, q = Math.min(1, LARG / w, ALT / h), b = el("canvas", { width: Math.max(1, Math.round(w * q)), height: Math.max(1, Math.round(h * q)) }), d = b.getContext("2d");
    d.imageSmoothingQuality = "high"; d.drawImage(a, x0, y0, w, h, 0, 0, b.width, b.height);
    const png = b.toDataURL("image/png"); return png.length <= LIMITE ? png : b.toDataURL("image/webp", .9); // o Safari não grava webp e devolve png, que também serve
  }

  /* ---------- em Configurações, no alto da tela das pessoas ---------- */
  const resumo = () => nome() || logo() ? [nome() || "Sem nome", !logo() && "sem logo"].filter(Boolean).join(", ") + "." : "Falta o nome e a logo da instituição.";
  // Troca só a si mesmo, para não apagar o que a pessoa já escreveu no resto da tela.
  function quadro(recado) {
    const antes = campos(ler()), aviso = el("div", { cls: "recado", role: "status" }, recado), falhou = "Não consegui guardar neste navegador. Nada mudou.";
    const tela = r => cx.replaceWith(quadro(r)), troca = (o, t) => tela(grava(o) ? [t + " ", el("button", { cls: "lnk", onclick: () => tela(grava(antes) ? "Voltou como estava." : falhou) }, "Desfazer")] : falhou);
    async function escolhe(f) {
      if (!f) return; aviso.replaceChildren("Preparando a imagem…"); let l;
      try { l = await prepara(f); } catch (e) { console.warn("logo", e); return aviso.replaceChildren(e.message === "vazia" ? "Esta imagem é toda branca e não apareceria no papel. Escolha outra." : "Não consegui abrir este arquivo. Use uma imagem PNG ou JPG."); }
      troca({ logo: l }, "Logo trocada.");
    }
    const inp = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml", cls: "hidden", "aria-label": "Imagem da logo", onchange: e => escolhe(e.target.files[0]) });
    const n = el("input", { cls: "sel", id: "instNome", value: nome(), autocomplete: "off", maxlength: limite, placeholder: "Nome da instituição" });
    const salvaNome = e => { e.preventDefault(); const v = n.value.trim().replace(/\s+/g, " "); if (v !== nome()) troca({ nome: v }, v ? "Nome salvo." : "Nome retirado."); };
    const cx = el("div", { cls: "telaInst" }, el("h3", {}, "Instituição"), el("p", { cls: "muted" }, "Aparece em destaque nas fichas, nas impressões e nos pedidos, em todos os aparelhos."), aviso,
      el("label", { for: "instNome" }, "Nome"), el("form", { cls: "marca setor", onsubmit: salvaNome }, n, el("button", { cls: "btn pri" }, "Salvar nome")),
      el("b", {}, "Logo"), el("div", { cls: "verLogo" }, img() || el("span", { cls: "muted" }, "Nenhuma logo")),
      el("div", { cls: "botoes" }, el("button", { cls: "btn pri", onclick: () => inp.click() }, logo() ? "Trocar imagem" : "Escolher imagem"), logo() ? el("button", { cls: "btn", onclick: () => troca({ logo: "" }, "Logo retirada.") }, "Tirar") : null), inp);
    return cx;
  }
  aplica(); addEventListener("storage", aplica); // a página inicial fica aberta enquanto a logo muda em outra aba
  return { ARQUIVO, img, cabeca, assina, naTela, convida, quadro, resumo, conteudo, paraComum, junta, enviado, pend: () => !!ler().pend, tag: () => ler().tag };
})();
