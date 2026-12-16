export type BackoffOptions = {
  retries?: number;
  baseDelayMs?: number;
};

function statusOf(err: unknown): number | undefined {
  const e = err as { code?: number; status?: number; response?: { status?: number } };
  return e?.code ?? e?.status ?? e?.response?.status;
}

function isRetryable(err: unknown): boolean {
  const status = statusOf(err);
  return status === 429 || (typeof status === "number" && status >= 500);
}

/** Retries `fn` with exponential backoff on 429/5xx responses (§Phase 3). */
export async function withBackoff<T>(fn: () => Promise<T>, options: BackoffOptions = {}): Promise<T> {
  const retries = options.retries ?? 5;
  const baseDelayMs = options.baseDelayMs ?? 500;

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (!isRetryable(err) || attempt >= retries) throw err;
      const delay = baseDelayMs * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, delay));
      attempt += 1;
    }
  }
}
