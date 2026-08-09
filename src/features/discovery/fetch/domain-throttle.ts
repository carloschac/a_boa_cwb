export class DomainThrottle {
  private readonly lastRequestAt = new Map<string, number>();
  private readonly counts = new Map<string, number>();

  constructor(
    private readonly minimumIntervalMs = 750,
    private readonly maximumPerDomain = 5,
  ) {}

  async wait(urlValue: string): Promise<void> {
    const domain = new URL(urlValue).hostname.toLowerCase();
    const count = this.counts.get(domain) ?? 0;
    if (count >= this.maximumPerDomain) throw new Error(`Limite de páginas atingido para ${domain}`);
    const elapsed = Date.now() - (this.lastRequestAt.get(domain) ?? 0);
    if (elapsed < this.minimumIntervalMs) await new Promise((resolve) => setTimeout(resolve, this.minimumIntervalMs - elapsed));
    this.lastRequestAt.set(domain, Date.now());
    this.counts.set(domain, count + 1);
  }
}

export async function withTransientHttpRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (!/status (408|429|500|502|503|504)|timeout|timed out|abort/i.test(message) || attempt === attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt + Math.floor(Math.random() * 100)));
    }
  }
  throw lastError;
}
