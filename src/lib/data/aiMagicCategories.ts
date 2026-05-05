export type AiMagicCategory = {
  id: string;
  label: string;
  icon: string;
};

export const AI_MAGIC_CATEGORIES: AiMagicCategory[] = [
  { id: 'Artistic',  label: 'Artistic',  icon: '🎨' },
  { id: 'Business',  label: 'Business',  icon: '💼' },
  { id: 'Religious', label: 'Religious', icon: '🛕' },
  { id: 'Sport',     label: 'Sport',     icon: '🏆' },
  { id: 'Barista',   label: 'Barista',   icon: '☕' },
  { id: 'LGBTQI+',   label: 'LGBTQI+',   icon: '🏳️‍🌈' }
];
