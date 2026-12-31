// Entry point of the GitHub Action (../action.yml). Inputs arrive as environment variables, never inside a shell command.
const fs = require('fs');
const { run } = require('../lib/gate');
const report = require('../lib/report');

const env = name => (process.env[`STORESCORE_${name}`] || '').trim();
const on = name => /^(true|yes|1)$/i.test(env(name));

(async () => {
  const { results, lowest, exitCode } = await run(env('TARGETS').split(/\r?\n/).map(s => s.trim()).filter(Boolean), {
    min: env('MIN_SCORE'),
    require: env('REQUIRE'),
    follow: on('FOLLOW'),
    allowLocal: on('ALLOW_LOCAL'),
    url: env('URL') || undefined,
    robotsFile: env('ROBOTS_FILE') || undefined,
  });
  console.log(results.map(r => report.text(r, { full: results.length === 1 })).join('\n'));
  report.annotations(results).forEach(a => console.log(a));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.markdown(results));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `lowest-score=${lowest ?? ''}\npassed=${exitCode === 0}\n`);
  process.exitCode = exitCode;
})().catch(e => {
  console.log(`::error title=StoreScore::${report.oneLine(e.message, 300).replace(/%/g, '%25')}`);
  process.exitCode = 2;
});
