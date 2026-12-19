// Prints the URLs the app would request (for checking in a browser).
const http = require('../src/http');
const urls = [];
http.getJson = async u => { urls.push(u); return {}; };
http.getText = async u => { urls.push(u); return '<rss><channel></channel></rss>'; };
require.cache[require.resolve('../src/http')].exports = http;
const { fetchResearch } = require('../src/research');
const { fetchNews } = require('../src/news');
(async () => {
  await fetchResearch({ days: 7, scope: process.argv[2] || 'all', query: process.argv[3] || '' });
  if (process.argv[4]) await fetchNews({ days: 1 });
  console.log(JSON.stringify(urls));
})();
