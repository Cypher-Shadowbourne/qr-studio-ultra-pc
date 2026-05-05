export type AiProviderCapability = {
  id: string;
  label: string;
  apiBase: string;
  requiresApiKey: boolean;
  supportsJsonMode: boolean;
  supportsStructuredOutput: boolean;
  recommendedFor: string[];
  defaultModel: string;
  fallbackModels: string[];
  retryPolicy: string;
  quotaErrorCodes: string[];
  temporaryErrorCodes: string[];
  keyUrl: string;
  placeholder: string;
  implemented: boolean;
};

export const AI_PROVIDERS: AiProviderCapability[] = [
  { id: 'openai', label: 'OpenAI', apiBase: 'https://api.openai.com/v1', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: true, recommendedFor: ['structured design JSON', 'premium prompt following'], defaultModel: 'gpt-4o', fallbackModels: ['gpt-4o-mini'], retryPolicy: 'Retry truncated JSON once or twice; do not retry insufficient_quota.', quotaErrorCodes: ['insufficient_quota'], temporaryErrorCodes: ['rate_limit_exceeded', 'server_error'], keyUrl: 'https://platform.openai.com/api-keys', placeholder: 'sk-proj_...', implemented: true },
  { id: 'anthropic', label: 'Anthropic Claude', apiBase: 'https://api.anthropic.com/v1', requiresApiKey: true, supportsJsonMode: false, supportsStructuredOutput: true, recommendedFor: ['copywriting', 'long context'], defaultModel: 'claude-3-5-sonnet-latest', fallbackModels: ['claude-3-5-haiku-latest'], retryPolicy: 'Retry temporary overloads with backoff.', quotaErrorCodes: ['billing_error', 'insufficient_quota'], temporaryErrorCodes: ['overloaded_error', 'rate_limit_error'], keyUrl: 'https://console.anthropic.com/settings/keys', placeholder: 'sk-ant-...', implemented: false },
  { id: 'gemini', label: 'Google Gemini', apiBase: 'https://generativelanguage.googleapis.com/v1beta', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: true, recommendedFor: ['fast variations', 'multimodal planning'], defaultModel: 'gemini-2.5-flash', fallbackModels: ['gemini-2.0-flash'], retryPolicy: 'Treat 503 as temporary; retry with exponential backoff.', quotaErrorCodes: ['RESOURCE_EXHAUSTED'], temporaryErrorCodes: ['503', 'UNAVAILABLE'], keyUrl: 'https://aistudio.google.com/app/apikey', placeholder: 'AIza...', implemented: true },
  { id: 'openrouter', label: 'OpenRouter', apiBase: 'https://openrouter.ai/api/v1', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: false, recommendedFor: ['model routing', 'fallback coverage'], defaultModel: 'openrouter/auto', fallbackModels: ['google/gemini-flash-1.5', 'openai/gpt-4o-mini'], retryPolicy: 'Retry temporary provider errors; switch fallback model after one failure.', quotaErrorCodes: ['402', 'insufficient_quota'], temporaryErrorCodes: ['429', '502', '503'], keyUrl: 'https://openrouter.ai/settings/keys', placeholder: 'sk-or-v1-...', implemented: true },
  { id: 'mistral', label: 'Mistral', apiBase: 'https://api.mistral.ai/v1', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: true, recommendedFor: ['fast structured JSON'], defaultModel: 'mistral-large-latest', fallbackModels: ['mistral-small-latest'], retryPolicy: 'Retry 429/5xx with backoff.', quotaErrorCodes: ['insufficient_quota'], temporaryErrorCodes: ['429', '500', '503'], keyUrl: 'https://console.mistral.ai/api-keys', placeholder: '...', implemented: false },
  { id: 'deepseek', label: 'DeepSeek', apiBase: 'https://api.deepseek.com/v1', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: false, recommendedFor: ['cost-efficient JSON drafts'], defaultModel: 'deepseek-chat', fallbackModels: ['deepseek-reasoner'], retryPolicy: 'Retry transient 5xx; validate JSON strictly.', quotaErrorCodes: ['insufficient_quota'], temporaryErrorCodes: ['429', '500', '503'], keyUrl: 'https://platform.deepseek.com/api_keys', placeholder: 'sk-...', implemented: true },
  { id: 'groq', label: 'Groq', apiBase: 'https://api.groq.com/openai/v1', requiresApiKey: true, supportsJsonMode: true, supportsStructuredOutput: false, recommendedFor: ['low-latency idea generation'], defaultModel: 'llama-3.3-70b-versatile', fallbackModels: ['llama-3.1-8b-instant'], retryPolicy: 'Retry rate limits with short backoff.', quotaErrorCodes: ['insufficient_quota'], temporaryErrorCodes: ['rate_limit_exceeded', '503'], keyUrl: 'https://console.groq.com/keys', placeholder: 'gsk_...', implemented: true },
  { id: 'ollama', label: 'Ollama Local', apiBase: 'http://localhost:11434/api', requiresApiKey: false, supportsJsonMode: true, supportsStructuredOutput: false, recommendedFor: ['offline local drafts'], defaultModel: 'llama3.1', fallbackModels: ['qwen2.5', 'mistral'], retryPolicy: 'Do not retry missing local server as provider failure; show not configured/offline.', quotaErrorCodes: [], temporaryErrorCodes: ['ECONNREFUSED', 'timeout'], keyUrl: 'https://ollama.com', placeholder: 'local', implemented: false }
];

export const implementedAiProviders = AI_PROVIDERS.filter((provider) => provider.implemented);
