// Turn results into text for a terminal, a GitHub job summary or GitHub annotations.
// Page content is untrusted: a product name could carry terminal escapes, Markdown or a GitHub "::command::".
const oneLine = (s, max = 160) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
};
const md = s => oneLine(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/([\\`*_[\]|])/g, '\\$1');
const ghData = s => String(s ?? '').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const ghProp = s => ghData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

const bar = (got, max, w = 10) => '█'.repeat(Math.round((got / max) * w)).padEnd(w, '·');

function text(r, { full = true } = {}) {
  if (r.error) return `ERROR  ${oneLine(r.target)}\n       ${oneLine(r.error)}`;
  const out = [`${r.gated ? (r.pass ? 'PASS' : 'FAIL') : 'SCORE'}  ${String(r.score).padStart(3)}/100  ${r.grade}  ${oneLine(r.target)}`];
  if (r.via && r.via !== 'direct') out.push(`      scored ${oneLine(r.url)} (found via ${r.via})`);
  if (full) {
    for (const g of r.groups) {
      const checks = r.checks.filter(c => c.group === g.id);
      if (!checks.length) continue;
      out.push('', `  ${g.label}  ${g.got}/${g.max}`);
      for (const c of checks) out.push(`   ${bar(c.got, c.max)} ${String(c.got).padStart(2)}/${String(c.max).padEnd(2)} ${c.id.padEnd(12)} ${c.label}: ${oneLine(c.detail, 90)}`);
    }
    if (r.skipped.length) out.push('', `  Not measured (needs a live site): ${r.skipped.join(', ')}`);
    if (r.fixes.length) out.push('', '  Fix first:', ...r.fixes.slice(0, 3).map(f => `   +${f.lost}  ${f.id}: ${f.fix}`));
  }
  if (r.reasons.length) out.push(...(full ? [''] : []), ...r.reasons.map(x => `      ${oneLine(x, 300)}`));
  return out.join('\n');
}

function markdown(results) {
  const rows = results.map(r => (r.error
    ? `| ⚠️ | ${md(r.target)} | not scored | ${md(r.error)} |`
    : `| ${r.gated ? (r.pass ? '✅' : '❌') : ''} | ${md(r.target)} | ${r.score}/100 (${r.grade}) | ${r.fixes.slice(0, 3).map(f => `${f.id} (+${f.lost})`).join(', ') || 'nothing'} |`));
  const failed = results.filter(r => r.reasons?.length);
  const why = failed.length ? ['', '**Why it failed**', '', ...failed.flatMap(r => r.reasons.map(x => `- ${md(r.target)}: ${md(x)}`))] : [];
  return ['### Product pages, as an AI shopping agent reads them', '', '| | Page | Score | Biggest gains |', '|---|---|---|---|', ...rows, ...why, ''].join('\n');
}

const annotations = results => results.flatMap(r => {
  const lines = r.error ? [r.error] : r.reasons;
  return lines.map(x => `::error title=${ghProp('StoreScore: ' + oneLine(r.target, 80))}::${ghData(oneLine(x, 300))}`);
});

module.exports = { text, markdown, annotations, oneLine };
