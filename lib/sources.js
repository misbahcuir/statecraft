// News outlets and feeds.
export const OUTLETS = [
  { name: 'The Guardian', domain: 'theguardian.com', tier: 3 },
  { name: 'Al Jazeera', domain: 'aljazeera.com', tier: 3 },
  { name: 'BBC', domain: 'bbc.com', alt: ['bbc.co.uk'], tier: 3 },
  { name: 'CNN', domain: 'cnn.com', tier: 3 },
  { name: 'Reuters', domain: 'reuters.com', tier: 3 },
  { name: 'Associated Press', domain: 'apnews.com', tier: 3 },
  { name: 'The New York Times', domain: 'nytimes.com', tier: 3 },
  { name: 'The Washington Post', domain: 'washingtonpost.com', tier: 3 },
  { name: 'Financial Times', domain: 'ft.com', tier: 3 },
  { name: 'The Economist', domain: 'economist.com', tier: 3 },
  { name: 'Bloomberg', domain: 'bloomberg.com', tier: 3 },
  { name: 'Politico', domain: 'politico.com', alt: ['politico.eu'], tier: 3 },
  { name: 'South China Morning Post', domain: 'scmp.com', tier: 3 },
  { name: 'Nikkei Asia', domain: 'asia.nikkei.com', tier: 3 },
  { name: 'DW', domain: 'dw.com', tier: 2 },
  { name: 'France 24', domain: 'france24.com', tier: 2 },
  { name: 'Foreign Policy', domain: 'foreignpolicy.com', tier: 2 },
  { name: 'Foreign Affairs', domain: 'foreignaffairs.com', tier: 2 },
  { name: 'MIT Technology Review', domain: 'technologyreview.com', tier: 2 },
  { name: 'Wired', domain: 'wired.com', tier: 2 },
  { name: 'The Verge', domain: 'theverge.com', tier: 2 },
  { name: 'Axios', domain: 'axios.com', tier: 2 },
  { name: 'Rest of World', domain: 'restofworld.org', tier: 2 },
  { name: 'Lawfare', domain: 'lawfaremedia.org', tier: 2 },
  { name: 'Euractiv', domain: 'euractiv.com', tier: 2 },
  { name: 'Brookings', domain: 'brookings.edu', tier: 2 },
  { name: 'Carnegie Endowment', domain: 'carnegieendowment.org', tier: 2 },
  { name: 'CSIS', domain: 'csis.org', tier: 2 },
  { name: 'Chatham House', domain: 'chathamhouse.org', tier: 2 },
  { name: 'The Hindu', domain: 'thehindu.com', tier: 2 },
  { name: 'The Daily Star (Bangladesh)', domain: 'thedailystar.net', tier: 2 }
];

// Direct RSS feeds (they carry short summaries). `aiOnly` feeds are already about AI.
export const FEEDS = [
  { url: 'https://www.theguardian.com/technology/artificialintelligenceai/rss', source: 'The Guardian', aiOnly: true },
  { url: 'https://www.theguardian.com/world/rss', source: 'The Guardian' },
  { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera' },
  { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC' },
  { url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed', source: 'MIT Technology Review', aiOnly: true },
  { url: 'https://www.france24.com/en/rss', source: 'France 24' },
  { url: 'https://rss.dw.com/rdf/rss-en-all', source: 'DW' },
  { url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', source: 'The New York Times' },
  { url: 'https://feeds.npr.org/1004/rss.xml', source: 'NPR' },
  { url: 'https://www.pbs.org/newshour/feeds/rss/world', source: 'PBS NewsHour' },
  { url: 'https://rss.politico.com/politics-news.xml', source: 'Politico' },
  { url: 'https://foreignpolicy.com/feed/', source: 'Foreign Policy' },
  { url: 'https://thediplomat.com/feed/', source: 'The Diplomat' },
  { url: 'https://www.thehindu.com/news/international/feeder/default.rss', source: 'The Hindu' },
  { url: 'https://www.scmp.com/rss/91/feed', source: 'South China Morning Post' },
  { url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html', source: 'CNBC' },
  { url: 'https://www.thedailystar.net/world/rss.xml', source: 'The Daily Star' }
];


const AI_WORDS = '(AI OR "artificial intelligence")';
const POLICY_WORDS = '';
const IR_WORDS = '("foreign policy" OR diplomacy OR diplomatic OR geopolitics OR war OR sanctions OR summit OR "United Nations" OR NATO OR treaty OR ceasefire OR "international relations" OR "foreign minister" OR "trade war" OR conflict)';

export function newsQueries(mode = 'ai') {
  if (mode === 'ir') {
    const g = [OUTLETS.filter(o => o.tier === 3), OUTLETS.filter(o => o.tier !== 3)];
    const site = list => '(' + list.flatMap(o => [o.domain, ...(o.alt || [])]).map(d => 'site:' + d).join(' OR ') + ')';
    const chunks = [];
    for (const list of g) for (let i = 0; i < list.length; i += 5) chunks.push(list.slice(i, i + 5));
    return [
      IR_WORDS,
      ...chunks.map(c => `${IR_WORDS} ${site(c)}`),
      '(China OR "United States" OR Russia OR Ukraine OR "Middle East" OR Gaza OR Iran OR Taiwan) (talks OR war OR sanctions OR tensions OR deal)',
      '("United Nations" OR "Security Council" OR G20 OR G7 OR BRICS OR ASEAN OR SAARC OR "European Union")',
      '(Bangladesh OR India OR Pakistan OR Myanmar OR "South Asia") (diplomacy OR "foreign ministry" OR relations OR border OR Rohingya)'
    ];
  }
  const groups = [];
  const majors = OUTLETS.filter(o => o.tier === 3);
  const others = OUTLETS.filter(o => o.tier !== 3);
  for (let i = 0; i < majors.length; i += 5) groups.push(majors.slice(i, i + 5));
  for (let i = 0; i < others.length; i += 6) groups.push(others.slice(i, i + 6));
  const site = g => '(' + g.flatMap(o => [o.domain, ...(o.alt || [])]).map(d => 'site:' + d).join(' OR ') + ')';
  return [
    `${AI_WORDS} ${POLICY_WORDS}`,
    ...groups.map(g => `${AI_WORDS} ${POLICY_WORDS} ${site(g)}`),
    `${AI_WORDS} (China OR "United States" OR geopolitics OR "AI race" OR chips OR semiconductors)`,
    `${AI_WORDS} ("United Nations" OR UN OR G20 OR G7 OR OECD OR UNESCO OR BRICS OR ASEAN OR "AI summit")`,
    `("AI Act" OR "AI regulation" OR "AI law" OR "AI bill" OR "AI safety institute")`,
    `${AI_WORDS} (military OR defence OR defense OR weapons OR NATO OR Pentagon)`,
    `${AI_WORDS} ("Global South" OR Africa OR India OR Bangladesh OR "South Asia" OR ASEAN)`
  ];
}
