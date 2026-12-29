/**
 * Catalogue strict des modèles OpenRouter gratuits (:free) autorisés
 * et estimateur physique transparent de télémétrie IAOps (coût & mWh).
 *
 * Aucun modèle payant n'est autorisé.
 */

export const FREE_MODELS = [
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    label: 'Nemotron-3 Ultra 550B (NVIDIA · défaut)',
    provider: 'nvidia',
    arch: 'moe',
    totalParamsB: 550,
    activeParamsB: 55,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'z-ai/glm-5.3:free',
    label: 'GLM 5.3 (Z.ai · Free)',
    provider: 'z-ai',
    arch: 'moe',
    totalParamsB: 100,
    activeParamsB: 24,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'google/gemma-4-31b-it:free',
    label: 'Gemma 4 31B IT (Google · Dense)',
    provider: 'google',
    arch: 'dense',
    totalParamsB: 31,
    activeParamsB: 31,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'prime-intellect/intellect-4:free',
    label: 'INTELLECT-4 (Prime Intellect)',
    provider: 'prime-intellect',
    arch: 'moe',
    totalParamsB: 120,
    activeParamsB: 20,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    label: 'Gemma 4 26B A4B (Google · MoE)',
    provider: 'google',
    arch: 'moe',
    totalParamsB: 26,
    activeParamsB: 4,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super VL (NVIDIA)',
    provider: 'nvidia',
    arch: 'moe',
    totalParamsB: 120,
    activeParamsB: 12,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
  {
    id: 'openrouter/free',
    label: 'Routeur Auto Free (OpenRouter)',
    provider: 'openrouter',
    arch: 'moe',
    totalParamsB: 100,
    activeParamsB: 30,
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
  },
];

export const DEFAULT_FREE_MODEL = FREE_MODELS[0].id;
const MODEL_MAP = new Map(FREE_MODELS.map(m => [m.id, m]));

export function isAllowedFreeModel(modelId) {
  return typeof modelId === 'string' && MODEL_MAP.has(modelId.trim());
}

export function getModelSpec(modelId) {
  if (MODEL_MAP.has(modelId)) return MODEL_MAP.get(modelId);
  const isFree = typeof modelId === 'string' && (modelId.endsWith(':free') || modelId === 'openrouter/free');
  return {
    id: modelId || DEFAULT_FREE_MODEL,
    label: modelId || DEFAULT_FREE_MODEL,
    provider: String(modelId || '').split('/')[0] || 'unknown',
    arch: 'moe',
    totalParamsB: 100,
    activeParamsB: 35,
    inputUsdPer1M: isFree ? 0 : 0,
    outputUsdPer1M: isFree ? 0 : 0,
  };
}

export function getFallbackModel(failedModelId) {
  const chain = getFallbackChain(failedModelId, 2);
  return chain[1] || DEFAULT_FREE_MODEL;
}

export function getFallbackChain(selectedModelId, maxTries = 5) {
  const selected = getModelSpec(selectedModelId);
  const usedProviders = new Set([selected.provider]);
  const firstPass = [];
  const secondPass = [];

  for (const m of FREE_MODELS) {
    if (m.id === selectedModelId) continue;
    if (!usedProviders.has(m.provider)) {
      usedProviders.add(m.provider);
      firstPass.push(m.id);
    } else {
      secondPass.push(m.id);
    }
  }

  return [selectedModelId, ...firstPass, ...secondPass].slice(0, maxTries);
}

/**
 * Estime l'ordre de grandeur énergétique en mWh :
 * - Approximation FLOPs par token : ~2 * activeParams (en milliards -> 2 * P_act GFLOP/tok).
 * - Efficacité effective GPU datacenter (H100/B200 en inférence batchée + PUE 1.2) :
 *   ~3.5e-6 Wh par GFLOP? Non, ordre de grandeur réaliste mesuré sur H100 (700W, ~400 TFLOP/s effectifs) :
 *   700 W / 4e5 GFLOP/s ≈ 1.75e-3 J/GFLOP ≈ 4.86e-4 mWh/GFLOP.
 * - Avec PUE datacenter = 1.25 :
 *   energy_mwh ≈ (total_tokens * 2 * activeParamsB) * 4.86e-4 * 1.25
 * - Pour un 70B Dense sur 500 tokens : ~500 * 140 * 6.1e-4 ≈ 42.5 mWh (ordre de grandeur ~0.04 Wh).
 * - Pour un MoE 550B (55B actifs) : calcul proportionnel aux paramètres ACTIFS (55B), pas 550B !
 */
export function computeTelemetry({
  modelId,
  ttftMs = 0,
  totalMs = 0,
  promptTokens = 0,
  completionTokens = 0,
  usageExact = false,
  hasVisibleContent = true,
}) {
  const spec = getModelSpec(modelId);
  const safeTotalMs = Math.max(1, Math.round(totalMs));
  const safeTtftMs = Math.max(0, Math.min(safeTotalMs, Math.round(ttftMs)));
  const decodeMs = Math.max(0, safeTotalMs - safeTtftMs);
  const safePrompt = Math.max(0, Math.round(promptTokens));
  const safeCompletion = Math.max(0, Math.round(completionTokens));

  let tokensPerSec = 0;
  if (hasVisibleContent && safeCompletion > 0) {
    const effectiveMs = decodeMs < 50 ? safeTotalMs : decodeMs;
    tokensPerSec = Number(((safeCompletion / effectiveMs) * 1000).toFixed(1));
  }

  const costUsd = Number(
    ((safePrompt / 1_000_000) * spec.inputUsdPer1M + (safeCompletion / 1_000_000) * spec.outputUsdPer1M).toFixed(6)
  );

  // Formule énergétique explicite en mWh (PUE = 1.25, ~0.000608 mWh / GFLOP effectif)
  const pue = 1.25;
  const mwhPerGflop = 0.000486 * pue;
  const prefillFlopsG = safePrompt * 2 * spec.activeParamsB;
  const decodeFlopsG = safeCompletion * 2 * spec.activeParamsB;
  const energyMwh = Number(((prefillFlopsG + decodeFlopsG) * mwhPerGflop).toFixed(2));

  return {
    model: spec.id,
    arch: spec.arch,
    active_params_b: spec.activeParamsB,
    total_params_b: spec.totalParamsB,
    ttft_ms: safeTtftMs,
    decode_ms: decodeMs,
    total_ms: safeTotalMs,
    prompt_tokens: safePrompt,
    completion_tokens: safeCompletion,
    tokens_per_sec: tokensPerSec,
    usage_exact: Boolean(usageExact),
    cost_usd: costUsd,
    energy_mwh: energyMwh,
    formula_note: `E ≈ 2 × P_act (${spec.activeParamsB}B ${spec.arch.toUpperCase()}) × (tok_in + tok_out) × 0.000486 × PUE(1.25) mWh`,
  };
}

export function estimateTokensFromText(text) {
  const len = String(text || '').length;
  return len > 0 ? Math.max(1, Math.ceil(len / 4)) : 0;
}
