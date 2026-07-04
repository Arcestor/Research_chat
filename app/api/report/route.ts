import { NextResponse, type NextRequest } from "next/server";
import { renderReportPdf } from "@/lib/pdf";
import type { ApiErrorResponse, ReportPayload } from "@/lib/types";

export async function POST(
  request: NextRequest
): Promise<NextResponse<Buffer | ApiErrorResponse>> {
  let payload: ReportPayload;

  try {
    payload = (await request.json()) as ReportPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isReportPayload(payload)) {
    return NextResponse.json({ error: "Invalid report payload" }, { status: 400 });
  }

  try {
    const pdfBuffer = await renderReportPdf(payload);
    const fileName = `${slugify(payload.query)}-research-report.pdf`;

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(pdfBuffer.byteLength)
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to render PDF"
      },
      { status: 500 }
    );
  }
}

function isReportPayload(value: unknown): value is ReportPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as Partial<ReportPayload>;

  return (
    typeof payload.query === "string" &&
    Array.isArray(payload.contactSearchResults) &&
    Array.isArray(payload.competitorSearchResults) &&
    Array.isArray(payload.competitors) &&
    Array.isArray(payload.errors)
  );
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return slug || "company";
}
