# Revisão de segurança

Revisão executada em 1º de agosto de 2026 sobre Server Actions, Route Handlers e rotas públicas. O escopo foi uma revisão estática baseada no OWASP Top 10, complementada por testes automatizados e auditoria de dependências. Ela não substitui um pentest independente antes de uma abertura ampla ao público.

## Superfícies revisadas

- Actions administrativas de catálogo, marcas, revisão, importação e segurança.
- Actions autenticadas de parceiro, preferências e grupos.
- Actions públicas intencionais de entrada, voto e veto em sessões colaborativas.
- Rotas de autenticação, health check, template CSV, redirecionamento externo e suporte E2E.
- Proxy, cookies, tokens públicos, validação Zod, limites de payload e URLs externas.

## Controles por risco OWASP

| Risco | Controles verificados ou implementados | Risco residual |
| --- | --- | --- |
| A01 Controle de acesso | `requireAdmin`, `requireUser` e vínculo ativo por estabelecimento; allowlist de e-mail para ADMIN; bloqueio de autopromoção; revogação ao trocar papel; checagem de propriedade nas operações de parceiro e grupo. | Manter testes de autorização a cada nova Action. |
| A02 Falhas criptográficas | OAuth Google; cookies HttpOnly, SameSite e Secure em produção; tokens aleatórios e hashes SHA-256; segredos somente por ambiente; HTTPS/HSTS. | A política de MFA pertence à conta Google e deve ser exigida operacionalmente para administradores. |
| A03 Injeção | Prisma parametriza consultas; Zod valida dados de domínio; React escapa conteúdo; URLs externas aceitam somente protocolos seguros. | Não introduzir SQL bruto nem renderização de HTML não confiável sem revisão. |
| A04 Design inseguro | Limites de CSV, paginação, transações, estados de domínio e rate limit; sessões encerradas não aceitam novos participantes. | Fazer threat modeling ao adicionar upload, integrações e webhooks. |
| A05 Configuração | CSP, anti-framing, nosniff, referrer/permissions policy, HSTS, ocultação de `X-Powered-By`; produção falha fechada sem Redis ou allowlist administrativa. | A CSP permite `unsafe-inline` por compatibilidade com o App Router; migrar para nonce quando o framework e a estratégia de cache forem definidos. |
| A06 Componentes vulneráveis | Next.js e Prisma atualizados; Dependabot semanal; overrides corrigidos e compatíveis para dependências transitivas; auditoria npm sem vulnerabilidades conhecidas. | Revalidar os overrides a cada atualização do Next.js e removê-los quando a correção vier na árvore oficial. |
| A07 Autenticação | Sessões persistidas em banco, expiração, logout global, revogação administrativa, allowlist ADMIN e logs de login. | Não há painel de dispositivos ou reautenticação para ação sensível; candidatos para uma etapa posterior. |
| A08 Integridade | Lockfile versionado, migrations incrementais, CI e Dependabot para npm e GitHub Actions. | Considerar pin de Actions por SHA e verificação de proveniência no pipeline de produção. |
| A09 Logs e monitoramento | `AuditLog` para alterações relevantes; eventos estruturados de login, negação, rate limit, promoção e revogação; painel administrativo de segurança. | Configurar retenção e alertas na plataforma de logs do deploy; console estruturado sozinho não envia alertas. |
| A10 SSRF | Não há fetch de URL arbitrária; redirecionamentos externos passam por validação e apontam apenas para registros publicados. | Reavaliar obrigatoriamente quando importação por URL ou coletores forem implementados. |

## Decisões específicas

- O endpoint `/api/test/session` responde 404 fora de desenvolvimento e somente funciona com `E2E_TEST_MODE=1`, segredo de no mínimo 32 caracteres e `DATABASE_URL` idêntica a `TEST_DATABASE_URL`, sendo recusado para o banco `neondb`.
- O rate limit usa Upstash Redis em produção. A aplicação falha fechada nas superfícies protegidas se as credenciais não estiverem configuradas ou o serviço não responder no tempo limite. O fallback em memória existe apenas para desenvolvimento e testes.
- A identificação usada no limitador é um hash de IP, user-agent, escopo e, nas ações autenticadas, participante; os valores brutos não são persistidos.
- Tokens públicos de sessão são validados pelo formato antes da consulta ao banco. Cookies anônimos adulterados são descartados e substituídos.
- Server Actions usam a proteção same-origin do Next.js e têm corpo máximo de 3 MB; o parser CSV mantém seu limite próprio de 2 MB e 1.000 linhas.

## Configuração obrigatória antes do deploy

1. Definir `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`.
2. Definir `ADMIN_EMAIL_ALLOWLIST` com os e-mails administrativos reais.
3. Garantir que `E2E_TEST_MODE` esteja ausente ou seja `0`, e não definir `TEST_DATABASE_URL` no ambiente de produção.
4. Encaminhar logs JSON com `level=security` ao provedor de observabilidade e criar alertas para negações administrativas, promoções, revogações e picos de rate limit.
5. Verificar os headers no domínio publicado e executar um teste dinâmico autenticado antes do lançamento.
