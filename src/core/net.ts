/** 一時的な失敗(429/5xx/接続エラー)だけを指数バックオフで再試行する。 */
export async function fetchRetry(
  url: string,
  init: RequestInit = {},
  opts: { attempts?: number; timeoutMs?: number; baseDelayMs?: number } = {},
): Promise<Response> {
  const { attempts = 4, timeoutMs = 60_000, baseDelayMs = 800 } = opts;
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    let wait = baseDelayMs * 2 ** i;
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      const error = new HttpError(res.status, `HTTP ${res.status} ${res.statusText}: ${url}`);
      if (!retryable) throw error;
      const retryAfter = Number(res.headers.get("retry-after"));
      if (Number.isFinite(retryAfter) && retryAfter > 0) wait = Math.min(retryAfter * 1000, 30_000);
      lastError = error;
    } catch (error) {
      if (error instanceof HttpError && error.status !== 429 && error.status < 500) throw error;
      lastError = error;
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, wait));
  }
  throw lastError;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
