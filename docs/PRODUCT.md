# StoreScore Lite: product spec (v2)

## Who it's for
1. **The GTM team (primary).** They need a reason to cold-email a store that's about *that store*, not a template. The score is the opener.
2. **Store owners (secondary).** They land on the link from the email and need to see, in under 10 seconds, what's wrong and what to fix first.

## Problems with v1 (from real runs on 10 stores)
| Problem | Evidence | Fix in v2 |
|---|---|---|
| A store can't be scored if its homepage needs JavaScript | Souled Store and Bewakoof weren't scored | **Store mode** reads product URLs from `sitemap.xml` |
| One product page might not represent the whole store | Scores were based on one page | **Sample several products** and report the average plus the worst page |
| Agents need more than price to *complete* a purchase | Google and agent checkout flows use shipping and return data | **Purchase-readiness checks**: shipping, returns |
| The structured data can disagree with the page | We never checked | **Price consistency**: the price in the data must appear on the page |
| No new agent signals | `llms.txt` is spreading | **llms.txt check** and a **machine endpoint check** (Shopify `.json` / product feed) |
| Slow pages get abandoned by agents | Not measured | **Time to first byte** |
| The opener had no comparison | The strongest cold-email hook is a competitor | **Compare mode**: "your competitor scores 95, you score 40" |
| No loop that grows by itself | | **Badge**: stores embed their score and link back |
| The public API could be abused | | **Rate limit and cache** |

## Scoring v2: 100 points in 4 groups

| Group | Check | Pts |
|---|---|---:|
| **Product data (50)** | schema.org Product in JSON-LD | 16 |
| | Price and currency | 12 |
| | Stock status | 8 |
| | Price in the data matches the page | 4 |
| | Name and image | 5 |
| | SKU / GTIN / MPN and brand | 5 |
| **Purchase readiness (15)** | Shipping details | 5 |
| | Return policy | 5 |
| | Ratings | 5 |
| **Agent access (25)** | AI bots allowed in robots.txt | 12 |
| | Readable without JavaScript | 8 |
| | `llms.txt` published | 3 |
| | Machine endpoint (Shopify `.json` / feed) | 2 |
| **Speed and hygiene (10)** | Time to first byte | 5 |
| | Title and meta description | 3 |
| | Canonical URL | 2 |

## Feature list (shipped in v2)
**Must have:** store mode with sitemap sampling, the new checks above, compare mode, an outreach engine (opener, 3 subject lines, full email, follow-up), shareable report URLs, a rate limit and cache.
**Should have:** an SVG badge, a markdown report from the CLI, CLI concurrency, a JSON API with documentation.
**Later:** a headless-browser mode, tracking reply rate by score band, scheduled re-scoring with a "your score changed" email.

## Rules we keep
- **Never send a wrong number.** If a product page can't be reached, there's no score and no opener.
- **Rules, not a model,** for scoring. Every point has to be explainable to a store owner.
- **Every new check has to change what an agent can do.** A check that's only nice SEO doesn't get added.
