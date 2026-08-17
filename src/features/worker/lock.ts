import { Client } from "pg";
import { normalizeDatabaseUrl } from "@/lib/db/connection-string";

export interface WorkerLock {
  acquire(name: string): Promise<boolean>;
  release(name: string): Promise<void>;
  close(): Promise<void>;
}

export class PostgresAdvisoryWorkerLock implements WorkerLock {
  private readonly client: Client;
  private connected = false;

  constructor(databaseUrl: string) {
    this.client = new Client({ connectionString: normalizeDatabaseUrl(databaseUrl) });
  }

  private async connect() {
    if (!this.connected) {
      await this.client.connect();
      this.connected = true;
    }
  }

  async acquire(name: string) {
    await this.connect();
    const result = await this.client.query<{ acquired: boolean }>("select pg_try_advisory_lock(hashtext($1)) as acquired", [name]);
    return result.rows[0]?.acquired === true;
  }

  async release(name: string) {
    if (!this.connected) return;
    await this.client.query("select pg_advisory_unlock(hashtext($1))", [name]);
  }

  async close() {
    if (this.connected) await this.client.end();
    this.connected = false;
  }
}
