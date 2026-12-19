import { fetchNews } from '../../../lib/news.js';
export const maxDuration = 60;
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const days = Math.min(30, Math.max(1, Number(sp.get('days')) || 1));
  const query = (sp.get('q') || '').slice(0, 200);
  const data = await fetchNews({ days, query, mode: 'ir' });
  return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=86400' } });
}
