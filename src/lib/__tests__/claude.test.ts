import { callClaude, failureMessage } from '../claude';

const reply = (status: number, body: unknown = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'hi' }] }) => ({ ok: status < 400, status, json: async () => body });
const base = { apiKey: 'k', model: 'm', content: 'x', maxTokens: 10, what: 'Scan', retryDelayMs: 1 };

describe('callClaude', () => {
  it('returns text and sends effort', async () => {
    let sent = '';
    const f = (async (_u: string, init: { body: string }) => { sent = init.body; return reply(200); }) as unknown as typeof fetch;
    expect(await callClaude({ ...base, effort: 'low' }, f)).toEqual({ text: 'hi', stopReason: 'end_turn' });
    expect(JSON.parse(sent).output_config).toEqual({ effort: 'low' });
  });
  it('retries once when Claude is busy, then works', async () => {
    let n = 0;
    const f = (async () => (++n === 1 ? reply(529) : reply(200))) as unknown as typeof fetch;
    expect((await callClaude(base, f)).text).toBe('hi');
    expect(n).toBe(2);
  });
  it('gives a friendly message after two busy answers', async () => {
    const f = (async () => reply(529)) as unknown as typeof fetch;
    await expect(callClaude(base, f)).rejects.toThrow('Claude is busy');
  });
  it('does not retry a rejected key', async () => {
    let n = 0;
    const f = (async () => { n++; return reply(401); }) as unknown as typeof fetch;
    await expect(callClaude(base, f)).rejects.toThrow('key was rejected');
    expect(n).toBe(1);
  });
  it('retries a network drop once, then explains', async () => {
    let n = 0;
    const f = (async () => { n++; throw new Error('Network request failed'); }) as unknown as typeof fetch;
    await expect(callClaude(base, f)).rejects.toThrow('Could not reach Claude');
    expect(n).toBe(2);
  });
  it('gives up after the time limit instead of spinning forever', async () => {
    const f = ((_u: string, init: { signal: AbortSignal }) => new Promise((_r, rej) => { init.signal.addEventListener('abort', () => rej(new Error('aborted'))); })) as unknown as typeof fetch;
    await expect(callClaude({ ...base, timeoutMs: 10 }, f)).rejects.toThrow('took too long');
  });
  it('words other failures plainly', () => {
    expect(failureMessage(400, 'Scan')).toBe('Scan failed (400).');
  });
});
