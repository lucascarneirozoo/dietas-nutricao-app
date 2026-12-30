"use strict";
// Página inicial, para o computador: um botão grande para cada app. No celular e no tablet, o Estoque e o Preparo continuam abrindo direto, cada um pelo seu ícone. Não faz login nem baixa nada: usa o que a Formulação e o Estoque já guardaram neste aparelho (os três ficam no mesmo endereço).
// O perfil escolhe quais botões aparecem e em que ordem. Aparelho que ainda não conhece a pessoa mostra os três.
const APPS = {
  formulacao: { nome: "Formulação", diz: "Montar, conferir e liberar as dietas.", href: "./" },
  painel: { nome: "Painel", diz: "O dia em números, entregas, pedidos e conferência.", href: "./#painel" },
  preparo: { nome: "Preparo", diz: "As fichas do dia, por bancada.", href: "preparo.html" },
  estoque: { nome: "Estoque", diz: "Lançar saída, entrada e contagem.", href: "../estoque-nutricao-app/" }
};
const DIZ = { formulador: { formulacao: "Montar as dietas e pedir aprovação.", estoque: "Lançar saída e entrada." } };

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
  const nota = { painel: pedidos + alimentos && esperaTxt(pedidos, alimentos), estoque: pend && (pend > 1 ? pend + " lançamentos não enviados" : "1 lançamento não enviado") };
  $("#apps").replaceChildren(...(Acesso.PERFIS[p]?.abre || Object.keys(APPS)).map(k => {
    const a = APPS[k];
    return el("a", { cls: "app", href: k === "painel" && nota.painel ? "./#conferir" : a.href, "data-app": k }, icone(k, "52"), el("b", {}, a.nome), el("span", {}, DIZ[p]?.[k] || a.diz), nota[k] ? el("em", {}, nota[k]) : null);
  }));
  $("#comparar i").replaceChildren(icone("comparar", "26")); $("#comparar").classList.toggle("hidden", !!p && p !== "rt" && p !== "formulador");
  $("#config i").replaceChildren(icone("config", "26")); $("#config").classList.toggle("hidden", p !== "rt"); Instituicao.convida(p === "rt");
  $("#perfil").textContent = p ? "Seu perfil: " + Acesso.PERFIS[p].nome : ""; Acesso.faixa();
}
const olhaPedidos = () => guarda.ler("lista", []).filter(d => d.pedido && !d.fora).length;
mostra(); if (perfil(doEstoque("v1")) !== "preparador") try { sessionStorage.setItem("temInicio", "1"); } catch { /* sem isso, o Estoque só não mostra o botão de voltar */ }
addEventListener("pageshow", mostra); addEventListener("storage", mostra);
Versao.inicia();
