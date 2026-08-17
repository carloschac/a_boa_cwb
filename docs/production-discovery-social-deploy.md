# Pré-deploy de discovery, social e worker

Este runbook não autoriza mudanças no Neon. O deploy exige aprovação explícita, snapshot confirmado e `current_database()=neondb`.

## Estado seguro inicial

```env
SOCIAL_OPERATIONS_ENABLED=false
SOCIAL_PRODUCTION_DATABASE_NAME=neondb
SOCIAL_MEDIA_STORAGE=cloudinary
WORKER_PRODUCTION_ENABLED=false
WORKER_PRODUCTION_DATABASE_NAME=neondb
WORKER_ALLOW_ANTHROPIC=false
```

O Cloudinary de produção deve usar API key dedicada, nunca a Root. Storage local é recusado em produção. Habilitar storage não habilita Anthropic nem publicação.

## Migrations pendentes e ordem

1. `0011_event_discovery_pipeline`
2. `0012_social_post_ingestion`
3. `0013_social_media_storage`
4. `0014_worker_and_retention`

Use somente:

```powershell
npx prisma validate
npx prisma migrate status
npx prisma migrate deploy
```

Nunca use `prisma migrate reset`, `prisma db push` ou `prisma migrate dev` no Neon principal.

## Recovery obrigatório

1. Confirme o projeto e branch principal no Neon Console.
2. Crie snapshot `pre-discovery-social-worker-<timestamp-UTC>` ou branch filho de recuperação.
3. Valide que a cópia permite consultas.
4. Registre migrations e contagens do baseline.
5. Interrompa se o banco, pendências ou contagens divergirem.

Consulta somente leitura:

```sql
BEGIN TRANSACTION READ ONLY;
SELECT current_database(), current_setting('transaction_read_only');
SELECT migration_name, finished_at, rolled_back_at
FROM "_prisma_migrations" ORDER BY started_at;
SELECT
  (SELECT count(*) FROM "User") AS users,
  (SELECT count(*) FROM "Venue") AS venues,
  (SELECT count(*) FROM "Event") AS events,
  (SELECT count(*) FROM "FavoriteVenue") AS favorites,
  (SELECT count(*) FROM "GroupSession") AS groups,
  (SELECT count(*) FROM "ImportedEventDraft") AS imported_event_drafts,
  (SELECT count(*) FROM "FormDraft") AS form_drafts,
  (SELECT count(*) FROM "AgendaSource") AS agenda_sources,
  (SELECT count(*) FROM "Venue" WHERE status = 'PUBLISHED') AS published_venues,
  (SELECT count(*) FROM "Event" WHERE status = 'PUBLISHED') AS published_events;
ROLLBACK;
```

## Deploy futuro

1. Pause escritas administrativas.
2. Confirme snapshot e variáveis.
3. Confirme que apenas `0011`–`0014` estão pendentes.
4. Execute uma vez `prisma migrate deploy`.
5. Repita status, validate e contagens.
6. Faça smoke sem Anthropic.
7. Mantenha worker e operações sociais desabilitados até aprovação operacional separada.

## Smoke sem Anthropic

- `/api/health`, login Google, `/admin` e páginas públicas funcionam.
- Usuários, venues, events, favoritos, grupos, drafts, fontes e publicados mantêm o baseline.
- `DiscoverySettings.publicationMode=ALL_AS_DRAFT`.
- Toda fonte tem `allowAutoPublish=false`.
- Admin abre `/admin/coleta`, fontes, execuções e social.
- Importação social pode ser criada sem iniciar análise e depois descartada.
- Cloudinary usa assets `authenticated`; acesso ocorre via proxy admin.
- `SocialExtractionRun.result` não aparece em rotas públicas.
- Nenhum `Event` ou candidato é auto-publicado.
- Worker discovery/retention passa primeiro em `--dry-run`.

## Worker após homologação

Variáveis recomendadas:

```env
WORKER_DISCOVERY_CONCURRENCY=2
WORKER_RETENTION_BATCH_SIZE=100
SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS=90
```

O worker roda fora da Vercel. Só depois do smoke, altere `WORKER_PRODUCTION_ENABLED=true` no ambiente dedicado do notebook. Ele verifica a identidade do banco, usa advisory locks e recusa política diferente de `ALL_AS_DRAFT`. Anthropic permanece desligado.

## Rollback

Antes de existir dado discovery/social, prefira restaurar o snapshot/branch validado. Depois de existirem dados, pause escritas, exporte tabelas novas e vínculos e escolha correção forward ou restauração. Nunca execute `DROP` automático sem backup e aprovação explícita.
