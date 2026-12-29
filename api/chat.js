// Ce code tourne sur les serveurs de Vercel, pas dans le navigateur.
// La clé est en sécurité ici.

import { SYSTEM_PROMPTS, MIRZA_PROMPTS } from './_lib/system-prompts.js';
import { PROFILE_BY_LANG, PROJECTS_BY_LANG } from './_lib/localized-profiles.js';
import { retrieveSubgraph } from './_lib/graph-retriever.js';
import {
    FREE_MODELS,
    DEFAULT_FREE_MODEL,
    isAllowedFreeModel,
    getFallbackChain,
    computeTelemetry,
    estimateTokensFromText
} from './_lib/telemetry-physics.js';
import { recordTelemetry } from './_lib/telemetry-store.js';
import { getCachedResponse, setCachedResponse } from './_lib/response-cache.js';
import { buildLocalFallbackAnswer } from './_lib/local-fallback.js';

const LOCAL_FALLBACK_MODEL = 'iaops/local-graphrag';

// Règle de confidentialité injectée à l'exécution (invisible côté visiteur).
const CONFIDENTIALITY_RULES = {
    fr: "[CONFIDENTIALITÉ]\nTu peux citer ton poste et ton employeur tels qu'ils figurent dans ton parcours, mais tu ne décris JAMAIS l'architecture interne, les projets, les outils, les chiffres, les clients ou l'organisation de tes employeurs actuels ou passés. Si on te pose la question, recentre poliment sur tes projets personnels, tes tests sur ton propre matériel et ton expertise générale.",
    en: "[CONFIDENTIALITY]\nYou may state your job title and employer as listed in your career timeline, but you NEVER describe the internal architecture, projects, tools, figures, clients or organisation of your current or past employers. If asked, politely steer back to your personal projects, tests on your own hardware and your general expertise."
};

/**
 * Proxy OpenRouter (API compatible OpenAI) avec :
 * - Whitelist stricte de modèles :free (défaut : nvidia/nemotron-3-ultra-550b-a55b:free)
 * - Retrieval GraphRAG déterministe en RAM (< 5 ms)
 * - Télémétrie IAOps réelle (TTFT, decode tok/s, tokens in/out, mWh MoE vs Dense)
 */
const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = DEFAULT_FREE_MODEL;
const LEGACY_MODELS = new Set(['nvidia/nemotron-3.5-lightning:free']);

const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 10);
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
const RATE_LIMIT_MAX_BUCKETS = 2_000;
const MAX_INPUT_CHARS = 4_000;
const MAX_TOTAL_CHARS = 48_000;
const MAX_OUTPUT_TOKENS = 4096;
const MIN_OUTPUT_TOKENS = 60;
const DEFAULT_OUTPUT_TOKENS = 2048;

const ALLOWED_ROLES = new Set(['user', 'assistant']);
const ALLOWED_MODES = new Set(['twin', 'mirza']);
const SUPPORTED_LANGUAGES = new Set(['fr', 'en', 'es', 'de', 'zh', 'ja', 'it', 'pt']);

function normalizeLanguage(raw) {
    const code = String(raw || 'fr').toLowerCase().split('-')[0];
    return SUPPORTED_LANGUAGES.has(code) ? code : 'fr';
}

function normalizeMode(raw) {
    const mode = String(raw || 'twin').toLowerCase();
    return ALLOWED_MODES.has(mode) ? mode : 'twin';
}

function buildCompactContext(data, projects) {
    const id = data.identity || {};
    const skills = data.hard_skills || {};
    const xp = (data.career_timeline || [])
        .map(j => `- [${j.period}] ${j.role} | ${j.company} (${j.location})`)
        .join('\n');
    const projs = (projects || [])
        .map(p => `- ${p.title}${p.url ? ` (${p.url})` : ''} : ${p.description}`)
        .join('\n');

    return [
        `Profil : ${id.name || 'Florian Bobo'} — ${id.role || 'Tech Lead IA & MLOps'} (${id.location || 'Montpellier, France'}).`,
        `Liens : ${id.linkedin || 'linkedin.com/in/fb66'} | ${id.website || 'iaops.fr'}.`,
        `Compétences clés : ${(skills.god_tier || []).join(', ')}.`,
        `Parcours :\n${xp}`,
        `Projets :\n${projs}`,
        `Modules du site : Jumeau Numérique, Projets, Pédagogie (26 cours + manuel PDF 8 langues), MLP Studio (from scratch), Hardware Lab (CPU vs GPU), MoE On Premise (Mistral 5 Nano 95B sur 8 Go VRAM).`
    ].join('\n');
}

function buildServerSystemPrompt(languageCode, mode, pageContext, graphContext) {
    try {
        const language = normalizeLanguage(languageCode);
        const data = PROFILE_BY_LANG[language] || PROFILE_BY_LANG.fr;
        const projects = PROJECTS_BY_LANG[language] || PROJECTS_BY_LANG.fr;
        if (!data) return '';

        let base = '';
        if (mode === 'mirza') {
            const template = MIRZA_PROMPTS[language] || MIRZA_PROMPTS.fr || '';
            if (!template) return '';
            base = template.replace('{{context}}', buildCompactContext(data, projects));
        } else {
            const id = data.identity || {};
            const circle = data.inner_circle || {};
            const psych = data.psychology || {};
            const skills = data.hard_skills || {};
            const interests = data.interests || {};

            const teamText = Object.entries(circle.team || {})
                .map(([n, d]) => `${n} (${d})`)
                .join(' ; ');
            const xpText = (data.career_timeline || [])
                .map(j => `- [${j.period}] ${j.role} | ${j.company} (${j.location}) : ${j.details}`)
                .join('\n');
            const projectsText = (projects || [])
                .map(p => `- ${p.title}${p.url ? ` (${p.url})` : ''} : ${p.description} [Tags: ${(p.tags || []).join(', ')}]`)
                .join('\n');

            const vars = [
                id.name || '',
                id.birth_year || '',
                id.role || '',
                id.location || '',
                id.tagline || '',
                id.linkedin || '',
                id.website || '',
                psych.cognitive_style || '',
                psych.coding_habits || '',
                psych.temperament || '',
                (psych.values || []).join(', '),
                (data.pet_peeves || []).join(', '),
                circle.family || '',
                circle.pet?.name || '',
                circle.pet?.breed || '',
                circle.pet?.personality || '',
                teamText,
                (skills.god_tier || []).join(', '),
                (skills.expert || []).join(', '),
                (skills.agentic_genai || []).join(', '),
                (skills.competent || []).join(', '),
                (skills.notions_hobbies || []).join(', '),
                xpText,
                projectsText,
                (data.formations || []).join(' ; '),
                (data.achievements || []).join(' ; '),
                (interests.music || []).join(', '),
                (interests.reading || []).join(', '),
                (interests.gaming || []).join(', '),
                (interests.other || []).join(', ')
            ];

            const template = SYSTEM_PROMPTS[language] || SYSTEM_PROMPTS.fr || '';
            if (!template) return '';
            base = template.replace(/\{\{(\d+)\}\}/g, (_, idx) => {
                const value = vars[Number(idx)];
                return value == null ? '' : String(value);
            });
        }

        const extras = [];
        if (pageContext && typeof pageContext === 'string') {
            const safeCtx = pageContext.trim().slice(0, 260);
            if (safeCtx) extras.push(`[PAGE ACTIVE DU VISITEUR]\n${safeCtx}`);
        }
        if (graphContext) extras.push(graphContext);
        extras.push(CONFIDENTIALITY_RULES[language] || CONFIDENTIALITY_RULES.en);

        return extras.length ? `${base}\n\n${extras.join('\n\n')}` : base;
    } catch (e) {
        console.error('Erreur lecture config serveur:', e);
        return '';
    }
}

/* Rate limiting (Upstash Redis REST optionnel, sinon mémoire bornée) */
const buckets = new Map();

function getClientKey(req) {
    const forwarded = req.headers?.['x-forwarded-for'];
    return (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        ?.trim() || req.socket?.remoteAddress || 'unknown';
}

function pruneBuckets(now) {
    for (const [k, v] of buckets) {
        if (now - v.start > RATE_LIMIT_WINDOW_MS) buckets.delete(k);
    }
    while (buckets.size >= RATE_LIMIT_MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey === undefined) break;
        buckets.delete(oldestKey);
    }
}

function checkMemoryRateLimit(key) {
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) {
        if (buckets.size >= RATE_LIMIT_MAX_BUCKETS) pruneBuckets(now);
        buckets.set(key, { start: now, count: 1 });
        return { allowed: true, remaining: RATE_LIMIT_MAX - 1 };
    }
    if (bucket.count >= RATE_LIMIT_MAX) {
        const retryAfter = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - bucket.start)) / 1000);
        return { allowed: false, retryAfter };
    }
    bucket.count++;
    return { allowed: true, remaining: RATE_LIMIT_MAX - bucket.count };
}

async function checkRateLimit(key) {
    const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
    const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
    if (!upstashUrl || !upstashToken) return checkMemoryRateLimit(key);

    const rlKey = `iaops:rl:${key}`;
    try {
        const resp = await fetch(`${upstashUrl}/pipeline`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${upstashToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify([['INCR', rlKey], ['PTTL', rlKey]]),
            signal: AbortSignal.timeout(1500)
        });
        if (!resp.ok) return checkMemoryRateLimit(key);
        const data = await resp.json();
        const count = Number(data?.[0]?.result ?? 0);
        let pttl = Number(data?.[1]?.result ?? -1);
        if (count === 1 || pttl < 0) {
            await fetch(`${upstashUrl}/pipeline`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${upstashToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify([['PEXPIRE', rlKey, RATE_LIMIT_WINDOW_MS]]),
                signal: AbortSignal.timeout(1500)
            }).catch(() => {});
            pttl = RATE_LIMIT_WINDOW_MS;
        }
        if (count > RATE_LIMIT_MAX) {
            return { allowed: false, retryAfter: Math.max(1, Math.ceil(pttl / 1000)) };
        }
        return { allowed: true, remaining: Math.max(0, RATE_LIMIT_MAX - count) };
    } catch (_) {
        return checkMemoryRateLimit(key);
    }
}

function isOriginAllowed(req) {
    const raw = process.env.ALLOWED_ORIGIN;
    if (!raw) return true;
    const origin = req.headers?.origin;
    if (!origin) return false;
    const normalize = s => s.trim().replace(/\/+$/, '').toLowerCase();
    const allowed = raw.split(',').map(normalize).filter(Boolean);
    return allowed.length === 0 || allowed.includes(normalize(origin));
}

function sanitizeMessages(rawMessages, languageCode, mode, pageContext) {
    if (!Array.isArray(rawMessages)) return { error: 'Le champ "messages" doit être un tableau.' };
    if (rawMessages.length > 40) return { error: 'Trop de messages dans la conversation.' };

    const cleanEntries = [];
    for (const entry of rawMessages) {
        if (!entry || typeof entry !== 'object') return { error: 'Structure de message invalide.' };
        if (!ALLOWED_ROLES.has(entry.role)) return { error: `Rôle non autorisé : ${String(entry.role).slice(0, 20)}` };
        if (typeof entry.content !== 'string') return { error: 'Message sans contenu textuel.' };
        const trimmed = entry.content.slice(0, MAX_INPUT_CHARS).trim();
        if (trimmed) cleanEntries.push({ role: entry.role, content: trimmed });
    }
    if (cleanEntries.length === 0) return { error: 'Aucun message exploitable.' };

    // GraphRAG déterministe en RAM (< 5 ms)
    let graphResult = { nodes: [], edges: [], contextText: '' };
    const tGraph0 = performance.now();
    try {
        graphResult = retrieveSubgraph(cleanEntries, { lang: normalizeLanguage(languageCode) });
    } catch (e) {
        console.warn('[GraphRAG] Erreur retrieval:', e?.message);
    }
    const retrievalMs = Number((performance.now() - tGraph0).toFixed(2));

    const systemPrompt = buildServerSystemPrompt(languageCode, mode, pageContext, graphResult.contextText);
    if (!systemPrompt) return { error: 'Configuration prompt serveur indisponible.' };

    let totalChars = systemPrompt.length;
    for (const e of cleanEntries) {
        totalChars += e.content.length;
        if (totalChars > MAX_TOTAL_CHARS) return { error: 'Conversation trop volumineuse.' };
    }

    const messages = [{ role: 'system', content: systemPrompt }, ...cleanEntries];
    return { messages, promptChars: totalChars, graph: graphResult, retrievalMs, cleanEntries };
}

export default async function handler(req, res) {
    const rawEnvModel = (process.env.OPEN_ROUTER_MODEL || process.env.OPENROUTER_MODEL || '').trim();
    const defaultModel = (
        rawEnvModel &&
        rawEnvModel.endsWith(':free') &&
        !LEGACY_MODELS.has(rawEnvModel)
    ) ? rawEnvModel : DEFAULT_MODEL;

    // GET : renvoie le modèle par défaut + le catalogue complet :free
    if (req.method === 'GET') {
        return res.status(200).json({
            model: defaultModel,
            models: FREE_MODELS.map(({ id, label, arch, totalParamsB, activeParamsB }) => ({
                id, label, arch, totalParamsB, activeParamsB
            }))
        });
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const apiKey = process.env.OPEN_ROUTER_API_KEY || process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'Configuration serveur manquante (OPEN_ROUTER_API_KEY ou OPENROUTER_API_KEY)' });
    }

    if (!isOriginAllowed(req)) {
        return res.status(403).json({ error: 'Origine non autorisée' });
    }

    const { allowed, retryAfter, remaining } = await checkRateLimit(getClientKey(req));
    if (!allowed) {
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({ error: `Trop de requêtes. Réessayez dans ${retryAfter}s.` });
    }
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    const baseUrl = (process.env.OPEN_ROUTER_BASE_URL || process.env.OPENROUTER_BASE_URL || DEFAULT_BASE_URL)
        .trim().replace(/\/+$/, '');
    const apiUrl = `${baseUrl}/chat/completions`;

    const abortController = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) abortController.abort();
    };
    if (typeof req.on === 'function') req.on('close', onClose);

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
        const { messages, temperature, maxTokens, stream: wantStream, model: requestedModel, context: pageContext } = body || {};
        const mode = normalizeMode(body?.mode);

        // Sélection utilisateur strictement limitée à la whitelist :free
        const selectedModel = isAllowedFreeModel(requestedModel) ? requestedModel.trim() : defaultModel;

        const sanitized = sanitizeMessages(messages, body?.language, mode, pageContext);
        if (sanitized.error) return res.status(400).json({ error: sanitized.error });

        const requestedTokens = Number(maxTokens) || DEFAULT_OUTPUT_TOKENS;
        const clampedTemperature = Number.isFinite(Number(temperature))
            ? Math.min(Math.max(Number(temperature), 0), 2)
            : 0.65;
        const requestedFreqPenalty = Number(body?.frequencyPenalty ?? body?.frequency_penalty);
        const frequencyPenalty = Number.isFinite(requestedFreqPenalty)
            ? Math.min(Math.max(requestedFreqPenalty, -2), 2)
            : 0.35;
        const requestedPresPenalty = Number(body?.presencePenalty ?? body?.presence_penalty);
        const presencePenalty = Number.isFinite(requestedPresPenalty)
            ? Math.min(Math.max(requestedPresPenalty, -2), 2)
            : 0.25;
        const isStreaming = Boolean(wantStream);

        const upstreamBody = {
            model: selectedModel,
            messages: sanitized.messages,
            temperature: clampedTemperature,
            max_tokens: Math.min(Math.max(requestedTokens, MIN_OUTPUT_TOKENS), MAX_OUTPUT_TOKENS),
            frequency_penalty: frequencyPenalty,
            presence_penalty: presencePenalty,
            reasoning: { effort: 'none', exclude: true },
            stream: isStreaming
        };
        if (isStreaming) {
            upstreamBody.stream_options = { include_usage: true };
        }

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': process.env.SITE_URL || 'https://www.iaops.fr',
            'X-Title': 'IAOps - Curriculum'
        };

        // Cache intelligent (questions mono-tour : starters canoniques + LRU + Upstash optionnel)
        const langNorm = normalizeLanguage(body?.language);
        const isSingleTurn = sanitized.cleanEntries.length === 1;
        const singleQuery = isSingleTurn ? sanitized.cleanEntries[0].content : '';
        if (isSingleTurn) {
            const tCache0 = performance.now();
            const cached = await getCachedResponse(langNorm, mode, singleQuery);
            if (cached && cached.answer) {
                const ttftCache = Math.max(1, Math.round(performance.now() - tCache0));
                const promptTokens = Math.ceil(sanitized.promptChars / 4);
                const completionTokens = estimateTokensFromText(cached.answer);
                const telemetry = {
                    model: cached.model || selectedModel,
                    arch: 'cache',
                    active_params_b: 0,
                    total_params_b: 0,
                    ttft_ms: ttftCache,
                    decode_ms: 1,
                    total_ms: ttftCache + 1,
                    prompt_tokens: promptTokens,
                    completion_tokens: completionTokens,
                    tokens_per_sec: Math.round((completionTokens / Math.max(10, ttftCache + 10)) * 1000),
                    usage_exact: false,
                    cost_usd: 0,
                    energy_mwh: 0,
                    cached: true,
                    cache_source: cached.source,
                    retrieval_ms: sanitized.retrievalMs,
                };
                if (isStreaming) {
                    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-cache, no-transform');
                    res.setHeader('Connection', 'keep-alive');
                    res.setHeader('X-Accel-Buffering', 'no');
                    res.setHeader('X-Model-Used', telemetry.model);
                    res.setHeader('X-IAOps-Cache', `HIT-${cached.source}`);
                    res.write(`data: ${JSON.stringify({
                        type: 'graph',
                        retrieval_ms: sanitized.retrievalMs,
                        graph: { nodes: sanitized.graph.nodes, edges: sanitized.graph.edges }
                    })}\n\n`);
                    res.write(`data: ${JSON.stringify({
                        model: telemetry.model,
                        choices: [{ delta: { content: cached.answer } }]
                    })}\n\n`);
                    res.write(`data: ${JSON.stringify({ type: 'telemetry', telemetry })}\n\n`);
                    res.write('data: [DONE]\n\n');
                    res.end();
                    return;
                }
                return res.status(200).json({
                    model: telemetry.model,
                    choices: [{ message: { role: 'assistant', content: cached.answer } }],
                    graph: { nodes: sanitized.graph.nodes, edges: sanitized.graph.edges },
                    telemetry
                });
            }
        }

        // En mode SSE, on ouvre le flux immédiatement pour émettre le sous-graphe GraphRAG
        // dès le début (pendant l'attente du TTFT côté LLM).
        if (isStreaming) {
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.setHeader('X-Model-Used', selectedModel);

            res.write(`data: ${JSON.stringify({
                type: 'graph',
                retrieval_ms: sanitized.retrievalMs,
                graph: {
                    nodes: sanitized.graph.nodes,
                    edges: sanitized.graph.edges
                }
            })}\n\n`);
        }

        const tStart = performance.now();
        const candidateModels = getFallbackChain(selectedModel, 5);
        let activeModel = selectedModel;
        let response = null;
        let lastStatus = 0;
        let lastErrData = null;
        let accountLimitReason = null;

        for (const candidate of candidateModels) {
            const payload = { ...upstreamBody, model: candidate };
            activeModel = candidate;
            response = await fetch(apiUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload),
                signal: abortController.signal
            });
            lastStatus = response.status;

            // Si HTTP 400 (paramètre non supporté), retenter une fois sans reasoning/stream_options
            if (response.status === 400 && (payload.reasoning || payload.stream_options)) {
                delete payload.reasoning;
                delete payload.stream_options;
                response = await fetch(apiUrl, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(payload),
                    signal: abortController.signal
                });
                lastStatus = response.status;
            }

            if (response.ok) break;

            lastErrData = await response.json().catch(() => ({ error: 'Erreur amont OpenRouter' }));
            const rawMsg = `${lastErrData?.error?.message || ''} ${lastErrData?.error?.metadata?.raw || ''}`.toLowerCase();
            console.warn(`Modele ${candidate} a echoue (HTTP ${response.status}): ${rawMsg.slice(0, 240)}`);

            // Stopper immédiatement si c'est une limite du compte / clé API OpenRouter
            if (lastStatus === 429 || lastStatus === 402) {
                if (rawMsg.includes('free-models-per-day')) {
                    accountLimitReason = 'Quota journalier du tier gratuit OpenRouter atteint sur cette clé API (réinitialisation à 00h UTC).';
                    break;
                }
                if (rawMsg.includes('free-models-per-min')) {
                    accountLimitReason = 'Limite par minute du tier gratuit OpenRouter atteinte. Réessayez dans quelques secondes.';
                    break;
                }
                if (rawMsg.includes('insufficient') || rawMsg.includes('quota')) {
                    accountLimitReason = 'Quota de la clé API OpenRouter temporairement épuisé.';
                    break;
                }
            }
        }

        if (!response || !response.ok) {
            console.error('Erreur OpenRouter finale:', lastStatus, accountLimitReason || '', JSON.stringify(lastErrData || {}).slice(0, 500));
            // Réponse de secours locale (GraphRAG + projets publics) au lieu d'un message d'erreur.
            const fallbackAnswer = buildLocalFallbackAnswer(
                langNorm,
                sanitized.graph,
                PROJECTS_BY_LANG[langNorm] || PROJECTS_BY_LANG.fr
            );
            if (isStreaming && res.headersSent) {
                res.write(`data: ${JSON.stringify({ model: LOCAL_FALLBACK_MODEL, choices: [{ delta: { content: fallbackAnswer } }] })}\n\n`);
                res.write(`data: ${JSON.stringify({ type: 'notice', notice: 'local-fallback' })}\n\n`);
                res.write('data: [DONE]\n\n');
                res.end();
                return;
            }
            return res.status(200).json({
                model: LOCAL_FALLBACK_MODEL,
                choices: [{ message: { role: 'assistant', content: fallbackAnswer } }],
                graph: { nodes: sanitized.graph.nodes, edges: sanitized.graph.edges },
                fallback: true
            });
        }

        if (isStreaming && response.body) {
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let sseBuf = '';
            let ttftMs = null;
            let completionText = '';
            let promptTokens = null;
            let completionTokens = null;
            let usageExact = false;

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done || abortController.signal.aborted) break;
                    const chunkStr = decoder.decode(value, { stream: true });
                    res.write(chunkStr);

                    // Inspection légère pour TTFT & usage exact
                    sseBuf += chunkStr;
                    const lines = sseBuf.split('\n');
                    sseBuf = lines.pop() || '';
                    for (const rawLine of lines) {
                        const line = rawLine.trim();
                        if (!line.startsWith('data:')) continue;
                        const payload = line.slice(5).trim();
                        if (!payload || payload === '[DONE]') continue;
                        try {
                            const parsed = JSON.parse(payload);
                            if (parsed.model) activeModel = parsed.model;
                            const delta = parsed.choices?.[0]?.delta?.content;
                            if (delta) {
                                if (ttftMs === null) ttftMs = performance.now() - tStart;
                                completionText += delta;
                            }
                            if (parsed.usage) {
                                if (Number.isFinite(parsed.usage.prompt_tokens)) {
                                    promptTokens = parsed.usage.prompt_tokens;
                                    usageExact = true;
                                }
                                if (Number.isFinite(parsed.usage.completion_tokens)) {
                                    completionTokens = parsed.usage.completion_tokens;
                                    usageExact = true;
                                }
                            }
                        } catch (_) {}
                    }
                }

                const totalMs = performance.now() - tStart;
                const hasVisibleContent = completionText.trim().length > 0;
                const finalPromptTokens = promptTokens ?? Math.ceil(sanitized.promptChars / 4);
                const finalCompletionTokens = completionTokens ?? estimateTokensFromText(completionText);
                const telemetry = computeTelemetry({
                    modelId: activeModel,
                    ttftMs: ttftMs ?? totalMs,
                    totalMs,
                    promptTokens: finalPromptTokens,
                    completionTokens: finalCompletionTokens,
                    usageExact,
                    hasVisibleContent
                });
                telemetry.retrieval_ms = sanitized.retrievalMs;

                if (!hasVisibleContent) {
                    // Réponse vide (budget consommé en raisonnement interne) : secours local, pas de télémétrie trompeuse.
                    const fallbackAnswer = buildLocalFallbackAnswer(
                        langNorm,
                        sanitized.graph,
                        PROJECTS_BY_LANG[langNorm] || PROJECTS_BY_LANG.fr
                    );
                    res.write(`data: ${JSON.stringify({ model: LOCAL_FALLBACK_MODEL, choices: [{ delta: { content: fallbackAnswer } }] })}\n\n`);
                    res.write(`data: ${JSON.stringify({ type: 'notice', notice: 'local-fallback' })}\n\n`);
                } else {
                    res.write(`data: ${JSON.stringify({ type: 'telemetry', telemetry })}\n\n`);
                }
                if (hasVisibleContent && isSingleTurn) {
                    setCachedResponse(langNorm, mode, singleQuery, completionText, activeModel).catch(() => {});
                }
                // Persistance asynchrone non bloquante si POSTGRES_URL est configuré
                recordTelemetry(telemetry).catch(() => {});
            } catch (streamErr) {
                if (streamErr?.name !== 'AbortError') {
                    console.error('Erreur flux SSE:', streamErr);
                }
            } finally {
                try { await reader.cancel(); } catch (_) {}
                res.end();
            }
            return;
        }

        // Mode JSON classique (fallback)
        const data = await response.json();
        const totalMs = performance.now() - tStart;
        const promptTokens = data.usage?.prompt_tokens ?? Math.ceil(sanitized.promptChars / 4);
        const completionTokens = data.usage?.completion_tokens ?? estimateTokensFromText(data.choices?.[0]?.message?.content || '');
        const telemetry = computeTelemetry({
            modelId: data.model || activeModel,
            ttftMs: totalMs,
            totalMs,
            promptTokens,
            completionTokens,
            usageExact: Boolean(data.usage)
        });
        recordTelemetry(telemetry).catch(() => {});

        res.status(200).json({
            ...data,
            model: data.model || activeModel,
            graph: {
                nodes: sanitized.graph.nodes,
                edges: sanitized.graph.edges
            },
            telemetry
        });
    } catch (error) {
        if (error?.name === 'AbortError') {
            if (!res.headersSent) res.status(499).end();
            else res.end();
            return;
        }
        console.error('Erreur serveur proxy:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Erreur interne lors de l\'appel au service IA.' });
        } else {
            res.end();
        }
    } finally {
        if (typeof req.off === 'function') req.off('close', onClose);
    }
}
