"use strict";
// Funções pequenas usadas pela formulação (index.html) e pelas fichas de preparo (preparo.html).
const $ = s => document.querySelector(s);
const el = (t, a = {}, ...f) => {
  const e = document.createElement(t);
  for (const k in a) { if (k.startsWith("on")) e.addEventListener(k.slice(2), a[k]); else if (k === "cls") e.className = a[k]; else if (k === "style") e.style.cssText = a[k]; else if (a[k] === true) e.setAttribute(k, ""); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k]); }
  e.append(...f.flat(Infinity).filter(x => x != null && x !== false)); return e;
};
const nf = (v, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const lerNum = t => { const s = String(t).trim(), n = parseFloat(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s); return isFinite(n) ? n : 0; };
const peso = (g, p) => g >= 1000 ? nf(g / 1000, 3) + " kg" : nf(g, p && p < 1 ? 2 : 0) + " g";
const guarda = { ler(k, p) { try { return JSON.parse(localStorage.getItem("dietas." + k)) ?? p; } catch { return p; } }, por(k, v) { try { localStorage.setItem("dietas." + k, JSON.stringify(v)); return true; } catch { return false; } } };
const limpa = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
