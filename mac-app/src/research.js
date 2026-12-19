// Research on AI politics, policy and governance.
// Two free sources only:
//  1. The watched top journals, read journal by journal from Crossref (the publishers' own metadata),
//     so every journal gets its fair share however long the time range is.
//  2. Semantic Scholar, for AI-and-politics papers in all other journals.
// Google Scholar has no API; the app opens Scholar searches in its built-in reader instead.
const { getJson } = require('./http');

const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const normDoi = d => (d || '').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '').trim();
const normTitle = t => clean(t).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 120);
const ymd = parts => (parts && parts[0] ? [parts[0], String(parts[1] || 1).padStart(2, '0'), String(parts[2] || 1).padStart(2, '0')].join('-') : '');

const AI_STRICT = /\b(AI|artificial intelligence|generative AI|algorithmic|algorithms|LLMs?|large language models?|chatbots?|ChatGPT|automated decision\w*|autonomous weapons?|deepfakes?|machine intelligence|intelligent systems)\b/i;
const POLICY_RE = /\b(govern\w*|polic\w*|regulat\w*|law\w*|legal\w*|geopolit\w*|diploma\w*|international|global|national security|securit\w*|military|sovereign\w*|democra\w*|politic\w*|ethic\w*|rights|justice|state\w*|public|cooperat\w*|power|accountab\w*|transparen\w*|trust\w*|society|societal|citizen\w*|labou?r|inequalit\w*|china|europe\w*|eu|united states|global south|africa\w*|asia\w*|risk\w*|safety|responsib\w*)\b/i;
const NOT_RESEARCH = /^(a thank you to|thank you to|correction|erratum|retraction|retracted|editorial board|editor'?s note|publisher correction|author correction|in this issue|front matter|back matter|table of contents|issue information|announcement|reviewer acknowledg)/i;
const POLICY_FIELDS = new Set(['Political Science', 'Law', 'Sociology', 'Economics', 'Philosophy', 'Business', 'History', 'Geography', 'Education']);

function relevant(p, journal) {
  if (NOT_RESEARCH.test(p.title)) return false;
  const all = `${p.title} ${p.abstract}`;
  if (journal && journal.aiFocus) return true;
  if (journal && journal.policyOnly) return POLICY_RE.test(all);
  if (journal) return AI_STRICT.test(p.title) || /\b(artificial intelligence|AI)\b/.test(p.abstract);
  return AI_STRICT.test(p.title) && POLICY_RE.test(all);
}

// One journal, read from Crossref.
async function journalPapers({ journal, from, to, query = '', mode = 'ai', settings = {} }) {
  const p = new URLSearchParams();
  p.set('filter', [`issn:${journal.issn[0]}`, `from-pub-date:${from}`, `until-pub-date:${to}`, 'type:journal-article'].join(','));
  // For journals that are not about AI, only ask for papers that mention AI.
  const q = [query, (mode !== 'ir' && !journal.aiFocus && !query) ? 'artificial intelligence AI algorithmic algorithms generative chatbot ChatGPT' : ''].filter(Boolean).join(' ');
  if (q) p.set('query.bibliographic', q);
  p.set('rows', '1000');
  p.set('sort', 'published');
  p.set('order', 'desc');
  p.set('select', 'DOI,title,container-title,ISSN,published,author,abstract,URL,link,publisher,is-referenced-by-count,license');
  if (settings.email) p.set('mailto', settings.email);
  const url = 'https://api.crossref.org/works?' + p.toString();
  let r;
  for (let attempt = 0; ; attempt++) {
    try { r = await getJson(url, { timeout: 60000, noCache: attempt > 0 }); break; }
    catch (e) { if (attempt >= 2 || !/429|503|timed out/.test(e.message)) throw e; await new Promise(res => setTimeout(res, 2500 * (attempt + 1))); }
  }
  const items = (r.message?.items || []).map(w => {
    const pdf = (w.link || []).find(l => l['content-type'] === 'application/pdf')?.URL || '';
    const oa = (w.license || []).some(l => /creativecommons/.test(l.URL || ''));
    return {
      title: clean((w.title || [])[0]),
      doi: normDoi(w.DOI),
      url: w.DOI ? `https://doi.org/${w.DOI}` : w.URL,
      journal: journal.name,
      publisher: w.publisher || journal.publisher || '',
      core: true,
      date: ymd(w.published?.['date-parts']?.[0]),
      authors: (w.author || []).map(a => [a.given, a.family].filter(Boolean).join(' ') || a.name).filter(Boolean),
      abstract: clean(w.abstract).replace(/^(Abstract|Summary)\s*/i, ''),
      citations: w['is-referenced-by-count'] || 0,
      pdf: oa ? pdf : '',
      openAccess: oa,
      origin: 'Journal'
    };
  });
  const out = items.filter(x => x.title && x.date >= from && x.date <= to && ((query || mode === 'ir') ? !NOT_RESEARCH.test(x.title) : relevant(x, journal)));
  out.forEach(x => { x.id = (x.doi || normTitle(x.title)).slice(-60); });
  return out;
}

// Semantic Scholar: AI + politics papers anywhere.
async function semanticScholar({ from, to, query = '', mode = 'ai', settings = {} }) {
  const q = query ? query : mode === 'ir' ? '("international relations" | "foreign policy" | geopolitics | diplomacy | "international security" | "global governance" | "world politics")' : '("artificial intelligence" | AI | "generative AI" | algorithmic) + (governance | policy | regulation | geopolitics | diplomacy | "national security" | democracy | sovereignty)';
  const p = new URLSearchParams({
    query: q,
    publicationDateOrYear: `${from}:${to}`,
    fields: 'title,url,venue,publicationVenue,publicationDate,authors,abstract,externalIds,openAccessPdf,citationCount,s2FieldsOfStudy',
    sort: 'publicationDate:desc'
  });
  const url = 'https://api.semanticscholar.org/graph/v1/paper/search/bulk?' + p.toString();
  const headers = settings.s2Key ? { 'x-api-key': settings.s2Key } : {};
  let r;
  try { r = await getJson(url, { headers, timeout: 30000 }); }
  catch (e) {
    if (!/429|timed out/.test(e.message)) throw e;
    await new Promise(res => setTimeout(res, 3000)); // shared free limit: wait and try once more
    r = await getJson(url, { headers, timeout: 30000, noCache: true });
  }
  return (r.data || []).filter(w => w.title && w.publicationDate).map(w => ({
    title: clean(w.title),
    doi: normDoi(w.externalIds?.DOI),
    url: w.externalIds?.DOI ? `https://doi.org/${w.externalIds.DOI}` : w.url,
    journal: w.venue || w.publicationVenue?.name || 'Unknown venue',
    publisher: '',
    core: false,
    date: w.publicationDate,
    authors: (w.authors || []).map(a => a.name),
    abstract: clean(w.abstract),
    fields: [...new Set((w.s2FieldsOfStudy || []).map(f => f.category))],
    citations: w.citationCount || 0,
    pdf: w.openAccessPdf?.url || '',
    openAccess: !!w.openAccessPdf?.url,
    origin: 'Semantic Scholar'
  })).filter(w => (query || mode === 'ir')
    ? !NOT_RESEARCH.test(w.title) && (query || w.fields.length === 0 || w.fields.some(f => POLICY_FIELDS.has(f)))
    : relevant(w, null) && (w.fields.length === 0 || w.fields.some(f => POLICY_FIELDS.has(f)))
  ).map(w => ({ ...w, id: (w.doi || normTitle(w.title)).slice(-60) }));
}

// Finds journals by name (for adding journals in Settings).
async function findJournal(name) {
  const r = await getJson('https://api.crossref.org/journals?' + new URLSearchParams({ query: name, rows: '10' }).toString());
  return (r.message?.items || []).filter(j => (j.ISSN || []).length).map(j => ({ name: j.title, issn: j.ISSN, publisher: j.publisher || '' }));
}

module.exports = { journalPapers, semanticScholar, findJournal };
