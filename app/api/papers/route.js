// Newest journal articles for a batch of journals, from Crossref (the publishers' own metadata).
import journals from '../../../data/journals.json';
import { unstable_cache } from 'next/cache';

export const maxDuration = 60;
const byIssn = new Map();
for (const j of journals) for (const i of j.issn) byIssn.set(i, j);

const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const NOT_RESEARCH = /^(a thank you to|thank you to|correction|corrigendum|erratum|retraction|retracted|editorial board|editor'?s note|publisher correction|author correction|in this issue|front matter|back matter|table of contents|issue information|announcement|reviewer acknowledg|books? received|index to volume|list of reviewers|notes on contributors)/i;
const ymd = p => (p && p[0] ? [p[0], String(p[1] || 1).padStart(2, '0'), String(p[2] || 1).padStart(2, '0')].join('-') : '');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const issns = (sp.get('issns') || '').split(',').filter(i => /^\d{4}-\d{3}[\dX]$/.test(i)).slice(0, 120);
  const from = sp.get('from'); const to = sp.get('to');
  const q = (sp.get('q') || '').slice(0, 200);
  if (!issns.length || !DATE_RE.test(from || '') || !DATE_RE.test(to || '')) return Response.json({ error: 'bad request' }, { status: 400 });

  try {
    const data = await cachedLoad(issns.join(','), from, to, q);
    return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=604800' } });
  } catch (e) {
    return Response.json({ error: e.message, items: [] }, { status: 502 });
  }
}

// Crossref results are kept in Vercel's shared data cache for 6 hours, so every region
// (and the daily warm-up) reuses them instead of asking Crossref again.
async function load(issnList, from, to, q) {
  const issns = issnList.split(',');
  const filter = [...issns.map(i => `issn:${i}`), `from-pub-date:${from}`, `until-pub-date:${to}`, 'type:journal-article'].join(',');
  const out = []; let cursor = '*'; let pages = 0; let total = 0;
  {
    while (pages < 8) {
      // Crossref does not allow sorting together with cursor paging, so the browser sorts.
      const p = new URLSearchParams({ filter, rows: '1000', cursor, select: 'DOI,title,container-title,ISSN,published,author,abstract,URL,is-referenced-by-count,license' });
      if (q) p.set('query.bibliographic', q);
      if (process.env.CROSSREF_MAILTO) p.set('mailto', process.env.CROSSREF_MAILTO);
      let res;
      for (let attempt = 0; attempt < 3; attempt++) {
        res = await fetch('https://api.crossref.org/works?' + p, { headers: { 'User-Agent': 'StatecraftResearch/1.0 (https://github.com)' }, cache: 'no-store' });
        if (res.status !== 429 && res.status < 500) break;
        await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
      }
      if (!res.ok) throw new Error('Crossref answered ' + res.status);
      const m = (await res.json()).message;
      total = m['total-results'];
      for (const w of m.items || []) {
        const title = clean((w.title || [])[0]);
        if (!title || NOT_RESEARCH.test(title)) continue;
        const date = ymd(w.published?.['date-parts']?.[0]);
        if (date < from || date > to) continue;
        const j = (w.ISSN || []).map(i => byIssn.get(i)).find(Boolean);
        out.push({
          id: (w.DOI || title).toLowerCase(),
          title, doi: w.DOI || '', url: w.DOI ? `https://doi.org/${w.DOI}` : w.URL,
          journal: j?.name || clean((w['container-title'] || [])[0]), q: j?.q || '', rank: j?.rank || 0, publisher: j?.publisher || '',
          date,
          authors: (w.author || []).map(a => [a.given, a.family].filter(Boolean).join(' ') || a.name).filter(Boolean),
          abstract: clean(w.abstract).replace(/^(Abstract|Summary)\s*/i, ''),
          citations: w['is-referenced-by-count'] || 0,
          oa: (w.license || []).some(l => /creativecommons/.test(l.URL || ''))
        });
      }
      pages++;
      if (!m['next-cursor'] || (m.items || []).length < 1000) break;
      cursor = m['next-cursor'];
    }
  }
  return { items: out, total };
}
const cachedLoad = unstable_cache(load, ['crossref-batch-v1'], { revalidate: 21600 });
