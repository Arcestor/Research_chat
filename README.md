# Research Assistant

Next.js 14 App Router application that researches a company from a name or URL, crawls the company website, enriches context with Serper search, generates structured analysis through OpenRouter, and exports the result as a PDF.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create local environment variables:

```bash
cp .env.local.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.local.example .env.local
```

3. Fill in `.env.local`.

4. Run the development server:

```bash
npm run dev
```

5. Open `http://localhost:3000`.

## Scripts

```bash
npm run dev        # Start local dev server
npm run build      # Build for production
npm run start      # Run production build
npm run lint       # Run Next.js lint
npm run typecheck  # Run TypeScript checks
```

## Environment Variables

| Variable | Required | Used by | Description |
| --- | --- | --- | --- |
| `SERPER_API_KEY` | Yes | Server only | API key for `https://google.serper.dev/search`. Used for company website resolution, contact search, and competitor context. |
| `OPENROUTER_API_KEY` | Yes | Server only | API key for `https://openrouter.ai/api/v1/chat/completions`. Used for AI analysis and competitor suggestions. |
| `OPENROUTER_MODEL` | Optional | Server only | Default model if the request does not include one. The UI also sends a selected model explicitly. |
| `DISCORD_WEBHOOK_URL` | Optional | Server only | Discord webhook endpoint for the Discord integration route. |
| `NEXT_PUBLIC_APP_URL` | Optional | Client-safe | Public app URL placeholder for future share/deploy flows. Not required by the current UI. |

Secrets are not read in `app/page.tsx`. API keys are only touched in server-side libraries and route handlers.

## Architecture

```text
Browser UI
  |
  | POST /api/research { query, model }
  v
Research route
  |
  |-- If query is a URL: use directly
  |-- Else: resolveCompanyWebsite(name)
  |
  |-- crawlWebsite(url)
  |
  |-- In parallel:
  |     serperSearch("<query> contact phone address")
  |     serperSearch("<query> competitors")
  |
  |-- generateCompanyAnalysis(crawlData, searchData, model)
  |-- suggestCompetitors(companyInfo, model)
  |
  v
ReportPayload JSON
  |
  | POST /api/report ReportPayload
  v
Downloadable PDF
```

### Main Files

| Path | Responsibility |
| --- | --- |
| `app/page.tsx` | Chat-style frontend, progress states, model selector, final report rendering, PDF download. |
| `app/api/research/route.ts` | Orchestrates website resolution, crawling, search, AI analysis, and competitor suggestions. |
| `app/api/report/route.ts` | Accepts an existing `ReportPayload` and returns a downloadable PDF. |
| `app/api/test-serper/route.ts` | Temporary Serper test route for manual search and website-resolution checks. |
| `app/api/discord/route.ts` | Discord webhook route. |
| `lib/serper.ts` | Serper search wrapper and company website resolver. |
| `lib/crawler.ts` | Simple fetch-based HTML/text crawler. |
| `lib/openrouter.ts` | OpenRouter chat-completions client and strict JSON parsing helpers. |
| `lib/pdf.tsx` | React PDF report document and renderer. |
| `lib/discord.ts` | Discord webhook client. |
| `lib/http.ts` | Shared server-side fetch timeout helper. |
| `lib/types.ts` | Shared request, response, and report payload types. |

## API Summary

### `POST /api/research`

Input:

```json
{
  "query": "Stripe",
  "model": "openai/gpt-4o-mini"
}
```

Returns a `ReportPayload`:

```ts
{
  query: string;
  model?: string;
  website?: string;
  crawlData?: CrawlResult;
  contactSearchResults: SerperResult[];
  competitorSearchResults: SerperResult[];
  analysis?: AIAnalysis;
  competitors: CompetitorInfo[];
  errors: ResearchStageError[];
}
```

The route is partial-failure tolerant. If one stage fails, it records an entry in `errors` and returns whatever data was gathered.

### `POST /api/report`

Accepts a `ReportPayload` and returns:

```text
Content-Type: application/pdf
Content-Disposition: attachment; filename="<query>-research-report.pdf"
```

This route does not re-run research.

### `POST /api/discord`

Input:

```json
{
  "content": "Message text",
  "username": "Research Assistant"
}
```

Sends the message to `DISCORD_WEBHOOK_URL`.

## Hardening

- External calls use request timeouts:
  - Serper: 12 seconds
  - Crawler: 15 seconds
  - OpenRouter: 45 seconds
  - Discord: 10 seconds
- Client calls use request timeouts:
  - Research: 60 seconds
  - PDF generation: 30 seconds
- The chat UI disables submission during in-flight research.
- A short client-side cooldown prevents rapid repeated submissions.
- Route handlers return structured error responses where practical.
- `/api/research` records per-stage errors in the final payload instead of failing the whole report.

## Known Limitations

- The crawler is fetch-based, not headless-browser-based. JavaScript-heavy websites, bot-protected pages, cookie-gated pages, and client-rendered content may crawl poorly.
- HTML-to-text extraction is intentionally simple and may include repeated nav/footer text.
- Website resolution is heuristic. It filters common social and directory domains but may still choose an incorrect official site for ambiguous company names.
- AI output depends on the selected OpenRouter model and may vary in quality.
- `response_format: json_object` is attempted for OpenRouter calls, but unsupported models fall back to prompt-enforced JSON.
- Competitor discovery uses Serper search context plus model reasoning; it is not a verified market map.
- No persistent database is implemented. Reports live in browser state until downloaded.
- No authentication, user accounts, or server-side rate limiting are implemented.
- The current Discord route sends text content only. It does not attach generated PDFs yet.
- The temporary `/api/test-serper` route should be removed or protected before production deployment.

## Bonus Features Implemented

- Chat-style frontend with assistant progress messages.
- Sequential progress states for long-running research.
- User-selectable OpenRouter model dropdown.
- PDF generation with `@react-pdf/renderer`.
- Downloadable report PDF from the last payload.
- Partial-failure research orchestration.
- Serper-based official website resolution.
- Serper-based contact and competitor context search.
- Strict JSON prompting and safe JSON parser for OpenRouter responses.
- Markdown-fence stripping for model responses that wrap JSON in code blocks.
- Request timeouts for external integrations.
- Client-side request timeout and repeated-submission cooldown.
- Basic Discord webhook integration route.

## Deployment Notes

Before deployment:

1. Set server environment variables in the hosting provider.
2. Run:

```bash
npm run typecheck
npm run lint
npm run build
```

3. Remove or protect `/api/test-serper`.
4. Consider upgrading Next.js to a patched version if your package manager reports security advisories.
5. Add server-side rate limiting for public deployments.
