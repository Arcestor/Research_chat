"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ReportPayload } from "@/lib/types";

const MODEL_OPTIONS = [
  { label: "GPT-4o Mini", value: "openai/gpt-4o-mini" },
  { label: "GPT-4o", value: "openai/gpt-4o" },
  { label: "Claude 3.5 Sonnet", value: "anthropic/claude-3.5-sonnet" },
  { label: "Gemini 1.5 Pro", value: "google/gemini-pro-1.5" },
  { label: "Llama 3.1 70B", value: "meta-llama/llama-3.1-70b-instruct" },
  { label: "Mistral Large", value: "mistralai/mistral-large" }
];

const PROGRESS_STEPS = [
  { key: "searching", label: "Searching", description: "Resolving the website and gathering web context." },
  { key: "crawling", label: "Crawling", description: "Reading the company website for useful details." },
  { key: "analyzing", label: "Analyzing", description: "Structuring findings and competitor context." },
  { key: "done", label: "Done", description: "Report is ready." }
] as const;

const RESEARCH_TIMEOUT_MS = 60000;
const PDF_TIMEOUT_MS = 30000;
const SUBMIT_COOLDOWN_MS = 2000;

type ProgressKey = (typeof PROGRESS_STEPS)[number]["key"];

type ChatMessage =
  | {
      id: string;
      role: "user";
      content: string;
    }
  | {
      id: string;
      role: "assistant";
      query: string;
      status: ProgressKey;
      payload?: ReportPayload;
      error?: string;
    };

export default function ChatPage() {
  const [query, setQuery] = useState("");
  const [model, setModel] = useState(MODEL_OPTIONS[0].value);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [downloadState, setDownloadState] = useState<"idle" | "loading" | "error">("idle");
  const [formError, setFormError] = useState<string | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const lastSubmitAtRef = useRef(0);

  const lastPayload = useMemo(() => {
    return [...messages].reverse().find((message) => {
      return message.role === "assistant" && message.payload;
    }) as Extract<ChatMessage, { role: "assistant" }> | undefined;
  }, [messages]);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
      }
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQuery = query.trim();

    if (!trimmedQuery || isSubmitting) {
      return;
    }

    const now = Date.now();

    if (now - lastSubmitAtRef.current < SUBMIT_COOLDOWN_MS) {
      setFormError("Please wait a moment before starting another research request.");
      return;
    }

    lastSubmitAtRef.current = now;
    setFormError(null);

    const userMessageId = crypto.randomUUID();
    const assistantMessageId = crypto.randomUUID();

    setMessages((current) => [
      ...current,
      { id: userMessageId, role: "user", content: trimmedQuery },
      {
        id: assistantMessageId,
        role: "assistant",
        query: trimmedQuery,
        status: "searching"
      }
    ]);
    setQuery("");
    setIsSubmitting(true);
    setDownloadState("idle");
    startProgressSimulation(assistantMessageId);

    try {
      const response = await fetchWithTimeout(
        "/api/research",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ query: trimmedQuery, model })
        },
        RESEARCH_TIMEOUT_MS
      );

      const payload = (await response.json()) as ReportPayload | { error?: string };

      if (!response.ok || isApiError(payload)) {
        throw new Error(isApiError(payload) ? payload.error ?? "Research failed" : "Research failed");
      }

      const reportPayload = payload;

      finishProgressSimulation();
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantMessageId && message.role === "assistant"
            ? { ...message, status: "done", payload: reportPayload }
            : message
        )
      );
    } catch (error) {
      finishProgressSimulation();
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantMessageId && message.role === "assistant"
            ? {
                ...message,
                status: "done",
                error: error instanceof Error ? error.message : "Research failed"
              }
            : message
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDownloadPdf(payload: ReportPayload) {
    setDownloadState("loading");

    try {
      const response = await fetchWithTimeout(
        "/api/report",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        },
        PDF_TIMEOUT_MS
      );

      if (!response.ok) {
        throw new Error("PDF generation failed");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slugify(payload.query)}-research-report.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setDownloadState("idle");
    } catch {
      setDownloadState("error");
    }
  }

  function startProgressSimulation(assistantMessageId: string) {
    let stepIndex = 0;

    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
    }

    progressTimerRef.current = window.setInterval(() => {
      stepIndex = Math.min(stepIndex + 1, PROGRESS_STEPS.length - 2);
      const nextStatus = PROGRESS_STEPS[stepIndex].key;

      setMessages((current) =>
        current.map((message) =>
          message.id === assistantMessageId && message.role === "assistant"
            ? { ...message, status: nextStatus }
            : message
        )
      );
    }, 4500);
  }

  function finishProgressSimulation() {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Research Chat</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
              Enter a company name or website to build a structured research report.
            </p>
          </div>

          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Model
            <select
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              disabled={isSubmitting}
            >
              {MODEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </header>

        <section className="flex flex-1 flex-col gap-4 overflow-hidden py-4">
          <div className="flex-1 space-y-5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 sm:p-5">
            {messages.length === 0 ? (
              <EmptyState />
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <UserBubble key={message.id} content={message.content} />
                ) : (
                  <AssistantBubble
                    key={message.id}
                    message={message}
                    downloadState={downloadState}
                    onDownloadPdf={handleDownloadPdf}
                  />
                )
              )
            )}
          </div>

          <form
            className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
            onSubmit={handleSubmit}
          >
            <label className="sr-only" htmlFor="query">
              Company name or URL
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="query"
                name="query"
                className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-slate-500"
                placeholder="Stripe, Tesla, or https://example.com"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                disabled={isSubmitting}
              />
              <button
                className="min-h-11 rounded-md bg-slate-950 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-400"
                type="submit"
                disabled={isSubmitting || !query.trim()}
              >
                {isSubmitting ? "Researching" : "Send"}
              </button>
            </div>
            {lastPayload?.payload ? (
              <p className="mt-2 text-xs text-slate-500">
                Last report ready for {deriveDisplayName(lastPayload.payload.query)}.
              </p>
            ) : null}
            {formError ? <p className="mt-2 text-sm text-red-600">{formError}</p> : null}
          </form>
        </section>
      </div>
    </main>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center rounded-md border border-dashed border-slate-300 px-4 text-center">
      <h2 className="text-lg font-semibold">Start with a company</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
        The assistant will search, crawl, analyze, and return a report you can download as a PDF.
      </p>
    </div>
  );
}

function UserBubble({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-lg bg-slate-950 px-4 py-3 text-sm leading-6 text-white sm:max-w-[70%]">
        {content}
      </div>
    </div>
  );
}

function AssistantBubble({
  message,
  downloadState,
  onDownloadPdf
}: {
  message: Extract<ChatMessage, { role: "assistant" }>;
  downloadState: "idle" | "loading" | "error";
  onDownloadPdf: (payload: ReportPayload) => void;
}) {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-3xl rounded-lg border border-slate-200 bg-slate-50 p-4">
        <ProgressList status={message.status} />

        {message.error ? (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {message.error}
          </div>
        ) : null}

        {message.payload ? (
          <ReportCard
            payload={message.payload}
            downloadState={downloadState}
            onDownloadPdf={onDownloadPdf}
          />
        ) : null}
      </div>
    </div>
  );
}

function ProgressList({ status }: { status: ProgressKey }) {
  const activeIndex = PROGRESS_STEPS.findIndex((step) => step.key === status);

  return (
    <div className="grid gap-2 sm:grid-cols-4">
      {PROGRESS_STEPS.map((step, index) => {
        const isComplete = index < activeIndex || status === "done";
        const isActive = index === activeIndex && status !== "done";

        return (
          <div
            key={step.key}
            className={`rounded-md border p-3 ${
              isComplete
                ? "border-emerald-200 bg-emerald-50"
                : isActive
                  ? "border-slate-400 bg-white"
                  : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  isComplete
                    ? "bg-emerald-600 text-white"
                    : isActive
                      ? "bg-slate-950 text-white"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {isComplete ? "OK" : index + 1}
              </span>
              <span className="text-sm font-semibold">{step.label}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">{step.description}</p>
          </div>
        );
      })}
    </div>
  );
}

function ReportCard({
  payload,
  downloadState,
  onDownloadPdf
}: {
  payload: ReportPayload;
  downloadState: "idle" | "loading" | "error";
  onDownloadPdf: (payload: ReportPayload) => void;
}) {
  const analysis = payload.analysis;

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">{deriveDisplayName(payload.query)}</h2>
            <p className="mt-1 break-all text-sm text-slate-600">{payload.website ?? "Website not found"}</p>
          </div>
          <button
            className="min-h-10 rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-900 disabled:cursor-not-allowed disabled:text-slate-500"
            type="button"
            onClick={() => onDownloadPdf(payload)}
            disabled={downloadState === "loading"}
          >
            {downloadState === "loading" ? "Preparing PDF" : "Download PDF"}
          </button>
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-700">
          {analysis?.summary ?? "No AI summary was returned."}
        </p>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <InfoRow label="Phone" value={analysis?.phone ?? "Not found"} />
          <InfoRow label="Address" value={analysis?.address ?? "Not found"} />
        </div>
        {downloadState === "error" ? (
          <p className="mt-3 text-sm text-red-600">PDF generation failed. Try again.</p>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ListCard title="Products/Services" items={analysis?.productsServices ?? []} emptyText="No products or services found." />
        <ListCard title="Pain Points" items={analysis?.painPoints ?? []} emptyText="No pain points found." />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="text-base font-semibold">Competitors</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {payload.competitors.length > 0 ? (
            payload.competitors.map((competitor) => (
              <article
                key={`${competitor.name}-${competitor.website ?? ""}`}
                className="rounded-md border border-slate-200 p-3"
              >
                <h4 className="font-semibold">{competitor.name}</h4>
                <p className="mt-1 break-all text-xs text-slate-500">
                  {competitor.website ?? competitor.sourceUrl ?? "No website found"}
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {competitor.summary ?? "No summary available."}
                </p>
              </article>
            ))
          ) : (
            <p className="text-sm text-slate-600">No competitors were returned.</p>
          )}
        </div>
      </div>

      {payload.errors.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h3 className="text-sm font-semibold text-amber-900">Partial results</h3>
          <ul className="mt-2 space-y-1 text-sm text-amber-800">
            {payload.errors.map((error) => (
              <li key={`${error.stage}-${error.message}`}>
                {error.stage}: {error.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-100 p-3">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm text-slate-900">{value}</p>
    </div>
  );
}

function ListCard({
  title,
  items,
  emptyText
}: {
  title: string;
  items: string[];
  emptyText: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="text-base font-semibold">{title}</h3>
      {items.length > 0 ? (
        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
          {items.map((item) => (
            <li key={item} className="rounded-md bg-slate-50 px-3 py-2">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-600">{emptyText}</p>
      )}
    </div>
  );
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return slug || "company";
}

function deriveDisplayName(query: string): string {
  const trimmed = query.trim();
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const hostname = url.hostname.replace(/^www\./, "");
    if (hostname.includes(".")) {
      const name = hostname.split(".")[0];
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  } catch {
    // Not a valid URL, use as-is
  }
  return trimmed;
}

function isApiError(value: ReportPayload | { error?: string }): value is { error?: string } {
  return "error" in value;
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds`);
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
