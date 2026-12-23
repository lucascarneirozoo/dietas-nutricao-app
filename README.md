# Dietas · Nutrição Animal

App de formulação de dietas do setor de Nutrição Animal. Funciona sem internet, no computador e no celular.

- `index.html` e `app.js`: a tela
- `motor.js`: os cálculos, iguais aos da planilha de formulação
- `leitor.js`: lê o Banco de alimentos (.xlsm) no próprio navegador
- `nuvem.js`: login Microsoft e troca de arquivos com a pasta de dados no OneDrive
- `marcas.js`: ligação de cada produto do Estoque com as marcas do Banco e a marca em uso (guardada em `Marcas.json`, na pasta de dados)
- `perfis.js`: categorias sugeridas em "Adicionar" (lê o `Perfis.json` da pasta de dados)
- `Especies.json`, na pasta de dados: espécie das dietas que vieram das fichas, usada na busca da lista, e bancada sugerida para cada uma (`bancadas`), que vale até a dieta ser salva com a dela. As dietas salvas pelo app guardam a própria espécie
- `sw.js` e `manifest.webmanifest`: uso sem internet. Ao publicar uma versão nova, mude o número em `VERSAO`, no `sw.js`

**O Banco de alimentos e as fichas não ficam neste repositório.** Eles ficam na pasta `Nutri SP/Sistema formulação SP` do OneDrive: o app lê o arquivo mais recente cujo nome começa com "Banco" e guarda cada dieta em um arquivo na subpasta `Dietas`. As dietas fora de uso ficam na subpasta `Dietas descontinuadas`: o botão "Tirar de uso" move o arquivo de uma pasta para a outra.

Campos da dieta para as futuras fichas de preparo e a ligação com o Estoque: `bancada` (uma das opções de `BANCADAS`, no `app.js`, ou vazio) e `vet` (`true` quando o animal está na Veterinária e tem prioridade no preparo).

O login usa o mesmo registro do app de Estoque no Entra. O endereço `https://lucascarneirozoo.github.io/dietas-nutricao-app/` precisa estar na lista de URIs de redirecionamento (plataforma SPA) desse registro.

Regra do setor: na dúvida, errar para mais. As quantidades são sempre arredondadas para cima.
