// Verified against Groq's model/deprecation documentation on 2026-11-30.
// https://console.groq.com/docs/models
// https://console.groq.com/docs/deprecations
export const DEFAULT_MODEL = 'openai/gpt-oss-20b';
export const VISION_MODEL = 'qwen/qwen3.8-27b';
export const IMAGE_MODEL = 'cloudflare-flux-schnell';
export const MAX_VISION_IMAGES = 3;
export const models = [DEFAULT_MODEL, 'openai/gpt-oss-120b', VISION_MODEL, IMAGE_MODEL] as const;
export const modelCatalog = [
  { id: DEFAULT_MODEL, label: 'GPT OSS 20B — Fast', group: 'Text' },
  { id: 'openai/gpt-oss-120b', label: 'GPT OSS 120B', group: 'Text' },
  { id: VISION_MODEL, label: 'Qwen 3.8 27B — Vision (Preview)', group: 'Vision' },
  { id: IMAGE_MODEL, label: 'Flux Schnell — Free plan quota', group: 'Image generation' },
] as const;
const replacements: Record<string,string> = {
  'pollinations-flux': IMAGE_MODEL,
  'llama3-8b-8192': DEFAULT_MODEL,
  'gemma2-9b-it': DEFAULT_MODEL,
  'llama-3.1-8b-instant': DEFAULT_MODEL,
  'llama3-70b-8192': 'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
  'meta-llama/llama-4-scout-17b-16e-instruct': VISION_MODEL,
};
export function normalizeModel(value: unknown): unknown {
  return typeof value === 'string' ? replacements[value] ?? value : value;
}
