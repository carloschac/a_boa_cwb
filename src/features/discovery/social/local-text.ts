export interface LocalSocialTextExtraction {
  text: string;
  confidence: number;
  warnings: string[];
}

export interface LocalSocialTextExtractor {
  readonly name: string;
  readonly available: boolean;
  extract(imagePath: string): Promise<LocalSocialTextExtraction | null>;
}

/**
 * OCR local é uma evidência auxiliar opcional. A V1 não instala um binário
 * nativo pesado; ambientes que já possuam OCR podem injetar um adapter por
 * esta interface sem alterar o provider multimodal ou o pipeline editorial.
 */
export class UnavailableLocalSocialTextExtractor
  implements LocalSocialTextExtractor
{
  readonly name = "UNAVAILABLE";
  readonly available = false;

  async extract() {
    return null;
  }
}

export function extractSocialTextSignals(text: string) {
  const possibleDates = [
    ...new Set(
      text.match(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g) ?? [],
    ),
  ];
  const possibleTimes = [
    ...new Set(text.match(/\b\d{1,2}(?::\d{2})?\s*h\b/gi) ?? []),
  ];
  return { possibleDates, possibleTimes };
}
