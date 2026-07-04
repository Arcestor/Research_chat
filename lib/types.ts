export type ApiErrorResponse = {
  error: string;
};

export type SearchRequest = {
  query: string;
  limit?: number;
};

export type SearchResult = {
  title: string;
  url: string;
  snippet?: string;
};

export type SerperResult = {
  title: string;
  link: string;
  snippet?: string;
  position?: number;
  source?: string;
};

export type CrawlRequest = {
  url: string;
};

export type CrawlResult = {
  url: string;
  title?: string;
  text: string;
};

export type ResearchRequest = {
  prompt: string;
  sources?: string[];
};

export type ResearchApiRequest = {
  query: string;
  model?: string;
};

export type ResearchResult = {
  answer: string;
  sources: SearchResult[];
};

export type ReportRequest = {
  researchId?: string;
  content: string;
};

export type ReportResult = {
  fileName: string;
  contentType: "application/pdf";
};

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type OpenRouterRequest = {
  messages: ChatMessage[];
  model?: string;
};

export type OpenRouterResult = {
  content: string;
  model?: string;
};

export type AIAnalysis = {
  summary: string;
  productsServices: string[];
  painPoints: string[];
  phone?: string | null;
  address?: string | null;
};

export type CompanyInfo = {
  name: string;
  website?: string;
  summary?: string;
  competitorSearchResults?: SerperResult[];
};

export type CompetitorInfo = {
  name: string;
  website?: string | null;
  summary?: string;
  sourceUrl?: string;
};

export type ResearchStageError = {
  stage:
    | "input"
    | "website-resolution"
    | "crawl"
    | "contact-search"
    | "competitor-search"
    | "analysis"
    | "competitors";
  message: string;
};

export type ReportPayload = {
  query: string;
  model?: string;
  website?: string;
  crawlData?: CrawlResult;
  contactSearchResults: SerperResult[];
  competitorSearchResults: SerperResult[];
  analysis?: AIAnalysis;
  competitors: CompetitorInfo[];
  errors: ResearchStageError[];
};

export type Competitor = {
  name: string;
  url?: string;
  description?: string;
};

export type CompetitorRequest = {
  company: string;
  website?: string;
};

export type DiscordMessageRequest = {
  content: string;
  username?: string;
};

export type DiscordMessageResult = {
  ok: boolean;
};

export type ReportPdfProps = {
  payload: ReportPayload;
};
