export type GradientStop = {
  color: string;
  offset: number;
};

export type GradientPreset = {
  id: string;
  label: string;
  name: string;
  main: string;
  mid: string;
  end: string;
  fourth?: string;
  background: string;
  recommendedTextColor: string;
  recommendedGlowColor: string;
  tags: string[];
  c1: string;
  c2: string;
  c3: string;
  c4?: string;
  s1?: number;
  s2?: number;
  s3?: number;
  s4?: number;
  stops?: GradientStop[];
};

function preset(
  id: string,
  label: string,
  main: string,
  mid: string,
  end: string,
  fourth = end,
  tags: string[] = [],
  background = '#ffffff',
  recommendedTextColor = '#111827',
  recommendedGlowColor = mid,
  extra: Partial<GradientPreset> = {}
): GradientPreset {
  return {
    id,
    label,
    name: label,
    main,
    mid,
    end,
    fourth,
    background,
    recommendedTextColor,
    recommendedGlowColor,
    tags,
    c1: main,
    c2: mid,
    c3: end,
    c4: fourth,
    ...extra
  };
}

export const gradientPresets: GradientPreset[] = [
  preset('qr-studio-ultra', 'QR Studio Ultra', '#21d4fd', '#7b2ff7', '#ff416c', '#ffd166', ['brand', 'neon']),
  preset('classic-black', 'Classic Black', '#000000', '#1f2933', '#000000', '#4b5563', ['print-safe', 'classic'], '#ffffff', '#111827', '#4b5563'),
  preset('ocean-blue', 'Ocean Blue', '#0f2027', '#2c5364', '#6dd5ed', '#b8f3ff', ['oceanic']),
  preset('transgender-pride', 'Transgender Pride', '#0077b6', '#c2186a', '#5a4fcf', '#0077b6', ['pride'], '#ffffff', '#111827', '#c2186a', { s1: 0, s2: 25, s3: 50, s4: 75 }),
  preset('sunset-neon', 'Sunset Neon', '#4b134f', '#ff5f6d', '#ffe082', '#21d4fd', ['neon', 'event']),
  preset('cyber-purple', 'Cyber Purple', '#1a0f3d', '#7b2ff7', '#00f2fe', '#ff4ecd', ['cyberpunk', 'tech']),
  preset('candy-pop', 'Candy Pop', '#ff4ecd', '#ffd166', '#5eead4', '#7c3aed', ['retail', 'bright']),
  preset('rainbow-pride', 'Rainbow Pride', '#d91463', '#ffd900', '#28c8d8', '#4b1598', ['pride'], '#ffffff', '#111827', '#d91463', {
    s1: 0,
    s2: 36,
    s3: 68,
    s4: 100,
    stops: [
      { color: '#d91463', offset: 0 },
      { color: '#e60000', offset: 16 },
      { color: '#ff7a00', offset: 30 },
      { color: '#ffd900', offset: 45 },
      { color: '#69d338', offset: 58 },
      { color: '#28c8d8', offset: 74 },
      { color: '#4b1598', offset: 100 }
    ]
  }),
  preset('gold-luxe', 'Gold Luxe', '#14110f', '#8b5e3c', '#e6a756', '#fff0b3', ['luxury', 'royal']),
  preset('forest-mint', 'Forest Mint', '#0b3d2e', '#11998e', '#9be15d', '#e4ffe8', ['nature', 'botanical']),
  preset('emerald-oracle', 'Emerald Oracle', '#052e1d', '#0f8f62', '#7ddf9b', '#e7fff1', ['mystic', 'botanical']),
  preset('cosmic-nebula', 'Cosmic Nebula', '#09041f', '#663399', '#e14eca', '#64d2ff', ['cosmic', 'mystic']),
  preset('volcanic-phoenix', 'Volcanic Phoenix', '#2b0503', '#c92a2a', '#ff8c1a', '#ffe066', ['fire', 'phoenix']),
  preset('luxury-marble', 'Luxury Marble', '#101010', '#b7a16a', '#f4ecd0', '#7f1d1d', ['luxury', 'wedding']),
  preset('moonlit-amethyst', 'Moonlit Amethyst', '#12091f', '#5b2a86', '#b28dff', '#e8ddff', ['mystic', 'royal']),
  preset('sapphire-eclipse', 'Sapphire Eclipse', '#050914', '#0f4c81', '#1ecbe1', '#d5f6ff', ['royal', 'tech']),
  preset('crimson-inferno', 'Crimson Inferno', '#1f0505', '#8f1111', '#ff4141', '#ffb199', ['fire', 'high-contrast']),
  preset('arctic-aurora', 'Arctic Aurora', '#07111f', '#2dd4bf', '#93c5fd', '#f0f9ff', ['cosmic', 'cool']),
  preset('rose-gold-sakura', 'Rose Gold Sakura', '#2a1118', '#b76e79', '#f4b6c2', '#fff1f2', ['wedding', 'retail']),
  preset('obsidian-royale', 'Obsidian Royale', '#020617', '#312e81', '#d4af37', '#f8fafc', ['royal', 'luxury']),
  preset('electric-circuit', 'Electric Circuit', '#020617', '#00e5ff', '#39ff14', '#f0fdfa', ['tech', 'hud']),
  preset('atlantean-aqua', 'Atlantean Aqua', '#06202a', '#008c95', '#6ee7f9', '#ecfeff', ['oceanic']),
  preset('bisexual-pride', 'Bisexual Pride', '#d60270', '#9b4f96', '#0038a8', '#0038a8', ['pride']),
  preset('sunset', 'Sunset', '#4b134f', '#ff5f6d', '#ffe082', '#ffe082', ['legacy']),
  preset('ocean', 'Ocean', '#0f2027', '#2c5364', '#6dd5ed', '#6dd5ed', ['legacy']),
  preset('non-binary-pride', 'Non-binary Pride', '#7a6500', '#007c89', '#8a2be2', '#1f1b2e', ['pride']),
  preset('forest', 'Forest', '#0b3d2e', '#11998e', '#9be15d', '#9be15d', ['legacy']),
  preset('cyber', 'Cyber', '#1a0f3d', '#7b2ff7', '#00f2fe', '#00f2fe', ['legacy', 'tech']),
  preset('coffee', 'Coffee', '#1f130f', '#6f4e37', '#c7905b', '#c7905b', ['legacy']),
  preset('pansexual-pride', 'Pansexual Pride', '#c0006b', '#8a6b00', '#0077b6', '#0077b6', ['pride']),
  preset('lava', 'Lava', '#3b0a0a', '#ff416c', '#ffb347', '#ffb347', ['fire']),
  preset('midnight', 'Midnight', '#0b1020', '#232526', '#6a82fb', '#6a82fb', ['cosmic']),
  preset('inclusive-pride', 'Inclusive Pride', '#004dff', '#8b00a8', '#7a6500', '#d00000', ['pride']),
  preset('berry', 'Berry', '#2b0f54', '#8e2de2', '#ff4ecd', '#ff4ecd', ['retail']),
  preset('obsidian-rose', 'Obsidian Rose', '#0f0c29', '#302b63', '#ff416c', '#ff416c', ['luxury']),
  preset('lesbian-pride', 'Lesbian Pride', '#c43a00', '#a24a00', '#c2186a', '#8f1d72', ['pride']),
  preset('velvet-night', 'Velvet Night', '#1a1a2e', '#16213e', '#0f3460', '#0f3460', ['legacy']),
  preset('deep-wine', 'Deep Wine', '#2b0f1c', '#5a1e36', '#a83279', '#a83279', ['luxury']),
  preset('silk-blue', 'Silk Blue', '#1f2a38', '#2c3e50', '#4ca1af', '#4ca1af', ['corporate']),
  preset('asexual-pride', 'Asexual Pride', '#050505', '#6f5bd6', '#2b2d42', '#8b00c9', ['pride']),
  preset('muted-gold', 'Muted Gold', '#232526', '#6f625d', '#b79891', '#b79891', ['luxury']),
  preset('ash-fade', 'Ash Fade', '#1f1c2c', '#4a445f', '#928dab', '#928dab', ['minimal']),
  preset('neon-pulse', 'Neon Pulse', '#0f2027', '#2c5364', '#00f2fe', '#00f2fe', ['neon']),
  preset('ultraviolet', 'Ultraviolet', '#240b36', '#6a1b75', '#c31432', '#c31432', ['mystic']),
  preset('digital-aurora', 'Digital Aurora', '#141e30', '#243b55', '#00c6ff', '#00c6ff', ['tech']),
  preset('burnt-amber', 'Burnt Amber', '#2c1b0f', '#8b5e3c', '#e6a756', '#e6a756', ['retail']),
  preset('graphite', 'Graphite', '#101214', '#232526', '#414345', '#414345', ['minimal']),
  preset('steel-fade', 'Steel Fade', '#1f2731', '#485563', '#7d8fa1', '#7d8fa1', ['corporate'])
];
