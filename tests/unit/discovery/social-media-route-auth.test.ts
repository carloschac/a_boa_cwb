import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  canAccess: vi.fn(),
  databaseAccess: vi.fn(),
  getAccessUrl: vi.fn(),
}));

vi.mock("@/lib/auth/config", () => ({ auth: mocks.auth }));
vi.mock("@/lib/auth/permissions", () => ({ canAccessAdminIdentity: mocks.canAccess }));
vi.mock("@/lib/db/prisma", () => ({ getPrisma: mocks.databaseAccess }));
vi.mock("@/features/discovery/social/storage", () => ({
  socialMediaStorageForProvider: vi.fn(() => ({ getAccessUrl: mocks.getAccessUrl })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ user: { globalRole: "USER", email: "user@example.test" } });
  mocks.canAccess.mockReturnValue(false);
});

describe("social media administrative route", () => {
  it("denies a non-admin before reading storage or database", async () => {
    const { GET } = await import("@/app/admin/coleta/social/media/[slideId]/route");
    const response = await GET(new Request("http://localhost/admin/coleta/social/media/slide"), { params: Promise.resolve({ slideId: "slide" }) });
    expect(response.status).toBe(401);
    expect(mocks.databaseAccess).not.toHaveBeenCalled();
  }, 15_000);

  it("proxies protected media for an admin without exposing its signed URL", async () => {
    mocks.auth.mockResolvedValue({ user: { globalRole: "ADMIN", email: "admin@example.test" } });
    mocks.canAccess.mockReturnValue(true);
    mocks.databaseAccess.mockReturnValue({ socialPostSlide: { findUnique: vi.fn().mockResolvedValue({
      id: "slide",
      analysisStoragePath: null,
      width: 10,
      height: 10,
      mediaAssets: [{ provider: "CLOUDINARY", storageKey: "stable/key", publicId: "stable/key", assetId: "asset", resourceType: "image", deliveryType: "authenticated", format: "jpg", mimeType: "image/jpeg", width: 10, height: 10, fileSize: 4 }],
    }) } });
    mocks.getAccessUrl.mockResolvedValue({ kind: "TEMPORARY_URL", url: "https://protected.example.test/signed-secret", expiresAt: new Date() });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(Buffer.from("jpeg"), { status: 200, headers: { "Content-Type": "image/jpeg" } })));

    const { GET } = await import("@/app/admin/coleta/social/media/[slideId]/route");
    const response = await GET(new Request("http://localhost/admin/coleta/social/media/slide"), { params: Promise.resolve({ slideId: "slide" }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toBe("jpeg");
    expect(mocks.getAccessUrl).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
