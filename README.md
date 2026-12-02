# StoreScore Lite

**What can an AI shopping agent actually read on your product page?**

Paste a product URL (or just a store's domain) and get a score out of 100, a breakdown of each check, and the fixes worth making first. Batch mode scores a list of stores and writes a **cold-email opener for each one**, so the score becomes the reason to write.

I built it with Claude Code as a small, honest take on the question StoreScore answers.

## What it checks (100 points)

| Points | Check | Why an agent cares |
|---:|---|---|
| 25 | schema.org `Product` in JSON-LD | Without it, the agent has to guess which number on the page is the price |
| 15 | Price **and** currency, machine-readable | It can't compare or buy without them |
| 10 | Stock status (`availability`) | Agents skip products they can't confirm are in stock |
| 15 | AI bots allowed in `robots.txt` (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended, CCBot) | A blocked bot never sees the page at all |
| 10 | Content readable without JavaScript | Many agents read the raw HTML and never run JS |
| 5 | Product name | |
| 5 | Product image | |
| 5 | SKU / GTIN / MPN and brand | Matching the same product across stores |
| 5 | `aggregateRating` | Choosing between similar items |
| 5 | Title and meta description | |

## Design decisions

- **Rules, not a model.** Every check is a yes/no fact about the HTML or robots.txt, so a regex or a JSON parse gets it right every time, for free, and every point is explainable to a store owner. A model would add cost and make the score wobble between runs.
- **Reads raw HTML, like many agents do.** It doesn't run a headless browser. That's deliberate: if your price only exists after JavaScript runs, that *is* the finding.
- **Doesn't grade the wrong page.** If you paste a homepage, it follows the first product link. If it can't reach a product page (for example, a JavaScript-only homepage), it says so instead of grading the homepage, and batch mode **won't write an opener from a score that would be wrong**.
- **robots.txt done properly:** bot-specific groups, `*` wildcards, longest match wins, `Allow` wins ties.
- **Safe to host:** the API fetches URLs visitors type, so it refuses private and loopback addresses and checks every redirect hop.

## Run it

Requires Node 18+. There are no dependencies.

```bash
npm run dev                                   # web app on http://localhost:3005
node cli.js mamaearth.in                      # one store, readable report
node cli.js --csv examples/stores.csv out.csv # batch: score + opener per store
npm test                                      # 7 tests
```

Deploys to Vercel as-is (`public/` is the page, `api/score.js` is the function).

## Real results (3 Dec 2026, `examples/scores.csv`)

| Store | Score | Biggest gap |
|---|---:|---|
| Mamaearth | 100 | none |
| Bombay Shaving Company | 100 | none |
| Sugar Cosmetics | 100 | none |
| boAt | 95 | ratings |
| The Whole Truth | 95 | ratings |
| Allbirds | 92 | ratings |
| Snitch (old .co.in product page) | 40 | no Product data, price or stock in the HTML |
| The Souled Store, Bewakoof | not scored | homepage is JavaScript-only, so no product link to follow |
| Nykaa | not scored | blocks the request (HTTP 403) |

Example opener it wrote for Snitch:

> I ran Snitch's product page through an AI-agent readability check: 40/100. The biggest gap is "product structured data (schema.org json-ld)" (25 points), which means an AI shopping agent can't reliably read it.

## What I'd do next

- Pull product URLs from `sitemap.xml`, so JavaScript-only homepages can still be scored.
- Score 5 products per store and average them, since one page can be unrepresentative.
- Add a `replied` column to the batch CSV and report reply rate by score band. Do low scorers reply more?
