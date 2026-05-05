export type ScannabilityRisk = "low" | "medium" | "high";

export type RingFamily =
  | "geometric"
  | "decorative"
  | "mystic"
  | "tech"
  | "expressive";

export type RingStyleId =
  | "none"
  | "solid"
  | "double"
  | "triple"
  | "dotted"
  | "dashed"
  | "rounded"
  | "diamond"
  | "gradient"
  | "inset"
  | "offset"
  | "segmented"
  | "beveled"
  | "embossed"
  | "engraved"
  | "hex"
  | "octagon"
  | "square_frame"
  | "beaded"
  | "pearl"
  | "rope"
  | "chain"
  | "laurel"
  | "lotus"
  | "crown"
  | "filigree"
  | "art_deco"
  | "rune"
  | "sigil"
  | "glyph"
  | "oracle"
  | "celestial"
  | "constellation"
  | "eclipse"
  | "halo"
  | "sacred_geometry"
  | "alchemical"
  | "hud"
  | "circuit"
  | "scanner"
  | "pulse"
  | "data"
  | "cyber"
  | "holographic"
  | "targeting"
  | "wave"
  | "flame"
  | "smoke"
  | "shard"
  | "solar_flare"
  | "electric"
  | "frost"
  | "crystal"
  | "neon_glow";

export type RingGlowMode =
  | "off"
  | "soft"
  | "neon"
  | "outer_aura"
  | "inner_glow"
  | "dual"
  | "pulse";

export type RingGlowColorSource = "ring" | "gradient" | "text" | "custom";

export type RingStyleDefinition = {
  id: RingStyleId;
  label: string;
  family: RingFamily;
  supportsGlow: boolean;
  implemented: boolean;
  fallbackStyle: RingStyleId;
  scannabilityRisk: ScannabilityRisk;
};

const implemented = true;
const planned = false;

export const RING_STYLES: RingStyleDefinition[] = [
  {
    id: "none",
    label: "No Ring",
    family: "geometric",
    supportsGlow: false,
    implemented,
    fallbackStyle: "none",
    scannabilityRisk: "low",
  },
  {
    id: "solid",
    label: "Solid Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "solid",
    scannabilityRisk: "low",
  },
  {
    id: "double",
    label: "Double Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "double",
    scannabilityRisk: "low",
  },
  {
    id: "triple",
    label: "Triple Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "dotted",
    label: "Dotted Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "dotted",
    scannabilityRisk: "medium",
  },
  {
    id: "dashed",
    label: "Dashed Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "dashed",
    scannabilityRisk: "medium",
  },
  {
    id: "rounded",
    label: "Rounded Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "rounded",
    scannabilityRisk: "low",
  },
  {
    id: "diamond",
    label: "Diamond Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "diamond",
    scannabilityRisk: "medium",
  },
  {
    id: "gradient",
    label: "Gradient Ring",
    family: "geometric",
    supportsGlow: true,
    implemented,
    fallbackStyle: "gradient",
    scannabilityRisk: "medium",
  },
  {
    id: "inset",
    label: "Inset Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "low",
  },
  {
    id: "offset",
    label: "Offset Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "segmented",
    label: "Segmented Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "beveled",
    label: "Beveled Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "low",
  },
  {
    id: "embossed",
    label: "Embossed Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "engraved",
    label: "Engraved Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "hex",
    label: "Hex Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "diamond",
    scannabilityRisk: "medium",
  },
  {
    id: "octagon",
    label: "Octagon Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "diamond",
    scannabilityRisk: "medium",
  },
  {
    id: "square_frame",
    label: "Square Frame Ring",
    family: "geometric",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "low",
  },
  {
    id: "beaded",
    label: "Beaded Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "pearl",
    label: "Pearl Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "beaded",
    scannabilityRisk: "medium",
  },
  {
    id: "rope",
    label: "Rope Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "chain",
    label: "Chain Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "segmented",
    scannabilityRisk: "medium",
  },
  {
    id: "laurel",
    label: "Laurel Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "beaded",
    scannabilityRisk: "high",
  },
  {
    id: "lotus",
    label: "Lotus Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "beaded",
    scannabilityRisk: "high",
  },
  {
    id: "crown",
    label: "Crown Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "high",
  },
  {
    id: "filigree",
    label: "Filigree Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "beaded",
    scannabilityRisk: "high",
  },
  {
    id: "art_deco",
    label: "Art Deco Ring",
    family: "decorative",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "segmented",
    scannabilityRisk: "medium",
  },
  {
    id: "rune",
    label: "Rune Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "sigil",
    label: "Sigil Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "rune",
    scannabilityRisk: "high",
  },
  {
    id: "glyph",
    label: "Glyph Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "rune",
    scannabilityRisk: "high",
  },
  {
    id: "oracle",
    label: "Oracle Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "rune",
    scannabilityRisk: "medium",
  },
  {
    id: "celestial",
    label: "Celestial Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "constellation",
    label: "Constellation Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "celestial",
    scannabilityRisk: "high",
  },
  {
    id: "eclipse",
    label: "Eclipse Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "halo",
    label: "Halo Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "low",
  },
  {
    id: "sacred_geometry",
    label: "Sacred Geometry Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "high",
  },
  {
    id: "alchemical",
    label: "Alchemical Ring",
    family: "mystic",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "rune",
    scannabilityRisk: "high",
  },
  {
    id: "hud",
    label: "HUD Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "circuit",
    label: "Circuit Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "scanner",
    label: "Scanner Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "hud",
    scannabilityRisk: "medium",
  },
  {
    id: "pulse",
    label: "Pulse Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "data",
    label: "Data Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "circuit",
    scannabilityRisk: "medium",
  },
  {
    id: "cyber",
    label: "Cyber Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "hud",
    scannabilityRisk: "medium",
  },
  {
    id: "holographic",
    label: "Holographic Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "gradient",
    scannabilityRisk: "medium",
  },
  {
    id: "targeting",
    label: "Targeting Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "wave",
    label: "Wave Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "flame",
    label: "Flame Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "high",
  },
  {
    id: "smoke",
    label: "Smoke Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "gradient",
    scannabilityRisk: "high",
  },
  {
    id: "shard",
    label: "Shard Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "diamond",
    scannabilityRisk: "high",
  },
  {
    id: "solar_flare",
    label: "Solar Flare Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "flame",
    scannabilityRisk: "high",
  },
  {
    id: "electric",
    label: "Electric Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "circuit",
    scannabilityRisk: "high",
  },
  {
    id: "frost",
    label: "Frost Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "crystal",
    scannabilityRisk: "medium",
  },
  {
    id: "crystal",
    label: "Crystal Ring",
    family: "expressive",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
  {
    id: "neon_glow",
    label: "Neon Glow Ring",
    family: "tech",
    supportsGlow: true,
    implemented: planned,
    fallbackStyle: "solid",
    scannabilityRisk: "medium",
  },
];

export const RING_GLOW_MODES: { id: RingGlowMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "soft", label: "Soft Glow" },
  { id: "neon", label: "Neon Glow" },
  { id: "outer_aura", label: "Outer Aura" },
  { id: "inner_glow", label: "Inner Glow" },
  { id: "dual", label: "Dual Glow" },
  { id: "pulse", label: "Pulse Glow" },
];

export const RING_GLOW_COLOR_SOURCES: {
  id: RingGlowColorSource;
  label: string;
}[] = [
  { id: "ring", label: "Match Ring Color" },
  { id: "gradient", label: "Match QR Gradient" },
  { id: "text", label: "Match Text Color" },
  { id: "custom", label: "Custom Glow Color" },
];

export function normalizeRingStyle(id: string): RingStyleId {
  // Handle legacy aliases
  if (
    id === "solid_glow" ||
    id === "neon_ring" ||
    id === "neon_glow_ring" ||
    id === "neon"
  )
    return "neon_glow";

  // Find the style definition
  const style = RING_STYLES.find((s) => s.id === id);
  if (!style) return "solid";

  // If implemented, use it; otherwise use its fallback
  if (style.implemented) return id as RingStyleId;
  return normalizeRingStyle(style.fallbackStyle);
}
