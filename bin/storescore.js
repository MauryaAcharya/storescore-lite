#!/usr/bin/env node
// storescore: check product pages from a terminal or CI. See --help.
const fs = require('fs');
const { run, UsageError } = require('../lib/gate');
const { CHECKS, GROUPS } = require('../lib/checks');
const report = require('../lib/report');

const HELP = `storescore: can an AI shopping agent read this product page?

  storescore <target...> [options]

A target is a URL, an .html file, a folder of .html files, or - for HTML on stdin.

  --min <0-100>      fail if any page scores below this
  --require <ids>    fail unless these checks get full marks, e.g. schema,price,availability
  --no-follow        score exactly the page given; don't look for a product from a homepage
  --allow-local      allow localhost and private addresses (your own dev server)
  --url <url>        public URL of a local file, used for robots.txt rules
  --robots <file>    robots.txt to use with local files
  --json             print JSON
  --summary <file>   also append a Markdown table to this file
  --list-checks      show every check and its points
  -h, --help         show this help
  -v, --version      show the version

Exit codes: 0 all passed, 1 a page is below the bar, 2 a page could not be scored.`;

const VALUE = { '--min': 'min', '--require': 'require', '--url': 'url', '--robots': 'robotsFile', '--summary': 'summary' };
const SWITCH = { '--no-follow': ['follow', false], '--allow-local': ['allowLocal', true], '--json': ['json', true] };

function parse(argv) {
  const opts = {};
  const targets = [];
  for (let i = 0; i < argv.length; i++) {
    const [name, inline] = argv[i].startsWith('--') && argv[i].includes('=') ? [argv[i].slice(0, argv[i].indexOf('=')), argv[i].slice(argv[i].indexOf('=') + 1)] : [argv[i]];
    if (VALUE[name]) {
      const value = inline ?? argv[++i];
      if (value == null || (inline == null && value.startsWith('--'))) throw new UsageError(`${name} needs a value`);
      opts[VALUE[name]] = value;
    } else if (SWITCH[name]) opts[SWITCH[name][0]] = SWITCH[name][1];
    else if (name.startsWith('-') && name !== '-') throw new UsageError(`Unknown option ${name}. Try --help`);
    else targets.push(name);
  }
  return { targets, opts };
}

function listChecks() {
  for (const [id, label] of Object.entries(GROUPS)) {
    console.log(`\n${label}`);
    for (const c of CHECKS.filter(c => c.group === id)) console.log(`  ${c.id.padEnd(13)} ${String(c.max).padStart(2)}  ${c.label}${c.network ? '  (live site only)' : ''}`);
  }
}

async function main(argv) {
  if (argv.includes('-h') || argv.includes('--help')) return console.log(HELP);
  if (argv.includes('-v') || argv.includes('--version')) return console.log(require('../package.json').version);
  if (argv.includes('--list-checks')) return listChecks();
  const { targets, opts } = parse(argv);
  if (!targets.length) throw new UsageError(HELP);

  const { results, lowest, exitCode } = await run(targets, opts);
  if (opts.json) console.log(JSON.stringify({ pass: exitCode === 0, lowest, results }, null, 2));
  else console.log(results.map(r => report.text(r, { full: results.length === 1 })).join('\n'));
  if (opts.summary) fs.appendFileSync(opts.summary, report.markdown(results));
  process.exitCode = exitCode;
}

main(process.argv.slice(2)).catch(e => {
  console.error(e instanceof UsageError ? e.message : `Error: ${e.message}`);
  process.exitCode = 2;
});
