import { fetchWithTimeout } from "./http";
import { resolveCompanyWebsite, serperSearch } from "./serper";
import type {
  AIAnalysis,
  ChatMessage,
  CompanyInfo,
  CompetitorInfo,
  CrawlResult,
  OpenRouterRequest,
  OpenRouterResult,
  SerperResult
} from "./types";

const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_TIMEOUT_MS = 45000;

type OpenRouterChatChoice = {
  message?: {
    content?: string | null;
  };
};

type OpenRouterChatResponse = {
  choices?: OpenRouterChatChoice[];
  model?: string;
};

type OpenRouterErrorResponse = {
  error?: {
    message?: string;
  };
};

export class OpenRouterError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = "OpenRouterError";
  }
}

export async function generateCompanyAnalysis(
  crawlData: CrawlResult | CrawlResult[] | string,
  searchData: SerperResult[] | string,
  model: string
): Promise<AIAnalysis> {
  const content = await requestJsonCompletion({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are a business research analyst. Return only valid JSON. Do not include markdown, prose, comments, or code fences. The JSON object must match this schema exactly: {\"summary\":\"string\",\"productsServices\":[\"string\"],\"painPoints\":[\"string\"],\"phone\":\"string|null\",\"address\":\"string|null\"}."
      },
      {
        role: "user",
        content: JSON.stringify({
          task:
            "Analyze the company from the crawled website text and search snippets. Extract only phone and address values that appear in the provided text.",
          crawlData,
          searchData
        })
      }
    ]
  });

  return safeJsonParse<AIAnalysis>(content);
}

export async function suggestCompetitors(
  companyInfo: CompanyInfo,
  model: string
): Promise<CompetitorInfo[]> {
  const competitorSearchResults =
    companyInfo.competitorSearchResults ?? (await serperSearch(`${companyInfo.name} competitors`));
  const content = await requestJsonCompletion({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are a business research analyst. Return only valid JSON. Do not include markdown, prose, comments, or code fences. The JSON object must match this schema exactly: {\"competitors\":[{\"name\":\"string\",\"website\":\"string|null\",\"summary\":\"string\",\"sourceUrl\":\"string\"}]}."
      },
      {
        role: "user",
        content: JSON.stringify({
          task:
            "Suggest likely competitors using the company information and web search context. Prefer competitors supported by the supplied search results.",
          companyInfo,
          searchResults: competitorSearchResults
        })
      }
    ]
  });
  const parsed = safeJsonParse<{ competitors: CompetitorInfo[] }>(content);

  // Resolve competitor websites in parallel via Serper
  const resolvedCompetitors = await Promise.all(
    parsed.competitors.map(async (competitor) => {
      try {
        const website = await resolveCompanyWebsite(competitor.name);
        return { ...competitor, website };
      } catch {
        return { ...competitor, website: "" };
      }
    })
  );

  return resolvedCompetitors;
}

export async function createOpenRouterChatCompletion(
  request: OpenRouterRequest
): Promise<OpenRouterResult> {
  const model = request.model?.trim();

  if (!model) {
    throw new OpenRouterError("OpenRouter model is required");
  }

  const content = await requestChatCompletion({
    model,
    messages: request.messages,
    useJsonResponseFormat: false
  });

  return { content, model };
}

export function safeJsonParse<T>(content: string): T {
  try {
    return JSON.parse(content) as T;
  } catch {
    const stripped = stripMarkdownJsonFence(content);

    try {
      return JSON.parse(stripped) as T;
    } catch {
      const objectMatch = stripped.match(/\{[\s\S]*\}/);
      const arrayMatch = stripped.match(/\[[\s\S]*\]/);
      const jsonCandidate = objectMatch?.[0] ?? arrayMatch?.[0];

      if (!jsonCandidate) {
        throw new OpenRouterError("OpenRouter response did not contain valid JSON");
      }

      try {
        return JSON.parse(jsonCandidate) as T;
      } catch {
        throw new OpenRouterError("Failed to parse OpenRouter JSON response");
      }
    }
  }
}

async function requestJsonCompletion(request: {
  model: string;
  messages: ChatMessage[];
}): Promise<string> {
  try {
    return await requestChatCompletion({
      model: request.model,
      messages: request.messages,
      useJsonResponseFormat: true
    });
  } catch (error) {
    if (error instanceof OpenRouterError && error.status === 400) {
      return requestChatCompletion({
        model: request.model,
        messages: request.messages,
        useJsonResponseFormat: false
      });
    }

    throw error;
  }
}

async function requestChatCompletion(request: {
  model: string;
  messages: ChatMessage[];
  useJsonResponseFormat: boolean;
}): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = request.model.trim();

  if (!apiKey) {
    throw new OpenRouterError("OPENROUTER_API_KEY is not configured");
  }

  if (!model) {
    throw new OpenRouterError("OpenRouter model is required");
  }

  const response = await fetchWithTimeout(
    OPENROUTER_CHAT_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: request.messages,
        ...(request.useJsonResponseFormat
          ? { response_format: { type: "json_object" } }
          : {})
      })
    },
    OPENROUTER_TIMEOUT_MS
  );

  if (response.status === 429) {
    throw new OpenRouterError("OpenRouter rate limit exceeded", response.status);
  }

  if (!response.ok) {
    throw new OpenRouterError(await readOpenRouterError(response), response.status);
  }

  const data = (await response.json()) as OpenRouterChatResponse;
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new OpenRouterError("OpenRouter response did not include message content");
  }

  return content;
}

async function readOpenRouterError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as OpenRouterErrorResponse;
    return data.error?.message ?? `OpenRouter request failed with status ${response.status}`;
  } catch {
    return `OpenRouter request failed with status ${response.status}`;
  }
}

function stripMarkdownJsonFence(content: string): string {
  return content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}
