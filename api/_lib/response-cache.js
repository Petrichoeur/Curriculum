/**
 * Cache de réponses pour /api/chat (100 % 0 €) :
 * 1. Réponses canoniques pré-chauffées (FR/EN) pour les 4 starters du Jumeau Numérique.
 * 2. Cache LRU en mémoire (250 entrées, TTL 6h).
 * 3. Cache distribué optionnel via Upstash Redis REST si configuré.
 *
 * Aucune clé Google/Gemini ni Groq/Grok : uniquement OpenRouter :free en cache miss.
 */

const MAX_MEMORY_ENTRIES = 250;
const MEMORY_TTL_MS = 6 * 60 * 60 * 1000;
const REDIS_TTL_SEC = 6 * 60 * 60;
const memoryCache = new Map();

export function normalizeCacheQuery(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CANONICAL_RESPONSES = [
  {
    lang: 'fr',
    keys: [
      'comment dimensionner la vram d un llm en local',
      'comment dimensionner la vram d un llm',
    ],
    answer: `Trois blocs à additionner, rien de magique :

1. **Poids** = paramètres × octets par paramètre : ~2 octets en FP16, ~1 en FP8/Q8, ~0,56 en INT4. Un 70B en INT4 pèse donc ~40 Go.
2. **KV-cache** = 2 × couches × têtes KV × dim. de tête × contexte × octets, **par utilisateur simultané**. Sur Llama 3.3 70B (GQA, 8 têtes KV), 32K de contexte en FP8 coûtent ~5 Go par utilisateur.
3. **Overhead** (activations, buffers CUDA, fragmentation) : compte 1 à 2 Go minimum, davantage en multi-GPU.

Ensuite, le débit en décodage est quasi toujours **memory-bound** : tokens/s ≈ bande passante mémoire / octets lus par token. Tu peux tester tes propres configurations dans le calculateur **Sizing & TCO** du site.`,
  },
  {
    lang: 'fr',
    keys: [
      'pourquoi tu refuses les notebooks jupyter en production',
      'pourquoi refuses tu les notebooks jupyter en production',
    ],
    answer: `Un notebook Jupyter est excellent pour **explorer**, catastrophique pour **opérer** en production :

1. **État caché et ordre d'exécution non reproductible** : exécuter la cellule 8 puis la cellule 3 fonctionne à la main mais casse silencieusement au ré-entraînement.
2. **Absence de typage, tests et contrat d'API** : pas de validation **Pydantic**, pas de tests unitaires automatisés, pas de gestion propre des erreurs ni de timeouts.
3. **Déploiement et observabilité fragiles** : impossible d'appliquer proprement multi-stage Docker, versioning d'artefacts MLflow, logs structurés et suivi de dérive (**PSI / Data Shift**).

Ma règle terrain : le notebook sert au prototype, puis le code passe en **module Python typé + Pydantic/FastAPI + Docker + CI/CD + tests** avant d'approcher la prod.`,
  },
  {
    lang: 'fr',
    keys: [
      'explique moi l architecture vocale locale de mirza',
      'architecture vocale locale de mirza',
    ],
    answer: `**Mirza** est mon assistant vocal agentique 100 % local sur Apple Silicon (~**9 Go de VRAM**, **14 800 lignes de Python**, **446 tests**) :

- **ASR (\`< 200 ms\`)** : transcription locale Nemotron 3.5 pour rester fluide en conversation naturelle.
- **LLM local (\`28–34 tok/s\`)** : Qwen 3.8 9B quantifié via **MTPLX Turbo**, avec mémoire **RAG** locale et boucle agentique **smolagents**.
- **TTS local** : synthèse Edge / Kokoro avec **protocole bi-canal** séparant strictement la sortie vocale courte du code dense affiché à l'écran.

Zéro cloud, zéro clé API obligatoire pour la boucle vocale, et j'ai aussi publié **Mirza.local** (station d'inférence headless pilotée depuis Linux avec Prometheus + Grafana).`,
  },
  {
    lang: 'fr',
    keys: [
      'cloud vs on prem pour des llm ton retour terrain',
      'cloud vs on prem pour des llm',
    ],
    answer: `Mon retour pragmatique, sans dogme :

- **API Cloud gagne** quand le trafic est faible, imprévisible, ou quand tu veux tester un modèle frontière immédiatement sans immobiliser de CAPEX ni maintenir de matériel.
- **On-Prem gagne** dès que tu as : (1) des contraintes strictes de confidentialité / souveraineté, (2) un volume soutenu constant (le **break-even** arrive souvent entre 6 et 18 mois sur des modèles compacts/quantifiés), ou (3) des architectures **MoE** bien exploitées.

C'est exactement ce que j'ai mesuré dans **MoE On Premise** (*Mistral 5 Nano 95B à 31,7 tok/s sur 8 Go de VRAM*) — et tu peux simuler ton propre seuil de rentabilité dans le calculateur **Sizing & TCO** du site.`,
  },
  {
    lang: 'en',
    keys: [
      'how do you size vram for a local llm',
      'how to size vram for a local llm',
    ],
    answer: `Three blocks to add up, nothing magic:

1. **Weights** = parameters × bytes per parameter: ~2 bytes in FP16, ~1 in FP8/Q8, ~0.56 in INT4. A 70B model in INT4 is ~40 GB.
2. **KV-cache** = 2 × layers × KV heads × head dim × context × bytes, **per concurrent user**. On Llama 3.3 70B (GQA, 8 KV heads), 32K context in FP8 costs ~5 GB per user.
3. **Overhead** (activations, CUDA buffers, fragmentation): budget at least 1–2 GB, more with multi-GPU.

Decode throughput is almost always **memory-bound**: tokens/s ≈ memory bandwidth / bytes read per token. Try your own setup in the **Sizing & TCO** calculator on this site.`,
  },
  {
    lang: 'en',
    keys: [
      'why do you refuse jupyter notebooks in production',
    ],
    answer: `Jupyter notebooks are great for **exploration**, terrible for **production operations**:

1. **Hidden state & non-reproducibility**: out-of-order cell execution works once and fails silently in automation.
2. **No typing, contracts, or unit tests**: no **Pydantic** validation, weak error handling, hard to audit.
3. **Hard to containerize & monitor**: production requires multi-stage Docker builds, MLflow versioning, structured logs, and **PSI / Data Shift** monitoring.

Prototype in a notebook, ship typed Python + FastAPI/Pydantic + Docker + CI/CD.`,
  },
  {
    lang: 'en',
    keys: [
      'explain mirza s local voice architecture',
      'explain mirza local voice architecture',
    ],
    answer: `**Mirza** is a 100% local agentic voice assistant for Apple Silicon (~**9 GB VRAM**, **14,800 lines of Python**, **446 tests**):

- **ASR (\`< 200 ms\`)**: local Nemotron 3.5 speech recognition for responsive turn-taking.
- **Local LLM (\`28–34 tok/s\`)**: quantized Qwen 3.8 9B via **MTPLX Turbo**, paired with local **RAG** memory and a **smolagents** tool loop.
- **Local TTS**: Edge/Kokoro speech output using a **dual-channel protocol** separating short spoken summaries from dense code blocks on screen.`,
  },
  {
    lang: 'en',
    keys: [
      'cloud vs on prem for llms your field feedback',
    ],
    answer: `No hype, just math and ops:

- **Cloud API wins** for low/bursty volume or when frontier reasoning quality is required immediately with zero CAPEX.
- **On-prem wins** for strict data sovereignty, steady high throughput (break-even often lands between 6 and 18 months on quantized models), or sparse **MoE** execution.

Try your own numbers in the **Sizing & TCO** calculator tab on this site.`,
  },
];

const CANONICAL_MAP = new Map();
for (const entry of CANONICAL_RESPONSES) {
  for (const k of entry.keys) {
    CANONICAL_MAP.set(`${entry.lang}:twin:${k}`, entry.answer);
  }
}

export function makeCacheKey(lang, mode, query) {
  return `${lang}:${mode}:${normalizeCacheQuery(query)}`;
}

function getFromMemory(key) {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh LRU order
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return hit.value;
}

function setInMemory(key, value) {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + MEMORY_TTL_MS });
}

export async function getCachedResponse(lang, mode, query) {
  const key = makeCacheKey(lang, mode, query);
  // 1. Canonical pre-warmed response (zero latency)
  const canonical = CANONICAL_MAP.get(key);
  if (canonical) return { answer: canonical, model: 'iaops-cache/canonical', source: 'canonical' };

  // 2. Warm worker LRU memory cache
  const mem = getFromMemory(key);
  if (mem) return { ...mem, source: 'memory' };

  // 3. Optional distributed Upstash Redis cache
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) {
    try {
      const resp = await fetch(`${upstashUrl}/get/${encodeURIComponent(`iaops:ans:${key}`)}`, {
        headers: { Authorization: `Bearer ${upstashToken}` },
        signal: AbortSignal.timeout(1200),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.result) {
          const parsed = JSON.parse(data.result);
          if (parsed?.answer) {
            setInMemory(key, parsed);
            return { ...parsed, source: 'redis' };
          }
        }
      }
    } catch (_) {}
  }

  return null;
}

export async function setCachedResponse(lang, mode, query, answer, model) {
  if (!answer || answer.trim().length < 40) return;
  const key = makeCacheKey(lang, mode, query);
  if (CANONICAL_MAP.has(key)) return;
  const value = { answer, model };
  setInMemory(key, value);

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) {
    try {
      await fetch(`${upstashUrl}/set/${encodeURIComponent(`iaops:ans:${key}`)}/${encodeURIComponent(JSON.stringify(value))}/EX/${REDIS_TTL_SEC}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${upstashToken}` },
        signal: AbortSignal.timeout(1200),
      });
    } catch (_) {}
  }
}
