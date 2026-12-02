// Turn a score into cold email: opener, subject-line variants, full email, follow-up.
// Rules: lead with *their* number, name one concrete gap, ask for one thing, never send a score we couldn't verify.

const plainGap = {
  schema: 'there is no product data an AI agent can read, so it has to guess the price',
  schema_syntax: "the product data has a syntax error, so strict AI agents can't parse it",
  price: "an AI agent can't read the price or currency",
  availability: "an AI agent can't tell if the product is in stock",
  consistency: "the price in the page's data doesn't match the price shown",
  basics: 'the product has no machine-readable name or image',
  ids: 'products have no SKU, GTIN or brand to match them across stores',
  shipping: "an agent can't see shipping cost or delivery time, so it can't quote a total",
  returns: "an agent can't find the return policy",
  reviews: 'ratings are invisible to AI agents',
  robots: 'robots.txt blocks some AI shopping agents',
  nojs: 'the page is mostly empty until JavaScript runs, which many agents never do',
  llms: 'there is no llms.txt guide for AI agents',
  endpoint: 'there is no machine-readable product endpoint',
  ttfb: 'the server is slow to answer, and agents give up on timeouts',
  meta: 'the page is missing a title or description',
  canonical: 'variant URLs have no canonical link',
};

const poss = s => (/s$/i.test(s) ? `${s}'` : `${s}'s`);
const domainOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

function canWrite(r) {
  return r && !r.error && r.productPage !== false && typeof r.score === 'number';
}

function opener(store, r, competitor) {
  if (!canWrite(r)) return '';
  const top = r.fixes[0];
  if (!top) return `${poss(store)} product pages score ${r.score}/100 for AI shopping agents, which puts you ahead of most stores I've checked.`;
  const vs = canWrite(competitor) && competitor.score > r.score
    ? ` For comparison, ${competitor.store || domainOf(competitor.url || competitor.origin)} scores ${competitor.score}.` : '';
  const key = top.id === 'schema' && /syntax/.test(top.detail || '') ? 'schema_syntax' : top.id;
  return `I ran ${poss(store)} product page${r.pages ? 's' : ''} through an AI-shopping-agent check and got ${r.score}/100. The biggest gap: ${plainGap[key] || top.label.toLowerCase()}.${vs}`;
}

function subjects(store, r, competitor) {
  if (!canWrite(r)) return [];
  const top = r.fixes[0];
  const list = [
    `${store} scores ${r.score}/100 for AI shopping agents`,
    top ? ({
      availability: `AI agents can't see stock on ${store}`,
      price: `AI agents can't read ${poss(store)} prices`,
      schema: /syntax/.test(top.detail || '') ? `A syntax error is hiding ${poss(store)} product data` : `AI agents can't read ${poss(store)} product data`,
      shipping: `AI agents can't see ${poss(store)} shipping costs`,
      returns: `AI agents can't find ${poss(store)} return policy`,
      robots: `${store} blocks some AI shopping agents`,
      nojs: `AI agents see a blank page on ${store}`,
    }[top.id] || `One fix for ${poss(store)} product pages`) : `${store} is ahead on AI shopping`,
    `Quick question about ${poss(store)} product pages`,
  ];
  if (canWrite(competitor) && competitor.score > r.score) list.unshift(`${competitor.store || 'A competitor'} ${competitor.score} vs ${store} ${r.score}`);
  return list.slice(0, 3);
}

function email(store, r, { sender = '[Your name]', reportUrl = '', competitor } = {}) {
  if (!canWrite(r)) return null;
  const fixes = r.fixes.slice(0, 3).map((f, i) => `${i + 1}. ${f.fix}`).join('\n');
  const body = [
    'Hi,',
    opener(store, r, competitor),
    r.fixes.length ? `The three fixes worth the most points:\n${fixes}` : '',
    reportUrl ? `Full report: ${reportUrl}` : '',
    'More shoppers are starting to buy through AI assistants, and they skip pages they can\'t read. Would a 15-minute walkthrough of what an agent sees on your store be useful?',
    `Thanks,\n${sender}`,
  ].filter(Boolean).join('\n\n');
  return { subject: subjects(store, r, competitor)[0], subjects: subjects(store, r, competitor), body };
}

function followUp(store, r) {
  if (!canWrite(r)) return '';
  const top = r.fixes[0];
  return top
    ? `Hi, one more note on ${store}: fixing just "${top.label}" would add ${top.lost} points. Happy to send the exact snippet if that helps.`
    : `Hi, following up on ${store}'s AI-agent score. Happy to share how you compare with others in your category.`;
}

module.exports = { opener, subjects, email, followUp, canWrite, plainGap };
