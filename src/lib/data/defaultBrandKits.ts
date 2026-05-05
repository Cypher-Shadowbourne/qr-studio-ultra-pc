export type BrandKit = {
  id: string;
  name: string;
  description?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fourthColor?: string;
  backgroundColor: string;
  gradientPresetId?: string;
  ringStyle?: string;
  ringGlowMode?: string;
  errorCorrection?: 'L' | 'M' | 'Q' | 'H';
  exportFormat?: string;
  printSizeMm?: number;
  logoDataUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
};

export const defaultBrandKits: BrandKit[] = [
  {
    id: 'qr-studio-ultra',
    name: 'QR Studio Ultra',
    description: 'The official app branding',
    primaryColor: '#6366f1',
    secondaryColor: '#a855f7',
    accentColor: '#ec4899',
    backgroundColor: '#ffffff',
    ringStyle: 'rounded',
    ringGlowMode: 'none',
    errorCorrection: 'Q'
  },
  {
    id: 'corporate-blue',
    name: 'Corporate Blue',
    description: 'Professional and trustworthy',
    primaryColor: '#1e40af',
    secondaryColor: '#3b82f6',
    accentColor: '#60a5fa',
    backgroundColor: '#ffffff',
    ringStyle: 'square',
    ringGlowMode: 'none',
    errorCorrection: 'M'
  },
  {
    id: 'luxury-black-gold',
    name: 'Luxury Black Gold',
    description: 'Premium and elegant',
    primaryColor: '#d4af37',
    secondaryColor: '#aa8c2e',
    accentColor: '#8c7323',
    backgroundColor: '#1a1a1a',
    ringStyle: 'rounded',
    ringGlowMode: 'outer',
    errorCorrection: 'H'
  },
  {
    id: 'eco-green',
    name: 'Eco Green',
    description: 'Sustainable and natural',
    primaryColor: '#15803d',
    secondaryColor: '#22c55e',
    accentColor: '#86efac',
    backgroundColor: '#ffffff',
    ringStyle: 'leaf',
    ringGlowMode: 'none',
    errorCorrection: 'M'
  },
  {
    id: 'neon-cyber',
    name: 'Neon Cyber',
    description: 'Futuristic and vibrant',
    primaryColor: '#00ff41',
    secondaryColor: '#008f11',
    accentColor: '#003b00',
    backgroundColor: '#0d0208',
    ringStyle: 'neon',
    ringGlowMode: 'full',
    errorCorrection: 'H'
  },
  {
    id: 'minimal-mono',
    name: 'Minimal Mono',
    description: 'Simple and clean',
    primaryColor: '#000000',
    secondaryColor: '#333333',
    accentColor: '#666666',
    backgroundColor: '#ffffff',
    ringStyle: 'square',
    ringGlowMode: 'none',
    errorCorrection: 'L'
  }
];
