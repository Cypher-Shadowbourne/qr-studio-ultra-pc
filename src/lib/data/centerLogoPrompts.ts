import { designPresets } from './designPresets';

export type CenterLogoPrompt = {
  id: string;
  presetId: string;
  label: string;
  prompt: string;
  negativePrompt: string;
  recommendedShape: 'circle' | 'emblem' | 'mascot' | 'icon' | 'seal';
  styleTags: string[];
  safeForSmallSize: boolean;
};

export const centerLogoPrompts: CenterLogoPrompt[] = designPresets.map((preset) => ({
  id: `${preset.id}-center-logo`,
  presetId: preset.id,
  label: preset.label,
  prompt: preset.centerLogoPrompt,
  negativePrompt: 'No tiny lettering, no noisy background, no low contrast, no photoreal clutter, no thin unreadable strokes.',
  recommendedShape: preset.category === 'Retail/Product' ? 'icon' : preset.category === 'Wedding/Event' ? 'seal' : 'emblem',
  styleTags: [preset.category, preset.ringStyle, preset.ringGlowMode],
  safeForSmallSize: preset.scannabilityRisk !== 'high'
}));
