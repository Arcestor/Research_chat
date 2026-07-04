import { NextResponse, type NextRequest } from "next/server";
import type { ApiErrorResponse, CrawlResult } from "@/lib/types";

export async function POST(
  _request: NextRequest
): Promise<NextResponse<CrawlResult | ApiErrorResponse>> {
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
