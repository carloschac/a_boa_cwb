# A Boa CWB

## ImportaÃ§Ã£o manual de carrossÃ©is sociais

O mÃ³dulo em `/admin/coleta/social` recebe URL, perfil, legenda, data,
estabelecimento opcional e atÃ© oito imagens JPEG/PNG/WebP. Ele nÃ£o acessa o
Instagram: os arquivos precisam ser enviados por um administrador autorizado.
O original Ã© preservado fora do PostgreSQL e uma cÃ³pia JPEG orientada,
redimensionada e sem metadata Ã© usada na anÃ¡lise.

O storage social usa a abstração `SocialMediaStorage`. Em desenvolvimento e
E2E, `SOCIAL_MEDIA_STORAGE=local` mantém os assets no diretório configurado por
`SOCIAL_IMPORT_STORAGE_DIR`. Para Cloudinary, configure
`SOCIAL_MEDIA_STORAGE=cloudinary` e as três credenciais server-only
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET`.
Produção recusa configuração ausente, inválida ou local. Os assets sociais usam
entrega `authenticated`; a rota administrativa autoriza a sessão, gera acesso
temporário no servidor e faz proxy dos bytes, sem persistir ou entregar a URL
assinada ao cliente.

Cada slide possui assets separados `ORIGINAL` e `ANALYSIS`, com identificadores
estáveis em `SocialMediaAsset`. O descarte só é concluído depois que ambos forem
excluídos; ausências são idempotentes e falhas reais ficam auditadas. O campo
`deletedAt` prepara a limpeza futura por retenção, sem criar cron nesta etapa.

A extraÃ§Ã£o multimodal usa o SDK oficial da Anthropic por uma interface separada
da verificaÃ§Ã£o textual. Resultados sÃ£o reconciliados por campo, persistidos como
evidÃªncias e sempre terminam em candidatos ou `ImportedEventDraft` pendentes de
revisÃ£o. Eventos e imagens nunca sÃ£o publicados por esse fluxo.

Este mÃ³dulo estÃ¡ bloqueado para qualquer `DATABASE_URL` diferente de
`TEST_DATABASE_URL` e recusa explicitamente o banco `neondb`. A migration
`0012_social_post_ingestion` deve permanecer somente no `testdb` atÃ©
autorizaÃ§Ã£o posterior.

Para o teste visual controlado Tangie, coloque os dois arquivos descritos em
`tests/fixtures/social/tangie/README.md`, informe `postUrl` e `caption` em
`post.json` e execute somente apÃ³s autorizaÃ§Ã£o da chamada real:

Modo fixture, padrÃ£o e sem rede ou banco:

```powershell
npm run social:test-tangie
```

O terminal deve mostrar `MODE=FIXTURE_MODE` e
`Nenhuma chamada externa serÃ¡ realizada.`

Para alternar conscientemente para o modo real, primeiro altere
`fixtureOnly` para `false` no `post.json`. Depois execute:

```powershell
$env:ALLOW_REAL_ANTHROPIC='1'
$env:CONFIRM_SINGLE_ANTHROPIC_CALL='1'
npm run social:test-tangie -- --real --confirm-single-call
```

O modo real exige todas as travas simultaneamente, imprime
`MODE=REAL_ANTHROPIC_MODE`, usa exclusivamente `TEST_DATABASE_URL` e configura o
provider com uma Ãºnica tentativa, sem retry.

O script usa no mÃ¡ximo uma chamada, registra tokens, duraÃ§Ã£o e custo estimado,
e remove todos os registros e arquivos temporÃ¡rios ao terminar.

Fundacao tecnica da plataforma mobile-first de descoberta de roles em Curitiba.

## Requisitos

- Node.js 24+
- npm 11+
- PostgreSQL hospedado no Neon
- credenciais OAuth do Google

## Configuracao local

1. Instale as dependencias:

   ```bash
   npm install
   ```

2. Copie `.env.example` para `.env.local` e preencha as variaveis.

   O Prisma CLI tambem carrega `.env.local`; nao e necessario duplicar os
   segredos em um arquivo `.env`.

3. Gere o Prisma Client e aplique as migrations:

   ```bash
   npm run db:generate
   npm run db:migrate
   ```

4. Inicie a aplicacao:

   ```bash
   npm run dev
   ```

A aplicacao estara disponivel em `http://localhost:3000`. O health check fica em
`http://localhost:3000/api/health`.

Para homologar exclusivamente no banco indicado por `TEST_DATABASE_URL`, sem
alterar o arquivo de ambiente, execute:

```powershell
npm run dev:test
```

O comando recusa o banco `neondb`, substitui `DATABASE_URL` apenas no processo
filho e mostra somente o nome do banco e a confirmação de modo de teste. O
painel administrativo também exibe um banner persistente. Esse modo não
habilita chamadas reais à Anthropic por conta própria.

5. Depois do primeiro login, promova explicitamente o primeiro administrador no
   SQL Editor do Neon. Antes disso, inclua o mesmo e-mail em
   `ADMIN_EMAIL_ALLOWLIST`:

   ```sql
   UPDATE "User" SET "globalRole" = 'ADMIN' WHERE "email" = 'voce@exemplo.com';
   ```

   Novos usuarios recebem sempre o papel `USER` por padrao. Depois do bootstrap,
   novas promoções devem ser feitas em `/admin/usuarios`; somente e-mails da
   allowlist podem receber ou usar o papel `ADMIN`.

## Google OAuth

No Google Cloud Console, crie um cliente OAuth 2.0 do tipo **Aplicativo da
Web**. Para desenvolvimento local, configure:

- origem JavaScript: `http://localhost:3000`
- redirect URI: `http://localhost:3000/api/auth/callback/google`

Use uma tela de consentimento de público externo, inicialmente em modo de
teste, e solicite somente os escopos básicos `openid`, perfil e e-mail.

Preencha no `.env.local`:

```env
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_SECRET=
```

`AUTH_SECRET` é um segredo interno do Auth.js e não é fornecido pelo Google.
Gere um valor seguro localmente:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### Configuração de produção

Antes do deploy público, adicione ao mesmo cliente OAuth no Google Console a
origem e o callback correspondentes ao domínio publicado. Por exemplo, para
`https://app.exemplo.com`:

- origem JavaScript: `https://app.exemplo.com`
- redirect URI: `https://app.exemplo.com/api/auth/callback/google`

Configure as mesmas variáveis como secrets no ambiente de produção. A origem e
a URI de callback devem coincidir exatamente com o domínio final, incluindo o
protocolo e qualquer subdomínio.

## Segurança em produção

Além das credenciais do banco e do Google OAuth, configure:

```env
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
ADMIN_EMAIL_ALLOWLIST=admin@exemplo.com
E2E_TEST_MODE=0
```

O rate limit distribuído usa Upstash Redis e falha fechado em produção quando
o serviço não está configurado ou disponível. Não configure `TEST_DATABASE_URL`
nem `E2E_SESSION_SECRET` na produção. O endpoint de sessão E2E retorna 404 fora
do modo local explicitamente habilitado e também recusa o banco principal
`neondb`.

Administradores podem revisar usuários e revogar sessões em `/admin/usuarios`;
o próprio usuário pode encerrar todas as sessões em `/seguranca`. Eventos de
segurança são emitidos como JSON nos logs da aplicação e devem ser conectados a
alertas no provedor de observabilidade. A revisão OWASP e os riscos residuais
estão documentados em `docs/security-review.md`.

## Comandos

```bash
npm run dev          # servidor local
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # testes unitarios e de integracao
npm run test:unit    # somente testes unitarios
npm run test:integration
npm run build        # build de producao
npm run db:generate  # gera o Prisma Client
npm run db:migrate   # aplica migrations em desenvolvimento
npm run db:deploy    # aplica migrations versionadas
npm run db:seed      # dados minimos locais
```

## Escopo atual

O produto inclui fundação, catálogo, páginas públicas, operação do parceiro,
importação administrativa de CSV, personalização e decisão colaborativa.

### Personalização

- Preferências editáveis em `/preferencias`, com categorias, tags, bairros e
  níveis de preço existentes no catálogo.
- Recomendações determinísticas em `/para-voce`.
- Pesos centralizados: tags 40%, categoria 30%, bairro 20% e preço 10%.
- Empates são resolvidos de modo estável por nome e identificador.
- Favoritos de estabelecimentos publicados em `/favoritos`.

### Sessões em grupo

- Criação e gerenciamento autenticado em `/grupos`.
- Link público curto em `/s/[token]`, com `noindex`.
- Convidados entram sem conta; o token original fica em cookie HttpOnly e
  somente seu hash é persistido.
- Voto, veto opcional, polling controlado e roleta uniforme executada no
  servidor com aleatoriedade criptográfica.
- Votos são informativos e não alteram a chance da roleta.
- Moderação administrativa em `/admin/grupos`.

### Importação CSV

- Acesso exclusivo de administradores em `/admin/importacoes`.
- CSV UTF-8 com vírgula, até 2 MB e 1.000 linhas de dados.
- Somente estabelecimentos `PUBLISHED` podem gerar rascunhos.
- Tags desconhecidas geram aviso e são ignoradas.
- Possíveis duplicatas são alertadas, mas podem ser importadas por decisão
  auditada do administrador.
- O arquivo original é privado e expira em 30 dias; o payload bruto de cada
  linha expira em 90 dias. A limpeza automática será implementada em etapa
  posterior.
- A importação cria `ImportedEventDraft`; nunca cria ou publica `Event`
  diretamente.

### Formulários resilientes

- Cadastros prioritários usam React Hook Form, Zod e os componentes visuais do
  projeto, sem um segundo design system.
- Erros de validação permanecem na página e preservam todos os valores, com
  mensagens inline e resumo acessível.
- O autosave ocorre 1,5 segundo após a última alteração. O servidor é a fonte
  principal e `localStorage` é o fallback quando a sessão ou a rede falha.
- Ao reabrir um formulário, o usuário decide entre continuar, começar novo ou
  descartar o rascunho. Alterações concorrentes usam versão otimista e não são
  sobrescritas silenciosamente.
- Rascunhos transitórios ficam em `FormDraft`, separados dos rascunhos
  editoriais de eventos (`ImportedEventDraft`), e expiram logicamente após 30
  dias. Não existe job de limpeza automática nesta etapa.

O aviso atual de `sslmode=require` não bloqueia o desenvolvimento. Uma alteração
futura deve explicitar `sslmode=verify-full`, após validação nos ambientes.

XLSX, iCal, Google Calendar, jobs recorrentes e integrações configuráveis
continuam fora do escopo atual.

### Descoberta e verificação editorial

O módulo administrativo em `/admin/coleta` coleta somente fontes públicas
explicitamente cadastradas. Ele prioriza HTTP e JSON-LD/OpenGraph/HTML,
registra evidências por campo, repete a coleta antes de considerar um candidato
totalmente verificado e sempre passa por `ImportedEventDraft`. A política padrão
é `ALL_AS_DRAFT`.

As proteções incluem bloqueio SSRF de redes privadas, protocolos e portas não
permitidos, limite de redirects, timeout, tamanho máximo de resposta, respeito
a `robots.txt`, limite de páginas e recusa explícita de scraping automatizado
de redes sociais. Imagens são apenas candidatas com direitos não verificados;
nenhum upload ou uso público é automático.

Para executar no banco isolado configurado em `TEST_DATABASE_URL`:

```bash
npm run discovery:run -- --venue=james-bar --dry-run
npm run discovery:run -- --source=ID_DA_FONTE --persist
npm run discovery:run -- --all --dry-run --output=relatorio.json
```

O CLI recusa `neondb` e recusa quando `TEST_DATABASE_URL` coincide com
`DATABASE_URL`. A verificação Anthropic é opcional, server-only e manual. Uma
chamada real exige simultaneamente `ALLOW_REAL_ANTHROPIC=1`, `--real`, um
candidato e um ator existentes no banco isolado:

```bash
npm run discovery:verify -- --candidate=ID --actor=ID --real
```

Testes unitários, integração, E2E, build, seed e migrations não fazem chamadas
reais à Anthropic. O modelo, esforço, limites e timeout são configurados apenas
pelas variáveis `ANTHROPIC_*`; a chave nunca deve ser exposta ao cliente.
