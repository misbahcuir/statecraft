// Daily warm-up (Vercel cron): requests the default view (last 7 days, Q1-Q4) for the
// Bangladesh date, so the first visitor of the day gets cached results instead of waiting.
import journals from '../../../data/journals.json';
import { makeBatches } from '../../../lib/batches';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const dhakaDay = t => new Date(t + 6 * 3600e3).toISOString().slice(0, 10);

export async function GET(req) {
  const origin = new URL(req.url).origin;
  const to = dhakaDay(Date.now()); const from = dhakaDay(Date.now() - 6 * 86400e3);
  const urls = makeBatches(journals).map(b => `${origin}/api/papers?${new URLSearchParams({ issns: b.flatMap(j => j.issn).join(','), from, to })}`);
  urls.push(`${origin}/api/news?${new URLSearchParams({ days: 7 })}`);
  let next = 0, ok = 0;
  const worker = async () => { while (next < urls.length) { const u = urls[next++]; try { const r = await fetch(u); if (r.ok) ok++; } catch {} } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return Response.json({ from, to, requests: urls.length, ok }, { headers: { 'Cache-Control': 'no-store' } });
}
