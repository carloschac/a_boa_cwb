# Roadmap: observabilidade

O baseline atual oferece logs JSON e histórico `WorkerRun`/`CrawlRun`. Evoluções possíveis:

- envio para Sentry ou provedor de logs;
- alertas por falhas consecutivas e jobs ausentes;
- métricas de duração, fontes vencidas e candidatos/revisão;
- correlação por `workerRunId`;
- dashboard de retenção e custo de providers.

Não registrar secrets, cookies, signed URLs, imagens base64, prompts completos ou payloads editoriais sensíveis.
