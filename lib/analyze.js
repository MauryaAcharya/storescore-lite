// What can an AI shopping agent read on this product page?
// Pure rules over the raw HTML and robots.txt: no model, no browser, so every point is explainable.

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'];

// ---------- structured data ----------
function jsonLdBlocks(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1].trim())); } catch { /* broken JSON-LD is common; an agent skips it too */ }
  }
  return out;
}

function flatten(node, acc = []) {
  if (Array.isArray(node)) node.forEach(n => flatten(n, acc));
  else if (node && typeof node === 'object') {
    acc.push(node);
    if (node['@graph']) flatten(node['@graph'], acc);
    if (node.hasVariant) flatten(node.hasVariant, acc);
  }
  return acc;
}

const isType = (n, t) => [].concat(n['@type'] || []).some(x => String(x).toLowerCase() === t.toLowerCase());

function findProduct(html) {
  const nodes = flatten(jsonLdBlocks(html));
  return nodes.find(n => isType(n, 'Product')) || nodes.find(n => isType(n, 'ProductGroup')) || null;
}

function firstOffer(product) {
  if (!product) return null;
  let offers = product.offers || (product.hasVariant && [].concat(product.hasVariant)[0]?.offers);
  offers = [].concat(offers || [])[0];
  if (!offers) return null;
  if (isType(offers, 'AggregateOffer')) return { price: offers.lowPrice ?? offers.price, priceCurrency: offers.priceCurrency, availability: offers.availability, ...([].concat(offers.offers || [])[0] || {}) };
  return offers;
}

// ---------- meta tags ----------
function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*>`, 'i');
  const tag = (html.match(re) || [])[0];
  return tag ? ((tag.match(/content=["']([^"']*)["']/i) || [])[1] || '').trim() : '';
}

// ---------- visible text without JavaScript ----------
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&amp;|&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- robots.txt ----------
// Returns true if `bot` may fetch `path`. Longest matching rule wins; Allow wins ties (Google's behaviour).
function robotsAllows(robots, bot, path) {
  if (!robots) return true;
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [, k, v] = m;
    const key = k.toLowerCase();
    if (key === 'user-agent') {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === 'allow' || key === 'disallow')) cur.rules.push({ allow: key === 'allow', path: v });
    }
  }
  const b = bot.toLowerCase();
  const group = groups.find(g => g.agents.includes(b)) || groups.find(g => g.agents.includes('*'));
  if (!group) return true;
  let best = null;
  for (const r of group.rules) {
    if (!r.path) continue; // "Disallow:" (empty) means allow everything
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return best ? best.allow : true;
}

// ---------- scoring ----------
function analyze({ html, robots, url }) {
  const path = (() => { try { const u = new URL(url); return u.pathname + u.search; } catch { return '/'; } })();
  const product = findProduct(html);
  const offer = firstOffer(product);
  const text = visibleText(html);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || '';

  const decode = s => String(s).replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');
  const name = decode(product?.name || meta(html, 'og:title') || '');
  const price = offer?.price ?? meta(html, 'product:price:amount') ?? '';
  const currency = offer?.priceCurrency || meta(html, 'product:price:currency') || '';
  const availability = String(offer?.availability || meta(html, 'product:availability') || '').replace(/^https?:\/\/schema\.org\//, '');
  const image = [].concat(product?.image || [])[0] || meta(html, 'og:image');
  const ids = ['sku', 'gtin', 'gtin13', 'gtin12', 'gtin8', 'mpn'].filter(k => product?.[k] || offer?.[k]);
  const brand = typeof product?.brand === 'string' ? product.brand : product?.brand?.name;
  const rating = product?.aggregateRating;
  const bots = AI_BOTS.map(b => ({ bot: b, allowed: robotsAllows(robots, b, path) }));
  const allowedShare = bots.filter(b => b.allowed).length / bots.length;

  const checks = [
    { id: 'schema', label: 'Product structured data (schema.org JSON-LD)', max: 25, got: product ? 25 : 0,
      fix: 'Add a schema.org Product block in JSON-LD. Without it, an agent has to guess which number on the page is the price.' },
    { id: 'price', label: 'Machine-readable price and currency', max: 15, got: (price !== '' && price != null ? 10 : 0) + (currency ? 5 : 0),
      detail: price !== '' && price != null ? `${currency || '?'} ${price}` : 'not found',
      fix: 'Put price and priceCurrency inside the Product offers so an agent can compare and buy.' },
    { id: 'availability', label: 'Stock status', max: 10, got: availability ? 10 : 0, detail: availability || 'not found',
      fix: 'Add offers.availability (InStock / OutOfStock). Agents skip products they can\'t confirm are in stock.' },
    { id: 'name', label: 'Product name', max: 5, got: name ? 5 : 0, detail: name.slice(0, 80) || 'not found',
      fix: 'Give the Product a name (or at least an og:title).' },
    { id: 'image', label: 'Product image', max: 5, got: image ? 5 : 0,
      fix: 'Add image to the Product, or an og:image tag.' },
    { id: 'ids', label: 'Identifiers (SKU / GTIN / MPN) and brand', max: 5, got: Math.min(5, ids.length * 2 + (brand ? 3 : 0)),
      detail: [...ids, brand && `brand: ${brand}`].filter(Boolean).join(', ') || 'none',
      fix: 'Add sku, gtin and brand so an agent can match this product across stores.' },
    { id: 'reviews', label: 'Ratings an agent can read', max: 5, got: rating ? 5 : 0,
      detail: rating ? `${rating.ratingValue} from ${rating.reviewCount || rating.ratingCount || '?'} reviews` : 'none',
      fix: 'Expose aggregateRating in the Product. Agents use it to choose between similar items.' },
    { id: 'robots', label: 'AI shopping bots allowed in robots.txt', max: 15, got: Math.round(15 * allowedShare),
      detail: bots.filter(b => !b.allowed).map(b => b.bot).join(', ') ? `blocked: ${bots.filter(b => !b.allowed).map(b => b.bot).join(', ')}` : 'all allowed',
      fix: 'Your robots.txt blocks some AI agents from this page. Allow the ones you want sending you buyers.' },
    { id: 'nojs', label: 'Content readable without JavaScript', max: 10, got: text.length > 1500 ? 10 : text.length > 400 ? 5 : 0,
      detail: `${text.length.toLocaleString('en-IN')} characters in the raw HTML`,
      fix: 'Most of the page only appears after JavaScript runs. Many agents read the raw HTML, so render key content on the server.' },
    { id: 'meta', label: 'Title and meta description', max: 5, got: (title ? 2 : 0) + (meta(html, 'description') ? 3 : 0),
      fix: 'Add a clear <title> and meta description.' },
  ];

  const score = checks.reduce((s, c) => s + c.got, 0);
  return {
    url,
    score,
    grade: score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : score >= 30 ? 'D' : 'F',
    product: { name, price, currency, availability, brand: brand || '' },
    bots,
    checks,
    fixes: checks.filter(c => c.got < c.max).sort((a, b) => (b.max - b.got) - (a.max - a.got)).map(c => ({ label: c.label, lost: c.max - c.got, fix: c.fix })),
  };
}

// Find a product link on a non-product page (store homepage), so people can paste just a domain.
function findProductLink(html, base) {
  const m = [...html.matchAll(/href=["']([^"'#?]*\/products?\/[^"'#?\/]+)[^"']*["']/gi)].map(x => x[1]).find(h => !/\.(js|css|json|png|jpe?g)$/i.test(h));
  if (!m) return null;
  try { return new URL(m, base).href; } catch { return null; }
}

module.exports = { analyze, findProduct, findProductLink, robotsAllows, visibleText, AI_BOTS };
