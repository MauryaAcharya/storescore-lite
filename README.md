# StoreScore Lite

**Can an AI shopping agent read your product page?** StoreScore runs 16 rule-based checks, gives the page a score out of 100, and lists the fixes that are worth the most points.

Use it as a command, as a GitHub Action that fails the build when a template change breaks your product data, as a Node library, or in the browser at **https://storescore-lite.vercel.app**.

It needs Node 18 or newer. It has no dependencies, needs no account or API key, and collects no usage data.

## Quick start

```bash
npx storescore-lite https://your-store.com/products/some-product
```

```
SCORE   29/100  F  examples/ci/broken-product.html

  Product data  22/50
   █████·····  8/16 schema       schema.org Product in JSON-LD: found, but the JSON has syntax errors ...
   ██████████ 12/12 price        Price and currency, machine-readable: INR 1299.00
   ··········  0/8  availability Stock status: not found
   ...

  Fix first:
   +8  schema: Fix the syntax errors in your product JSON-LD (trailing commas, raw line breaks). ...
   +8  availability: Add offers.availability (InStock / OutOfStock). ...
```

Set a bar, and the exit code tells you if the page cleared it:

```bash
storescore dist/products --min 80                        # every .html file in a folder
storescore page.html --require schema,price,availability # these must get full marks
storescore http://localhost:3000/products/a --allow-local
render-product | storescore - --json
```

| Exit code | Meaning |
|---|---|
| 0 | Every page passed |
| 1 | A page was scored and is below the bar |
| 2 | A page could not be scored (typo, network error, no product found) |

`storescore --help` lists every option.

## GitHub Action

```yaml
name: Product pages
on: [pull_request]
permissions:
  contents: read
jobs:
  storescore:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm ci && npm run build
      - uses: MauryaAcharya/storescore-lite@v1
        with:
          targets: dist/products
          min-score: 80
          require: schema,price,availability
```

It writes a table to the job summary, marks each failure, and sets the outputs `lowest-score` and `passed`. `targets` takes URLs, files and folders, one per line. All inputs are in [action.yml](action.yml).

## Library

```js
const { scoreHtml, scoreUrl } = require('storescore-lite');

const { score, fixes } = scoreHtml(html);            // no network
const page = await scoreUrl('https://your-store.com/products/a');
```

Types are included. If you run `scoreUrl` on a server with URLs typed by visitors, leave `allowPrivate` off: that keeps private addresses blocked. See [SECURITY.md](SECURITY.md) for what that does and doesn't cover.

## What it checks

| Group | Checks (points) |
|---|---|
| Product data (50) | `schema` 16, `price` 12, `availability` 8, `basics` 5, `ids` 5, `consistency` 4 |
| Purchase readiness (15) | `shipping` 5, `returns` 5, `reviews` 5 |
| Agent access (25) | `robots` 12, `nojs` 8, `llms` 3, `endpoint` 2 |
| Speed and hygiene (10) | `ttfb` 5, `meta` 3, `canonical` 2 |

`robots` tests nine AI user agents against robots.txt with RFC 9309 matching. `consistency` checks that the price in the data is also on the page. `schema` gives half marks when the JSON only parses after a repair, because strict parsers drop it.

For a local file, `robots`, `llms`, `endpoint` and `ttfb` can't be measured. They are left out and the score is scaled to the rest. Pass `--robots robots.txt --url <public URL>` to include `robots`.

**Know the limits.** The points are a judgement about what matters, not a measurement of sales or of any one agent's behaviour. The tool reads raw HTML and doesn't run JavaScript, on purpose. Some stores block automated requests, and those can't be scored.

## Web app and store surveys

The same scorer runs the [web app](https://storescore-lite.vercel.app) and its API (`/api/score`, `/api/compare`, `/api/badge`). `node cli.js` in this repo scores many stores from a CSV file and writes a report. A run on 10 Indian online stores on 2 December 2026 (3 products each) gave:

| Store | Score | Biggest gap |
|---|---:|---|
| Mamaearth | 100 | none |
| Bombay Shaving Company | 90 | shipping details |
| Sugar Cosmetics | 88 | shipping details |
| Allbirds | 81 | shipping details |
| boAt | 81 | trailing comma in the product JSON-LD |
| The Whole Truth | 79 | shipping details |
| The Souled Store | 52 | no machine-readable price |
| Bewakoof | 31 | no product structured data |
| Snitch (snitch.com), Nykaa | not scored | no product page reachable / automated requests blocked |

Seven of the eight scored stores didn't publish shipping details or a return policy in a form an agent can read. Pages change, so run it again before quoting a number. Full output: [examples/report.md](examples/report.md).

## Contributing

Each check is one small file in [`lib/checks`](lib/checks), so adding or fixing one is a good first change. Real pages that get a wrong score are just as useful. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Design notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licence

[MIT](LICENSE)
