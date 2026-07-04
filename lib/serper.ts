import { fetchWithTimeout } from "./http";
import type { SearchRequest, SearchResult, SerperResult } from "./types";

const SERPER_SEARCH_URL = "https://google.serper.dev/search";
const SERPER_TIMEOUT_MS = 12000;

const BLOCKED_HOST_PARTS = [
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "tiktok.com",
  "crunchbase.com",
  "bloomberg.com",
  "wikipedia.org",
  "glassdoor.com",
  "indeed.com",
  "yelp.com",
  "trustpilot.com",
  "pitchbook.com",
  "zoominfo.com",
  "apollo.io",
  "opencorporates.com",
  "dnb.com"
];

type SerperOrganicResult = {
  title?: string;
  link?: string;
  snippet?: string;
  position?: number;
  source?: string;
};

type SerperSearchResponse = {
  organic?: SerperOrganicResult[];
};

type SerperOrganicResultWithLink = SerperOrganicResult & {
  title: string;
  link: string;
};

export class SerperError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "SerperError";
  }
}

export async function serperSearch(query: string): Promise<SerperResult[]> {
  const apiKey = process.env.SERPER_API_KEY;

  if (!apiKey) {
    throw new SerperError("SERPER_API_KEY is not configured");
  }

  const trimmedQuery = query.trim();

  if (!trimmedQuery) {
    throw new SerperError("Search query is required");
  }

  const response = await fetchWithTimeout(
    SERPER_SEARCH_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey
      },
      body: JSON.stringify({ q: trimmedQuery })
    },
    SERPER_TIMEOUT_MS
  );

  if (response.status === 429) {
    throw new SerperError("Serper rate limit exceeded", response.status);
  }

  if (!response.ok) {
    throw new SerperError(`Serper search failed with status ${response.status}`, response.status);
  }

  const data = (await response.json()) as SerperSearchResponse;

  return (data.organic ?? [])
    .filter(hasTitleAndLink)
    .map((result) => ({
      title: result.title,
      link: result.link,
      snippet: result.snippet,
      position: result.position,
      source: result.source
    }));
}

export async function resolveCompanyWebsite(name: string): Promise<string> {
  const companyName = name.trim();

  if (!companyName) {
    throw new SerperError("Company name is required");
  }

  const results = await serperSearch(`${companyName} official website`);
  const match = results.find((result) => isLikelyOfficialWebsite(result.link));

  if (!match) {
    throw new SerperError(`Unable to resolve official website for "${companyName}"`);
  }

  return normalizeWebsiteUrl(match.link);
}

export async function searchSerper(request: SearchRequest): Promise<SearchResult[]> {
  const results = await serperSearch(request.query);
  const limitedResults = typeof request.limit === "number" ? results.slice(0, request.limit) : results;

  return limitedResults.map((result) => ({
    title: result.title,
    url: result.link,
    snippet: result.snippet
  }));
}

function isLikelyOfficialWebsite(link: string): boolean {
  let hostname: string;

  try {
    hostname = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }

  return !BLOCKED_HOST_PARTS.some((blockedHost) => {
    return hostname === blockedHost || hostname.endsWith(`.${blockedHost}`);
  });
}

function normalizeWebsiteUrl(link: string): string {
  const url = new URL(link);
  url.hash = "";
  url.search = "";
  url.pathname = "/";

  return url.toString();
}

function hasTitleAndLink(result: SerperOrganicResult): result is SerperOrganicResultWithLink {
  return Boolean(result.title && result.link);
}
