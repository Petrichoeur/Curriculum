import { queryTelemetrySummary } from './_lib/telemetry-store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  const summary = await queryTelemetrySummary();
  return res.status(200).json(summary);
}
