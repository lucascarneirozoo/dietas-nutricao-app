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
const guarda = { ler(k, p) { try { return JSON.parse(localStorage.getItem("dietas." + k)) ?? p; } catch { return p; } }, por(k, v) { try { localStorage.setItem("dietas." + k, JSON.stringify(v)); return true; } catch { return false; } } };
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
