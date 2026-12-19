// Sources used by IGAIC Radar. Edit these lists to add or remove outlets and journals.

// News outlets. tier 3 = major international outlets, 2 = respected specialist/regional, 1 = others.
const OUTLETS = [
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
const FEEDS = [
  { url: 'https://www.theguardian.com/technology/artificialintelligenceai/rss', source: 'The Guardian', aiOnly: true },
  { url: 'https://www.theguardian.com/world/rss', source: 'The Guardian' },
  { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera' },
  { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC' },
  { url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed', source: 'MIT Technology Review', aiOnly: true },
  { url: 'https://www.france24.com/en/rss', source: 'France 24' },
  { url: 'https://rss.dw.com/rdf/rss-en-all', source: 'DW' }
];

const AI_WORDS = '(AI OR "artificial intelligence")';
const POLICY_WORDS = '(policy OR governance OR regulation OR geopolitics OR diplomacy OR law OR cooperation OR treaty OR summit OR "national security" OR "export controls")';

// Google News searches run on every refresh (the time window is added automatically).
const IR_WORDS = '("foreign policy" OR diplomacy OR diplomatic OR geopolitics OR war OR sanctions OR summit OR "United Nations" OR NATO OR treaty OR ceasefire OR "international relations" OR "foreign minister" OR "trade war" OR conflict)';

function newsQueries(mode = 'ai') {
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

// Journals. aiFocus = the journal is about AI/tech ethics, so every new article is shown.
// policyOnly = an AI journal that is mostly technical, so only its policy/governance/society articles are shown.
// Others are general policy / IR / governance journals: only their AI-related articles are shown.
// Most are ranked Q1 in SCImago (SJR); rankings change yearly, so check scimagojr.com if it matters.
const JOURNALS = [
  { name: 'AI & Society', issn: ['0951-5666', '1435-5655'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'AI and Ethics', issn: ['2730-5953', '2730-5961'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'Philosophy & Technology', issn: ['2210-5433', '2210-5441'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'Minds and Machines', issn: ['0924-6495', '1572-8641'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'Ethics and Information Technology', issn: ['1388-1957', '1572-8439'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'Nature Machine Intelligence', issn: ['2522-5839'], publisher: 'Nature Portfolio', policyOnly: true },
  { name: 'Digital Society', issn: ['2731-4650', '2731-4669'], publisher: 'Springer Nature', aiFocus: true },
  { name: 'Journal of Responsible Technology', issn: ['2666-6596'], publisher: 'Elsevier', aiFocus: true },
  { name: 'Big Data & Society', issn: ['2053-9517'], publisher: 'SAGE', aiFocus: true },
  { name: 'Science and Engineering Ethics', issn: ['1353-3452', '1471-5546'], publisher: 'Springer Nature' },
  { name: 'Humanities and Social Sciences Communications', issn: ['2662-9992', '2055-1045'], publisher: 'Springer Nature' },
  { name: 'Government Information Quarterly', issn: ['0740-624X', '1872-9517'], publisher: 'Elsevier' },
  { name: 'Technology in Society', issn: ['0160-791X', '1879-3274'], publisher: 'Elsevier' },
  { name: 'Technological Forecasting and Social Change', issn: ['0040-1625', '1873-5509'], publisher: 'Elsevier' },
  { name: 'Telecommunications Policy', issn: ['0308-5961', '1879-3258'], publisher: 'Elsevier' },
  { name: 'Computer Law & Security Review', issn: ['2212-473X', '2212-4748'], publisher: 'Elsevier' },
  { name: 'Telematics and Informatics', issn: ['0736-5853', '1879-324X'], publisher: 'Elsevier' },
  { name: 'Policy & Internet', issn: ['1944-2866'], publisher: 'Wiley' },
  { name: 'Regulation & Governance', issn: ['1748-5983', '1748-5991'], publisher: 'Wiley' },
  { name: 'Review of Policy Research', issn: ['1541-132X', '1541-1338'], publisher: 'Wiley' },
  { name: 'Public Administration Review', issn: ['0033-3352', '1540-6210'], publisher: 'Wiley' },
  { ir: true, name: 'Global Policy', issn: ['1758-5880', '1758-5899'], publisher: 'Wiley' },
  { name: 'Policy and Society', issn: ['1449-4035', '1839-3373'], publisher: 'Oxford University Press' },
  { name: 'Science and Public Policy', issn: ['0302-3427', '1471-5430'], publisher: 'Oxford University Press' },
  { ir: true, name: 'International Affairs', issn: ['0020-5850', '1468-2346'], publisher: 'Oxford University Press' },
  { ir: true, name: 'International Studies Quarterly', issn: ['0020-8833', '1468-2478'], publisher: 'Oxford University Press' },
  { ir: true, name: 'Journal of European Public Policy', issn: ['1350-1763', '1466-4429'], publisher: 'Taylor & Francis' },
  { ir: true, name: 'Review of International Political Economy', issn: ['0969-2290', '1466-4526'], publisher: 'Taylor & Francis' },
  { ir: true, name: 'Contemporary Security Policy', issn: ['1352-3260', '1743-8764'], publisher: 'Taylor & Francis' },
  { ir: true, name: 'Journal of Strategic Studies', issn: ['0140-2390', '1743-937X'], publisher: 'Taylor & Francis' },
  { ir: true, name: 'Survival', issn: ['0039-6338', '1468-2699'], publisher: 'Taylor & Francis' },
  { name: 'Information, Communication & Society', issn: ['1369-118X', '1468-4462'], publisher: 'Taylor & Francis' },
  { name: 'Journal of Information Technology & Politics', issn: ['1933-169X', '1933-1681'], publisher: 'Taylor & Francis' },
  { name: 'New Media & Society', issn: ['1461-4448', '1461-7315'], publisher: 'SAGE' },
  { name: 'Science, Technology, & Human Values', issn: ['0162-2439', '1552-8251'], publisher: 'SAGE' },
  { name: 'Internet Policy Review', issn: ['2197-6775'], publisher: 'HIIG' },
  { name: 'Data & Policy', issn: ['2632-3249'], publisher: 'Cambridge University Press' },
  { name: 'Journal of Public Policy', issn: ['0143-814X', '1469-7815'], publisher: 'Cambridge University Press' }
];

// Extra international relations journals, used only in "World politics" mode (all articles shown).
// ISSNs checked against Crossref, 19 Dec 2026. Most are Q1 in SCImago for Political Science & IR.
const IR_JOURNALS = [
  ['International Organization', '0020-8183', 'Cambridge University Press'],
  ['International Security', '0162-2889', 'MIT Press'],
  ['World Politics', '0043-8871', 'Cambridge University Press'],
  ['European Journal of International Relations', '1354-0661', 'SAGE'],
  ['Review of International Studies', '0260-2105', 'Cambridge University Press'],
  ['Security Dialogue', '0967-0106', 'SAGE'],
  ['Journal of Peace Research', '0022-3433', 'SAGE'],
  ['Journal of Conflict Resolution', '0022-0027', 'SAGE'],
  ['International Theory', '1752-9719', 'Cambridge University Press'],
  ['Millennium: Journal of International Studies', '0305-8298', 'SAGE'],
  ['Cooperation and Conflict', '0010-8367', 'SAGE'],
  ['Third World Quarterly', '0143-6597', 'Taylor & Francis'],
  ['Foreign Policy Analysis', '1743-8586', 'Oxford University Press'],
  ['International Studies Review', '1521-9488', 'Oxford University Press'],
  ['The Pacific Review', '0951-2748', 'Taylor & Francis'],
  ['Journal of Contemporary China', '1067-0564', 'Taylor & Francis'],
  ['The Chinese Journal of International Politics', '1750-8916', 'Oxford University Press'],
  ['The Review of International Organizations', '1559-7431', 'Springer Nature'],
  ['Journal of Global Security Studies', '2057-3170', 'Oxford University Press'],
  ['Contemporary South Asia', '0958-4935', 'Taylor & Francis'],
  ['Global Studies Quarterly', '2634-3797', 'Oxford University Press'],
  ['International Relations', '0047-1178', 'SAGE'],
  ['Journal of International Relations and Development', '1408-6980', 'Springer Nature'],
  ['Geopolitics', '1465-0045', 'Taylor & Francis'],
  ['The Washington Quarterly', '0163-660X', 'Taylor & Francis'],
  ['International Politics', '1384-5748', 'Springer Nature'],
  ['Asian Survey', '0004-4687', 'University of California Press']
].map(([name, issn, publisher]) => ({ name, issn: [issn], publisher, ir: true }));
// If a SCImago list (Political Science and International Relations) was imported, use it.
let IR_LIST = [...IR_JOURNALS, ...JOURNALS.filter(j => j.ir)].map(j => ({ ...j, q: 'Q1' }));
try {
  const sc = require('./ir-journals.json');
  if (sc.length) {
    const seen = new Set(sc.flatMap(j => j.issn));
    IR_LIST = [...sc.map(j => ({ ...j, ir: true })), ...IR_LIST.filter(j => !j.issn.some(i => seen.has(i)))];
  }
} catch {}

// Words that mark a paper as being about AI + politics/governance.
const RESEARCH_AI = '("artificial intelligence" OR "generative AI" OR "AI governance" OR "AI regulation" OR "AI policy" OR "machine learning" OR algorithmic OR "large language model")';
const RESEARCH_POLICY = '(governance OR policy OR regulation OR geopolitics OR "international relations" OR diplomacy OR cooperation OR "national security" OR democracy OR sovereignty OR ethics OR law)';

// Ready-made keyword buttons.
const NEWS_THEMES = [
  { id: 'regulation', label: 'Regulation & law', re: /\b(regulat\w*|laws?|bills?|legislat\w*|bans?|banned|court|lawsuits?|sues?|sued|rules?|compliance|oversight)\b/i },
  { id: 'geopolitics', label: 'Geopolitics', re: /\b(china|chinese|beijing|xi|trump|washington|russia\w*|geopolitic\w*|rival\w*|race|sovereign\w*|taiwan|superpower|cold war)\b/i },
  { id: 'chips', label: 'Chips & trade', re: /\b(chips?|semiconductor\w*|nvidia|tsmc|export controls?|tariffs?|trade|supply chains?|rare earths?)\b/i },
  { id: 'diplomacy', label: 'Diplomacy & cooperation', re2: /\bUN\b/, re: /\b(summit|g20|g7|united nations|treat(y|ies)|cooperation|agreements?|allian\w*|oecd|unesco|brics|asean|diplomat\w*|talks|pact|accord)\b/i },
  { id: 'security', label: 'Security & military', re: /\b(military|defen[cs]e|weapons?|war|pentagon|nato|cyber\w*|drones?|autonomous weapons|intelligence agenc\w*|national security)\b/i },
  { id: 'safety', label: 'Safety & ethics', re: /\b(safety|safe|ethic\w*|rights|bias|deepfakes?|misinformation|disinformation|privacy|harms?|child\w*|guardrails?|copyright)\b/i },
  { id: 'economy', label: 'Economy & jobs', re: /\b(jobs?|workers?|labou?r|economy|economic|invest\w*|markets?|bubble|stocks?|billion|data cent(er|re)s?|energy)\b/i },
  { id: 'globalsouth', label: 'Global South', re: /\b(africa\w*|india\w*|bangladesh\w*|pakistan\w*|indonesia\w*|brazil\w*|global south|south asia\w*|latin america\w*|nigeria\w*|kenya\w*|developing)\b/i },
  { id: 'europe', label: 'Europe & UK', re: /\b(eu|europe\w*|brussels|ai act|uk|britain|british|france|german\w*|starmer|macron)\b/i },
  { id: 'us', label: 'United States', re2: /\b(US|USA)\b/, re: /\b(u\.s\.|america\w*|white house|congress|senate|california|trump)\b/i }
];

const RESEARCH_PRESETS = [
  'AI governance', 'AI policy', 'AI regulation', 'EU AI Act', 'geopolitics of AI', 'international cooperation on AI',
  'AI and national security', 'military AI', 'AI ethics', 'AI and democracy', 'digital sovereignty',
  'Global South AI', 'China AI policy', 'US AI policy', 'generative AI governance', 'AI safety', 'AI diplomacy', 'AI and labour'
];

module.exports = { OUTLETS, FEEDS, JOURNALS, IR_LIST, newsQueries, RESEARCH_AI, RESEARCH_POLICY, NEWS_THEMES, RESEARCH_PRESETS };
