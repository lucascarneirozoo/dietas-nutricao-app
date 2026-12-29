"use strict";
// Página inicial, para o computador: um botão grande para cada app. No celular e no tablet, o Estoque e o Preparo continuam abrindo direto, cada um pelo seu ícone. Não faz login nem baixa nada: usa o que a Formulação e o Estoque já guardaram neste aparelho (os três ficam no mesmo endereço).
// O perfil escolhe quais botões aparecem e em que ordem. Aparelho que ainda não conhece a pessoa mostra os três.
const APPS = {
  formulacao: { nome: "Formulação", diz: "Montar, conferir e liberar as dietas.", href: "./", d: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9" },
  preparo: { nome: "Preparo", diz: "As fichas do dia, por bancada.", href: "preparo.html", d: "M9 4H6a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-3M9 3h6v3H9zM8.5 13l2.5 2.5 4.5-5" },
  estoque: { nome: "Estoque", diz: "Lançar saída, entrada e contagem.", href: "../estoque-nutricao-app/", d: "M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9" }
};
const DIZ = { lider: { formulacao: "O Painel: bancadas, entregas, volumosos e hortifrúti." }, formulador: { formulacao: "Montar as dietas e pedir aprovação.", estoque: "Lançar saída e entrada." } };

// O que o Estoque guarda neste aparelho: o usuário, os lançamentos e os perfis que recebeu.
const doEstoque = k => { try { return JSON.parse(localStorage.getItem("estoqueNutricao." + k)); } catch { return null; } };
function perfilNoEstoque(e) {
  const l = doEstoque("perfis")?.pessoas || {}, n = Object.keys(l).find(x => limpa(x.trim()) === limpa((e?.usuario || "").trim())); return e?.usuario && Acesso.PERFIS[l[n]] ? l[n] : "";
}
const perfil = e => Acesso.vendo() || (guarda.ler("acesso", null) ? Acesso.real() : "") || perfilNoEstoque(e);
function mostra() {
  const e = doEstoque("v1"), p = perfil(e), pend = (e?.regs || []).filter(r => !r.exp).length;
  if (p === "preparador") return location.replace("preparo.html"); // só tem um destino: entra direto
  const pedidos = p === "rt" ? olhaPedidos() : 0, alimentos = p === "rt" ? Object.values(guarda.ler("alimentos", {}).alimentos || {}).filter(a => a.pede && !a.volta && !a.fora).length : 0;
  const nota = { formulacao: pedidos + alimentos && esperaTxt(pedidos, alimentos), estoque: pend && (pend > 1 ? pend + " lançamentos não enviados" : "1 lançamento não enviado") };
  $("#apps").replaceChildren(...(Acesso.PERFIS[p]?.abre || Object.keys(APPS)).map(k => {
    const a = APPS[k], s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), c = document.createElementNS("http://www.w3.org/2000/svg", "path");
    for (const [n, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(n, v);
    c.setAttribute("d", a.d); s.append(c);
    return el("a", { cls: "app", href: a.href, "data-app": k }, s, el("b", {}, a.nome), el("span", {}, DIZ[p]?.[k] || a.diz), nota[k] ? el("em", {}, nota[k]) : null);
  }));
  $("#config").classList.toggle("hidden", p !== "rt"); Instituicao.convida(p === "rt");
  $("#perfil").textContent = p ? "Seu perfil: " + Acesso.PERFIS[p].nome : ""; Acesso.faixa();
}
const olhaPedidos = () => guarda.ler("lista", []).filter(d => d.pedido && !d.fora).length;
mostra(); if (perfil(doEstoque("v1")) !== "preparador") try { sessionStorage.setItem("temInicio", "1"); } catch { /* sem isso, o Estoque só não mostra o botão de voltar */ }
addEventListener("pageshow", mostra); addEventListener("storage", mostra);
Versao.inicia();
