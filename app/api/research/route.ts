import { NextResponse, type NextRequest } from "next/server";
import { crawlWebsite } from "@/lib/crawler";
import { generateCompanyAnalysis, suggestCompetitors } from "@/lib/openrouter";
import { resolveCompanyWebsite, serperSearch } from "@/lib/serper";
import type {
  AIAnalysis,
  CompetitorInfo,
  CrawlResult,
  ReportPayload,
  ResearchApiRequest,
  ResearchStageError,
  SerperResult
} from "@/lib/types";

const DEFAULT_MODEL = process.env.OPENROUTER_MODEL;

export async function POST(request: NextRequest): Promise<NextResponse<ReportPayload>> {
  const errors: ResearchStageError[] = [];
  const body = await readResearchRequest(request);
  const query = body?.query?.trim() ?? "";
  const model = body?.model?.trim() || DEFAULT_MODEL;

  if (!query) {
    return NextResponse.json(
      {
        query,
        model,
        contactSearchResults: [],
        competitorSearchResults: [],
        competitors: [],
        errors: [{ stage: "input", message: "query is required" }]
      },
      { status: 400 }
    );
  }

  let website = isUrl(query) ? normalizeInputUrl(query) : undefined;
  let crawlData: CrawlResult | undefined;
  let contactSearchResults: SerperResult[] = [];
  let competitorSearchResults: SerperResult[] = [];
  let analysis: AIAnalysis | undefined;
  let competitors: CompetitorInfo[] = [];

  if (!website) {
    website = await captureStage(errors, "website-resolution", () => resolveCompanyWebsite(query));
  }

  if (website) {
    crawlData = await captureStage(errors, "crawl", () => crawlWebsite(website));
  }

  const [contactResults, competitorResults] = await Promise.all([
    captureStage(errors, "contact-search", () => serperSearch(`${query} contact phone address`)),
    captureStage(errors, "competitor-search", () => serperSearch(`${query} competitors`))
  ]);

  contactSearchResults = contactResults ?? [];
  competitorSearchResults = competitorResults ?? [];

  if (model) {
    const analysisInput = crawlData ?? "";
    const searchInput = [...contactSearchResults, ...competitorSearchResults];

    analysis = await captureStage(errors, "analysis", () =>
      generateCompanyAnalysis(analysisInput, searchInput, model)
    );

    competitors = (await captureStage(errors, "competitors", () =>
      suggestCompetitors(
        {
          name: query,
          website,
          summary: analysis?.summary,
          competitorSearchResults
        },
        model
      )
    )) ?? [];
  } else {
    errors.push({
      stage: "analysis",
      message: "model is required for OpenRouter analysis"
    });
    errors.push({
      stage: "competitors",
      message: "model is required for OpenRouter competitor suggestions"
    });
  }

  return NextResponse.json({
    query,
    model,
    website,
    crawlData,
    contactSearchResults,
    competitorSearchResults,
    analysis,
    competitors,
    errors
  });
}

async function readResearchRequest(request: NextRequest): Promise<ResearchApiRequest | null> {
  try {
    return (await request.json()) as ResearchApiRequest;
  } catch {
    return null;
  }
}

async function captureStage<T>(
  errors: ResearchStageError[],
  stage: ResearchStageError["stage"],
  action: () => Promise<T>
): Promise<T | undefined> {
  try {
    return await action();
  } catch (error) {
    errors.push({
      stage,
      message: error instanceof Error ? error.message : "Unknown error"
    });
    return undefined;
  }
}

function isUrl(value: string): boolean {
  const trimmedValue = value.trim();

  if (!/^https?:\/\//i.test(trimmedValue) && !/^[^\s]+\.[^\s]+$/.test(trimmedValue)) {
    return false;
  }

  try {
    new URL(normalizeInputUrl(trimmedValue));
    return true;
  } catch {
    return false;
  }
}

function normalizeInputUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}
