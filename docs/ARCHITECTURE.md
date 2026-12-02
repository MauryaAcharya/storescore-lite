# Architecture

About 1,100 lines of plain Node, with no dependencies and no build step. It deploys to Vercel as static files plus three functions.

```
                         ┌──────────────── public/index.html (UI: page / store / compare, share links, copy buttons)
                         │
 api/score.js ─┐         │     api/compare.js        api/badge.js (SVG, 24h edge cache)
               ▼         ▼            │                    │
          lib/http.js  (rate limit 30/min/IP, JSON + CORS, error mapping)
               │
               ▼
          lib/score-url.js ── scoreUrl(url) ─────────────┐     scoreStore(origin, n)
               │   │   │                                  │        │ sitemap → evenly spaced sample → pool(3) → aggregate
               │   │   └─ originFacts: robots.txt, llms.txt, sitemaps   (cached 15 min per origin)
               │   └──── endpointFor: Shopify /products/<h>.json probe
               │
               ├─ lib/fetcher.js   SSRF-safe fetch: DNS check on every redirect hop, ports 80/443, 3 MB cap, TTFB timing
               ├─ lib/sitemap.js   sitemap index BFS (product sitemaps first), CDATA, ≤6 fetches
               ├─ lib/cache.js     TTL cache + in-flight de-dup (two clicks = one fetch)
               │
               ▼
          lib/analyze.js   PURE: (html, robots, extras) → 16 checks, 4 groups, ranked fixes
               ├─ lib/extract.js  JSON-LD (strict parse → lenient repair → flag), @graph / ProductGroup / AggregateOffer,
               │                  meta / og, canonical, visible text, price-in-text matcher
               └─ lib/robots.js   RFC 9309 matcher: grouped agents, * and $, longest match, Allow wins ties

          lib/outreach.js  score → opener, 3 subject lines, email, day-4 follow-up, competitor angle
          cli.js           single / store / --vs / --csv batch with concurrency, CSV + markdown report + email drafts
```

## Why it's built this way

| Decision | Reason |
|---|---|
| `analyze` is a pure function | All scoring logic is unit-tested without the network, with 22 tests run by `node --test` |
| Rules, not an LLM | Deterministic, free, and every point is explainable to a store owner. A model would make scores drift between runs |
| No headless browser | It measures what non-rendering agents see. Running JavaScript would hide the problem we're scoring |
| Lenient JSON-LD repair + half credit | boAt's markup has a trailing comma: strict parsers drop it and Google reads it. 0 or 16 would both be wrong |
| Sitemap sampling, evenly spaced | JavaScript-only homepages (Souled Store, Bewakoof) became scoreable; spacing avoids grading only the newest products |
| "No product page → no score → no opener" | A wrong number in a cold email burns the lead. The CLI and API refuse instead of guessing |
| SSRF guard on every redirect hop | The API fetches arbitrary URLs. A public URL redirecting to `169.254.169.254` is the classic attack |
| In-memory cache + edge `s-maxage` | Serverless instances are short-lived. The edge cache absorbs repeat traffic and the memory cache de-dupes bursts |
| Zero dependencies | Nothing to audit or update, and it runs anywhere Node 18+ runs |

## Known limits
- One page can still mislead in page mode. Use store mode for anything you'll email.
- The rate limit is per serverless instance, not global. A shared limit would need a KV store.
- The weights are judgment, not data. The next step is to check them against real agent purchase success.
