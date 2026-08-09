import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: ".env.local" });
const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString)
  throw new Error("TEST_DATABASE_URL necessária para as fixtures E2E");

export const testPool = new pg.Pool({
  connectionString: connectionString.replace(
    "sslmode=require",
    "sslmode=verify-full",
  ),
});

export const fixtureSlugs = {
  city: "e2e-curitiba",
  neighborhood: "e2e-centro",
  category: "e2e-bar",
  tag: "e2e-musica",
  venues: ["e2e-venue-alpha", "e2e-venue-beta", "e2e-venue-gamma"],
  event: "e2e-evento-publico",
} as const;
