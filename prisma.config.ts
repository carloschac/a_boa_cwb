import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Next.js loads .env.local automatically, but the Prisma CLI does not. Keep the
// same precedence in local development and fall back to .env for CI/production.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Client generation and static builds do not need a live database.
    // Runtime access and migrations still validate DATABASE_URL separately.
    url:
      (process.env.USE_TEST_DATABASE === "1"
        ? process.env.TEST_DATABASE_URL
        : process.env.DATABASE_URL) ??
      "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
