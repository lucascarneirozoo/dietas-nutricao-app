"use strict";
// Funções pequenas usadas pela formulação (index.html) e pelas fichas de preparo (preparo.html).
const $ = s => document.querySelector(s);
const el = (t, a = {}, ...f) => {
  const e = document.createElement(t);
  for (const k in a) { if (k.startsWith("on")) e.addEventListener(k.slice(2), a[k]); else if (k === "cls") e.className = a[k]; else if (k === "style") e.style.cssText = a[k]; else if (a[k] === true) e.setAttribute(k, ""); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k]); }
  e.append(...f.flat(Infinity).filter(x => x != null && x !== false)); return e;
};
const formatos = {}; // criar um formato de número custa caro, e a tela escreve centenas deles
const nf = (v, d = 0) => typeof v !== "number" ? v.toLocaleString("pt-BR", { maximumFractionDigits: d }) : (formatos[d] ||= new Intl.NumberFormat("pt-BR", { maximumFractionDigits: d })).format(v);
const lerNum = t => { const s = String(t).trim(), n = parseFloat(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s); return isFinite(n) ? n : 0; };
const peso = (g, p) => g >= 1000 ? nf(g / 1000, 3) + " kg" : nf(g, p && p < 1 ? 2 : 0) + " g";
// O que fica guardado neste navegador. por responde se conseguiu guardar. exige é para o que não pode se perder: sem espaço, interrompe quem chamou, com um erro que tem cheia: true.
// falta: o que não coube na última tentativa. aoFaltar avisa a tela quando isso muda (app.js).
const guarda = {
  falta: new Set(), aoFaltar: null,
  ler(k, p) { try { return JSON.parse(localStorage.getItem("dietas." + k)) ?? p; } catch { return p; } },
  por(k, v) {
    let coube = true; try { localStorage.setItem("dietas." + k, JSON.stringify(v)); } catch { coube = false; }
    if (guarda.falta.has(k) === coube) { coube ? guarda.falta.delete(k) : guarda.falta.add(k); guarda.aoFaltar?.(); }
    return coube;
  },
  exige(k, v) { if (!guarda.por(k, v)) { const e = new Error("sem espaço no navegador: " + k); e.cheia = true; throw e; } return true; }
};
// O mesmo que guarda.ler, sem montar tudo de novo enquanto o que está guardado não muda. Confere o texto a cada leitura, porque outra aba pode ter gravado.
// SÓ PARA LEITURA: quem chama recebe sempre os mesmos objetos. Para alterar, use guarda.ler.
// f (opcional): prepara o que foi lido, e o resultado também fica pronto. Cada uso guarda o seu: const x = leitura("marcas", {}, m => …), e depois x().
const leitura = (k, p, f = x => x) => {
  let texto, pronto, tem = false;
  return () => { let t = null; try { t = localStorage.getItem("dietas." + k); } catch { /* sem memória no navegador: vale p */ } if (!tem || t !== texto) { pronto = f(guarda.ler(k, p)); texto = t; tem = true; } return pronto; };
};
// Alimentos que mudaram de nome (é o mesmo produto). O Banco, as dietas e as marcas que ainda trazem o nome antigo são lidos com o novo.
const RENOMEADOS = { "Mazuri® Girafa": "Mazuri Wild Herbivore" };
const nomeAtual = a => RENOMEADOS[a] || a;
const esperaTxt = (dietas, alimentos) => [dietas && (dietas > 1 ? dietas + " dietas" : "1 dieta"), alimentos && (alimentos > 1 ? alimentos + " alimentos novos" : "1 alimento novo")].filter(Boolean).join(" e ") + " esperando aprovação";
const diaTxt = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const nDia = d => (d.getDay() + 6) % 7; // 0: segunda
const limpa = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Desenhos (ícones) e os botões de Fechar e Voltar, iguais em todas as telas: Fechar sempre no alto, à direita; Voltar no alto, à esquerda, com o nome de onde volta.
const ICONES = {
  inicio: "M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10",
  formulacao: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9",
  preparo: "M9 4H6a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-3M9 3h6v3H9zM8.5 13l2.5 2.5 4.5-5",
  estoque: "M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9",
  painel: "M5 20v-8M11 20V4M17 20v-11M3 20h18",
  config: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  dietas: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  salvar: "M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7",
  comparar: "M4 5h6v14H4zM14 5h6v14h-6z",
  fechar: "M6 6l12 12M18 6 6 18", voltar: "M15 5l-7 7 7 7", seta: "M9 5l7 7-7 7",
  imprimir: "M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z",
  trocar: "M4 8h15l-4-4M20 16H5l4 4",
  atualizar: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  geral: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  bancadas: "M3 10h18M5 10v10M19 10v10M8 10V8a4 4 0 0 1 8 0v2",
  entregas: "M3 6h11v11H3zM14 10h4l3 3v4h-7M6 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0",
  carnes: "M3 12c3-6 11-7 15 0-4 7-12 6-15 0zM18 12l3-4v8zM8 11h.01",
  volumosos: "M5 19c0-9 6-14 15-14 0 9-5 14-13 14M4 20l9-9",
  tratador: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  feira: "M3 10h18l-2 10H5zM8 10l4-6 4 6",
  precos: "M3 11V3h8l10 10-8 8zM7.5 7.5h.01",
  saidas: "M4 13v7h16v-7M12 3v12M7 8l5-5 5 5",
  alimento: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  modulos: "M4 4h7v7H4zM4 15h7v5H4zM15 7h5M15 12h5M15 17h5",
  conferir: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 12l2.5 2.5 4.5-5",
  plantel: "M12 12c-3 0-6 3.5-6 6a2.5 2.5 0 0 0 3 2.3c1-.3 2-.3 3-.3s2 0 3 .3A2.5 2.5 0 0 0 18 18c0-2.5-3-6-6-6zM5 9v2M9.5 4v3M14.5 4v3M19 9v2",
  pontos: "M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  balanca: "M12 4v16M7 20h10M4 7h16M6 7l-3 6a3 2.5 0 0 0 6 0zM18 7l-3 6a3 2.5 0 0 0 6 0z",
  internados: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
  instituicao: "M4 21V9l8-5 8 5v12M2 21h20M9 21v-6h6v6",
  copia: "M9 9h11v11H9zM5 15H4V4h11v1",
  banco: "M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0"
};
function icone(nome, tam = "1.15em") {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), c = document.createElementNS(ns, "path");
  for (const [n, v] of Object.entries({ viewBox: "0 0 24 24", width: tam, height: tam, fill: "none", stroke: "currentColor", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "ic" })) s.setAttribute(n, v);
  s.style.cssText = "flex:none;vertical-align:-0.2em"; c.setAttribute("d", ICONES[nome]); s.append(c); return s;
}
const comIcone = (nome, texto) => [icone(nome), " " + texto];
const botaoFechar = fecha => el("button", { cls: "btn fechar", type: "button", onclick: fecha }, comIcone("fechar", "Fechar"));
const botaoVoltar = (onde, volta) => el("button", { cls: "btn voltar", type: "button", "aria-label": "Voltar para " + onde, onclick: volta }, comIcone("voltar", onde));
// Versão nova do app: é guardada enquanto esta tela segue aberta, e o aviso aparece quando ela está pronta. Nada muda até tocar em Atualizar.
const Versao = {
  nova: false,
  aplica: () => location.reload(),
  avisa() { if (Versao.nova) return; Versao.nova = true; document.body.classList.add("temversao"); document.body.append(el("div", { cls: "versao", role: "status" }, "Versão nova do app", el("button", { onclick: Versao.aplica }, "Atualizar"))); },
  inicia() {
    const sw = navigator.serviceWorker; if (!sw || !isSecureContext || location.protocol === "file:") return;
    const tinha = !!sw.controller; sw.addEventListener("controllerchange", () => { if (tinha) Versao.avisa(); });
    sw.register("sw.js").then(r => {
      const procura = () => { if (document.visibilityState === "visible" && navigator.onLine) r.update().catch(() => {}); }; // telas que ficam abertas o dia todo
      setInterval(procura, 18e5); document.addEventListener("visibilitychange", procura);
      return sw.ready;
    }).then(r => r.active.postMessage("conferir")).catch(() => {});
  }
};
