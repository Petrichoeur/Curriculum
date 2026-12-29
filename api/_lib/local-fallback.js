/**
 * Réponse de secours 100 % locale (aucun appel réseau) utilisée quand tous les
 * modèles :free OpenRouter sont saturés ou renvoient une réponse vide.
 * Elle s'appuie uniquement sur le sous-graphe GraphRAG déjà extrait et sur les
 * projets publics du profil : aucune invention, aucun appel payant.
 */

const COPY = {
  fr: {
    intro: "Les modèles gratuits sont saturés en ce moment, donc je te réponds directement depuis la base de connaissances du site :",
    introNoGraph: "Les modèles gratuits sont saturés en ce moment. En attendant, voici ce que tu peux explorer directement sur le site :",
    open: 'À ouvrir',
    retry: 'Réessaie dans une minute pour une réponse rédigée.',
    projects: 'Projets',
    courses: 'Cours',
    colon: ' :',
  },
  en: {
    intro: "The free models are saturated right now, so here is a direct answer from the site's knowledge base:",
    introNoGraph: 'The free models are saturated right now. Meanwhile, here is what you can explore directly on the site:',
    open: 'Open',
    retry: 'Try again in a minute for a written answer.',
    projects: 'Projects',
    courses: 'Courses',
    colon: ':',
  },
};

const TYPE_PRIORITY = { Concept: 0, Bottleneck: 1, Optimization: 2, Hardware: 3, Metric: 4, Simulator: 5, Module: 6 };

function navHref(target) {
  if (!target) return null;
  if (typeof target === 'string') return `#${target}`;
  if (target.tab === 'educational' && target.courseId) return `#educational/${target.courseId}`;
  if (target.tab) return `#${target.tab}`;
  if (target.id) return `#${target.id}`;
  return null;
}

export function buildLocalFallbackAnswer(lang, graph, projects) {
  const t = COPY[lang] || COPY.en;
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];

  if (nodes.length > 0) {
    const knowledge = nodes
      .filter(n => n.type !== 'Module' && n.type !== 'Simulator')
      .sort((a, b) => (TYPE_PRIORITY[a.type] ?? 9) - (TYPE_PRIORITY[b.type] ?? 9))
      .slice(0, 4)
      .map(n => `- **${n.label}** : ${n.summary}`);

    const links = nodes
      .filter(n => (n.type === 'Module' || n.type === 'Simulator') && n.navTarget)
      .slice(0, 3)
      .map(n => {
        const href = navHref(n.navTarget);
        return href ? `[${n.label}](${href})` : `**${n.label}**`;
      });

    const parts = [t.intro, '', ...knowledge];
    if (links.length) parts.push('', `${t.open}${t.colon} ${links.join(' · ')}`);
    parts.push('', `*${t.retry}*`);
    return parts.join('\n');
  }

  const projectLines = (projects || [])
    .slice(0, 4)
    .map(p => `- **${p.title}** : ${String(p.description || '').split('. ')[0].slice(0, 160)}`);

  const parts = [t.introNoGraph, ''];
  if (projectLines.length) parts.push(`${t.projects}${t.colon}`, ...projectLines, '');
  parts.push(`- [Sizing, Roofline & TCO](#llm-calculator) · [MoE On Premise](#moe-on-premise) · [${t.courses}](#educational)`, '', `*${t.retry}*`);
  return parts.join('\n');
}
