import { databaseNameFromUrl } from "@/lib/db/test-database-mode";
import { cloudinaryConfigFromEnvironment } from "./storage/cloudinary";

export type SocialOperationKind = "READ" | "WRITE" | "EXTERNAL_AI" | "STORAGE_WRITE";

type SocialSafetyClient = {
  discoverySettings: {
    findUnique(args: { where: { id: "global" }; select: { publicationMode: true } }): Promise<{
      publicationMode: "ALL_AS_DRAFT" | "AUTO_PUBLISH_FULLY_VERIFIED";
    } | null>;
  };
  agendaSource: {
    count(args: { where: { allowAutoPublish: true } }): Promise<number>;
  };
};

type Environment = Record<string, string | undefined>;

export function assertSocialTestDatabase(environment: Environment = process.env) {
  const active = environment.DATABASE_URL?.trim();
  const test = environment.TEST_DATABASE_URL?.trim();
  if (!active || !test || active !== test) {
    throw new Error("SOCIAL_TEST_DATABASE_REQUIRED: use um banco isolado com DATABASE_URL substituída por TEST_DATABASE_URL");
  }
  const databaseName = databaseNameFromUrl(active);
  if (databaseName === "neondb") {
    throw new Error("SOCIAL_TEST_DATABASE_REQUIRED: operações automatizadas são recusadas no banco principal");
  }
  if (databaseName !== "testdb") {
    throw new Error("SOCIAL_TEST_DATABASE_REQUIRED: operações automatizadas exigem current_database()=testdb");
  }
}

export async function assertSocialDatabaseSafety(input: {
  client: SocialSafetyClient;
  operation: SocialOperationKind;
  environment?: Environment | undefined;
}) {
  if (input.operation === "READ") return { mode: "READ_ONLY" as const };

  const environment = input.environment ?? process.env;
  if (environment.NODE_ENV !== "production") {
    assertSocialTestDatabase(environment);
    return { mode: "TEST_DATABASE" as const };
  }

  if (environment.SOCIAL_OPERATIONS_ENABLED?.trim().toLowerCase() !== "true") {
    throw new Error("SOCIAL_OPERATIONS_DISABLED: habilitação explícita é obrigatória em produção");
  }

  const expectedDatabase = environment.SOCIAL_PRODUCTION_DATABASE_NAME?.trim();
  if (expectedDatabase !== "neondb") {
    throw new Error("SOCIAL_PRODUCTION_DATABASE_NOT_RECOGNIZED: configure explicitamente neondb");
  }
  const activeDatabaseUrl = environment.DATABASE_URL?.trim();
  if (!activeDatabaseUrl || databaseNameFromUrl(activeDatabaseUrl) !== expectedDatabase) {
    throw new Error("SOCIAL_PRODUCTION_DATABASE_MISMATCH: DATABASE_URL não aponta para o banco autorizado");
  }

  if (environment.SOCIAL_MEDIA_STORAGE?.trim().toLowerCase() !== "cloudinary") {
    throw new Error("SOCIAL_PRODUCTION_STORAGE_REQUIRED: Cloudinary é obrigatório em produção");
  }
  try {
    cloudinaryConfigFromEnvironment(environment);
  } catch {
    throw new Error("SOCIAL_PRODUCTION_STORAGE_INCOMPLETE: configuração Cloudinary incompleta");
  }

  const [settings, autoPublishSources] = await Promise.all([
    input.client.discoverySettings.findUnique({
      where: { id: "global" },
      select: { publicationMode: true },
    }),
    input.client.agendaSource.count({ where: { allowAutoPublish: true } }),
  ]);
  const publicationMode = settings?.publicationMode ?? "ALL_AS_DRAFT";
  if (publicationMode !== "ALL_AS_DRAFT") {
    throw new Error("SOCIAL_PUBLICATION_POLICY_BLOCKED: produção deve permanecer ALL_AS_DRAFT");
  }
  if (autoPublishSources > 0) {
    throw new Error("SOCIAL_AUTO_PUBLISH_BLOCKED: todas as fontes devem ter allowAutoPublish=false");
  }

  return { mode: "PRODUCTION_GUARDED" as const };
}
