# Retenção de respostas de provedores sociais

- A resposta compacta validada e os metadados sanitizados são armazenados no registro `SocialExtractionRun.result` junto do resultado editorial.
- A retenção padrão é de 90 dias e pode ser configurada com `SOCIAL_PROVIDER_ARTIFACT_RETENTION_DAYS` entre 1 e 365 dias.
- O metadado `expiresAt` informa quando o artefato se torna elegível para limpeza. Esta etapa não cria cron nem apaga registros automaticamente.
- Uma rotina futura de limpeza deve remover somente `compactResponse` e metadados expirados, preservando auditoria, resultado editorial e entidades relacionadas.
- Arquivos em `tmp/anthropic` são destinados apenas a testes locais controlados e não são armazenamento permanente.
- Nunca armazenar API keys, headers, base64 das imagens, prompt completo ou connection strings.

## Localização dos artefatos expirados

O artefato fica no JSON `SocialExtractionRun.result`, no formato
`{ compactResponse, editorialResult, artifactMetadata }`. A consulta futura deve
selecionar somente execuções concluídas cujo `artifactMetadata.expiresAt` venceu:

```sql
SELECT id, "socialPostImportId", result->'artifactMetadata' AS metadata
FROM "SocialExtractionRun"
WHERE status = 'PASSED'
  AND result ? 'artifactMetadata'
  AND NULLIF(result->'artifactMetadata'->>'expiresAt', '')::timestamptz < now()
ORDER BY "completedAt" ASC
LIMIT 100
FOR UPDATE SKIP LOCKED;
```

O worker deve processar no máximo 100 registros por execução. Para cada item,
ele deve remover apenas `compactResponse` e dados de replay expirados, mantendo
`editorialResult`, métricas sanitizadas, identificadores de auditoria e as
entidades editoriais. A atualização deve usar o `id` lido no mesmo lote e nunca
uma operação ampla sem filtro.

Cada execução de limpeza deve gerar auditoria com: início e fim, quantidade
selecionada, quantidade limpa, IDs afetados, falhas e política aplicada. O log
não deve copiar o conteúdo removido. A primeira versão operacional pode rodar
em um notebook worker controlado; a evolução recomendada é uma tarefa diária
autenticada e idempotente. Nenhuma rotina automática é criada nesta etapa.
