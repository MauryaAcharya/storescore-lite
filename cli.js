#!/usr/bin/env node
// Batch mode for outbound: score a list of stores and write an opener line per store.
//   node cli.js mamaearth.in                 -> one store, readable report
//   node cli.js --csv stores.csv out.csv     -> stores.csv needs a "url" column (optional "store" column)
const fs = require('fs');
const { scoreUrl } = require('./lib/score-url');

function report(r) {
  console.log(`\n${r.url}\nScore ${r.score}/100 (${r.grade})${r.followedFromHomepage ? '  [followed a product link from the homepage]' : ''}`);
  if (!r.productPage) console.log('  ! No product page found from this URL: paste a product URL for a fair score.');
  for (const c of r.checks) console.log(`  ${String(c.got).padStart(2)}/${String(c.max).padEnd(2)} ${c.label}${c.detail ? '  - ' + c.detail : ''}`);
  if (r.fixes.length) console.log(`Biggest fix: ${r.fixes[0].fix}`);
}

// The cold-email opener: lead with their number and the single biggest gap. Plain, specific, no hype.
function opener(store, r) {
  if (!r.fixes.length) return `${store}'s product pages score ${r.score}/100 for AI shopping agents, which is better than almost every store I checked.`;
  const f = r.fixes[0];
  return `I ran ${store}'s product page through an AI-agent readability check: ${r.score}/100. The biggest gap is "${f.label.toLowerCase()}" (${f.lost} points), which means an AI shopping agent can't reliably read it.`;
}

(async () => {
  const args = process.argv.slice(2);
  if (args[0] === '--csv') {
    const [, inFile, outFile = 'scores.csv'] = args;
    const [head, ...lines] = fs.readFileSync(inFile, 'utf8').trim().split(/\r?\n/);
    const cols = head.split(',').map(s => s.trim().toLowerCase());
    const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const out = ['store,url,score,grade,biggest_gap,opener'];
    for (const line of lines) {
      const cells = line.split(',');
      const url = cells[cols.indexOf('url')];
      const store = cells[cols.indexOf('store')] || new URL(/^https?:/.test(url) ? url : 'https://' + url).hostname.replace(/^www\./, '');
      try {
        const r = await scoreUrl(url);
        // Never email a store a score that came from its homepage: it would be wrong, and they'd know.
        if (!r.productPage) {
          out.push([q(store), q(r.url), '', '', q('no product page reached: add a product URL'), ''].join(','));
          console.log(`  ?  -  ${store}: no product page reached (JS-rendered homepage?)`);
          continue;
        }
        out.push([q(store), q(r.url), r.score, r.grade, q(r.fixes[0]?.label || ''), q(opener(store, r))].join(','));
        console.log(`${String(r.score).padStart(3)}  ${r.grade}  ${store}`);
      } catch (e) {
        out.push([q(store), q(url), '', '', q('error: ' + e.message), ''].join(','));
        console.log(`  -  !  ${store}: ${e.message}`);
      }
    }
    fs.writeFileSync(outFile, out.join('\n') + '\n');
    console.log(`\nwrote ${outFile}`);
  } else if (args[0]) {
    report(await scoreUrl(args[0]));
  } else {
    console.log('usage: node cli.js <url>  |  node cli.js --csv stores.csv [out.csv]');
  }
})();
