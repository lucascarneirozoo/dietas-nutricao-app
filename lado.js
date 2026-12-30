"use strict";
// Esta página aberta como uma das metades de Comparar dietas (comparar.js): é a Formulação inteira, sem o cabeçalho, em um quadro de index.html?lado=0 ou 1.
// Só a página de fora fala com o OneDrive. As dietas salvas são as mesmas (memória do navegador); o rascunho de cada metade fica só aqui, para não se misturar com o da página de fora.
// Lado é null quando a página está aberta normalmente.
const Lado = (() => {
  const n = new URLSearchParams(location.search).get("lado"); let pai = null;
  try { pai = window.parent !== window && ["0", "1"].includes(n) && window.parent.CompararPai || null; } catch { /* dentro de outro site: página normal */ }
  if (!pai) return null;
  const { por, ler } = guarda, ini = pai.inicio(+n); let rascunho = ini.d, vista = null;
  guarda.por = (k, v) => k === "rascunho" ? (rascunho = v, true) : por(k, v);
  guarda.ler = (k, p) => k === "rascunho" ? rascunho ?? p : k === "banco" ? pai.banco() ?? p : ler(k, p);
  document.documentElement.classList.add("lado");

  // A dieta daqui mudou na lista guardada: veio do OneDrive, da outra metade ou de outra aba. O mesmo que a página normal faz ao receber (ponte.recebida).
  const versao = s => [s.data, !!s.fora, s.ficha?.liberada].join("|");
  function lista() {
    const s = olhaSalva(D.id); if (!s || D.padrao || versao(s) === vista) return pedeDesenho();
    if (!sujo) return abre(s);
    vista = versao(s); D.fora = !!s.fora; if (s.ficha) D.ficha = structuredClone(s.ficha); else delete D.ficha; pedeDesenho(); toast("Esta dieta foi alterada em outro lugar. As suas mudanças continuam aqui.");
  }
  addEventListener("storage", e => {
    if (e.key === "dietas.lista") lista();
    else if (e.key === "dietas.alimentos") Alimentos.refaz();
    else if (/^dietas\.(config|marcas|medidas|padroes|perfis|especies|usuarios)$/.test(e.key)) pedeDesenho();
  });
  return {
    nuvem: { ...pai.nuvem, iniciar() {} }, sujo: ini.sujo,
    // Antes de abrir outra dieta aqui. A mesma dieta não abre dos dois lados: uma metade apagaria o que a outra salvou.
    pode(id) { if (pai.troca(+n, D.id, id)) return true; toast("Esta dieta já está aberta do outro lado. Para comparar com uma mudança, use “Copiar a atual”."); return false; },
    desenhou() { if (!sujo) { const s = olhaSalva(D.id); vista = s ? versao(s) : null; } pai.desenhou(+n); },
    pronto() { pai.entra(+n, { dieta: () => D, sujo: () => sujo && !!D.itens.length, salvar: () => salvar(), lista: () => verLista(), banco: b => { prepara(b); pedeDesenho(); } }); if (!ini.d) verLista(); }
  };
})();
