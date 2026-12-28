// Ce code tourne sur les serveurs de Vercel, pas dans le navigateur.
// La clé est en sécurité ici.

import { SYSTEM_PROMPTS, MIRZA_PROMPTS } from './_lib/system-prompts.js';
import { PROFILE_BY_LANG, PROJECTS_BY_LANG } from './_lib/localized-profiles.js';

/**
 * Proxy OpenRouter (API compatible OpenAI).
 *
 * Le site interroge ce endpoint, qui relaie vers OpenRouter avec garde-fous :
 * contrôle d'origine, rate-limiting borné, validation stricte des rôles/tailles,
 * reconstruction du prompt système côté serveur, annulation SSE à la déconnexion.
 */
const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free';
const FALLBACK_MODEL = 'nvidia/nemotron-3.5-lightning:free';
const LEGACY_MODELS = new Set([
    'openrouter/free'
]);

/**
 * Bornes d'abus appliquées côté serveur.
 */
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 10);
const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
const RATE_LIMIT_MAX_BUCKETS = 2_000;
const MAX_INPUT_CHARS = 4_000;
const MAX_TOTAL_CHARS = 48_000;
const MAX_OUTPUT_TOKENS = 350;
const MIN_OUTPUT_TOKENS = 60;
const DEFAULT_OUTPUT_TOKENS = 350;

/**
 * Rôles et modes acceptés côté client.
 */
const ALLOWED_ROLES = new Set(['user', 'assistant']);
const ALLOWED_MODES = new Set(['twin', 'mirza']);

/**
 * Langues supportées par l'interface.
 */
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
        `Modules du site : Jumeau Numérique, Projets, Pédagogie (26 cours + livre PDF), MLP Studio (from scratch), Hardware Lab (CPU vs GPU), MoE On Premise (Mistral 5 Nano 95B sur 8 Go VRAM).`
    ].join('\n');
}

function buildServerSystemPrompt(languageCode, mode) {
    try {
        const language = normalizeLanguage(languageCode);
        const data = PROFILE_BY_LANG[language] || PROFILE_BY_LANG.fr;
        const projects = PROJECTS_BY_LANG[language] || PROJECTS_BY_LANG.fr;
        if (!data) return '';

        if (mode === 'mirza') {
            const template = MIRZA_PROMPTS[language] || MIRZA_PROMPTS.fr || '';
            if (!template) return '';
            return template.replace('{{context}}', buildCompactContext(data, projects));
        }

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
        return template.replace(/\{\{(\d+)\}\}/g, (_, idx) => {
            const value = vars[Number(idx)];
            return value == null ? '' : String(value);
        });
    } catch (e) {
        console.error('Erreur lecture config serveur:', e);
        return '';
    }
}

/**
 * Rate limiter distribué optionnel (Upstash Redis REST) avec repli mémoire.
 */
const buckets = new Map();

function getClientKey(req) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
        ?.split(',')[0]
        ?.trim() || req.socket?.remoteAddress || 'unknown';
    return ip;
}

function pruneBuckets(now) {
    for (const [k, v] of buckets) {
        if (now - v.start > RATE_LIMIT_WINDOW_MS) {
            buckets.delete(k);
        }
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

    if (!upstashUrl || !upstashToken) {
        return checkMemoryRateLimit(key);
    }

    const rlKey = `iaops:rl:${key}`;
    try {
        const resp = await fetch(`${upstashUrl}/pipeline`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${upstashToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify([
                ['INCR', rlKey],
                ['PTTL', rlKey]
            ]),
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

    if (allowed.length === 0) return true;

    return allowed.includes(normalize(origin));
}

function sanitizeMessages(rawMessages, languageCode, mode) {
    if (!Array.isArray(rawMessages)) {
        return { error: 'Le champ "messages" doit être un tableau.' };
    }
    if (rawMessages.length > 40) {
        return { error: 'Trop de messages dans la conversation.' };
    }

    const systemPrompt = buildServerSystemPrompt(languageCode, mode);
    if (!systemPrompt) {
        return { error: 'Configuration prompt serveur indisponible.' };
    }

    const messages = [];
    let totalChars = systemPrompt.length;

    for (const entry of rawMessages) {
        if (!entry || typeof entry !== 'object') {
            return { error: 'Structure de message invalide.' };
        }
        if (!ALLOWED_ROLES.has(entry.role)) {
            return { error: `Rôle non autorisé : ${String(entry.role).slice(0, 20)}` };
        }
        if (typeof entry.content !== 'string') {
            return { error: 'Message sans contenu textuel.' };
        }

        const content = entry.content.slice(0, MAX_INPUT_CHARS);
        totalChars += content.length;
        if (totalChars > MAX_TOTAL_CHARS) {
            return { error: 'Conversation trop volumineuse.' };
        }

        const trimmed = content.trim();
        if (trimmed) messages.push({ role: entry.role, content: trimmed });
    }

    if (messages.length === 0) {
        return { error: 'Aucun message exploitable.' };
    }

    messages.unshift({ role: 'system', content: systemPrompt });
    return { messages };
}

export default async function handler(req, res) {
    const rawEnvModel = (process.env.OPEN_ROUTER_MODEL || process.env.OPENROUTER_MODEL || '').trim();
    // Verrouillage strict : uniquement des modèles gratuits (:free), zéro facturation possible.
    const configuredModel = (
        rawEnvModel &&
        rawEnvModel.endsWith(':free') &&
        !LEGACY_MODELS.has(rawEnvModel)
    ) ? rawEnvModel : DEFAULT_MODEL;

    // Permet au front de récupérer le modèle actif à l'ouverture du chat
    if (req.method === 'GET') {
        return res.status(200).json({ model: configuredModel });
    }

    // 1. Sécurité : uniquement POST pour la complétion
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // 2. Clé API
    const apiKey = process.env.OPEN_ROUTER_API_KEY || process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        return res.status(500).json({
            error: 'Configuration serveur manquante (OPEN_ROUTER_API_KEY ou OPENROUTER_API_KEY)'
        });
    }

    // 3. Contrôle d'origine
    if (!isOriginAllowed(req)) {
        return res.status(403).json({ error: 'Origine non autorisée' });
    }

    // 4. Rate limiting (Upstash Redis REST si configuré, sinon mémoire bornée)
    const { allowed, retryAfter, remaining } = await checkRateLimit(getClientKey(req));
    if (!allowed) {
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({
            error: `Trop de requêtes. Réessayez dans ${retryAfter}s.`
        });
    }
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    const baseUrl = (process.env.OPEN_ROUTER_BASE_URL || process.env.OPENROUTER_BASE_URL || DEFAULT_BASE_URL)
        .trim().replace(/\/+$/, '');
    const model = configuredModel;
    const apiUrl = `${baseUrl}/chat/completions`;

    // Annulation propre si le client coupe la connexion
    const abortController = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) abortController.abort();
    };
    if (typeof req.on === 'function') {
        req.on('close', onClose);
    }

    try {
        // 5. Validation du body
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
        const { messages, temperature, maxTokens, stream: wantStream } = body || {};
        const mode = normalizeMode(body?.mode);

        const sanitized = sanitizeMessages(messages, body?.language, mode);
        if (sanitized.error) {
            return res.status(400).json({ error: sanitized.error });
        }

        // On n'accepte qu'un sous-ensemble borné de paramètres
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
            model,
            messages: sanitized.messages,
            temperature: clampedTemperature,
            max_tokens: Math.min(
                Math.max(requestedTokens, MIN_OUTPUT_TOKENS),
                MAX_OUTPUT_TOKENS
            ),
            frequency_penalty: frequencyPenalty,
            presence_penalty: presencePenalty,
            reasoning: { effort: 'none', exclude: true },
            stream: isStreaming
        };

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': process.env.SITE_URL || 'https://www.iaops.fr',
            'X-Title': 'IAOps - Curriculum'
        };

        // 6. Appel OpenRouter
        let response = await fetch(apiUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(upstreamBody),
            signal: abortController.signal
        });

        // 7. Bascule automatique vers le modèle de secours
        let activeModel = model;
        if (!response.ok && model !== FALLBACK_MODEL) {
            console.warn(`Modele ${model} a echoue (HTTP ${response.status}), bascule vers ${FALLBACK_MODEL}`);
            upstreamBody.model = FALLBACK_MODEL;
            activeModel = FALLBACK_MODEL;
            response = await fetch(apiUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(upstreamBody),
                signal: abortController.signal
            });
        }

        // 8. Gestion des erreurs amont (sans fuite de payload interne)
        if (!response.ok) {
            const errData = await response.json().catch(() => ({ error: 'Erreur amont OpenRouter' }));
            console.error('Erreur OpenRouter:', response.status,
                JSON.stringify(errData).slice(0, 500));
            return res.status(response.status >= 500 ? 502 : response.status).json({
                error: 'Service IA temporairement indisponible.'
            });
        }

        // 9. Mode Streaming SSE temps réel
        if (isStreaming && response.body) {
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.setHeader('X-Model-Used', activeModel);

            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done || abortController.signal.aborted) break;
                    res.write(decoder.decode(value, { stream: true }));
                }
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

        // 10. Mode JSON classique (fallback)
        const data = await response.json();
        res.status(200).json({
            ...data,
            model: data.model || activeModel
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
        if (typeof req.off === 'function') {
            req.off('close', onClose);
        }
    }
}
