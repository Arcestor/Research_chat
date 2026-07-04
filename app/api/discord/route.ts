import { NextResponse, type NextRequest } from "next/server";
import { DiscordError, sendDiscordMessage } from "@/lib/discord";
import type { ApiErrorResponse, DiscordMessageRequest, DiscordMessageResult } from "@/lib/types";

export async function POST(
  request: NextRequest
): Promise<NextResponse<DiscordMessageResult | ApiErrorResponse>> {
  let body: DiscordMessageRequest;

  try {
    body = (await request.json()) as DiscordMessageRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    return NextResponse.json(await sendDiscordMessage(body));
  } catch (error) {
    if (error instanceof DiscordError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status === 429 ? 429 : 502 }
      );
    }

    return NextResponse.json({ error: "Failed to send Discord message" }, { status: 500 });
  }
}
