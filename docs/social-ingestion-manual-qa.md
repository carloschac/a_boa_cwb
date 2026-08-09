# Homologação manual da ingestão social

## Ambiente e pré-condições

- Iniciar com `npm run dev:test`.
- Confirmar no terminal o nome do banco de testes e `DEV_TEST_MODE`.
- Confirmar o banner persistente de ambiente de testes no painel.
- Usar administrador de teste e imagens autorizadas.
- Manter Anthropic desabilitada; o provider E2E/local deve ser simulado.
- Não criar publicação, não acessar o Neon principal e remover os dados de QA ao final.

## Registro da execução

| Campo | Valor |
| --- | --- |
| Data e responsável |  |
| Banco sanitizado |  |
| Commit/estado do código |  |
| Navegador e viewport |  |
| URL base |  |

## Cenários

| Cenário | URL | Resultado esperado | Resultado observado | Status | Evidência | Observações |
| --- | --- | --- | --- | --- | --- | --- |
| A — evento único válido | `/admin/coleta/social/importar` e detalhe | `SINGLE_EVENT`, Haiku previsto/efetivo, um evento válido, sem crítico, lote permitido, custo indisponível |  | ☐ |  |  |
| B — agenda múltipla válida | mesmas URLs | `MULTI_EVENT_SCHEDULE`, Sonnet, quatro eventos com evidências independentes; domingo 18:00–00:00; rascunho |  | ☐ |  |  |
| C — replay Haiku crítico | detalhe | replay local preserva brutos; críticos agrupados; `REPROCESSING_RECOMMENDED`; lote bloqueado; botão Sonnet sem chamada automática |  | ☐ |  |  |
| D — custo desconhecido | detalhe | mostra `Custo indisponível`, nunca zero nem tarifa de outro modelo |  | ☐ |  |  |
| E — warning de revisão | detalhe/draft | warning `REVIEW`, sem crítico; candidato editável; aprovação segue política implementada |  | ☐ |  |  |

## Formulário de importação

- [ ] AUTO, evento único e agenda múltipla podem ser selecionados por teclado.
- [ ] Quantidade esperada aceita apenas limites válidos.
- [ ] Modelo previsto e motivo mudam sem recarregar a página.
- [ ] A interface informa uma chamada no máximo e resultado em rascunho.
- [ ] Campos obrigatórios têm labels e mensagens em português.
- [ ] Após erro, os demais valores preenchidos permanecem disponíveis.
- [ ] Foco visível, ordem de tabulação e áreas clicáveis estão adequados.
- [ ] Não há overflow horizontal em desktop ou celular.

## Página de resultado

- [ ] Modelo efetivo, motivo, tokens, duração e custo estão claros.
- [ ] Status editorial e bloqueio de lote correspondem aos warnings.
- [ ] Warnings estão agrupados por `CRITICAL`, `REVIEW` e `INFO`, sem truncamento ou caracteres separados.
- [ ] Valores brutos, editoriais, evidências, confiança e slides estão preservados.
- [ ] Normalizações e reconciliação explicam campos removidos ou inferidos.
- [ ] Reprocessamento exige confirmação explícita, identifica Sonnet e bloqueia clique duplicado.
- [ ] Abrir a página não dispara qualquer chamada.

## Responsividade

| Viewport | Página | Sem overflow | Conteúdo legível | Controles acessíveis | Evidência |
| --- | --- | --- | --- | --- | --- |
| Desktop Chrome | importação | ☐ | ☐ | ☐ |  |
| Desktop Chrome | resultado | ☐ | ☐ | ☐ |  |
| Pixel 7 | importação | ☐ | ☐ | ☐ |  |
| Pixel 7 | resultado | ☐ | ☐ | ☐ |  |

## Encerramento

- [ ] Todos os imports, drafts, usuários e arquivos criados pelo QA foram removidos com filtro explícito.
- [ ] Nenhuma chamada externa foi feita.
- [ ] Nenhuma publicação ocorreu.
- [ ] Nenhuma migration ou dado do Neon principal foi alterado.
