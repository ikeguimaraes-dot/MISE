# Avaliação Gestão HOS

Rota `/avaliacao-gestao`, acima de Resumo operacional no menu e na central de operação.
Base: `b1610667a848e27f7cbbb996ea849a292c82958c`, produção HOS `mise-backoffice`, não o projeto Maza chamado `mise`.

## Fonte e cálculo

Fonte: Checklist Gestão HOS.xlsx, SHA-256 `820dfe2e392b8a53cc14c20b32dad9e5aeb1df43c0b5f1476520cf4f72194e35`.
`src/lib/management-evaluation/checklist.json` preserva textos, IDs, ordem e pesos da planilha. Meet & Eat, Frêneze, Madonna e Match Point têm os mesmos 120 critérios/14 pilares. Casa de Apoio tem 92 critérios/10 pilares. Pesos da Casa de Apoio mantidos como proposta inicial do arquivo.

- C = 2, PC = 1, NC = 0; NA exclui item, NV/vazio reduzem cobertura.
- Nota do pilar = pontos / (2 × verificados). Nota geral = soma(nota × peso válido) / soma(pesos válidos). Só pilares com critérios verificados têm peso válido.
- Eventos: peso zero, nota complementar; não entram na cobertura geral, mas contam nos verificados totais, críticos e pendências.
- Cobertura inferior a 70% ou ausência de nota: avaliação insuficiente. Crítico marcado prevalece. Faixas: excelente ≥90%, bom ≥75%, atenção ≥60%, crítico <60%.
- Pendências: PC/NC cujo status não seja Concluído. Concluir ação não altera a nota da visita.

## Persistência e permissões

Migration aditiva `20261203000100_management_evaluation.sql` cria locais e visitas no schema mise. Casa de Apoio é um local próprio, sem criar unidade ERP ou reutilizar HOS. Restaurantes vinculados por nome exato às unidades existentes.

RLS ativo; anon/authenticated não têm acesso direto. APIs usam o mesmo servidor de sessão Auth/PIN do MISE e revalidam empregado ativo e mise_ativo. Administradores (inclusive Camilo, diretor já cadastrado com permissão *) registram visitas; gestores consultam apenas a unidade vinculada. Só o autor edita seu rascunho. Não houve alteração de cargos nem concessão de acessos.

Visitas têm UUID estável para repetição segura de criação, autoria autenticada, versão do checklist, optimistic locking e nota recalculada no servidor. Conclusão preserva registro imutável pela API. Critérios, observações, ações, prazos e status ficam registrados como fotografia da visita; follow-up acontece em nova visita. Não há notificações nem integração automática das ações com CRIVO.

A versão `hos-2026-12-v1` deve permanecer imutável. Novas revisões de checklist precisam preservar o catálogo antigo para leitura histórica.

## Verificações

`node --test tests/management-evaluation.test.cjs`: cálculo, limites, eventos, validação, autoria, escopo, repetição de criação, conflitos de edição e conclusão.
TypeScript e lint dos módulos novos. Renderização HTTP local: restaurantes 120 critérios/14 pilares; Casa de Apoio 92 critérios/10 pilares.
Prévia local temporária removida antes da publicação. Conferência visual interativa não realizada: host do navegador indisponível. Nenhuma visita fictícia criada na produção.
