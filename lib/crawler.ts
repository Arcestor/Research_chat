import { fetchWithTimeout } from "./http";
import type { CrawlRequest, CrawlResult } from "./types";

const MAX_TEXT_LENGTH = 20000;
const CRAWLER_TIMEOUT_MS = 15000;

export async function crawlUrl(request: CrawlRequest): Promise<CrawlResult> {
  const url = normalizeUrl(request.url);
  const response = await fetchWithTimeout(
    url,
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ResearchBot/1.0)"
      }
    },
    CRAWLER_TIMEOUT_MS
  );

  if (!response.ok) {
    throw new Error(`Failed to crawl ${url}: ${response.status}`);
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
    throw new Error(`Unsupported crawl content type: ${contentType || "unknown"}`);
  }

  const html = await response.text();
  const title = extractTitle(html);
  const text = htmlToText(html).slice(0, MAX_TEXT_LENGTH);

  return { url, title, text };
}

export async function crawlWebsite(url: string): Promise<CrawlResult> {
  return crawlUrl({ url });
}

function normalizeUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

function extractTitle(html: string): string | undefined {
  return html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim();
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}
