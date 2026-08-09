export function TestEnvironmentBanner() {
  return (
    <div
      className="mb-6 rounded-xl border border-sky-500/70 bg-sky-950/60 p-3 text-center text-sm font-semibold text-sky-100"
      data-testid="test-environment-banner"
      role="status"
    >
      Ambiente de testes — nenhum dado desta sessão pertence ao catálogo principal.
    </div>
  );
}
