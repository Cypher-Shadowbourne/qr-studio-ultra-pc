import { invoke } from '@tauri-apps/api/core';
import { implementedAiProviders } from './data/aiProviders';
import type { AiProvider, AiProviderKeys } from './settingsStore.svelte';

export const aiProviders: { id: AiProvider; label: string; model: string; keyUrl: string; placeholder: string }[] =
  implementedAiProviders.map((provider) => ({
    id: provider.id as AiProvider,
    label: provider.label,
    model: provider.defaultModel,
    keyUrl: provider.keyUrl,
    placeholder: provider.placeholder
  }));

export type AiMagicDesign = {
  gradient_start: string;
  gradient_mid: string;
  gradient_end: string;
  gradient_fourth?: string | null;
  ring_color: string;
  curved_text_top?: string | null;
  curved_text_bottom?: string | null;
  center_image_prompt: string;
  overall_style_prompt: string;
  provider_used?: AiProvider;
  model_used?: string;
};

export function getProviderLabel(provider: AiProvider | string | undefined) {
  return aiProviders.find((item) => item.id === provider)?.label ?? 'AI Magic';
}

export function getFallbackOrder(preferredProvider: AiProvider) {
  const ids = aiProviders.map((provider) => provider.id);
  return [preferredProvider, ...ids.filter((provider) => provider !== preferredProvider)];
}

export async function generateAiMagicDesign(
  prompt: string,
  preferredProvider: AiProvider,
  apiKeys: AiProviderKeys
) {
  return invoke<AiMagicDesign>('ai_magic', {
    prompt,
    preferredProvider,
    apiKeys
  });
}

export async function testAiProvider(provider: AiProvider, apiKeys: AiProviderKeys) {
  return invoke<AiMagicDesign>('ai_magic', {
    prompt: 'test connection with compact valid QR Studio Ultra JSON',
    preferredProvider: provider,
    apiKeys: {
      groq: provider === 'groq' ? apiKeys.groq : '',
      gemini: provider === 'gemini' ? apiKeys.gemini : '',
      deepseek: provider === 'deepseek' ? apiKeys.deepseek : '',
      openrouter: provider === 'openrouter' ? apiKeys.openrouter : '',
      openai: provider === 'openai' ? apiKeys.openai : ''
    }
  });
}
