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
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept":
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://www.google.com/"
      }
    },
    CRAWLER_TIMEOUT_MS
  );

  if (!response.ok) {
    console.warn(`Crawl returned HTTP ${response.status} for ${url}, skipping`);
    return { url, title: undefined, text: "" };
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
    console.warn(`Unsupported content type "${contentType || "unknown"}" for ${url}, skipping`);
    return { url, title: undefined, text: "" };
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
