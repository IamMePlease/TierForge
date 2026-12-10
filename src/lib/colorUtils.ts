export const TIER_PRESET_COLORS = [
  '#EF4444', // S - Crimson
  '#F97316', // A - Tangerine
  '#F59E0B', // B - Amber
  '#EAB308', // C - Gold
  '#84CC16', // D - Lime
  '#10B981', // Emerald
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
  '#6366F1', // Indigo
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#64748B', // Slate
];

export const ITEM_CARD_PRESET_COLORS = [
  '#1E293B',
  '#334155',
  '#7C2D12',
  '#713F12',
  '#14532D',
  '#134E4A',
  '#1E3A8A',
  '#312E81',
  '#581C87',
  '#831843',
  '#F8FAFC',
  '#FEF3C7',
];

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

/**
 * WCAG relative luminance contrast switch: returns dark ink (#0F172A) on bright backgrounds
 * and crisp white (#FFFFFF) on darker backgrounds.
 */
export function getContrastTextColor(bgHex: string): string {
  const rgb = hexToRgb(bgHex);
  if (!rgb) return '#FFFFFF';
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  return lum > 0.36 ? '#0F172A' : '#FFFFFF';
}

export function isSafeImageSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
  }
}
