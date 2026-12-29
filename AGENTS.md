# AGENTS.md — Règles d'ingénierie pour `iaops.fr`

## Contraintes permanentes
- **Modèles LLM strictement gratuits (`:free`)** dans `api/chat.js` et `api/_lib/telemetry-physics.js`. Ne jamais introduire de modèle payant ni de clé privée exposée côté client.
- **Zéro dépendance npm lourde** : les scripts de build/vérification et les endpoints Vercel restent en Node.js ESM natif.
- **Glossaire verrouillé** : ne pas traduire littéralement les termes de `data/glossary-locked.json` entre FR et EN.

## Procédure obligatoire : Mise à jour du GraphRAG
Lors de tout ajout, suppression ou modification d'un cours (`config/educational.json`), d'un simulateur ou d'un onglet majeur :

1. **Inspecter les changements** : lancer `git diff` pour identifier exactement les modules, simulateurs, concepts, goulots ou métriques impactés.
2. **Lire les `id` existants** dans `data/knowledge-graph.json` avant toute édition afin de réutiliser les nœuds canoniques existants et d'éviter tout doublon sémantique.
3. **Mettre à jour uniquement les nœuds et arêtes impactés** dans `data/knowledge-graph.json` :
   - Respecter strictement `data/graph-schema.json` (`nodeTypes`, `edgeTypes`, `id` en `snake_case`, `summary` ≤ 180 car., `aliases` FR/EN en minuscules).
   - Conserver un ton *first-principles / anti-hype*, factuel et dense.
   - Renseigner `label_en` et `summary_en` pour le support FR/EN.
   - Relier chaque `Concept` à au moins un `Module` ou un `Simulator`.
   - Vérifier que chaque `navTarget` correspond exactement à un onglet de `index.html` ou à un `id` de `config/educational.json`.
4. **Valider obligatoirement** avec :
   ```bash
   node scripts/verify-graph.mjs
   ```
   Corriger toute erreur (doublon d'ID, arête cassée, nœud orphelin, `navTarget` introuvable) jusqu'à ce que le script retourne le code `0`.
