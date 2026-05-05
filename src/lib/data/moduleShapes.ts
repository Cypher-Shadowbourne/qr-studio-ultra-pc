// QR dot (module) shape — controls how individual data pixels are drawn
export type ModuleShape = 'square' | 'circle' | 'rounded';

// QR finder-eye shape — controls the appearance of the three corner squares
export type EyeShape = 'square' | 'circle' | 'rounded';

// Background / sticker shape — controls the overall canvas clipping mask
export type BackgroundShape = 'square' | 'circle' | 'rounded' | 'diamond' | 'octagon';

// Fill type — controls whether a solid color or multi-stop gradient is used
export type FillType = 'Solid' | 'Linear';

export const MODULE_SHAPES: { id: ModuleShape; label: string }[] = [
  { id: 'square',  label: 'Square Blocks' },
  { id: 'circle',  label: 'Dots (Circles)' },
  { id: 'rounded', label: 'Rounded Blocks' }
];

export const EYE_SHAPES: { id: EyeShape; label: string }[] = [
  { id: 'square',  label: 'Square Eyes' },
  { id: 'circle',  label: 'Circular Eyes' },
  { id: 'rounded', label: 'Rounded Eyes' }
];

export const BACKGROUND_SHAPES: { id: BackgroundShape; label: string }[] = [
  { id: 'square',  label: 'Square' },
  { id: 'circle',  label: 'Round Sticker' },
  { id: 'rounded', label: 'Rounded Square' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'octagon', label: 'Octagon' }
];

export const FILL_TYPES: { id: FillType; label: string }[] = [
  { id: 'Solid',  label: 'Solid Color' },
  { id: 'Linear', label: 'Gradient' }
];
