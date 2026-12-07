import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = path.resolve(__dirname, '../src/features/catalog/catalogData.json');
const THUMB_DIR = path.resolve(__dirname, '../public/thumbnails');

fs.mkdirSync(THUMB_DIR, { recursive: true });
const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));

function renderSilhouette(item) {
  const c = item.defaultColor;
  const a = item.accentColor;
  const k = item.proceduralKind;

  if (k.includes('sofa')) {
    return `<rect x="18" y="44" width="60" height="22" rx="5" fill="${c}"/>
    <rect x="14" y="34" width="68" height="16" rx="4" fill="${c}" opacity="0.85"/>
    <rect x="14" y="44" width="9" height="22" rx="3" fill="${c}"/>
    <rect x="73" y="44" width="9" height="22" rx="3" fill="${c}"/>
    <line x1="22" y1="66" x2="20" y2="74" stroke="${a}" stroke-width="3" stroke-linecap="round"/>
    <line x1="74" y1="66" x2="76" y2="74" stroke="${a}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (k.includes('bed')) {
    return `<rect x="18" y="28" width="60" height="14" rx="3" fill="${a}"/>
    <rect x="18" y="40" width="60" height="28" rx="4" fill="#F8FAFC" stroke="#CBD5E1"/>
    <rect x="20" y="48" width="56" height="20" rx="3" fill="${c}"/>
    <rect x="24" y="36" width="20" height="9" rx="3" fill="#FFFFFF" stroke="#E2E8F0"/>
    <rect x="52" y="36" width="20" height="9" rx="3" fill="#FFFFFF" stroke="#E2E8F0"/>`;
  }
  if (k.includes('desk') || k === 'coffee-table' || k === 'side-table') {
    return `<rect x="14" y="38" width="68" height="7" rx="2.5" fill="${c}"/>
    <rect x="22" y="45" width="5" height="28" rx="1.5" fill="${a}"/>
    <rect x="69" y="45" width="5" height="28" rx="1.5" fill="${a}"/>`;
  }
  if (k.includes('chair')) {
    return `<rect x="30" y="20" width="36" height="30" rx="6" fill="${c}"/>
    <rect x="28" y="50" width="40" height="8" rx="3" fill="${c}"/>
    <line x1="48" y1="58" x2="48" y2="72" stroke="${a}" stroke-width="4"/>
    <line x1="32" y1="72" x2="64" y2="72" stroke="${a}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (k === 'wardrobe' || k === 'dresser' || k === 'nightstand' || k === 'tv-cabinet') {
    return `<rect x="22" y="20" width="52" height="50" rx="4" fill="${c}"/>
    <line x1="48" y1="22" x2="48" y2="68" stroke="#1E293B" stroke-opacity="0.22" stroke-width="1.5"/>
    <circle cx="43" cy="45" r="2" fill="${a}"/>
    <circle cx="53" cy="45" r="2" fill="${a}"/>`;
  }
  if (k === 'bookshelf' || k === 'wall-shelf') {
    return `<rect x="22" y="18" width="52" height="56" rx="3" fill="none" stroke="${c}" stroke-width="4"/>
    <line x1="22" y1="36" x2="74" y2="36" stroke="${c}" stroke-width="3"/>
    <line x1="22" y1="54" x2="74" y2="54" stroke="${c}" stroke-width="3"/>
    <rect x="28" y="24" width="8" height="11" fill="${a}"/>
    <rect x="38" y="26" width="6" height="9" fill="${c}"/>`;
  }
  if (k.includes('monitor') || k === 'television' || k === 'laptop') {
    return `<rect x="18" y="24" width="60" height="36" rx="3" fill="${c}"/>
    <rect x="21" y="27" width="54" height="30" rx="1.5" fill="#0F172A"/>
    <rect x="44" y="60" width="8" height="9" fill="${a}"/>
    <rect x="34" y="69" width="28" height="3" rx="1.5" fill="${a}"/>`;
  }
  if (k.includes('plant')) {
    return `<circle cx="48" cy="34" r="14" fill="${c}"/>
    <circle cx="38" cy="40" r="10" fill="${c}" opacity="0.85"/>
    <circle cx="58" cy="39" r="10" fill="${c}" opacity="0.85"/>
    <polygon points="36,52 60,52 56,74 40,74" fill="${a}"/>`;
  }
  if (k.includes('lamp')) {
    return `<polygon points="34,22 62,22 68,42 28,42" fill="${a}"/>
    <line x1="48" y1="42" x2="48" y2="70" stroke="${c}" stroke-width="3.5"/>
    <rect x="36" y="70" width="24" height="4" rx="2" fill="${c}"/>`;
  }
  if (k.includes('rug')) {
    return `<rect x="14" y="30" width="68" height="38" rx="4" fill="${c}"/>
    <rect x="20" y="35" width="56" height="28" rx="2" fill="none" stroke="${a}" stroke-width="2" stroke-dasharray="4 2"/>`;
  }
  return `<rect x="24" y="24" width="48" height="46" rx="6" fill="${c}" stroke="${a}" stroke-width="3"/>`;
}

for (const item of catalog) {
  const badge = item.modelType === 'glb' ? `<rect x="62" y="8" width="26" height="13" rx="6.5" fill="#10B981"/><text x="75" y="17" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.5" font-weight="700" fill="#052E16">GLB</text>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 88" width="96" height="88">
<rect width="96" height="88" rx="16" fill="#F8FAFC"/>
<ellipse cx="48" cy="74" rx="28" ry="4.5" fill="#0F172A" fill-opacity="0.07"/>
${renderSilhouette(item)}
${badge}
</svg>`;
  fs.writeFileSync(path.join(THUMB_DIR, `${item.id}.svg`), svg, 'utf8');
}

console.log(`Generated ${catalog.length} static SVG thumbnails in public/thumbnails/`);
