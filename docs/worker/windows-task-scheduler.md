# Worker no Windows Task Scheduler

O worker roda como processo Node independente do Next.js e da Vercel. Atualização do código e execução agendada são tarefas separadas: o job nunca executa `git pull` automaticamente.

## Preparação

1. Use Node.js 24.x e npm 11.16.0.
2. Faça checkout do commit aprovado em um diretório dedicado.
3. Execute `npm ci` após cada atualização controlada.
4. Crie `.env.local` fora do Git com as variáveis do worker.
5. Em produção configure `NODE_ENV=production`, `WORKER_PRODUCTION_ENABLED=true`, `WORKER_PRODUCTION_DATABASE_NAME=neondb` e `WORKER_ALLOW_ANTHROPIC=false`.
6. Confirme `DiscoverySettings.publicationMode=ALL_AS_DRAFT`.

## Tarefas sugeridas

- Discovery: a cada 30–60 minutos. O runner ainda respeita `DAILY`, `WEEKLY`, `MONTHLY` e ignora `MANUAL`.
- Retention: uma vez ao dia.

Programa: `C:\Program Files\nodejs\npm.cmd`

Argumentos para discovery:

```text
run worker -- discovery
```

Argumentos para retention:

```text
run worker -- retention
```

Defina **Iniciar em** como o diretório do repositório. Use uma conta de serviço com apenas leitura do código e acesso às credenciais necessárias. Marque “não iniciar nova instância” se a tarefa anterior ainda estiver em execução; advisory locks no PostgreSQL fornecem uma segunda proteção.

## Teste seguro

```powershell
npm run worker -- discovery --dry-run
npm run worker -- retention --dry-run
```

O modo de desenvolvimento exige `TEST_DATABASE_URL` apontando exatamente para `testdb`. Dry-run de discovery pode consultar páginas públicas, mas não persiste candidatos. Dry-run de retenção apenas lista métricas e não exclui nada.

## Logs

Redirecione stdout/stderr pelo Task Scheduler ou por um wrapper operacional para um diretório rotacionado. Cada linha é JSON com timestamp, nível, run ID, job, status, duração e erro sanitizado. Não registre `.env.local` nem execute o job com `set`/`Get-ChildItem Env:` nos logs.

## Atualização

1. Desabilite temporariamente as tarefas.
2. Faça `git fetch` e checkout do commit aprovado.
3. Execute `npm ci`, validações e um dry-run.
4. Reabilite as tarefas.

Nunca misture atualização automática do repositório com a execução recorrente.
