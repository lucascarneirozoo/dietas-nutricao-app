# Dietas · Nutrição Animal

App de formulação de dietas do setor de Nutrição Animal. Funciona sem internet, no computador e no celular.

- `index.html` e `app.js`: a tela de formulação
- `preparo.html` e `preparo.js`: as fichas de preparo do dia, por bancada, para o tablet da cozinha. Feita para tablet de 10,9 polegadas, deitado, com uma coluna por horário de preparo. Anterior, Próxima e os dados do animal ficam no alto. A dieta inteira fica em uma tela, com a mesma letra em todas; só a altura da linha muda. Passar para a próxima marca a ficha como pronta; a Lista mostra as que faltam, onde parou, e abre qualquer uma fora da ordem. No alto dela, as refeições inteiras prontas de ontem, para separar para expedição, em Dietas manhã e Dietas tarde (corte ao meio-dia, pela hora de preparo), com Achei e Não achei. O que não foi achado vira "Preparar agora": a porção do dia entra na frente, e a sequência volta para onde parou. Na ordem vêm primeiro as dietas com preparo no próprio dia, pela hora dele; as que são só para adiantar ficam por último. As marcas ficam só no aparelho e recomeçam a cada dia. Só lê a pasta `Dietas`
- `impressao.js`: a tela Imprimir das fichas de preparo, para o computador ligado à impressora. Folha do dia (prontas de ontem, sequência e o que adiantar), só o que mudou desde a última impressão daquele computador, com a lista do que retirar da pasta, e todas as fichas. O registro do que foi impresso fica só no aparelho, depois da confirmação de quem imprimiu
- `liberacao.js`: a etapa 4 da formulação, que libera a ficha para a bancada
- `historico.js`: o histórico de atualizações, depois da etapa 4. Cada liberação para a bancada é comparada com a anterior e vira um registro; o que foi salvo e não liberado não entra. O responsável técnico pode alterar um registro, e o original fica guardado. Os campos `historico`, `ref` e `alt` ficam no arquivo da dieta (formato no começo do arquivo)
- `Fichas antigas.json`, na pasta de dados: as atualizações escritas nas fichas antigas, só para leitura. As alterações apontam para a posição de cada registro: não mude a ordem nem retire linhas
- `ficha.js` e `ficha.css`: montagem da ficha e folha A4, usadas nas duas telas. `base.js`: funções pequenas das duas
- `motor.js`: os cálculos, iguais aos da planilha de formulação
- `recintos.js`: a dieta que vai para mais de um recinto (campo `recintos`), com a lista, a conferência com o relatório do plantel e o envio direto para a bancada quando só muda o número de animais
- `plantel.js`: lê o relatório do sistema de plantel (.xls ou .xlsx), no próprio navegador, e conta os animais por recinto a partir de uma idade mínima. O relatório não é guardado
- `leitor.js`: lê o Banco de alimentos (.xlsm) no próprio navegador
- `nuvem.js`: login Microsoft e troca de arquivos com a pasta de dados no OneDrive
- Alimento que muda de nome no Banco: acrescente em `RENOMEADOS`, no `base.js`. O Banco, as dietas e as marcas com o nome antigo passam a ser lidos com o novo
- `marcas.js`: ligação de cada produto do Estoque com as marcas do Banco e a marca em uso (guardada em `Marcas.json`, na pasta de dados)
- `ajustes.js`: o botão Configurações, que junta os setores de entrega, as rações em uso e a troca do Banco. Os setores ficam em `Configuracoes.json`, na pasta de dados (criado na primeira mudança; sem ele, vale a lista do começo do `ajustes.js`). Na dieta e nos recintos o setor é escolhido nessa lista. Setor antigo que não está nela continua escrito e aparece como "fora da lista", com um filtro em Minhas dietas. Mudar o nome de um setor troca em todas as dietas e nas fichas já liberadas, sem liberar de novo, com registro no histórico
- `padroes.js`: as dietas padrão, modelos sem animal nem recinto para começar uma dieta nova. Ficam em `Dietas-padrao.json`, na pasta de dados, e não entram em Minhas dietas, na bancada nem no histórico. A dieta nova é independente da padrão e guarda só de onde veio (`origem`)
- `perfis.js`: categorias sugeridas em "Adicionar" (lê o `Perfis.json` da pasta de dados)
- `Especies.json`, na pasta de dados: espécie das dietas que vieram das fichas, usada na busca da lista, e bancada sugerida para cada uma (`bancadas`), que vale até a dieta ser salva com a dela. As dietas salvas pelo app guardam a própria espécie
- `sw.js` e `manifest.webmanifest`: uso sem internet. Ao publicar uma versão nova, mude o número em `VERSAO`, no `sw.js`

**O Banco de alimentos e as fichas não ficam neste repositório.** Eles ficam na pasta `Nutri SP/Sistema formulação SP` do OneDrive: o app lê o arquivo mais recente cujo nome começa com "Banco" e guarda cada dieta em um arquivo na subpasta `Dietas`. As dietas fora de uso ficam na subpasta `Dietas descontinuadas`: o botão "Tirar de uso" move o arquivo de uma pasta para a outra.

**Fichas de preparo.** Ao liberar, o app grava na própria dieta o campo `ficha`, com as quantidades já calculadas (formato no começo do `ficha.js`). A bancada só vê a ficha liberada das dietas em uso; mudanças na dieta só chegam lá quando ela é liberada de novo. O que o formulador marca para preparar na véspera (`vespera`, por item em cada refeição) aparece na ficha do dia anterior, em "Adiantar para amanhã". O tablet pode usar uma conta Microsoft própria: compartilhe com ela a pasta `Dietas`, só para leitura, e cole o link no tablet na primeira vez. O link fica guardado no aparelho, nunca neste repositório.

**Uma dieta em vários recintos.** O formulador marca "Esta dieta vai para mais de um recinto". A dieta é calculada para 1 animal, sem arredondar, e guarda `recintos: [{ r, n, setor, obs, z }]` (nome, número de animais, setor, observação e nome no relatório). Setor é onde a cozinha deixa a dieta para os tratadores: só é guardado no recinto quando é diferente do da dieta. Na bancada, cada número de animais tem a sua ficha (`Ficha.separa`), uma logo após a outra, com as caixas de cada setor embaixo; o papel leva até três por folha ou, se algum item muda com o dia, uma ou duas, com a tabela de segunda a domingo. Leva também `animais: 1` e `recinto` vazio. `plantel` guarda a espécie, a idade mínima e a data do último relatório; `porAnimal`, na refeição, é uma vasilha por animal. Na ficha, cada item leva o ideal por animal (`a`) e o passo da balança (`s`), e a porção de cada recinto é calculada na hora de mostrar, sempre para cima. Por isso, quando só muda a lista de recintos, a ficha da bancada é atualizada ao salvar, sem liberar de novo, com registro no histórico e a data em `ficha.rec`. Dietas de um recinto só não têm esses campos e continuam como antes.

Campos da dieta para a bancada e a ligação com o Estoque: `bancada` (uma das opções de `BANCADAS`, no `app.js`, ou vazio) e `vet` (`true` quando o animal está na Veterinária e tem prioridade no preparo).

O login usa o mesmo registro do app de Estoque no Entra. O endereço `https://lucascarneirozoo.github.io/dietas-nutricao-app/` precisa estar na lista de URIs de redirecionamento (plataforma SPA) desse registro.

Regra do setor: na dúvida, errar para mais. As quantidades são sempre arredondadas para cima.

**Versão nova.** Ao publicar, mude o número em `sw.js`. O app aberto guarda a versão nova e mostra "Versão nova do app: Atualizar" (`Versao`, em `base.js`). Com uma ficha de preparo aberta, fica só um ponto no Menu. O tablet que passa a noite ligado se atualiza sozinho na virada do dia.
