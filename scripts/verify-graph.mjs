#!/usr/bin/env node
/**
 * Vérificateur natif (0 dépendance externe) du GraphRAG statique.
 * Contrôle data/knowledge-graph.json contre data/graph-schema.json,
 * config/educational.json et index.html.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const SCHEMA_PATH = path.join(ROOT, 'data', 'graph-schema.json');
const GRAPH_PATH = path.join(ROOT, 'data', 'knowledge-graph.json');
const EDU_PATH = path.join(ROOT, 'config', 'educational.json');
const INDEX_PATH = path.join(ROOT, 'index.html');

function fail(msg) {
  console.error(`[FAIL] ${msg}`);
  return msg;
}

const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
const graph = JSON.parse(fs.readFileSync(GRAPH_PATH, 'utf8'));
const courses = JSON.parse(fs.readFileSync(EDU_PATH, 'utf8'));
const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');

const courseIds = new Set(courses.map(c => c.id));
const validTabs = new Set(
  (schema.constraints?.validTabs || []).filter(t => indexHtml.includes(`id="${t}"`))
);
const validNodeTypes = new Set(schema.nodeTypes);
const validEdgeTypes = new Set(schema.edgeTypes);
const idRegex = new RegExp(schema.constraints.idPattern);
const maxSummaryLen = schema.constraints.summaryMaxLength || 180;
const conceptTargets = new Set(schema.constraints.conceptMustConnectTo || ['Module', 'Simulator']);

const errors = [];
const nodeMap = new Map();
const degree = new Map();
const countsByType = Object.fromEntries(schema.nodeTypes.map(t => [t, 0]));

if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
  errors.push(fail('graph.nodes et graph.edges doivent être des tableaux.'));
  process.exit(1);
}

for (const node of graph.nodes) {
  for (const field of schema.nodeRequiredFields) {
    if (!(field in node)) {
      errors.push(fail(`Nœud "${node.id || '?'}": champ requis manquant "${field}".`));
    }
  }
  if (!idRegex.test(node.id || '')) {
    errors.push(fail(`ID invalide (snake_case attendu) : "${node.id}".`));
  }
  if (nodeMap.has(node.id)) {
    errors.push(fail(`ID dupliqué : "${node.id}".`));
  } else {
    nodeMap.set(node.id, node);
    degree.set(node.id, 0);
  }
  if (!validNodeTypes.has(node.type)) {
    errors.push(fail(`Nœud "${node.id}": type invalide "${node.type}".`));
  } else {
    countsByType[node.type]++;
  }
  if (typeof node.summary !== 'string' || !node.summary.trim()) {
    errors.push(fail(`Nœud "${node.id}": summary vide.`));
  } else if (node.summary.length > maxSummaryLen) {
    errors.push(fail(`Nœud "${node.id}": summary trop long (${node.summary.length} > ${maxSummaryLen}).`));
  }
  if (!Array.isArray(node.aliases) || node.aliases.length < (schema.constraints.minAliases || 1)) {
    errors.push(fail(`Nœud "${node.id}": aliases doit contenir au moins 1 entrée.`));
  }
  if (node.navTarget !== null && node.navTarget !== undefined) {
    const { tab, courseId } = node.navTarget;
    if (!tab || !validTabs.has(tab)) {
      errors.push(fail(`Nœud "${node.id}": navTarget.tab introuvable "${tab}".`));
    }
    if (courseId !== undefined && !courseIds.has(courseId)) {
      errors.push(fail(`Nœud "${node.id}": navTarget.courseId introuvable "${courseId}".`));
    }
  }
}

// Vérifier que chaque cours de config/educational.json a son nœud Module
const mappedCourseIds = new Set(
  graph.nodes
    .filter(n => n.type === 'Module' && n.navTarget?.courseId)
    .map(n => n.navTarget.courseId)
);
for (const cid of courseIds) {
  if (!mappedCourseIds.has(cid)) {
    errors.push(fail(`Cours sans nœud Module dans knowledge-graph.json : "${cid}".`));
  }
}

// Vérifier les arêtes
const edgeSet = new Set();
const neighbors = new Map([...nodeMap.keys()].map(id => [id, new Set()]));
for (const edge of graph.edges) {
  if (!validEdgeTypes.has(edge.type)) {
    errors.push(fail(`Arête ${edge.source} -> ${edge.target}: type invalide "${edge.type}".`));
  }
  if (!nodeMap.has(edge.source)) {
    errors.push(fail(`Arête source inexistante : "${edge.source}".`));
  }
  if (!nodeMap.has(edge.target)) {
    errors.push(fail(`Arête target inexistante : "${edge.target}".`));
  }
  if (edge.source === edge.target) {
    errors.push(fail(`Boucle réflexive interdite sur "${edge.source}".`));
  }
  const key = `${edge.source}|${edge.type}|${edge.target}`;
  if (edgeSet.has(key)) {
    errors.push(fail(`Arête dupliquée : ${key}`));
  }
  edgeSet.add(key);

  if (nodeMap.has(edge.source) && nodeMap.has(edge.target)) {
    degree.set(edge.source, degree.get(edge.source) + 1);
    degree.set(edge.target, degree.get(edge.target) + 1);
    neighbors.get(edge.source).add(edge.target);
    neighbors.get(edge.target).add(edge.source);
  }
}

// Vérifier absence d'orphelins
if (schema.constraints.noOrphanNodes) {
  for (const [id, deg] of degree) {
    if (deg === 0) {
      errors.push(fail(`Nœud orphelin (degré 0) : "${id}".`));
    }
  }
}

// Vérifier que chaque Concept est relié à au moins un Module ou Simulator (1 ou 2 sauts)
for (const node of graph.nodes) {
  if (node.type !== 'Concept') continue;
  const direct = neighbors.get(node.id) || new Set();
  const hasDirect = [...direct].some(nid => conceptTargets.has(nodeMap.get(nid)?.type));
  if (!hasDirect) {
    errors.push(fail(`Concept "${node.id}" non relié directement à un Module ou Simulator.`));
  }
}

const n = graph.nodes.length;
const e = graph.edges.length;
const density = n > 1 ? (e / (n * (n - 1))).toFixed(4) : '0.0000';

console.log('=== Résumé GraphRAG ===');
console.log(`Nœuds : ${n} | Arêtes : ${e} | Densité dirigée : ${density}`);
for (const [t, c] of Object.entries(countsByType)) {
  console.log(`  - ${t.padEnd(13)} : ${c}`);
}

if (errors.length > 0) {
  console.error(`\nValidation ÉCHOUÉE : ${errors.length} erreur(s).`);
  process.exit(1);
}

console.log('\n[OK] GraphRAG 100 % conforme au schéma et aux routes du site.');
