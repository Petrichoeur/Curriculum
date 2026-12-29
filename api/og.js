/**
 * Endpoint d'images OpenGraph dynamiques (1200x630 SVG vectoriel ultra-léger).
 * Compatible Vercel Hobby (aucune dépendance native type canvas/sharp).
 *
 * Paramètres :
 *   ?title=...&tag=...&metric=...
 */

function escXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTitle(text, maxChars = 28, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Florian Bobo — IA & MLOps'];
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  const restIdx = words.join(' ').indexOf(cur);
  if (lines.length === maxLines - 1) {
    const remaining = words.slice(lines.join(' ').split(' ').filter(Boolean).length).join(' ');
    lines.push(remaining.length > maxChars + 4 ? remaining.slice(0, maxChars + 1) + '…' : remaining);
  } else if (cur) {
    lines.push(cur);
  }
  return lines.slice(0, maxLines);
}

export default function handler(req, res) {
  const q = req.query || {};
  const rawTitle = String(q.title || 'IA & MLOps — Référentiel & Labos').slice(0, 90);
  const rawTag = String(q.tag || 'IAOPS.FR · INGÉNIERIE IA').slice(0, 40).toUpperCase();
  const rawMetric = String(q.metric || '26 Cours · GraphRAG · MoE On-Prem').slice(0, 48);

  const titleLines = wrapTitle(rawTitle, 26, 2);
  const titleSvg = titleLines
    .map((line, i) => `<text x="78" y="${255 + i * 74}" fill="#f8fafc" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif" font-size="60" font-weight="800" letter-spacing="-1">${escXml(line)}</text>`)
    .join('\n  ');

  const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escXml(rawTitle)}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070a10"/>
      <stop offset="55%" stop-color="#111626"/>
      <stop offset="100%" stop-color="#090c14"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#6fc3d4"/>
      <stop offset="100%" stop-color="#8b7cf6"/>
    </linearGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(148,163,184,0.06)" stroke-width="1"/>
    </pattern>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <circle cx="1040" cy="140" r="240" fill="rgba(111,195,212,0.07)"/>
  <circle cx="960" cy="520" r="220" fill="rgba(139,124,246,0.08)"/>

  <rect x="44" y="44" width="1112" height="542" rx="18" fill="rgba(15,19,29,0.55)" stroke="rgba(148,163,184,0.22)" stroke-width="1.5"/>
  <rect x="78" y="96" width="96" height="4" rx="2" fill="url(#accent)"/>

  <text x="78" y="148" fill="#6fc3d4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="700" letter-spacing="2.5">${escXml(rawTag)}</text>

  ${titleSvg}

  <rect x="78" y="405" width="${Math.min(1000, Math.max(280, rawMetric.length * 16 + 56))}" height="56" rx="10" fill="rgba(111,195,212,0.10)" stroke="rgba(111,195,212,0.38)" stroke-width="1.5"/>
  <text x="106" y="441" fill="#a9dbe4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="24" font-weight="600">${escXml(rawMetric)}</text>

  <line x1="78" y1="504" x2="1122" y2="504" stroke="rgba(148,163,184,0.18)" stroke-width="1"/>
  <text x="78" y="544" fill="#cbd5e1" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="22" font-weight="700">Florian Bobo</text>
  <text x="234" y="544" fill="#94a3b8" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="22">· Tech Lead IA &amp; MLOps</text>
  <text x="1122" y="544" fill="#6fc3d4" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="22" font-weight="700" text-anchor="end">iaops.fr</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  return res.status(200).send(svg);
}
