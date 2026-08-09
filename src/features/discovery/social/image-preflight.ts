export interface SocialImagePreflightItem {
  name: string;
  internalIndex: number;
  originalSlideNumber: number;
  originalFormat: string;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  sentFormat: string;
  sentWidth: number;
  sentHeight: number;
  sentBytes: number;
  reductionFactor: number;
  reductionPercent: number;
}

export interface SocialImagePreflightReport {
  images: SocialImagePreflightItem[];
  imageCount: number;
  totalSentBytes: number;
  maximumDimension: number;
  jpegQuality: number;
}

export function emitSocialImagePreflight(
  report: SocialImagePreflightReport,
  log: (message: string) => void = console.log,
) {
  log(`IMAGE_PREFLIGHT=${JSON.stringify(report, null, 2)}`);
}
