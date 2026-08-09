import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/config";
import { canAccessAdminIdentity } from "@/lib/auth/permissions";
import { getPrisma } from "@/lib/db/prisma";
import { socialMediaStorageForProvider, type StoredSocialMediaAsset } from "@/features/discovery/social/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ slideId: string }> }) {
  const session = await auth();
  if (!session?.user || !canAccessAdminIdentity(session.user.globalRole, session.user.email)) return new NextResponse("Não autorizado", { status: 401 });
  const { slideId } = await params;
  const slide = await getPrisma().socialPostSlide.findUnique({
    where: { id: slideId },
    include: { mediaAssets: { where: { variant: "ANALYSIS", deletedAt: null }, take: 1 } },
  });
  if (!slide) return new NextResponse("Não encontrado", { status: 404 });
  try {
    const persisted = slide.mediaAssets[0];
    const asset: StoredSocialMediaAsset = persisted ? {
      provider: persisted.provider,
      storageKey: persisted.storageKey,
      publicId: persisted.publicId,
      assetId: persisted.assetId,
      resourceType: persisted.resourceType,
      deliveryType: persisted.deliveryType,
      format: persisted.format,
      mimeType: persisted.mimeType,
      width: persisted.width,
      height: persisted.height,
      fileSize: persisted.fileSize,
    } : legacyAsset(slide.analysisStoragePath, slide.width, slide.height);
    const access = await socialMediaStorageForProvider(asset.provider).getAccessUrl(asset, { expiresInSeconds: 120 });
    const bytes = access.kind === "LOCAL_FILE"
      ? await readFile(access.path)
      : await fetchProtectedMedia(access.url);
    return new NextResponse(bytes, { headers: { "Content-Type": asset.mimeType ?? "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("Arquivo indisponível", { status: 404 });
  }
}

async function fetchProtectedMedia(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error("Mídia protegida indisponível");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 6 * 1024 * 1024) throw new Error("Mídia protegida acima do limite");
  return bytes;
}

function legacyAsset(path: string | null, width: number, height: number): StoredSocialMediaAsset {
  if (!path) throw new Error("Asset de análise ausente");
  return { provider: "LOCAL", storageKey: path, publicId: null, assetId: null, resourceType: "image", deliveryType: "local", format: "jpg", mimeType: "image/jpeg", width, height, fileSize: null };
}
