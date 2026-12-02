#!/usr/bin/env node
// StoreScore Lite CLI.
//   node cli.js <url>                         one product page, readable report
//   node cli.js <store> --store [--n 5]       sample N products from the sitemap
//   node cli.js <a> --vs <b>                  compare two stores
//   node cli.js --csv in.csv [out.csv]        batch: score + opener + email per store
//        [--store] [--n 3] [--concurrency 4] [--report report.md] [--emails emails.md] [--sender "Name"]
// in.csv needs a "url" column; optional "store" (display name) and "competitor" (URL) columns.
const fs = require('fs');
const { scoreUrl, scoreStore, pool } = require('./lib/score-url');
const outreach = require('./lib/outreach');

const args = process.argv.slice(2);
const flag = (name, dflt) => { const i = args.indexOf('--' + name); return i === -1 ? dflt : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const host = u => { try { return new URL(/^https?:/.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch { return u; } };
const bar = (got, max, w = 10) => '█'.repeat(Math.round((got / max) * w)).padEnd(w, '·');

function report(r) {
  if (r.error) {
    console.log(`\n${r.origin || r.url}: ${r.error}`);
    (r.pages || []).forEach(p => console.log(`   ${p.url}${p.error ? '  ' + p.error : ''}`));
    process.exitCode = 1;
    return;
  }
  console.log(`\n${r.url || r.origin}${r.method ? `  (${r.method})` : ''}`);
  console.log(`Score ${r.score}/100  grade ${r.grade}${r.spread ? `  range ${r.spread.min}-${r.spread.max}` : ''}${r.via && r.via !== 'direct' ? `  [found product via ${r.via}]` : ''}`);
  if (r.productPage === false) console.log('  ! No product page reached: paste a product URL for a fair score.');
  for (const g of r.groups) {
    console.log(`\n  ${g.label.toUpperCase()}  ${g.got}/${g.max}`);
    for (const c of r.checks.filter(c => c.group === g.id)) {
      const rate = c.passRate != null ? `  (${Math.round(c.passRate * 100)}% of pages)` : '';
      console.log(`   ${bar(c.got, c.max)} ${String(c.got).padStart(2)}/${String(c.max).padEnd(2)} ${c.label}${c.detail ? '  - ' + c.detail : ''}${rate}`);
    }
  }
  if (r.pages) { console.log('\n  Pages sampled:'); r.pages.forEach(p => console.log(`   ${p.error ? '  !' : String(p.score).padStart(3)}  ${p.url}${p.error ? '  ' + p.error : ''}`)); }
  if (r.fixes.length) { console.log('\n  Fix first:'); r.fixes.slice(0, 3).forEach(f => console.log(`   +${f.lost}  ${f.fix}`)); }
  const store = host(r.url || r.origin);
  const op = outreach.opener(store, r);
  if (op) console.log(`\n  Opener: ${op}`);
}

async function batch() {
  const inFile = flag('csv');
  const outFile = args[args.indexOf('--csv') + 2]?.startsWith('--') ? 'scores.csv' : args[args.indexOf('--csv') + 2] || 'scores.csv';
  const [head, ...lines] = fs.readFileSync(inFile, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
  const cols = head.split(',').map(s => s.trim().toLowerCase());
  const rows = lines.filter(Boolean).map(l => { const c = l.split(','); return { url: c[cols.indexOf('url')]?.trim(), store: c[cols.indexOf('store')]?.trim(), competitor: cols.includes('competitor') ? c[cols.indexOf('competitor')]?.trim() : '' }; });
  const storeMode = !!flag('store', false);
  const n = Number(flag('n', 3));
  const sender = flag('sender', '[Your name]');
  const started = Date.now();

  const results = await pool(rows, Number(flag('concurrency', 4)), async row => {
    const store = row.store || host(row.url);
    try {
      const r = storeMode ? await scoreStore(row.url, { n }) : await scoreUrl(row.url);
      if (r.error) throw new Error(r.error);
      const comp = row.competitor ? await scoreUrl(row.competitor).then(c => ({ ...c, store: host(row.competitor) })).catch(() => null) : null;
      const ok = outreach.canWrite(r);
      console.log(`${ok ? String(r.score).padStart(3) : '  ?'}  ${ok ? r.grade : '-'}  ${store}${ok ? '' : '  (no product page reached)'}`);
      return { row, store, r, comp, email: ok ? outreach.email(store, r, { sender, competitor: comp }) : null };
    } catch (e) {
      console.log(`  !  !  ${store}: ${e.message}`);
      return { row, store, error: e.message };
    }
  });

  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const csv = ['store,url,score,grade,biggest_gap,competitor_score,subject,opener'];
  for (const x of results) {
    if (x.error || !x.email) { csv.push([q(x.store), q(x.row.url), '', '', q(x.error ? 'error: ' + x.error : 'no product page reached'), '', '', ''].join(',')); continue; }
    csv.push([q(x.store), q(x.r.url || x.r.origin), x.r.score, x.r.grade, q(x.r.fixes[0]?.label || ''), x.comp?.score ?? '', q(x.email.subject), q(outreach.opener(x.store, x.r, x.comp))].join(','));
  }
  fs.writeFileSync(outFile, csv.join('\n') + '\n');

  const scored = results.filter(x => x.email);
  if (flag('emails', false)) {
    const md = scored.map(x => `## ${x.store} (${x.r.score}/100)\n\n**Subject options:**\n${x.email.subjects.map(s => `- ${s}`).join('\n')}\n\n\`\`\`\n${x.email.body}\n\`\`\`\n\n**Follow-up (day 4):** ${outreach.followUp(x.store, x.r)}\n`).join('\n---\n\n');
    fs.writeFileSync(flag('emails'), `# Outreach drafts (review before sending)\n\n${md}`);
  }
  if (flag('report', false)) fs.writeFileSync(flag('report'), markdownReport(results, scored, Date.now() - started));
  console.log(`\n${scored.length}/${results.length} scored in ${((Date.now() - started) / 1000).toFixed(1)}s -> ${outFile}${flag('emails', false) ? ', ' + flag('emails') : ''}${flag('report', false) ? ', ' + flag('report') : ''}`);
}

function markdownReport(all, scored, ms) {
  const bands = { 'A (85+)': 0, 'B (70-84)': 0, 'C (50-69)': 0, 'D (30-49)': 0, 'F (<30)': 0 };
  scored.forEach(x => { bands[Object.keys(bands)['ABCDF'.indexOf(x.r.grade)]]++; });
  const gaps = {};
  scored.forEach(x => x.r.fixes.forEach(f => { gaps[f.label] = (gaps[f.label] || 0) + 1; }));
  const avg = scored.length ? Math.round(scored.reduce((s, x) => s + x.r.score, 0) / scored.length) : 0;
  return [
    `# StoreScore Lite batch report`,
    `${new Date().toISOString().slice(0, 10)} · ${all.length} stores · ${scored.length} scored · average ${avg}/100 · ${(ms / 1000).toFixed(1)}s`,
    `## Score distribution`,
    Object.entries(bands).map(([k, v]) => `| ${k.padEnd(10)} | ${'█'.repeat(v * 2)} ${v} |`).join('\n'),
    `## Most common gaps (the best outreach angles)`,
    Object.entries(gaps).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `- **${k}**: ${v} of ${scored.length} stores`).join('\n'),
    `## Stores`,
    '| Store | Score | Biggest gap |\n|---|---:|---|\n' + all.map(x => `| ${x.store} | ${x.email ? x.r.score : '-'} | ${x.error ? 'error: ' + x.error : x.email ? x.r.fixes[0]?.label || 'none' : 'no product page reached'} |`).join('\n'),
  ].join('\n\n') + '\n';
}

(async () => {
  try {
    if (args.includes('--csv')) return await batch();
    const target = args.find(a => !a.startsWith('--'));
    if (!target) return console.log('usage: node cli.js <url> [--store] [--n 5] [--vs <url>] | --csv in.csv [out.csv] [--report r.md] [--emails e.md]');
    if (flag('vs', false)) {
      const [a, b] = await Promise.all([scoreUrl(target), scoreUrl(flag('vs'))]);
      console.log(`\n${host(a.url)} ${a.score}  vs  ${host(b.url)} ${b.score}\n`);
      a.checks.forEach(c => { const o = b.checks.find(x => x.id === c.id); console.log(`  ${String(c.got).padStart(2)} | ${String(o.got).padStart(2)}  ${c.label}${c.got !== o.got ? (c.got > o.got ? '  <' : '  >') : ''}`); });
      const op = outreach.opener(host(a.url), a, { ...b, store: host(b.url) });
      if (op) console.log(`\n  Opener: ${op}`);
      return;
    }
    report(flag('store', false) ? await scoreStore(target, { n: Number(flag('n', 3)) }) : await scoreUrl(target));
  } catch (e) {
    console.error('Error:', e.message);
    process.exitCode = 1;
  }
})();
