# Status oficial e roadmap

Atualizado em 2026-08-17.

## Visão e stack

A Boa CWB centraliza descoberta editorial de rolês em Curitiba, colaboração entre amigos e operação de estabelecimentos. A aplicação usa Next.js/App Router, TypeScript, Tailwind, Prisma/PostgreSQL Neon, Auth.js/Google, Cloudinary e Anthropic server-side.

## Implementado

- Identidade, autorização, catálogo, eventos, estabelecimentos e páginas públicas.
- Administração, claims/memberships de venues, revisão editorial e auditoria.
- CSV retrocompatível, drafts e deduplicação determinística.
- Preferências, favoritos, recomendações e grupos/roleta.
- Discovery oficial com SSRF, robots, coleta HTTP/browser opt-in, evidências e confiança.
- Social manual com storage abstrato local/Cloudinary, roteamento Haiku/Sonnet e validações determinísticas.
- Worker CLI para discovery/retenção/all, advisory locks, concorrência 2 por padrão, histórico e JSON logs.
- Retenção: assets sociais 90 dias por padrão; arquivo CSV 30 dias; raw payload 90 dias.

## Políticas invariantes

- Produção permanece `ALL_AS_DRAFT` e `allowAutoPublish=false` no primeiro deploy.
- O worker recorrente não chama Anthropic.
- Instagram não é coletado automaticamente.
- Storage social de produção não faz fallback local.
- Testes usam apenas `testdb`; migrations de produção exigem autorização separada.

## Banco e migrations

- `testdb`: `0001`–`0014`.
- Último baseline conhecido do `neondb`: `0001`–`0010`.
- Pendentes em produção: `0011_event_discovery_pipeline`, `0012_social_post_ingestion`, `0013_social_media_storage`, `0014_worker_and_retention`.
- A `0014` adiciona histórico do worker e torna nullable apenas material transitório de CSV/raw payload para retenção; não remove entidades editoriais.

## Operação

O notebook Windows pode executar `npm run worker -- discovery|retention|all`. O worker verifica a identidade real do banco, exige configuração explícita de produção, usa advisory locks e registra histórico em `WorkerRun`. O admin mostra saúde, frequência, última/próxima coleta, falhas, modo HTTP/browser e duração.

## Segurança e CI

CI usa Node 24.18.0 e npm 11.16.0. O lockfile contém dependências opcionais WASM necessárias ao Linux. Audits, lint, tipos, testes, E2E, Prisma e build são gates. Logs do worker têm sanitização de credenciais e URLs de banco.

## Próximas etapas

1. CI verde no commit do worker.
2. Configurar chave Cloudinary dedicada de produção, Upstash, OAuth e secrets na Vercel.
3. Criar snapshot/branch de recuperação do Neon.
4. Aplicar `0011`–`0014` com autorização explícita e smoke sem Anthropic.
5. Habilitar operação social gradualmente, ainda `ALL_AS_DRAFT`.

Fora deste ciclo: descoberta automática de estabelecimentos, Overpass/Google Places, observabilidade gerenciada e evolução para uma fila/orquestrador distribuído.
