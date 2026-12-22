# Dietas · Nutrição Animal

App de formulação de dietas do setor de Nutrição Animal. Funciona sem internet, no computador e no celular.

- `index.html` e `app.js`: a tela
- `motor.js`: os cálculos, iguais aos da planilha de formulação
- `leitor.js`: lê o Banco de alimentos (.xlsm) no próprio navegador
- `sw.js` e `manifest.webmanifest`: uso sem internet. Ao publicar uma versão nova, mude o número em `VERSAO`, no `sw.js`

**O Banco de alimentos e as fichas não ficam neste repositório.** O usuário escolhe o arquivo do Banco no app.

Regra do setor: na dúvida, errar para mais. As quantidades são sempre arredondadas para cima.
