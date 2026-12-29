import fs from 'node:fs';
import path from 'node:path';

let cachedGraph = null;
let cachedIndex = null;

function normalize(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadGraph() {
  if (cachedGraph && cachedIndex) return { graph: cachedGraph, index: cachedIndex };

  const graphPath = path.join(process.cwd(), 'data', 'knowledge-graph.json');
  const raw = fs.readFileSync(graphPath, 'utf8');
  const graph = JSON.parse(raw);

  const nodeMap = new Map();
  const adj = new Map();
  const searchRecords = [];

  for (const node of graph.nodes) {
    nodeMap.set(node.id, node);
    adj.set(node.id, []);
    const labelNorm = normalize(node.label);
    const labelEnNorm = normalize(node.label_en || '');
    const summaryNorm = normalize(node.summary);
    const aliasNorms = (node.aliases || []).map(normalize).filter(Boolean);
    searchRecords.push({
      node,
      labelNorm,
      labelEnNorm,
      summaryNorm,
      aliasNorms,
    });
  }

  for (const edge of graph.edges) {
    if (adj.has(edge.source) && adj.has(edge.target)) {
      adj.get(edge.source).push({ neighbor: edge.target, edge, dir: 'out' });
      adj.get(edge.target).push({ neighbor: edge.source, edge, dir: 'in' });
    }
  }

  cachedGraph = graph;
  cachedIndex = { nodeMap, adj, searchRecords };
  return { graph: cachedGraph, index: cachedIndex };
}

function scoreRecord(rec, queryNorm, queryTokens) {
  if (!queryNorm) return 0;
  let score = 0;

  // Correspondance exacte sur alias ou label
  for (const alias of rec.aliasNorms) {
    if (!alias) continue;
    if (queryNorm.includes(alias)) {
      score += alias.length >= 4 ? 10 : 6;
    }
  }
  if (rec.labelNorm && queryNorm.includes(rec.labelNorm)) score += 12;
  if (rec.labelEnNorm && queryNorm.includes(rec.labelEnNorm)) score += 10;

  // Correspondance par tokens (mot >= 3 caractères)
  for (const tok of queryTokens) {
    if (tok.length < 3) continue;
    if (rec.aliasNorms.some(a => a === tok)) score += 8;
    else if (rec.aliasNorms.some(a => a.includes(tok))) score += 3;
    if (rec.labelNorm.includes(tok) || rec.labelEnNorm.includes(tok)) score += 4;
    if (rec.summaryNorm.includes(tok)) score += 1.5;
  }

  // Léger bonus pour les nœuds conceptuels / goulots / optimisations (bonnes graines)
  if (score > 0 && ['Concept', 'Bottleneck', 'Optimization', 'Hardware', 'Metric'].includes(rec.node.type)) {
    score *= 1.1;
  }
  return score;
}

/**
 * Extrait un sous-graphe déterministe (< 5 ms) à partir du dernier message
 * utilisateur (poids fort) et de l'historique récent (poids léger).
 */
export function retrieveSubgraph(messages = [], opts = {}) {
  const maxSeeds = opts.maxSeeds || 4;
  const maxNodes = opts.maxNodes || 12;
  const lang = opts.lang === 'en' ? 'en' : 'fr';

  const { index } = loadGraph();
  const userMsgs = (messages || []).filter(m => m && m.role === 'user' && typeof m.content === 'string');
  if (userMsgs.length === 0) return { nodes: [], edges: [], contextText: '' };

  const lastText = normalize(userMsgs[userMsgs.length - 1].content);
  const lastTokens = Array.from(new Set(lastText.split(' ').filter(t => t.length >= 2)));

  const prevText = normalize(
    userMsgs
      .slice(-3, -1)
      .map(m => m.content)
      .join(' ')
  );
  const prevTokens = Array.from(new Set(prevText.split(' ').filter(t => t.length >= 3)));

  const scored = [];
  for (const rec of index.searchRecords) {
    const sLast = scoreRecord(rec, lastText, lastTokens);
    const sPrev = prevText ? scoreRecord(rec, prevText, prevTokens) * 0.25 : 0;
    const total = sLast + sPrev;
    if (total >= 3) {
      scored.push({ node: rec.node, score: total });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const seeds = scored.slice(0, maxSeeds).map(s => s.node);
  if (seeds.length === 0) return { nodes: [], edges: [], contextText: '' };

  const selectedIds = new Set(seeds.map(n => n.id));
  const seedIdSet = new Set(selectedIds);

  // 1 saut depuis chaque graine
  const hop1Ids = [];
  for (const seed of seeds) {
    const links = index.adj.get(seed.id) || [];
    for (const { neighbor } of links) {
      if (selectedIds.size >= maxNodes) break;
      if (!selectedIds.has(neighbor)) {
        selectedIds.add(neighbor);
        hop1Ids.push(neighbor);
      }
    }
  }

  // 2e saut ciblé uniquement vers les nœuds Module / Simulator si place restante
  if (selectedIds.size < maxNodes) {
    for (const hid of hop1Ids) {
      if (selectedIds.size >= maxNodes) break;
      const links = index.adj.get(hid) || [];
      for (const { neighbor } of links) {
        if (selectedIds.size >= maxNodes) break;
        const targetNode = index.nodeMap.get(neighbor);
        if (targetNode && !selectedIds.has(neighbor) && (targetNode.type === 'Module' || targetNode.type === 'Simulator')) {
          selectedIds.add(neighbor);
        }
      }
    }
  }

  const nodes = [...selectedIds].map(id => {
    const n = index.nodeMap.get(id);
    return {
      id: n.id,
      label: lang === 'en' && n.label_en ? n.label_en : n.label,
      label_fr: n.label,
      label_en: n.label_en || n.label,
      type: n.type,
      summary: lang === 'en' && n.summary_en ? n.summary_en : n.summary,
      summary_fr: n.summary,
      summary_en: n.summary_en || n.summary,
      navTarget: n.navTarget || null,
      isSeed: seedIdSet.has(n.id),
    };
  });

  const edges = [];
  const edgeSeen = new Set();
  for (const id of selectedIds) {
    for (const { edge } of index.adj.get(id) || []) {
      if (selectedIds.has(edge.source) && selectedIds.has(edge.target)) {
        const key = `${edge.source}|${edge.type}|${edge.target}`;
        if (!edgeSeen.has(key)) {
          edgeSeen.add(key);
          edges.push(edge);
        }
      }
    }
  }

  const nodeLines = nodes.map(n => `- [${n.type}] ${n.label} (${n.id}): ${n.summary}`).join('\n');
  const edgeLines = edges.slice(0, 18).map(e => `- ${e.source} --${e.type}--> ${e.target}`).join('\n');
  const header = lang === 'en' ? '[IAOPS GRAPHRAG CONTEXT]' : '[CONTEXTE GRAPHRAG IAOPS]';
  const contextText = [
    header,
    nodeLines,
    edgeLines ? `Relations:\n${edgeLines}` : '',
    lang === 'en'
      ? 'Use these exact concepts and naturally reference relevant site modules/simulators when helpful.'
      : 'Appuie-toi sur ces faits et cite naturellement les modules ou simulateurs pertinents du site si utile.'
  ].filter(Boolean).join('\n');

  return { nodes, edges, contextText };
}
