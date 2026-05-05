import type { RingGlowColorSource } from './ringStyles';

export type BrandKitCategory =
  | 'Premium'
  | 'Corporate'
  | 'Minimal'
  | 'Creative'
  | 'Cyber'
  | 'Nature'
  | 'Luxury'
  | 'Print-Safe';

export type BrandKit = {
  id: string;
  name: string;
  category: BrandKitCategory;
  description?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fourthColor?: string;
  backgroundColor: string;
  gradientPresetId?: string;
  fillMode?: string;
  mainShape?: string;
  bgShape?: string;
  eyeShape?: string;
  eyeOuterColor?: string;
  eyeInnerColor?: string;
  ringStyle?: string;
  ringGlowMode?: string;
  ringGlowColorSource?: RingGlowColorSource | string;
  centerOverlayStyle?: string;
  centerOverlayColorMode?: string;
  centerLogoDataUrl?: string;
  logoDataUrl?: string;
  frameEnabled?: boolean;
  frameTextTop?: string;
  frameTextBottom?: string;
  frameTextMode?: string;
  eccMode?: 'auto' | 'manual';
  manualEccLevel?: 'L' | 'M' | 'Q' | 'H';
  errorCorrection?: 'L' | 'M' | 'Q' | 'H';
  exportFormat?: string;
  printSizeMm?: number;
  designSnapshot?: Record<string, any>;
  scannabilityRisk: 'low' | 'medium' | 'high';
  recommendedUse: string;
  tags: string[];
  builtIn: boolean;
  legacy?: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
};

export const brandKitCategories = [
  'All',
  'Premium',
  'Corporate',
  'Minimal',
  'Creative',
  'Cyber',
  'Nature',
  'Luxury',
  'Print-Safe',
  'My Kits'
] as const;

export type BrandKitCategoryFilter = typeof brandKitCategories[number];

function kit(
  id: string,
  name: string,
  category: BrandKitCategory,
  description: string,
  primaryColor: string,
  secondaryColor: string,
  accentColor: string,
  backgroundColor: string,
  options: Partial<BrandKit> = {}
): BrandKit {
  return {
    id,
    name,
    category,
    description,
    primaryColor,
    secondaryColor,
    accentColor,
    backgroundColor,
    fillMode: options.fillMode ?? 'Solid',
    mainShape: options.mainShape ?? 'square',
    bgShape: options.bgShape ?? 'square',
    eyeShape: options.eyeShape ?? 'square',
    eyeOuterColor: options.eyeOuterColor ?? primaryColor,
    eyeInnerColor: options.eyeInnerColor ?? primaryColor,
    ringStyle: options.ringStyle ?? 'solid',
    ringGlowMode: options.ringGlowMode ?? 'off',
    ringGlowColorSource: options.ringGlowColorSource ?? 'ring',
    centerOverlayStyle: options.centerOverlayStyle ?? 'solid',
    centerOverlayColorMode: options.centerOverlayColorMode ?? 'solid',
    frameEnabled: options.frameEnabled ?? false,
    frameTextTop: options.frameTextTop,
    frameTextBottom: options.frameTextBottom,
    frameTextMode: options.frameTextMode ?? 'flat',
    eccMode: options.eccMode ?? 'auto',
    manualEccLevel: options.manualEccLevel,
    exportFormat: options.exportFormat ?? 'png',
    printSizeMm: options.printSizeMm,
    scannabilityRisk: options.scannabilityRisk ?? 'low',
    recommendedUse: options.recommendedUse ?? 'General QR branding',
    tags: options.tags ?? [category],
    builtIn: true,
    fourthColor: options.fourthColor,
    gradientPresetId: options.gradientPresetId
  };
}

export function normalizeBrandKit(value: Partial<BrandKit> & Record<string, any>): BrandKit {
  const fallbackCategory: BrandKitCategory = value.category ?? 'Premium';
  const normalized: BrandKit = {
    id: value.id || `kit_${Date.now()}`,
    name: value.name || 'Untitled Brand Kit',
    category: fallbackCategory,
    description: value.description || value.notes || 'Custom saved Brand Kit',
    primaryColor: value.primaryColor || '#000000',
    secondaryColor: value.secondaryColor || '#1a73e8',
    accentColor: value.accentColor || '#ff416c',
    fourthColor: value.fourthColor,
    backgroundColor: value.backgroundColor || '#ffffff',
    gradientPresetId: value.gradientPresetId,
    fillMode: value.fillMode,
    mainShape: value.mainShape,
    bgShape: value.bgShape,
    eyeShape: value.eyeShape,
    eyeOuterColor: value.eyeOuterColor,
    eyeInnerColor: value.eyeInnerColor,
    ringStyle: value.ringStyle,
    ringGlowMode: value.ringGlowMode,
    ringGlowColorSource: value.ringGlowColorSource,
    centerOverlayStyle: value.centerOverlayStyle,
    centerOverlayColorMode: value.centerOverlayColorMode,
    centerLogoDataUrl: value.centerLogoDataUrl || value.logoDataUrl,
    logoDataUrl: value.logoDataUrl || value.centerLogoDataUrl,
    frameEnabled: value.frameEnabled,
    frameTextTop: value.frameTextTop,
    frameTextBottom: value.frameTextBottom,
    frameTextMode: value.frameTextMode,
    eccMode: value.eccMode || (value.errorCorrection ? 'manual' : 'auto'),
    manualEccLevel: value.manualEccLevel || value.errorCorrection,
    errorCorrection: value.errorCorrection || value.manualEccLevel,
    exportFormat: value.exportFormat,
    printSizeMm: value.printSizeMm,
    designSnapshot: value.designSnapshot,
    scannabilityRisk: value.scannabilityRisk || 'medium',
    recommendedUse: value.recommendedUse || 'Legacy custom Brand Kit',
    tags: Array.isArray(value.tags) ? value.tags : ['Custom'],
    builtIn: Boolean(value.builtIn),
    legacy: !value.designSnapshot && !value.builtIn,
    notes: value.notes,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt
  };
  return normalized;
}

export const defaultBrandKits: BrandKit[] = [
  kit('qr-studio-ultra', 'QR Studio Ultra', 'Premium', 'Deep cyber purple, cyan, and magenta with controlled contrast.', '#120027', '#00a6c8', '#7a005d', '#ffffff', {
    fourthColor: '#26005c',
    fillMode: 'Linear',
    ringStyle: 'rounded',
    ringGlowMode: 'off',
    scannabilityRisk: 'medium',
    recommendedUse: 'Premium digital QR cards',
    tags: ['cyber', 'premium', 'app']
  }),
  kit('obsidian-luxe', 'Obsidian Luxe', 'Luxury', 'Black modules with champagne accents on ivory for premium print.', '#090909', '#2b2113', '#b38a35', '#fffdf5', {
    fourthColor: '#f0d48a',
    ringStyle: 'double',
    recommendedUse: 'Luxury labels and invitations',
    tags: ['luxury', 'print', 'gold']
  }),
  kit('midnight-sapphire', 'Midnight Sapphire', 'Luxury', 'Navy, sapphire, and silver with a clean white base.', '#081b3a', '#0f4c81', '#9fb3c8', '#ffffff', {
    fourthColor: '#d8e2ef',
    fillMode: 'Linear',
    recommendedUse: 'Corporate luxury collateral',
    tags: ['navy', 'luxury', 'corporate']
  }),
  kit('executive-blue', 'Executive Blue', 'Corporate', 'Deep blue with cyan accent, square modules, and white background.', '#0b2f6b', '#1769aa', '#00a3c8', '#ffffff', {
    recommendedUse: 'Business cards and corporate signage',
    tags: ['corporate', 'blue', 'safe']
  }),
  kit('fintech-emerald', 'Fintech Emerald', 'Corporate', 'Dark emerald with mint support for high-scannability finance QR.', '#064e3b', '#0f766e', '#78d9b0', '#ffffff', {
    recommendedUse: 'Fintech onboarding and payments',
    tags: ['finance', 'green', 'safe']
  }),
  kit('legal-mono', 'Legal Mono', 'Corporate', 'Charcoal-on-white legal style with maximum print reliability.', '#000000', '#2f343b', '#6b7280', '#ffffff', {
    scannabilityRisk: 'low',
    recommendedUse: 'Legal documents and office print',
    tags: ['legal', 'mono', 'print-safe']
  }),
  kit('clean-mono', 'Clean Mono', 'Minimal', 'Pure black QR on white with no risky styling.', '#000000', '#111111', '#4b5563', '#ffffff', {
    recommendedUse: 'Maximum compatibility',
    tags: ['minimal', 'mono', 'safe']
  }),
  kit('soft-graphite', 'Soft Graphite', 'Minimal', 'Graphite modules on soft off-white for a quieter modern look.', '#20242a', '#444b55', '#6b7280', '#fbfaf6', {
    recommendedUse: 'Modern documents and calm branding',
    tags: ['minimal', 'graphite']
  }),
  kit('neon-creator', 'Neon Creator', 'Creative', 'Purple/cyan/magenta gradient on white with dark finder patterns.', '#3b0764', '#006d8f', '#9d174d', '#ffffff', {
    fourthColor: '#111827',
    fillMode: 'Linear',
    scannabilityRisk: 'medium',
    recommendedUse: 'Creator pages and digital campaigns',
    tags: ['creative', 'neon']
  }),
  kit('rose-gold-studio', 'Rose Gold Studio', 'Creative', 'Deep plum modules with rose-gold accents on warm white.', '#3b1027', '#7f1d46', '#b76e79', '#fff8f2', {
    fourthColor: '#e7b7a0',
    ringStyle: 'rounded',
    recommendedUse: 'Studios, salons, and boutiques',
    tags: ['creative', 'rose gold']
  }),
  kit('cyber-pulse', 'Cyber Pulse', 'Cyber', 'Electric cyan and purple with high-contrast dark module anchors.', '#06121f', '#005f73', '#6d28d9', '#f8fbff', {
    fourthColor: '#00bcd4',
    fillMode: 'Linear',
    scannabilityRisk: 'medium',
    recommendedUse: 'Tech launches and event passes',
    tags: ['cyber', 'tech']
  }),
  kit('hologram-pro', 'Hologram Pro', 'Cyber', 'Blue/cyan holographic gradient with dark finder patterns.', '#082f49', '#0891b2', '#38bdf8', '#ffffff', {
    fourthColor: '#0f172a',
    fillMode: 'Linear',
    scannabilityRisk: 'medium',
    recommendedUse: 'Digital identity and SaaS collateral',
    tags: ['hologram', 'cyber']
  }),
  kit('forest-trust', 'Forest Trust', 'Nature', 'Deep forest green with mint accent on white.', '#064e3b', '#14532d', '#86efac', '#ffffff', {
    recommendedUse: 'Eco brands and outdoor services',
    tags: ['nature', 'green', 'safe']
  }),
  kit('botanical-gold', 'Botanical Gold', 'Nature', 'Deep olive with gold accent and ivory print background.', '#283618', '#526527', '#c6a15b', '#fffaf0', {
    fourthColor: '#7f8f3a',
    recommendedUse: 'Botanical packaging and premium food labels',
    tags: ['nature', 'gold', 'print']
  }),
  kit('label-ready-black', 'Label Ready Black', 'Print-Safe', 'Black on white, ECC Auto, no glow.', '#000000', '#111111', '#333333', '#ffffff', {
    scannabilityRisk: 'low',
    recommendedUse: 'Small labels and print production',
    tags: ['print-safe', 'label', 'mono']
  }),
  kit('packaging-pro', 'Packaging Pro', 'Print-Safe', 'Dark navy on white for packaging and retail labels.', '#07182f', '#123761', '#2f6b9f', '#ffffff', {
    scannabilityRisk: 'low',
    recommendedUse: 'Packaging, cartons, and retail print',
    tags: ['print-safe', 'packaging']
  })
].map(normalizeBrandKit);
