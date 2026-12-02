# StoreScore Lite

**What can an AI shopping agent read on your store, and can it finish a purchase?**

Live: **https://storescore-lite.vercel.app**

16 rule-based checks across 4 groups, 100 points, fixes ranked by what they're worth. You can score one product page, sample a **whole store** from its sitemap, or **compare** a store against a competitor. Every result comes with a ready **cold-email draft** that leads with the store's own number.

I built it with Claude Code. Product spec: [docs/PRODUCT.md](docs/PRODUCT.md). Architecture and design decisions: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

| | |
|---|---|
| **Scoring v2** | 16 checks in 4 groups: product data (50), purchase readiness (15), agent access (25), speed and hygiene (10) |
| **Whole-store mode** | Reads `sitemap.xml` (and sitemap indexes), takes an evenly spaced product sample, and reports the average, range, worst page and pass rate per check |
| **Compare mode** | Two stores side by side, check by check, plus a competitor-angle email to the lower scorer |
| **Outreach engine** | Opener, 3 subject lines, full email with the top 3 fixes, a day-4 follow-up. It refuses to write when the score isn't verified |
| **Agent-era checks** | 9 AI agents vs robots.txt (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot, Google-Extended, Applebot-Extended, CCBot), `llms.txt`, Shopify `.json` endpoint |
| **Data-quality checks** | Price in the data vs price on the page, broken or repaired JSON-LD, shipping and return policy, GTIN/SKU/brand |
| **Badge** | `/api/badge?url=` returns an SVG ("AI-agent ready · 92/100") that stores can embed, linking back to the report |
| **Shareable reports** | `?url=`, `?store=&n=`, `?a=&b=` links rebuild any report |
| **JSON API** | `/api/score`, `/api/compare`, `/api/badge`, with CORS and edge caching |
| **Batch CLI** | CSV in, then scores plus a CSV with subjects and openers, a markdown report (distribution, most common gaps) and email drafts. Runs in parallel |
| **Safety** | SSRF guard on every redirect hop, port allowlist, 3 MB cap, rate limit, timeouts |

## Run it

Requires Node 18+. There are no dependencies.

```bash
npm run dev                                    # web app on http://localhost:3005
npm test                                       # 22 tests

node cli.js mamaearth.in                       # one product page (follows a product link from the homepage)
node cli.js thesouledstore.com --store --n 5   # sample 5 products from the sitemap
node cli.js snitch.co.in/products/x --vs allbirds.com/products/y

node cli.js --csv examples/stores.csv out.csv --store --n 3 --concurrency 4 \
  --report report.md --emails emails.md --sender "Your Name"
```

`stores.csv` columns: `url` (required), `store` (display name) and `competitor` (URL, which adds the competitor angle to the email).

## Real batch run: 10 Indian D2C stores, store mode, 3 products each, 8 seconds

| Store | Score | Biggest gap |
|---|---:|---|
| Mamaearth | 100 | none: full markup, llms.txt, Shopify endpoint |
| Bombay Shaving Company | 90 | shipping details |
| Sugar Cosmetics | 88 | shipping details |
| Allbirds | 81 | shipping details |
| boAt | 81 | product JSON-LD has a trailing comma (strict parsers drop it) |
| The Whole Truth | 79 | shipping details |
| The Souled Store | 52 | no machine-readable price |
| Bewakoof | 31 | no product structured data |
| Snitch (snitch.com) | not scored | JavaScript-only homepage and no product sitemap |
| Nykaa | not scored | blocks automated requests (HTTP 403) |

**The finding that matters for outreach:** 7 of 8 scored stores don't publish shipping details or a return policy in a form agents can read. That's the most common gap, so it's the strongest opener angle across the whole list. Full output: [`examples/report.md`](examples/report.md), [`examples/emails.md`](examples/emails.md).

## What I'd build next
1. **Reply tracking:** a `replied` column in the batch CSV, then reply rate by score band and by gap. Which opener angle works?
2. **Headless comparison mode:** score with and without JavaScript to show exactly what JavaScript hides.
3. **Re-score scheduler:** weekly runs and a "your score went from 52 to 74" follow-up email.
