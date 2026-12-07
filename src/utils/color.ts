/** Darkens or lightens a 6-digit hex color by a signed factor (-1 to +1) */
export function adjustHexBrightness(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#CCCCCC';

  const num = Number.parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const shift = (channel: number): number => {
    const next = amount >= 0 ? channel + (255 - channel) * amount : channel * (1 + amount);
    return Math.min(255, Math.max(0, Math.round(next)));
  };

  const toHex = (n: number): string => n.toString(16).padStart(2, '0');
  return `#${toHex(shift(r))}${toHex(shift(g))}${toHex(shift(b))}`;
}
