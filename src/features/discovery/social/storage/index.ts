import { CloudinarySocialMediaStorage, cloudinaryConfigFromEnvironment } from "./cloudinary";
import { LocalSocialMediaStorage } from "./local";
import type { SocialMediaStorage, SocialMediaStorageProviderName } from "./types";

export * from "./types";
export { CloudinarySocialMediaStorage, cloudinaryConfigFromEnvironment } from "./cloudinary";
export { LocalSocialMediaStorage } from "./local";

export function configuredSocialMediaStorage(environment: Record<string, string | undefined> = process.env): SocialMediaStorage {
  const rawMode = environment.SOCIAL_MEDIA_STORAGE?.trim().toLowerCase();
  const production = environment.NODE_ENV === "production";
  if (production && rawMode !== "cloudinary") {
    throw new Error("SOCIAL_MEDIA_STORAGE=cloudinary é obrigatório em produção");
  }
  const mode = rawMode || "local";
  if (mode === "cloudinary") return new CloudinarySocialMediaStorage(cloudinaryConfigFromEnvironment(environment));
  if (mode === "local") return new LocalSocialMediaStorage(environment.SOCIAL_IMPORT_STORAGE_DIR);
  throw new Error("SOCIAL_MEDIA_STORAGE deve ser local ou cloudinary");
}

export function socialMediaStorageForProvider(
  provider: SocialMediaStorageProviderName,
  environment: Record<string, string | undefined> = process.env,
): SocialMediaStorage {
  if (provider === "CLOUDINARY") return new CloudinarySocialMediaStorage(cloudinaryConfigFromEnvironment(environment));
  return new LocalSocialMediaStorage(environment.SOCIAL_IMPORT_STORAGE_DIR);
}
