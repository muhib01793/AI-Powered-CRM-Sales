export type AiErrorKind = 'timeout' | 'provider' | 'invalid';

/** Raised by providers. The service maps each kind to a specific HTTP status. */
export class AiProviderError extends Error {
  constructor(
    public readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export interface AiChatRequest {
  system: string;
  user: string;
  /** Ask the provider to return a JSON object. */
  expectJson?: boolean;
  maxTokens?: number;
}

/** Abstraction over any LLM API. Swap implementations without touching the CRM logic. */
export interface AiProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  complete(request: AiChatRequest): Promise<string>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');

/**
 * OpenAI Chat Completions over HTTPS. The key stays on the server and is never
 * sent to the browser. The timeout is enforced with AbortController.
 */
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  readonly model: string;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.apiKey = env.OPENAI_API_KEY?.trim() || undefined;
    this.model = env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
    this.timeoutMs = Number(env.AI_TIMEOUT_MS) > 0 ? Number(env.AI_TIMEOUT_MS) : 15000;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async complete(request: AiChatRequest): Promise<string> {
    if (!this.apiKey) throw new AiProviderError('provider', 'AI provider is not configured');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          max_tokens: request.maxTokens ?? 600,
          messages: [
            { role: 'system', content: request.system },
            { role: 'user', content: request.user },
          ],
          ...(request.expectJson ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        throw new AiProviderError('timeout', `AI provider did not respond within ${this.timeoutMs} ms`);
      }
      throw new AiProviderError('provider', 'Could not reach the AI provider');
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      // The provider's error body can echo request data, so it is not forwarded.
      throw new AiProviderError('provider', `AI provider returned HTTP ${response.status}`);
    }

    let payload: { choices?: { message?: { content?: unknown } }[] };
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      throw new AiProviderError('invalid', 'AI provider returned a non-JSON response');
    }

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new AiProviderError('invalid', 'AI provider returned an empty response');
    }
    return content;
  }
}
