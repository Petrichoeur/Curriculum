/**
 * Persistance optionnelle des traces de télémétrie IAOps (compatible Neon Free / Vercel Postgres).
 * Aucune dépendance npm lourde : n'échoue jamais si POSTGRES_URL est absent ou si le driver n'est pas installé.
 */

let tableEnsured = false;

async function getSqlClient() {
  const url = process.env.POSTGRES_URL?.trim();
  if (!url) return null;
  try {
    const mod = await import('@vercel/postgres');
    return mod.sql || null;
  } catch (_) {
    return null;
  }
}

export async function recordTelemetry(telemetry) {
  if (!telemetry || !process.env.POSTGRES_URL) return false;
  const sql = await getSqlClient();
  if (!sql) return false;
  try {
    if (!tableEnsured) {
      await sql`
        CREATE TABLE IF NOT EXISTS iaops_telemetry (
          id SERIAL PRIMARY KEY,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          model TEXT NOT NULL,
          ttft_ms INTEGER NOT NULL,
          decode_ms INTEGER NOT NULL,
          tokens_per_sec REAL NOT NULL,
          prompt_tokens INTEGER NOT NULL,
          completion_tokens INTEGER NOT NULL,
          energy_mwh REAL NOT NULL
        )
      `;
      tableEnsured = true;
    }
    await sql`
      INSERT INTO iaops_telemetry (model, ttft_ms, decode_ms, tokens_per_sec, prompt_tokens, completion_tokens, energy_mwh)
      VALUES (${telemetry.model}, ${telemetry.ttft_ms}, ${telemetry.decode_ms}, ${telemetry.tokens_per_sec}, ${telemetry.prompt_tokens}, ${telemetry.completion_tokens}, ${telemetry.energy_mwh})
    `;
    return true;
  } catch (_) {
    return false;
  }
}

export async function queryTelemetrySummary() {
  if (!process.env.POSTGRES_URL) {
    return { available: false, mode: 'local' };
  }
  const sql = await getSqlClient();
  if (!sql) {
    return { available: false, mode: 'local' };
  }
  try {
    const { rows } = await sql`
      SELECT
        COUNT(*)::int AS count,
        PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY ttft_ms)::int AS p50_ttft_ms,
        PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY ttft_ms)::int AS p95_ttft_ms,
        ROUND(AVG(tokens_per_sec)::numeric, 1)::float AS avg_tok_s,
        COALESCE(SUM(prompt_tokens + completion_tokens), 0)::bigint AS total_tokens,
        ROUND((COALESCE(SUM(energy_mwh), 0) / 1000.0)::numeric, 3)::float AS total_wh
      FROM iaops_telemetry
    `;
    const row = rows?.[0];
    if (!row || !row.count) {
      return { available: false, mode: 'local' };
    }
    return {
      available: true,
      mode: 'postgres',
      count: Number(row.count),
      p50_ttft_ms: Number(row.p50_ttft_ms || 0),
      p95_ttft_ms: Number(row.p95_ttft_ms || 0),
      avg_tok_s: Number(row.avg_tok_s || 0),
      total_tokens: Number(row.total_tokens || 0),
      total_wh: Number(row.total_wh || 0),
    };
  } catch (_) {
    return { available: false, mode: 'local' };
  }
}
