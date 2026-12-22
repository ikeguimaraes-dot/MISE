# Validade automática das etiquetas

Perfil operacional de São Paulo, conferido em 13/11/2026. A tabela de referência é a Portaria CVS 5/2013, art. 34, dentro do contexto da RDC 216/2004. Os prazos pressupõem boas práticas, processamento adequado e manutenção efetiva da temperatura selecionada. A categoria descreve o estado do alimento, não apenas o ingrediente: pescado cozido difere de pescado cru; carnes temperadas/moídas diferem de cortes crus.

Fontes oficiais:

- [CVS 5/2013, art. 34, página 11 do PDF, cópia oficial da Prefeitura de Jundiaí](https://jundiai.sp.gov.br/saude/wp-content/uploads/sites/17/2017/05/PORTARIA-CVS-5-de-09.04.13-Boas-pr%C3%A1ticas-para-estabelecimentos-comerciais-de-alimentos-e-servi%C3%A7os-de-alimenta%C3%A7%C3%A3o-roteiro.pdf)
- [RDC 216/2004, itens 4.8.15–4.8.18, repositório normativo da Anvisa](https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&link=S&numeroAto=00000216&orgao=RDC%2FDC%2FANVISA%2FMS&seqAto=000&tipo=RDC&valorAno=2004)

## Perfil aplicado

| Alimento refrigerado | Máxima | Horas |
| --- | --- | --- |
| Pescado pós-cocção | 2 °C | 24 |
| Pescado cru manipulado | 2 °C | 72 |
| Preparações cárneas cruas, maionese e misturas | 4 °C | 48 |
| Carnes cruas manipuladas, frios fatiados, cozidos sem pescado, sobremesas e preparações com laticínios | 4 °C | 72 |
| Vegetais/frutas higienizados ou fracionados, sucos e polpas | 5 °C | 72 |

O agrupamento de carnes temperadas com as preparações cárneas de 48h é uma opção conservadora solicitada pelo usuário. A categoria de sobremesa inclui confeitaria com recheio/cobertura e mantém 72h a até 4 °C por solicitação do usuário; o art. 34 admite 120h a até 5 °C para certos produtos de panificação/confeitaria, mas essa ampliação não é aplicada. `laticinios` representa preparações com laticínios, não a regra genérica de leite industrializado em embalagem original.

Congelados: 0 a −5 °C = 240h; −6 a −10 °C = 480h; −11 a −18 °C = 720h; abaixo de −18 °C = 2160h. Exatamente −18 °C pertence ao prazo de 30 dias. A seleção representa a faixa efetivamente mantida pelo equipamento. Para categorias explicitamente pós-cocção, as faixas mais quentes são bloqueadas conforme o item 4.8.16 da RDC 216; existe uma opção separada de −18 °C (30 dias), além da opção abaixo de −18 °C (90 dias).

Não há prazo genérico de 30 dias em temperatura ambiente. Categorias de perecíveis continuam bloqueadas nesse método. As novas categorias de farinhas/féculas (incluindo farinha de amêndoa), oleaginosas/sementes, grãos/massas secas, açúcares, temperos secos, óleos/gorduras e chocolates/cacau não recebem os prazos de alimentos preparados. São agrupamentos operacionais, não uma declaração de estabilidade de todos os produtos incluídos. A exceção operacional para farinhas, grãos, massas e temperos secos em temperatura ambiente está descrita abaixo.

Para esses ingredientes e para ovos, exceto farinhas, grãos, massas e temperos secos em temperatura ambiente, o administrador cadastra a conservação e o prazo após abertura indicado pelo fabricante em horas. O funcionário usa os valores salvos. O servidor exige prazo positivo e finito, aplica eventual prazo menor já configurado para o produto e limita a validade pela data original quando informada. Referência: [Guia da Anvisa sobre prazos de validade](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2018/guia-orienta-sobre-prazos-de-validade-de-alimentos/).

## Farinhas, grãos, massas e temperos secos em temperatura ambiente — 25/11/2026

Por solicitação da administração, **Farinhas e féculas** (`farinhas_feculas`), **Grãos, cereais, leguminosas e massas secas** (`graos_massas_secas`, incluindo arroz cru) e **Temperos, especiarias e ervas secas** (`temperos_especiarias_secos`) com **Temperatura ambiente** recebe prazo operacional automático de **720 horas (30 dias)** a partir da manipulação, sem exigir preenchimento do prazo do fabricante. Essas categorias sugerem temperatura ambiente ao ser selecionada. Cadastro, consulta da regra e emissão usam o mesmo cálculo; a interface identifica a referência como operacional, sem atribuí-la à CVS/Anvisa. Prazos menores cadastrados e a validade original do fornecedor continuam limitando o vencimento. Outros métodos dessas categorias continuam exigindo prazo do fabricante. Produtos e etiquetas existentes não são alterados.

## Cálculo e integração

### Carrinho de impressão

Nas impressões do **admin**, o campo **Validade** mostra data e horário quando o prazo efetivo entre manipulação e vencimento é menor que 24 horas; com 24 horas ou mais, mostra apenas a data. A regra vale na emissão individual, reimpressão, carrinho e geração por grupo, tanto no navegador quanto no Bluetooth. Considera o intervalo total da etiqueta, e não o tempo restante na hora de reimprimir. O horário de vencimento permanece salvo para os controles do sistema; a manipulação continua identificada com data e horário. Outros perfis mantêm a impressão anterior.

No grupo, somente o admin vê os campos **Manipulação** e **Validade prevista / ajuste** por produto. A previsão consulta também as regras específicas cadastradas para cada produto. Alterações são validadas no servidor, registram validade original, autor e data da alteração e não podem resultar em validade anterior à manipulação ou já vencida. Gerente e funcionário não podem alterar essas datas nem enviando uma requisição direta. Depois de gerar, a seleção fica bloqueada para evitar reimpressão com dados diferentes; uma nova seleção inicia outro lote.

Na página **Etiquetas → Grupos → [grupo]**, a equipe também pode marcar os produtos diretamente, informar a quantidade de cada etiqueta e usar **Gerar grupo** no fim da lista. Unidade e responsável são definidos uma única vez. A impressão abre pelo navegador ou pelo MISE Print em um único lote, com os mesmos limites de 50 produtos e 500 cópias. Produtos sem conservação/validade padronizadas são indicados para emissão individual ou ajuste no cadastro.

`POST /api/labels/generate-group` verifica a sessão, a unidade ativa, o vínculo do responsável e se todos os produtos ainda estão ativos e pertencem ao grupo. A hora de manipulação vem do servidor; os dados e prazos vêm do cadastro e das regras centrais. O servidor valida o lote inteiro antes de um único INSERT, mantendo etiquetas anteriores. IDs estáveis são guardados por usuário/grupo na mesma aba: repetir a tentativa após perda da resposta recupera as etiquetas já salvas, sem inserir duplicatas. A recuperação verifica autoria, produto, unidade e responsável; etiquetas vencidas/finalizadas são recusadas, e não admins mantêm o limite de três horas para reimpressão. Alterar a seleção inicia um novo lote de forma explícita.

Na emissão, **Gerar e adicionar ao carrinho** salva a etiqueta pelo fluxo normal e adiciona uma cópia ao carrinho. A equipe pode navegar entre grupos e repetir a operação com outros produtos. Etiquetas já salvas também podem ser adicionadas pela prévia ou pela listagem; administradores têm esse atalho em Validades. O carrinho permite ajustar cópias, remover itens e imprimir tudo pelo navegador (uma página de 60 × 60 mm por cópia) ou pelo MISE Print (um único deep link com os comandos TSPL de todos os itens).

A seleção fica no `sessionStorage`, separada por usuário e origem, e permanece ao navegar ou recarregar a mesma aba. Aceita até 50 etiquetas diferentes e 500 cópias por lote. Adicionar o mesmo ID soma as cópias. Impressão e cancelamento não esvaziam o carrinho: a equipe confirma a saída física e usa **Limpar carrinho**. Limpar a seleção não apaga etiquetas do sistema.

`POST /api/labels/print-batch` exige sessão MISE e consulta novamente todos os IDs antes da impressão. Nome, responsável, lote, conservação e datas vêm do banco, sem recriar etiquetas ou recalcular a manipulação. Funcionários e gerentes usam apenas etiquetas ativas, ainda válidas e geradas há menos de três horas; admins preservam o acesso à reimpressão de histórico. Etiquetas inexistentes ou sem permissão bloqueiam o lote inteiro e são indicadas para remoção, sem impressão parcial. O navegador não considera o envio ao aplicativo uma confirmação física de impressão. Lotes acima do limite de tamanho do deep link devem ser reduzidos ou impressos pelo navegador.

### Exclusão por administradores

Todo usuário com sessão MISE de perfil `admin` pode apagar etiquetas de qualquer status nas telas de emissão e validades, e apagar grupos no cadastro ou no detalhe do grupo em Etiquetas. As rotas `DELETE /api/labels/[id]` e `DELETE /api/grupos/[id]` validam a sessão e o perfil no servidor; gerentes e funcionários não têm essa permissão. A interface pede confirmação antes da exclusão permanente e só atualiza a lista após confirmação do servidor. Grupos com produtos (inclusive inativos) ou subgrupos devem ter esses vínculos movidos antes da exclusão.

A categoria sanitária **Bebidas (prazo definido pelo admin)** (`bebidas`) está disponível em todos os perfis do MISE. No cadastro, selecionar a categoria comercial de bebida alcoólica ou não alcoólica sugere essa categoria sanitária. Somente o administrador define a conservação e um prazo de validade livre em horas, positivo e finito, sem teto de duração predefinido e sem exigência de prazo do fabricante. Gerentes e funcionários usam o prazo salvo e não podem alterá-lo, inclusive por requisição direta à API; não há prazo genérico automático para bebidas. A validade do fornecedor e prazos menores cadastrados continuam limitando o vencimento. Produtos existentes mantêm sua classificação até serem editados.

O cadastro manual em **Cadastro → Produtos → Novo produto** e a edição do produto exibem o campo **Categoria sanitária (CVS / ANVISA)**. A seleção é persistida em `ingredients.categoria_anvisa`; o formulário mostra o método e o prazo sugeridos. A lista de produtos apresenta o nome legível da categoria salva. A validade final é calculada na emissão, a partir da manipulação e dos limites aplicáveis, não como uma data fixa no cadastro.

`src/lib/shelf-life.ts` centraliza as categorias, métodos e limites. O formulário e o cadastro usam a mesma lista. Ao escolher uma categoria, o formulário preenche a refrigeração correspondente (2, 4 ou 5 °C) e consulta a validade. O mesmo ocorre quando o produto já possui categoria no cadastro ou é aberto pela lista de grupos. Somente administradores definem categoria sanitária, conservação, prazo, SIF e marca no cadastro. Para funcionários, o cadastro fornece o padrão de emissão, com regras específicas para Maza e Meet na emissão individual. Preparações avulsas estão disponíveis apenas para administradores.

Em **Etiquetas → Nova Etiqueta**, todos os perfis do Maza podem escolher a conservação de um produto, inclusive quando o cadastro ainda não tem método definido. A escolha vale para a etiqueta emitida. A previsão e a emissão calculam a validade com o método escolhido e a categoria sanitária do cadastro, aplicam os prazos pertinentes ao método e respeitam a validade do fornecedor. Somente administradores podem alterar o prazo manualmente.

A regra de produto de `mise.ingredient_shelf_life` só reduz o limite da categoria, nunca o amplia ou autoriza temperatura incompatível. A antiga tabela `mise.shelf_life_rules` deixa de determinar o prazo: a regra versionada evita depender de registros ausentes ou desatualizados.

A manipulação recebe automaticamente a data/hora do servidor na emissão. Somente administradores podem ajustar essa data. A validade parte desse instante, exibido em America/Sao_Paulo. Quando informada, a validade original do fornecedor limita a data calculada; uma data sem hora é interpretada como fim daquele dia. Isso não substitui as instruções do fabricante após abertura. O POST recalcula a validade antes de persistir, e a impressão usa a data retornada pelo servidor, com hora de vencimento na impressão web e Bluetooth. Nenhuma etiqueta antiga é recalculada.

Não se aplicam automaticamente mudanças futuras de legislação. Revisar este perfil com o responsável técnico antes da vigência da CVS 3/2026 informada para fevereiro de 2027, incluindo o texto republicado e os atos de prorrogação. Esta implementação não declara que a CVS 5 e a CVS 3 têm tabelas idênticas.

Validação: `node --test tests/shelf-life.test.mjs` e `npx tsc --noEmit --incremental false`.


## Exceção operacional para produtos sem categoria

Por configuração solicitada pela operação, produtos sem categoria sanitária e com método **Temperatura ambiente** recebem automaticamente **168 horas (7 dias)** a partir da manipulação. A interface identifica o prazo como regra operacional, sem atribuí-lo à CVS/Anvisa. Uma regra específica de produto menor e a validade original do fornecedor, quando informada, continuam limitando o vencimento. A categoria cadastrada prevalece no servidor; categorias conhecidas, categorias inválidas e outros métodos não usam essa exceção. Selecionar uma categoria na emissão aplica a regra dessa categoria.


## Prazos em horas, edição administrativa e SIF — 17/11/2026

A emissão oferece **Prazo de validade (horas)**. Exemplo: manipulação às 10:15 com prazo de 8h vence às 18:15 do mesmo dia; manipulação às 20:15 vence às 04:15 do dia seguinte. O cálculo soma milissegundos ao instante de manipulação, sem arredondar para o fim do dia. Datas sem offset nos formulários são interpretadas no horário de São Paulo, independentemente do fuso do dispositivo. O fim do dia permanece somente para a validade original do fornecedor quando informada sem horário.

Somente administradores podem alterar o prazo. Administradores podem definir outro prazo em horas ou uma data/hora explícita, inclusive em etiquetas já emitidas, por **Validades → Alterar validade (admin)** ou pelo histórico de etiquetas. Etiquetas consumidas/descartadas não podem ser alteradas. A validade original do fornecedor continua limitando o vencimento. Edições registram a validade anterior, o administrador e o instante da alteração; uma gravação concorrente exige atualizar a lista. Uma alteração administrativa não é apresentada como prazo definido pela CVS.

O painel agrupa vencimentos nas próximas 24h, entre 24–48h e entre 48–72h, contando a partir do instante da consulta. As chaves internas dos filtros foram preservadas para compatibilidade. A mudança de data à meia-noite não equivale a transcorrer 24 horas.

O cadastro de produto inclui **Registro SIF** e **Marca**. O SIF preenchido é carregado na seleção do produto e confirmado novamente pelo servidor. Uma cópia do registro é salva na etiqueta e usada na impressão web, na prévia, na impressão Bluetooth e nas reimpressões. Marca e lote também são copiados para a etiqueta e usados na impressão e reimpressão. Etiquetas antigas permanecem com os dados originalmente registrados. Bluetooth passa a mostrar também a hora de manipulação, além da hora de vencimento.

A migração `20261117200037_label_hours_product_sif_brand.sql` deve ser aplicada antes de publicar o código em cada banco utilizado pelo MISE. Ela adiciona campos opcionais, sem alterar validades ou cadastros existentes.

Verificação: `node --test tests/hourly-labels.test.mjs tests/shelf-life.test.mjs tests/validities-persistence.test.mjs`, `npx tsc --noEmit --incremental false` e build de produção. Os testes incluem 8h, virada de dia/ano, fuso do dispositivo, permissão de administrador, prazo do fornecedor, concorrência, SIF vindo do cadastro, limpeza de marca/SIF e limites físicos da etiqueta Bluetooth.


## Padrões globais de produto — 19/11/2026

As categorias comerciais incluem **Molhos**, **Ovos**, **Shari (arroz japonês)** e **Feitos / empanados**. No cadastro administrativo, essas opções preenchem a categoria sanitária correspondente. Shari tem limite operacional de **8 horas**, inclusive em temperatura ambiente; feitos/empanados têm **24 horas** em refrigeração ou congelamento. Essas duas regras são operacionais solicitadas pela administração, sem atribuição à CVS. Um prazo cadastrado menor continua prevalecendo.

Em **Cadastro → Produtos**, o admin define `metodo_conservacao` e `prazo_validade_horas`. Temperatura ambiente pode ser o único modo cadastrado; sem categoria sanitária, mantém o limite operacional de 168h já existente. Para categorias que dependem do fabricante, o prazo é obrigatório ao padronizar a conservação. Os demais limites sanitários continuam sendo aplicados. Gerentes mantêm acesso aos campos gerais, mas a API rejeita alterações nas configurações protegidas. A importação Everest preserva essas configurações.

`ingredients.lote` serve como lote inicial da emissão e pode ser ajustado para o lote efetivamente manipulado. Marca, SIF e lote são capturados na etiqueta; reimpressões usam essa cópia. A emissão retorna também a manipulação e o método efetivamente persistidos, usados na prévia e impressão. Funcionários não podem enviar prazos ou datas finais próprias, e o servidor ignora métodos, categorias e datas de manipulação enviados por eles.

Migração **20261119180245_product_label_defaults.sql** aplicada no banco do MISE em 19/11/2026, com colunas, categorias e limites verificados após a execução. Ela amplia o CHECK de categorias e adiciona colunas opcionais no catálogo e na etiqueta; não modifica registros de empresas, unidades, produtos ou etiquetas existentes. Nenhuma configuração de conservação é presumida para produtos antigos.

Verificação adicional: `node --test tests/product-label-defaults.test.mjs` cobre relógio do servidor, falsificação de configurações, permissões, conservação ambiente, prazo do fabricante, lote, limites de shari/empanados e impressão de 60mm com metadados.


## Congelados por 30 dias — exclusivo Maza — 22/11/2026

O workspace com `NEXT_PUBLIC_MISE_WORKSPACE_BADGE=MAZA` oferece **Congelados (30 dias)** no cadastro comercial e sanitário. Selecionar essa categoria comercial preenche a categoria de validade correspondente e a conservação **Congelado -18°C**. A validade operacional é **720 horas** desde a manipulação automática. A opção abaixo de −18 °C mantém 720h para essa categoria, em vez de ampliar para 90 dias. Temperaturas mais quentes e conservação ambiente são rejeitadas. Prazos menores já cadastrados e a validade do fornecedor continuam limitando o vencimento.

A categoria foi solicitada para sorvetes, salmão, atum, lagostim, lula, lagosta, wagyu, blackcod, edamame, milho, manteiga, carrot cake, massa chocopie, gyozas (legumes, suína e wagyu), ovas (massago, tobico e ikura), filé mignon, peixe branco, molho tunaktsu e costela wagyu. Ela é uma opção reutilizável pelo admin: os cadastros existentes, inclusive os refrigerados, não são convertidos automaticamente; produtos ausentes não são criados com dados presumidos. Etiquetas anteriores preservam sua validade.

A migração em `supabase/tenant-migrations/maza/20261122211933_maza_frozen_thirty_days.sql` foi aplicada e verificada em 22/11/2026 e amplia apenas o CHECK de categorias no banco Maza (`dncqjezvndoxeqpklefy`). Ela fica fora das migrações globais para evitar aplicação acidental no KPH. A lista e a validação do app também excluem a categoria quando o workspace não é Maza. Não publicar este ajuste no projeto KPH como parte desta solicitação.

Verificação: `node --test tests/maza-frozen.test.mjs` cobre isolamento entre perfis, validação do cadastro, limites térmicos, regras menores e fornecedor; `node --test tests/*.test.mjs` e build com as variáveis públicas do Maza verificam a integração.

## Prazos do cadastro e impressão por grupo — 03/12/2026

A emissão individual, a previsão e a emissão em grupo usam `getProductShelfLifeRule`: o prazo em `ingredients.prazo_validade_horas` prevalece sobre a regra genérica da categoria e sobre uma configuração antiga de `mise.ingredient_shelf_life`. Sem prazo próprio, usa-se a configuração por método ou o padrão da categoria. Shari mantém seu limite operacional de 8h; a categoria especial de congelados Maza mantém as restrições existentes. A data do fornecedor continua limitando a emissão individual.

O cadastro oferece Ambiente de 1, 3, 15 e 30 dias, Confeitaria seca / suspiro em ambiente e Prazo do produto com conservação resfriada ou ambiente. Os atalhos de dias preenchem 24, 72, 360 ou 720 horas, somente para administrador. O rótulo visível é Fritos / empanados; a chave antiga `feitos_empanados` é mantida para compatibilidade.

Manipulação e validade são impressas somente como datas, em navegador, Bluetooth, carrinho e reimpressões. Apenas a categoria Shari conserva os horários; reimpressões antigas sem categoria usam o nome Shari como fallback. Os instantes salvos continuam íntegros. No grupo, alterar a manipulação da primeira linha selecionada replica essa manipulação nas selecionadas e limpa seus ajustes manuais de vencimento para recalcular cada prazo individualmente.

O botão Apagar produto aparece somente para administrador na lista e na edição. A API também exige administrador e marca o produto como inativo: ele deixa de aparecer nas emissões, preservando etiquetas e estoque históricos.

Verificações: `node --test tests/*.test.mjs`, `npx tsc --noEmit --incremental false` e build da Vercel. As regressões incluem Ketchup de 720h, produtos de 48/72/360h, alteração de data em lote com prazos diferentes, formatos do Shari e dos demais produtos e autorização da exclusão.

### Correção de consulta em grupo e histórico — 03/12/2026

Os logs reais do Supabase registraram `PGRST200` na tentativa de incluir `ingredient:ingredients(categoria_anvisa)` na consulta de `mise.labels`: essa relação entre schemas não está disponível na Data API deste projeto. Grupo, carrinho e histórico agora consultam os campos da etiqueta e as categorias em `public.ingredients` separadamente, associando por `ingredient_id`. A retomada preserva os IDs do lote; a falha observada ocorria antes do INSERT. A tela também foca e revela a mensagem de erro. Os testes simulam a indisponibilidade da relação e cobrem Shari com nome diferente, tanto na geração quanto na recuperação do lote e no carrinho.


## Exceção operacional de todas as unidades do grupo Meet — 10/12/2026

Na emissão individual, **todas as unidades do sistema do grupo Meet/KPH** permitem a todos os perfis escolher qualquer método de conservação da lista, inclusive quando o produto já possui método salvo ou ainda não tem conservação padronizada. A exceção é habilitada pela configuração do workspace (`NEXT_PUBLIC_MISE_WORKSPACE_BADGE` padrão/ausente ou `KPH`, `MEET`, `MEET & EAT`), e não pelo nome da unidade. O servidor confirma que a unidade selecionada está ativa. Nomes e sinalizadores enviados pelo cliente não habilitam a exceção em outros workspaces, como Maza.

**Temperatura ambiente** recebe automaticamente **720 horas (30 dias, 1 mês operacional)** para qualquer categoria, inclusive produtos sem categoria e produtos com prazo anterior menor. A validade original do fornecedor, quando informada, continua limitando o vencimento. Os demais métodos usam o prazo cadastrado ou, na ausência dele, o prazo da faixa de congelamento/categoria, sem o bloqueio térmico entre categoria e método. Se nenhum prazo estiver disponível, o cadastro ainda precisa definir a duração. A interface identifica a regra como operacional Meet.

A geração em grupo também usa 30 dias para os produtos cadastrados em temperatura ambiente em todas as unidades do grupo Meet. Para trocar a conservação durante a emissão, use o link de emissão individual.
