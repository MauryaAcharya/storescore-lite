// Pull machine-readable facts out of raw HTML, the way a non-rendering agent sees the page.

const decode = s => String(s ?? '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

// Strict parse first. If that fails, try the two repairs lenient parsers (like Google's) effectively make:
// raw control characters inside strings, and trailing commas. Repaired blocks are used but flagged,
// because strict JSON parsers (which many agents use) still reject them.
function repair(raw) {
  return raw.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([\]}])/g, '$1');
}

function jsonLdBlocks(html) {
  const out = [];
  let broken = 0;
  let repaired = 0;
  for (const m of html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    const raw = m[1].trim().replace(/^<!--|-->$/g, '');
    try { out.push(JSON.parse(raw)); continue; } catch { /* try a repair */ }
    try { out.push(JSON.parse(repair(raw))); repaired++; } catch { broken++; }
  }
  return { blocks: out, broken, repaired };
}

function flatten(node, acc = []) {
  if (Array.isArray(node)) node.forEach(n => flatten(n, acc));
  else if (node && typeof node === 'object') {
    acc.push(node);
    for (const k of ['@graph', 'hasVariant', 'offers', 'mainEntity', 'itemListElement', 'item']) if (node[k]) flatten(node[k], acc);
  }
  return acc;
}

const types = n => [].concat(n['@type'] || []).map(t => String(t).replace(/^https?:\/\/schema\.org\//, '').toLowerCase());
const isType = (n, t) => types(n).includes(t.toLowerCase());

function structured(html) {
  const { blocks, broken, repaired } = jsonLdBlocks(html);
  const nodes = flatten(blocks);
  const product = nodes.find(n => isType(n, 'Product') && n.offers) || nodes.find(n => isType(n, 'Product')) || nodes.find(n => isType(n, 'ProductGroup')) || null;
  const group = nodes.find(n => isType(n, 'ProductGroup')) || null;
  const variants = group ? [].concat(group.hasVariant || []) : [];

  let offers = [];
  if (product) offers = [].concat(product.offers || []);
  if (!offers.length && variants.length) offers = variants.flatMap(v => [].concat(v.offers || []));
  offers = offers.flatMap(o => (isType(o, 'AggregateOffer') ? [{ ...o, price: o.lowPrice ?? o.price }, ...[].concat(o.offers || [])] : [o]));
  const offer = offers[0] || null;

  const anyNode = t => nodes.find(n => isType(n, t));
  const shipping = offers.find(o => o.shippingDetails || o.hasShippingDetails) || anyNode('OfferShippingDetails');
  const returns = offers.find(o => o.hasMerchantReturnPolicy) || product?.hasMerchantReturnPolicy || anyNode('MerchantReturnPolicy');

  return { product, group, variants, offers, offer, shipping: !!shipping, returns: !!returns, broken, repaired, blocks: blocks.length };
}

function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*>`, 'i');
  const tag = (html.match(re) || [])[0];
  return tag ? decode((tag.match(/content=["']([^"']*)["']/i) || [])[1] || '').trim() : '';
}

function link(html, rel) {
  const tag = (html.match(new RegExp(`<link[^>]+rel=["']${rel}["'][^>]*>`, 'i')) || [])[0];
  return tag ? (tag.match(/href=["']([^"']*)["']/i) || [])[1] || '' : '';
}

function visibleText(html) {
  return decode(html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template[\s\S]*?<\/template>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Does the price from the structured data appear in what a reader sees? Handles 1,299 / 1299 / 1 299 / 1.299,00.
function priceInText(price, text) {
  const n = Number(String(price).replace(/[^\d.]/g, ''));
  if (!n || !text) return false;
  const int = String(Math.floor(n));
  const digits = int.split('').join('[,.\\s\\u202f]?');
  return new RegExp(`(^|[^\\d])${digits}([^\\d]|$)`).test(text);
}

const title = html => decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();

module.exports = { structured, meta, link, visibleText, priceInText, title, decode, isType };
