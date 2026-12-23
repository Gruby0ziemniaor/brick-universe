/** Sends requests to Claude from the desktop process, so the window never holds the key. */
import Anthropic from '@anthropic-ai/sdk';
const running = new Map<string, AbortController>();
const EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'];
export const cancelClaude = (id: string) => running.get(id)?.abort();
/** only the fields the program uses are passed on */
export function requestBody(b: any): any {
  if (typeof b?.model !== 'string' || !/^claude-[a-z0-9.-]{3,60}$/.test(b.model))
    throw new Error('The model name in Settings is not valid.');
  if (!Array.isArray(b.messages) || !b.messages.length) throw new Error('There is no message to send.');
  const effort = EFFORT.includes(b.output_config?.effort) ? b.output_config.effort : 'medium';
  return {
    model: b.model,
    max_tokens: Math.max(1024, Math.min(64000, Math.round(b.max_tokens) || 16000)),
    thinking: { type: 'adaptive' },
    system: typeof b.system === 'string' && b.system ? [{ type: 'text', text: b.system, cache_control: { type: 'ephemeral' } }] : undefined,
    messages: b.messages,
    tools: Array.isArray(b.tools) && b.tools.length ? b.tools : undefined,
    output_config: { effort, ...(b.output_config?.format ? { format: b.output_config.format } : {}) },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
}
export async function askClaude(
  id: string,
  key: string | null,
  body: unknown,
  onText: (t: string) => void,
  client = (k: string) => new Anthropic({ apiKey: k, maxRetries: 2 }),
): Promise<{ ok: boolean; message?: any; error?: string }> {
  if (!key) return { ok: false, error: 'No Claude API key is stored. Add one in Settings under Online services.' };
  const ac = new AbortController();
  running.set(id, ac);
  try {
    const s = client(key).beta.messages.stream(requestBody(body), { signal: ac.signal });
    s.on('text', (t: string) => onText(t));
    const m = await s.finalMessage();
    return { ok: true, message: JSON.parse(JSON.stringify(m)) };
  } catch (e) {
    return { ok: false, error: explain(e) };
  } finally {
    running.delete(id);
  }
}
export function explain(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return 'Stopped.';
  if (e instanceof Anthropic.AuthenticationError) return 'Claude did not accept the API key.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'This API key may not use the chosen model.';
  if (e instanceof Anthropic.NotFoundError) return 'The model named in Settings does not exist.';
  if (e instanceof Anthropic.RateLimitError) return 'The limit of this API account is reached. Try again later.';
  if (e instanceof Anthropic.APIConnectionError) return 'Claude could not be reached. Check the internet connection.';
  if (e instanceof Anthropic.APIError)
    return `Claude refused the request (${e.status ?? 'error'}): ${String((e as any).error?.error?.message ?? e.message).slice(0, 200)}`;
  return (e as Error)?.message || 'Claude did not answer.';
}
