# Contributing

Thanks for helping. Small changes are welcome, and so are reports without code.

## Report a wrong score

Open an issue with the page's URL, what StoreScore said, and what is really on the page. If you can, attach the smallest piece of HTML that shows the problem. Please remove anything private first.

## Set up

You need Node 18 or newer. There is nothing to install.

```bash
git clone https://github.com/MauryaAcharya/storescore-lite.git
cd storescore-lite
node --test
node bin/storescore.js examples/ci/broken-product.html
```

## Change a check

Each check is one file in `lib/checks`:

```js
module.exports = {
  id: 'availability', group: 'data', label: 'Stock status', max: 8,
  run: ({ availability }) => ({ got: availability ? 8 : 0, detail: availability || 'not found' }),
  fix: 'Add offers.availability (InStock / OutOfStock). ...',
};
```

`run` gets what was read from the page (see `readPage` in `lib/analyze.js`). It must not use the network. Say in `detail` what you found, and in `fix` what the store owner should do, in plain words.

## Add a check

1. Open an issue first. Points must still add up to 100, so a new check takes points from others, and that is worth agreeing on.
2. Add `lib/checks/<id>.js`, list it in `lib/checks/index.js`, and add the id to `CheckId` in `lib/index.d.ts`.
3. Add a test with a page that passes and one that fails.

A new check has to change what an agent can do with the page: read it, compare it, or buy from it. Checks that are only general SEO advice don't fit.

## Before you open a pull request

- `node --test` passes.
- One change per pull request, with a line on why.
- No new dependencies. That is a promise to people who run this in CI.
- If a change moves scores, say so and give an example page. People gate builds on these numbers.

AI-assisted changes are fine if you have read them, run them and can explain them.
