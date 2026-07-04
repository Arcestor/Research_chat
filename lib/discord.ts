import { fetchWithTimeout } from "./http";
import type { DiscordMessageRequest, DiscordMessageResult } from "./types";

const DISCORD_TIMEOUT_MS = 10000;

export class DiscordError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "DiscordError";
  }
}

export async function sendDiscordMessage(
  request: DiscordMessageRequest
): Promise<DiscordMessageResult> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;

  if (!webhookUrl) {
    throw new DiscordError("DISCORD_WEBHOOK_URL is not configured");
  }

  if (!request.content.trim()) {
    throw new DiscordError("Discord message content is required");
  }

  const response = await fetchWithTimeout(
    webhookUrl,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        content: request.content,
        username: request.username
      })
    },
    DISCORD_TIMEOUT_MS
  );

  if (response.status === 429) {
    throw new DiscordError("Discord rate limit exceeded", response.status);
  }

  if (!response.ok) {
    throw new DiscordError(`Discord webhook failed with status ${response.status}`, response.status);
  }

  return { ok: true };
}
