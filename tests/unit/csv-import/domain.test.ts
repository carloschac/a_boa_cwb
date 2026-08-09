import { describe, expect, it } from "vitest";
import {
  CSV_HEADERS,
  LEGACY_CSV_HEADERS,
  hashCsv,
  MAX_CSV_BYTES,
  parseCsvStructure,
  safeCsvText,
  validateCsvRow,
  type CsvPayload,
} from "@/features/csv-import/domain";

const encoder = new TextEncoder();
const venue = { id: "venue-1", slug: "estacao-aurora", status: "PUBLISHED" };
const tags = [{ id: "tag-1", slug: "musica-ao-vivo" }];
const base: CsvPayload = {
  venue_slug: venue.slug,
  title: "Noite Áurea!",
  description: "Descrição",
  start_date: "2026-08-20",
  start_time: "20:00",
  last_entry_date: "",
  last_entry_time: "",
  end_date: "",
  end_time: "",
  timezone: "America/Sao_Paulo",
  price_min: "",
  price_max: "",
  is_free: "true",
  has_open_bar: "",
  open_bar_description: "",
  open_bar_start_date: "",
  open_bar_start_time: "",
  open_bar_end_date: "",
  open_bar_end_time: "",
  external_url: "https://example.com/evento",
  source_url: "https://example.com/fonte",
  tags: "musica-ao-vivo",
};
const csv = (
  header: readonly string[] = [...CSV_HEADERS],
  values = header.map((h) => base[h as keyof CsvPayload] ?? ""),
) => `${header.join(",")}\n${values.join(",")}\n`;
const file = (content: string, name = "agenda.csv", type = "text/csv") => ({
  name,
  type,
  bytes: encoder.encode(content),
});

describe("CSV estrutural", () => {
  it("aceita arquivo válido e preserva linha", () =>
    expect(parseCsvStructure(file(csv())).rows[0]?.rowNumber).toBe(2));
  it("aceita o cabeçalho legado sem as novas colunas", () => {
    const parsed = parseCsvStructure(file(csv(LEGACY_CSV_HEADERS)));
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]?.payload.has_open_bar).toBe("");
  });
  it("rejeita extensão inválida", () =>
    expect(parseCsvStructure(file(csv(), "agenda.xlsx")).errors).toContain(
      "A extensão deve ser .csv",
    ));
  it("rejeita vazio e apenas cabeçalho", () => {
    expect(parseCsvStructure(file("")).errors).toContain("Arquivo vazio");
    expect(
      parseCsvStructure(file(`${CSV_HEADERS.join(",")}\n`)).errors,
    ).toContain("O arquivo contém apenas o cabeçalho");
  });
  it("rejeita cabeçalho ausente, desconhecido e duplicado", () => {
    expect(
      parseCsvStructure(file(csv(CSV_HEADERS.slice(0, -1)))).errors.some((e) =>
        e.includes("Cabeçalho ausente"),
      ),
    ).toBe(true);
    expect(
      parseCsvStructure(file("x\n1")).errors.some((e) =>
        e.includes("Coluna desconhecida"),
      ),
    ).toBe(true);
    expect(
      parseCsvStructure(file(`venue_slug,venue_slug\nx,x`)).errors,
    ).toContain("Cabeçalho duplicado");
  });
  it("rejeita CSV malformado", () =>
    expect(
      parseCsvStructure(file(`${CSV_HEADERS.join(",")}\n"sem fim`)).errors.some(
        (e) => e.includes("malformado"),
      ),
    ).toBe(true));
  it("rejeita tamanho e linhas excedentes", () => {
    expect(
      parseCsvStructure({
        name: "a.csv",
        type: "text/csv",
        bytes: new Uint8Array(MAX_CSV_BYTES + 1),
      }).errors,
    ).toContain("Arquivo acima de 2 MB");
    const many = `${CSV_HEADERS.join(",")}\n${Array.from({ length: 1001 }, () => CSV_HEADERS.map(() => "").join(",")).join("\n")}`;
    expect(parseCsvStructure(file(many)).errors).toContain(
      "O arquivo excede 1.000 linhas",
    );
  });
  it("gera SHA-256 estável e neutraliza fórmula", () => {
    expect(hashCsv(encoder.encode("abc"))).toHaveLength(64);
    expect(safeCsvText("=CMD()")).toBe("'=CMD()");
  });
});

describe("validação de linha", () => {
  it("normaliza título, UTC e chave determinística", () => {
    const a = validateCsvRow(base, [venue], tags),
      b = validateCsvRow({ ...base, title: "Noite Aurea" }, [venue], tags);
    expect(a.errors).toEqual([]);
    expect(a.normalized?.normalizedTitle).toBe("noite aurea");
    expect(a.normalized?.deduplicationKey).toBe(b.normalized?.deduplicationKey);
    expect(a.normalized?.hasOpenBar).toBe(false);
    expect(a.normalized?.lastEntryAt).toBeNull();
  });
  it.each([
    [{ venue_slug: "ausente" }, "Estabelecimento inexistente"],
    [{ title: "   " }, "Título obrigatório"],
    [{ timezone: "Planeta/Marte" }, "Timezone inválido"],
    [{ start_date: "2026-02-30" }, "Data inicial inválida"],
    [{ start_time: "25:00" }, "Horário inicial inválido"],
    [{ is_free: "sim" }, "Booleano is_free inválido"],
    [{ price_min: "-1", is_free: "false" }, "Preço mínimo"],
    [{ external_url: "javascript:alert(1)" }, "Link externo"],
  ])("rejeita dado inválido %o", (change, message) =>
    expect(
      validateCsvRow({ ...base, ...change }, [venue], tags).errors.join(" "),
    ).toContain(message),
  );
  it("rejeita fim anterior, preço gratuito e máximo menor", () => {
    expect(
      validateCsvRow(
        { ...base, end_date: "2026-08-20", end_time: "19:00" },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("posterior");
    expect(
      validateCsvRow(
        { ...base, price_min: "10.00" },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("gratuito");
    expect(
      validateCsvRow(
        { ...base, is_free: "false", price_min: "20.00", price_max: "10.00" },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("maior");
  });
  it("rejeita estabelecimento incompatível e avisa/ignora tag desconhecida", () => {
    expect(
      validateCsvRow(base, [{ ...venue, status: "ARCHIVED" }], tags).errors,
    ).toContain("Estabelecimento deve estar em rascunho ou publicado");
    expect(
      validateCsvRow(base, [{ ...venue, status: "DRAFT" }], tags).errors,
    ).toEqual([]);
    const result = validateCsvRow(
      { ...base, tags: "musica-ao-vivo|desconhecida" },
      [venue],
      tags,
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings.join()).toContain("desconhecida");
    expect(result.normalized?.tags).toHaveLength(1);
  });
  it("aceita agenda e open bar completos", () => {
    const result = validateCsvRow(
      {
        ...base,
        start_date: "2026-08-20",
        start_time: "23:00",
        last_entry_date: "2026-08-21",
        last_entry_time: "02:00",
        end_date: "2026-08-21",
        end_time: "05:00",
        has_open_bar: "true",
        open_bar_description: "Bebidas selecionadas",
        open_bar_start_date: "2026-08-21",
        open_bar_start_time: "00:00",
        open_bar_end_date: "2026-08-21",
        open_bar_end_time: "03:00",
      },
      [venue],
      tags,
    );
    expect(result.errors).toEqual([]);
    expect(result.normalized?.hasOpenBar).toBe(true);
    expect(result.normalized?.lastEntryAt?.toISOString()).toBe(
      "2026-08-21T05:00:00.000Z",
    );
  });
  it("aceita open bar sem descrição ou horários", () => {
    const result = validateCsvRow(
      { ...base, has_open_bar: "true" },
      [venue],
      tags,
    );
    expect(result.errors).toEqual([]);
    expect(result.normalized?.openBarDescription).toBeNull();
  });
  it("limpa detalhes quando has_open_bar=false", () => {
    const result = validateCsvRow(
      {
        ...base,
        has_open_bar: "false",
        open_bar_description: "Ignorar",
      },
      [venue],
      tags,
    );
    expect(result.errors).toEqual([]);
    expect(result.normalized?.hasOpenBar).toBe(false);
    expect(result.normalized?.openBarDescription).toBeNull();
  });
  it("rejeita booleano e intervalos operacionais inválidos", () => {
    expect(
      validateCsvRow(
        { ...base, has_open_bar: "sim" },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("has_open_bar");
    expect(
      validateCsvRow(
        {
          ...base,
          end_date: "2026-08-20",
          end_time: "23:00",
          last_entry_date: "2026-08-21",
          last_entry_time: "00:00",
        },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("encerramento");
    expect(
      validateCsvRow(
        {
          ...base,
          end_date: "2026-08-20",
          end_time: "23:00",
          has_open_bar: "true",
          open_bar_start_date: "2026-08-20",
          open_bar_start_time: "19:00",
        },
        [venue],
        tags,
      ).errors.join(" "),
    ).toContain("Open bar");
  });
});
