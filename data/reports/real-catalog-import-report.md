# Relatório de reconciliação do catálogo real

Execução realizada em 23 de julho de 2026 contra o banco Neon configurado em `.env.local`.

## Migrations

- `prisma validate`: aprovado.
- Migrations `0001` a `0007` aplicadas e schema atualizado.
- Estruturas confirmadas: importação CSV, marcas/unidades e horários operacionais de eventos.

## Limpeza

Os registros abaixo foram classificados como exclusivamente fictícios porque foram criados pelo usuário do seed, continham descrição explícita de evento fictício, apontavam para `example.com/evento-ficticio` e não possuíam cliques ou drafts vinculados.

Eventos arquivados:

- `noite-de-jazz-solar`
- `roda-acustica-inverno`
- `baile-prisma`
- `cafe-discotecagem`
- `mostra-novos-sons`
- `quinta-instrumental`
- `quintal-eletronico`
- `festival-cores-cidade`
- `manha-de-vinil`
- `cinema-e-conversa`

Estabelecimentos demonstrativos arquivados após confirmar ausência de eventos reais, reivindicações, memberships, drafts e cliques:

- `estacao-aurora`
- `quintal-do-pinheiro`
- `casa-prisma`
- `mirante-41`
- `galpao-das-araucarias`

Não houve exclusão física. Relações e auditoria foram preservadas.

## Seed e hard-codes

- O seed agora mantém apenas administrador de desenvolvimento, Curitiba, bairros, categorias e tags.
- A criação dos dez eventos e cinco estabelecimentos demonstrativos foi removida.
- O template CSV passou a conter somente o cabeçalho.
- Não foram encontrados arrays ou fallbacks de eventos fictícios nas páginas públicas.
- Os E2E foram alterados para usar `TEST_DATABASE_URL` e fixtures `e2e-*`.

## Catálogo estrutural

- O registro existente `curitiba-pr` foi renomeado de `Curitiba Teste` para `Curitiba`, preservando seu ID.
- Bairros criados:
  - `jardim-botanico`
  - `bigorrilho`
- Marca `Janela Bar` criada como `ACTIVE`, com site oficial e descrição institucional curta.
- `janela-bar-prudente` vinculada à marca com nome de unidade `Prudente`.

## Estabelecimentos reais

Todos foram criados com status `DRAFT`, categoria `bar`, tags ativas autorizadas e uma fonte administrativa rastreável:

- `james-bar` — Centro
- `janela-bar-prudente` — Centro
- `ruina-bar` — Bigorrilho
- `pedrao-bar` — Jardim Botânico
- `portal-kirin` — Centro
- `boteco-do-didi` — Rebouças
- `paradoja-karaoke-bar` — São Francisco
- `bar-do-alemao` — São Francisco

Pendências preservadas:

- Telefone e Instagram não possuem campos próprios no schema.
- Nenhuma dessas informações foi concatenada à descrição.
- Janela Bar Prudente continua exigindo revisão manual por conflito nas fontes anteriores.
- Portal Kirin continua sem site oficial confirmado.
- Nenhum estabelecimento foi publicado.

## CSV e eventos

- Original preservado: `data/extracted/events.csv`.
- Cópia revisada: `data/reviewed/events-ready-for-import.csv`.
- Revisão temporal reconfirmada em 23/07/2026 às 15:33, `America/Sao_Paulo`.
- Os cinco eventos ainda não haviam terminado e foram mantidos.
- Nenhuma data, preço ou duração foi alterada.
- Parser real: cinco linhas válidas, sem avisos ou duplicidades antes da importação.
- O importador foi ajustado para aceitar estabelecimentos `DRAFT` ou `PUBLISHED`, pois a importação cria somente rascunhos e não afeta visibilidade pública.

Importação:

- ID: `cmrxry2k90000ggwxxang7i1k`
- Status: `IMPORTED`
- Linhas: 5
- Rascunhos criados: 5
- Duplicidades na primeira execução: 0
- Repetição pelo mesmo hash: idempotente, sem novos registros.

Rascunhos criados, todos `PENDING_REVIEW`:

- Danceteria Pirata
- Quinta-FERA Batalha de DJs
- Quinta-FERA Inferninho
- Projeto L Submundo
- Euphoria

Nenhum `Event` real foi criado e nenhum rascunho possui `publishedEventId`.

## Validação

- Lint: aprovado.
- TypeScript: aprovado.
- Testes unitários: 89 aprovados.
- Testes de integração: 4 aprovados.
- Build de produção: aprovado.
- `prisma validate`: aprovado.
- `prisma migrate status`: atualizado.
- E2E em banco `testdb` isolado: 16 aprovados em desktop e mobile.

## Estado público final

- Estabelecimentos publicados: 0.
- Eventos publicados: 0.
- Eventos fictícios visíveis: 0.
- Publicação manual permanece pendente de autorização.
