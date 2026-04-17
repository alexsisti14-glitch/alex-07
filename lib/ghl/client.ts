import { assertEnv } from "@/lib/utils";

/**
 * GHL REST client for the v2 LeadConnector API.
 *
 * Auth: Private Integration Token sent as `Authorization: Bearer <pit>`.
 * All requests require the `Version` header (pinned to 2021-07-28).
 * Rate limit: 100 req / 10s per location — on 429 we retry with exponential backoff.
 */

const MAX_RETRIES = 4;
const BASE_BACKOFF_MS = 500;

export class GhlApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown,
  ) {
    super(message);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export interface GhlRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

async function ghlFetch<T>(path: string, opts: GhlRequestOptions = {}): Promise<T> {
  const base = process.env.GHL_API_BASE ?? "https://services.leadconnectorhq.com";
  const version = process.env.GHL_API_VERSION ?? "2021-07-28";
  const pit = assertEnv("GHL_PIT");

  const url = new URL(path.startsWith("http") ? path : `${base}${path}`);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${pit}`,
    Version: version,
    Accept: "application/json",
  };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });

    if (res.status === 429 || res.status >= 500) {
      if (attempt === MAX_RETRIES) {
        const text = await res.text().catch(() => "");
        throw new GhlApiError(`GHL ${res.status} after ${attempt} retries`, res.status, text);
      }
      const retryAfter = Number(res.headers.get("retry-after"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : BASE_BACKOFF_MS * 2 ** attempt;
      await sleep(delay);
      continue;
    }

    if (!res.ok) {
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = await res.text().catch(() => "");
      }
      throw new GhlApiError(`GHL ${res.method ?? opts.method ?? "GET"} ${path} → ${res.status}`, res.status, body);
    }

    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  // Unreachable
  throw new GhlApiError("GHL fetch: exhausted retries", 0, null);
}

export const ghl = {
  get: <T>(path: string, query?: GhlRequestOptions["query"]) => ghlFetch<T>(path, { query }),
  post: <T>(path: string, body?: unknown, query?: GhlRequestOptions["query"]) =>
    ghlFetch<T>(path, { method: "POST", body, query }),
  put: <T>(path: string, body?: unknown, query?: GhlRequestOptions["query"]) =>
    ghlFetch<T>(path, { method: "PUT", body, query }),
  delete: <T>(path: string, query?: GhlRequestOptions["query"]) =>
    ghlFetch<T>(path, { method: "DELETE", query }),
};

export function locationId(): string {
  return assertEnv("GHL_LOCATION_ID");
}
