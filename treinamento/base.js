"use strict";
// Aparelho com o sw.js anterior à v85: ele mostra a Formulação em qualquer endereço desta pasta, também no do treinamento, e ela pede este arquivo no lugar do base.js dela.
// Aqui a tela só espera a versão nova do sw.js, que deixa o treinamento passar, e abre de novo. As páginas de treinamento não usam este arquivo. Pode ser apagado quando nenhum aparelho tiver a versão antiga.
window.stop();
document.documentElement.innerHTML = '<body style="margin:0;display:grid;place-items:center;min-height:100vh;font:22px system-ui,sans-serif;color:#30582F;background:#F6F7F2;text-align:center"><p>Abrindo o treinamento…</p></body>';
(async () => {
  const vai = () => location.reload(), n = +sessionStorage.getItem("treino.voltas") || 0; if (n > 5) return document.querySelector("p").append(" Feche e abra de novo.");
  sessionStorage.setItem("treino.voltas", n + 1); navigator.serviceWorker.addEventListener("controllerchange", () => setTimeout(vai, 300)); setTimeout(vai, 8000);
  (await navigator.serviceWorker.getRegistration())?.update();
})();
