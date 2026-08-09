import { requireAdmin } from "@/lib/auth/require-admin";
import { CSV_HEADERS } from "@/features/csv-import/domain";

export async function GET() {
  await requireAdmin();
  const body = `\uFEFF${CSV_HEADERS.join(",")}\r\n`;
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="template-agenda.csv"',
      "cache-control": "private, no-store",
    },
  });
}
