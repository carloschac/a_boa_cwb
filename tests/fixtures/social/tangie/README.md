# Fixture controlada Tangie

Arquivos usados pelo teste:

- `weekly-schedule.png`: agenda semanal, correspondente ao slide original 2;
- `mete-fixa.png`: detalhe do Mete Fixa de 06/08/2026, correspondente ao slide original 3;
- `extraction-response.fixture.ts`: resposta estruturada compartilhada pelo script em `FIXTURE_MODE` e pelos testes automatizados.

O slide original 1, com o logo da Tangie, não foi fornecido. Os índices internos
continuam sequenciais (`0` e `1`) para compatibilidade com a persistência, enquanto
`post.json` preserva a numeração original (`2` e `3`). Nenhum desses arquivos cria
dados persistentes sozinho.
