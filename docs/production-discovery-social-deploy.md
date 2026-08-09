# Pré-deploy de discovery/social

Este procedimento não autoriza o deploy. Execute-o somente após aprovação
explícita e mantenha chamadas Anthropic e publicação desativadas durante o smoke.

## Guarda de operações sociais

O primeiro deploy deve usar:

```env
SOCIAL_OPERATIONS_ENABLED=false
SOCIAL_PRODUCTION_DATABASE_NAME=neondb
SOCIAL_MEDIA_STORAGE=cloudinary
```

Com o kill-switch ausente ou `false`, consultas administrativas e acesso à mídia
por rota protegida continuam disponíveis, mas todas as mutações sociais são
recusadas no servidor.

| Ação | Classes de segurança |
| --- | --- |
| Consultar importações | `READ` |
| Acessar mídia pelo proxy administrativo | `READ` |
| Criar importação | `WRITE`, `STORAGE_WRITE` |
| Fazer upload | `STORAGE_WRITE` |
| Iniciar análise | `WRITE`, `EXTERNAL_AI` |
| Reprocessar | `WRITE`, `EXTERNAL_AI` |
| Salvar correção editorial | `WRITE` |
| Criar drafts | `WRITE` |
| Rejeitar evento extraído | `WRITE` |
| Descartar importação e assets | `WRITE`, `STORAGE_WRITE` |

Mesmo com o kill-switch habilitado, produção exige banco reconhecido como
`neondb`, Cloudinary completo, `ALL_AS_DRAFT` e zero fontes com
`allowAutoPublish=true`. A habilitação de storage não inicia Anthropic: análise e
reprocessamento continuam dependendo de ação administrativa explícita.

## Ordem e comando permitidos

Ordem esperada:

1. `0011_event_discovery_pipeline`
2. `0012_social_post_ingestion`
3. `0013_social_media_storage`

Único comando de aplicação permitido:

```powershell
npx prisma migrate deploy
```

Nunca usar `prisma migrate reset`, `prisma db push` ou `prisma migrate dev` no
Neon principal.

## Checklist de recuperação no Neon

1. Confirmar no Neon Console que o branch selecionado é o principal do projeto correto.
2. Em **Backup & Restore**, criar um snapshot com nome
   `pre-discovery-social-<timestamp-UTC>`.
3. Se snapshots não estiverem disponíveis no plano, criar um branch filho do
   branch principal no estado atual, sem alterar o endpoint de produção.
4. Registrar fora do repositório o projeto, branch, snapshot/branch de recuperação
   e timestamp UTC.
5. Confirmar que o snapshot/branch permite consulta antes do deploy.
6. Registrar migrations e contagens do baseline.

Consulta obrigatória antes do deploy:

```sql
BEGIN TRANSACTION READ ONLY;
SELECT current_database(), current_setting('transaction_read_only');
SELECT migration_name, finished_at, rolled_back_at
FROM "_prisma_migrations"
ORDER BY started_at;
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

Interromper se `current_database()` não for exatamente `neondb`, se houver outra
migration pendente ou se o snapshot não estiver confirmado.

## Deploy futuro

1. Colocar operações administrativas de escrita em pausa.
2. Confirmar as variáveis de produção e `SOCIAL_MEDIA_STORAGE=cloudinary`.
3. Confirmar `0011`, `0012` e `0013` como as únicas migrations pendentes.
4. Executar `npx prisma validate` e `npx prisma migrate status`.
5. Executar uma vez `npx prisma migrate deploy`.
6. Repetir `npx prisma migrate status` e as contagens do baseline.
7. Executar os smoke tests abaixo sem iniciar análise Anthropic.

## Smoke sem Anthropic

- `/api/health` responde com sucesso e a aplicação inicia.
- Login Google de um administrador funciona.
- `/admin`, `/admin/coleta` e `/admin/coleta/social` permanecem protegidos.
- Home, `/explorar`, `/eventos` e `/estabelecimentos` continuam funcionais.
- Usuários, venues, events, favoritos, grupos, drafts, fontes e publicados mantêm
  as contagens do baseline.
- `DiscoverySettings.publicationMode` é `ALL_AS_DRAFT`, ou o fallback efetivo é
  confirmado quando a linha global ainda não existir.
- Toda `AgendaSource` existente tem `allowAutoPublish=false`.
- Uma importação pode ser criada sem iniciar análise, sem criar drafts e sem
  publicar eventos; em seguida, o registro de smoke deve ser descartado de forma
  controlada.
- O storage configurado é Cloudinary e assets são `authenticated`.
- Rotas públicas não serializam nem expõem `SocialExtractionRun.result`.
- Nenhum `EventCandidate` fica com status `AUTO_PUBLISHED` e nenhuma contagem de
  evento publicado aumenta.

## Rollback

Antes de existirem dados discovery/social em produção, prefira restaurar o
snapshot/branch confirmado no Neon. Não tente desfazer enums e tabelas por SQL
manual durante um incidente.

Depois de existirem dados discovery/social, pause escritas, exporte as tabelas
novas e seus vínculos, registre o timestamp/LSN e escolha entre correção forward
ou restauração do snapshot. Nunca executar `DROP` automático sem backup e
aprovação explícita.
