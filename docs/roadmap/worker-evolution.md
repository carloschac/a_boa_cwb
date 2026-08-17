# Roadmap: evolução do worker

O runner atual é adequado a um único notebook com PostgreSQL advisory locks. Quando volume ou disponibilidade exigirem, avaliar um scheduler/queue gerenciado, leases por fonte, dead-letter queue e métricas centralizadas. Preservar idempotência, `ALL_AS_DRAFT`, separação entre coleta e publicação e proibição de fallback silencioso.
