# A Boa CWB

Plataforma mobile-first para descobrir eventos e estabelecimentos de Curitiba, com catálogo editorial, recomendações determinísticas, sessões colaborativas e operação administrativa/por parceiros.

## Stack

Next.js 16, React 19, TypeScript estrito, Tailwind CSS 4, Prisma 7, PostgreSQL/Neon, Auth.js com Google OAuth, Cloudinary e SDK oficial da Anthropic.

## Configuração local

Requisitos: Node.js 24.x e npm 11.16.0.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run db:generate
npm run dev
```

Preencha `.env.local` com um PostgreSQL de desenvolvimento, Google OAuth e `AUTH_SECRET`. O callback local do Google é `http://localhost:3000/api/auth/callback/google`. Em produção, cadastre a origem e o callback exatos do domínio publicado.

Para homologar exclusivamente no banco `testdb` configurado em `TEST_DATABASE_URL`:

```powershell
npm run dev:test
```

O comando substitui `DATABASE_URL` somente no processo filho, recusa `neondb` e desabilita chamadas Anthropic reais.

## Comandos principais

```powershell
npm run dev
npm run dev:test
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run db:generate
npm run db:test:status
npm run db:test:deploy
```

Worker fora da Vercel:

```powershell
npm run worker -- discovery --dry-run
npm run worker -- retention --dry-run
npm run worker -- all
```

Em desenvolvimento o worker exige `TEST_DATABASE_URL=testdb`. Em produção exige habilitação explícita, identidade do banco, política `ALL_AS_DRAFT` e mantém Anthropic desligado. Veja [Windows Task Scheduler](docs/worker/windows-task-scheduler.md).

## Funcionalidades

- Catálogo e páginas públicas de eventos e estabelecimentos.
- Administração, parceiros, revisão editorial, fontes e importação CSV.
- Favoritos, preferências, recomendações e sessões com votação/roleta.
- Formulários resilientes com autosave de rascunhos.
- Discovery de fontes oficiais com SSRF/robots, JSON-LD, evidências e segunda coleta.
- Importação social manual com validação, Sharp, hash, Cloudinary e revisão.
- Worker recorrente com advisory locks, concorrência limitada, dry-run, histórico e retenção.

Todo discovery/social termina em candidato ou `ImportedEventDraft`; publicação continua sendo uma ação editorial separada. Instagram não é coletado automaticamente.

## Segurança

- Google OAuth; novos usuários recebem `USER`.
- Administração exige role e allowlist.
- Rate limit distribuído via Upstash em produção.
- Endpoints E2E bloqueados fora do modo de teste.
- Storage social de produção é Cloudinary `authenticated`, acessado por proxy admin.
- Secrets, signed URLs e payloads de provider não são enviados ao cliente nem persistidos em logs.
- Testes e builds possuem guardas contra `neondb` e chamadas Anthropic.

## Documentação

- [Status e roadmap](docs/project-status-roadmap.md)
- [Deploy discovery/social](docs/production-discovery-social-deploy.md)
- [Revisão de segurança](docs/security-review.md)
- [Operação do worker no Windows](docs/worker/windows-task-scheduler.md)
- [Log da execução noturna](docs/nightly-execution-log.md)

## OAuth e produção

Variáveis mínimas de autenticação:

```env
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_SECRET=
AUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_EMAIL_ALLOWLIST=
```

`AUTH_SECRET` é interno do Auth.js. Gere-o com:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Não use `prisma migrate reset` nem `prisma db push` no Neon principal. Migrations de produção exigem snapshot, conferência de `current_database()` e autorização separada.
