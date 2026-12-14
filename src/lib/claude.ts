/** One place that talks to Claude: a time limit, one retry for busy-server errors, and plain-English failures. */

export type ClaudeReply = { text: string; stopReason: string };
export type ClaudeCall = {
  apiKey: string;
  model: string;
  content: unknown;
  maxTokens: number;
  /** "low" keeps simple jobs (transcribing, short answers) quick and cheap. */
  effort?: 'low' | 'medium' | 'high';
  what: string; // "Scan" / "The question", for error messages
  timeoutMs?: number;
  retryDelayMs?: number;
};

const RETRYABLE = new Set([429, 500, 502, 503, 504, 529]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function failureMessage(status: number, what: string): string {
  if (status === 401) return 'Your Anthropic key was rejected. Check it in Settings.';
  if (status === 429) return 'Too many requests right now. Wait a minute and try again.';
  if (status === 529 || status >= 500) return 'Claude is busy right now. Try again in a minute.';
  return `${what} failed (${status}).`;
}

export async function callClaude(c: ClaudeCall, fetchFn: typeof fetch = fetch): Promise<ClaudeReply> {
  const body = JSON.stringify({
    model: c.model,
    max_tokens: c.maxTokens,
    messages: [{ role: 'user', content: c.content }],
    ...(c.effort ? { output_config: { effort: c.effort } } : {}),
  });
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), c.timeoutMs ?? 120_000);
    try {
      const res = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json', 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01',
          // A browser may only call the Anthropic API directly with this header (the key is the person's own, kept on their device).
          ...(typeof document !== 'undefined' ? { 'anthropic-dangerous-direct-browser-access': 'true' } : {}),
        },
        body,
        signal: ctl.signal,
      });
      if (res.ok) {
        const j = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
        const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');
        return { text, stopReason: j.stop_reason ?? '' };
      }
      lastStatus = res.status;
      if (!RETRYABLE.has(res.status) || attempt === 1) throw new Error(failureMessage(res.status, c.what));
    } catch (e) {
      const known = (e as Error).message;
      if (lastStatus && known === failureMessage(lastStatus, c.what)) throw e;
      // A request that timed out is not tried again: the answer may still be on its way and we would pay twice.
      if (attempt === 1 || ctl.signal.aborted) throw new Error(ctl.signal.aborted ? 'That took too long. Check your internet connection and try again.' : 'Could not reach Claude. Check your internet connection and try again.');
    } finally {
      clearTimeout(timer);
    }
    await wait(c.retryDelayMs ?? 1500);
  }
  throw new Error(failureMessage(lastStatus, c.what));
}
