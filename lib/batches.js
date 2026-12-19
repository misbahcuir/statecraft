// Groups journals into request batches. The browser and the daily warm-up use the same
// grouping, so their requests share one CDN cache entry.
export const BATCH_ISSNS = 110; // ISSNs per request (the API takes up to 120)
export function makeBatches(journals) {
  const batches = []; let cur = [], n = 0;
  for (const j of journals) {
    if (n + j.issn.length > BATCH_ISSNS && cur.length) { batches.push(cur); cur = []; n = 0; }
    cur.push(j); n += j.issn.length;
  }
  if (cur.length) batches.push(cur);
  return batches;
}
