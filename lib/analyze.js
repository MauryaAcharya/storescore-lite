// Scoring v2: what can an AI shopping agent read on this product page, and can it finish a purchase?
// Pure function: (html, robots, extras) -> score, checks, fixes. No network, so it's fully unit-testable.
const { structured, meta, link, visibleText, priceInText, title: pageTitle, decode } = require('./extract');
const robotsLib = require('./robots');

const GROUPS = {
  data: 'Product data',
  purchase: 'Purchase readiness',
  access: 'Agent access',
  hygiene: 'Speed and hygiene',
};

function analyze({ html, robots = '', url, extras = {} }) {
  const path = (() => { try { const u = new URL(url); return u.pathname + u.search; } catch { return '/'; } })();
  const sd = structured(html);
  const { product, offer, offers } = sd;
  const text = visibleText(html);

  const name = decode(product?.name || meta(html, 'og:title') || '');
  const priceRaw = offer?.price ?? offer?.priceSpecification?.price ?? meta(html, 'product:price:amount');
  const price = priceRaw === '' || priceRaw == null ? '' : priceRaw;
  const currency = offer?.priceCurrency || offer?.priceSpecification?.priceCurrency || meta(html, 'product:price:currency') || '';
  const availability = String(offer?.availability || meta(html, 'product:availability') || '').replace(/^https?:\/\/schema\.org\//, '');
  const image = [].concat(product?.image || [])[0] || meta(html, 'og:image');
  const ids = ['sku', 'gtin', 'gtin13', 'gtin12', 'gtin14', 'gtin8', 'mpn'].filter(k => product?.[k] || offer?.[k]);
  const brand = typeof product?.brand === 'string' ? product.brand : product?.brand?.name || '';
  const rating = product?.aggregateRating || sd.group?.aggregateRating;
  const parsedRobots = robotsLib.parse(robots);
  const bots = robotsLib.AI_BOTS.map(b => ({ bot: b, allowed: robotsLib.allows(parsedRobots, b, path) }));
  const blocked = bots.filter(b => !b.allowed).map(b => b.bot);
  const consistent = price !== '' && priceInText(price, text);
  const canonical = link(html, 'canonical');
  const description = meta(html, 'description');
  const titleText = pageTitle(html);
  const ttfb = extras.ttfb ?? null;

  const C = (group, id, label, max, got, detail, fix) => ({ group, id, label, max, got: Math.max(0, Math.min(max, Math.round(got))), detail, fix });
  const checks = [
    C('data', 'schema', 'schema.org Product in JSON-LD', 16, product ? (sd.repaired ? 8 : 16) : 0,
      product
        ? sd.repaired ? 'found, but the JSON has syntax errors (e.g. a trailing comma): strict parsers reject it' : `found${sd.broken ? `; ${sd.broken} other JSON-LD block(s) are unreadable` : ''}`
        : sd.broken ? `${sd.broken} JSON-LD block(s) are unreadable JSON` : 'not found',
      sd.repaired && product
        ? 'Fix the syntax errors in your product JSON-LD (trailing commas, raw line breaks). Lenient parsers cope, but strict ones used by many agents drop the whole block.'
        : 'Add a schema.org Product block in JSON-LD. Without it an agent has to guess which number on the page is the price.'),
    C('data', 'price', 'Price and currency, machine-readable', 12, (price !== '' ? 8 : 0) + (currency ? 4 : 0),
      price !== '' ? `${currency || '?'} ${price}` : 'not found',
      'Put price and priceCurrency in the Product offers so an agent can compare and buy.'),
    C('data', 'availability', 'Stock status', 8, availability ? 8 : 0, availability || 'not found',
      'Add offers.availability (InStock / OutOfStock). Agents skip products they can\'t confirm are in stock.'),
    C('data', 'consistency', 'Price in the data matches the page', 4, consistent ? 4 : 0,
      price === '' ? 'no price in the data to compare' : consistent ? 'matches' : `${price} isn't visible in the page HTML`,
      'The price in your structured data doesn\'t appear in the page text. Make sure both show the same, current price.'),
    C('data', 'basics', 'Product name and image', 5, (name ? 2 : 0) + (image ? 3 : 0), name.slice(0, 70) || 'no name',
      'Give the Product a name and an image (or at least og:title and og:image).'),
    C('data', 'ids', 'SKU / GTIN / MPN and brand', 5, ids.length * 2 + (brand ? 3 : 0),
      [...ids, brand && `brand: ${brand}`].filter(Boolean).join(', ') || 'none',
      'Add sku, gtin and brand so an agent can match this product across stores.'),

    C('purchase', 'shipping', 'Shipping details', 5, sd.shipping ? 5 : 0, sd.shipping ? 'found' : 'not in structured data',
      'Add offers.shippingDetails (cost and delivery time). An agent can\'t quote a total price without it.'),
    C('purchase', 'returns', 'Return policy', 5, sd.returns ? 5 : 0, sd.returns ? 'found' : 'not in structured data',
      'Add hasMerchantReturnPolicy. Agents buying for someone check if they can return it.'),
    C('purchase', 'reviews', 'Ratings an agent can read', 5, rating ? 5 : 0,
      rating ? `${rating.ratingValue} from ${rating.reviewCount || rating.ratingCount || '?'} reviews` : 'none',
      'Expose aggregateRating. Agents use it to choose between similar products.'),

    C('access', 'robots', 'AI agents allowed in robots.txt', 12, 12 * (bots.length - blocked.length) / bots.length,
      blocked.length ? `blocked: ${blocked.join(', ')}` : extras.robotsFound === false ? 'no robots.txt (everything allowed)' : 'all allowed',
      `robots.txt blocks ${blocked.join(', ') || 'some AI agents'}. Allow the agents you want sending you buyers.`),
    C('access', 'nojs', 'Readable without JavaScript', 8, text.length > 1500 ? 8 : text.length > 400 ? 4 : 0,
      `${text.length.toLocaleString('en-IN')} characters of text in the raw HTML`,
      'Most of the page only appears after JavaScript runs. Many agents read raw HTML, so render key content on the server.'),
    C('access', 'llms', 'llms.txt published', 3, extras.llms ? 3 : 0, extras.llms ? 'found at /llms.txt' : 'not found',
      'Publish /llms.txt: a short plain-text guide to your store, categories and policies for AI agents.'),
    C('access', 'endpoint', 'Machine endpoint (product JSON / feed)', 2, extras.endpoint ? 2 : 0, extras.endpoint || 'none found',
      'Expose a machine-readable product endpoint or feed so agents don\'t have to scrape HTML.'),

    C('hygiene', 'ttfb', 'Time to first byte', 5, ttfb == null ? 0 : ttfb < 800 ? 5 : ttfb < 2000 ? 3 : ttfb < 4000 ? 1 : 0,
      ttfb == null ? 'not measured' : `${ttfb} ms`,
      'The server is slow to respond. Agents work on timeouts and move on; cache product pages at the edge.'),
    C('hygiene', 'meta', 'Title and meta description', 3, (titleText ? 1 : 0) + (description ? 2 : 0),
      [titleText ? 'title' : '', description ? 'description' : ''].filter(Boolean).join(' + ') || 'missing',
      'Add a clear <title> and meta description.'),
    C('hygiene', 'canonical', 'Canonical URL', 2, canonical ? 2 : 0, canonical || 'missing',
      'Add <link rel="canonical"> so agents don\'t treat variant URLs as different products.'),
  ];

  const score = checks.reduce((s, c) => s + c.got, 0);
  const groups = Object.entries(GROUPS).map(([id, label]) => {
    const cs = checks.filter(c => c.group === id);
    return { id, label, got: cs.reduce((s, c) => s + c.got, 0), max: cs.reduce((s, c) => s + c.max, 0) };
  });

  return {
    url,
    score,
    grade: grade(score),
    // What a non-rendering agent can actually extract: the UI shows this as "through the agent's eyes".
    product: {
      name, price, currency, availability, brand,
      image: typeof image === 'string' ? image : image?.url || '',
      sku: product?.sku || offer?.sku || '',
      gtin: product?.gtin13 || product?.gtin || product?.gtin12 || '',
      rating: rating ? { value: rating.ratingValue, count: rating.reviewCount || rating.ratingCount || null } : null,
      shipping: sd.shipping, returns: sd.returns,
      variants: sd.variants.length, offers: offers.length,
    },
    bots,
    groups,
    checks,
    fixes: checks.filter(c => c.got < c.max)
      .sort((a, b) => (b.max - b.got) - (a.max - a.got))
      .map(c => ({ id: c.id, label: c.label, lost: c.max - c.got, fix: c.fix, detail: c.detail })),
  };
}

const grade = s => (s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 50 ? 'C' : s >= 30 ? 'D' : 'F');

// A product link on a non-product page (store homepage), so people can paste just a domain.
const PRODUCT_PATH = /\/(products?|p|item|dp)\/[^/?#]+/i;
function findProductLink(html, base) {
  // Skip assets, template placeholders (`${handle}`) and gift cards: a gift card isn't a fair sample of a store's products.
  const m = [...html.matchAll(/href=["']([^"'#?`$]*\/products?\/[^"'#?\/`$]+)[^"']*["']/gi)]
    .map(x => x[1]).find(h => !/\.(js|css|json|png|jpe?g|webp|svg)$/i.test(h) && !/gift[-_]?card|e-?gift|voucher/i.test(h));
  if (!m) return null;
  try { return new URL(m, base).href; } catch { return null; }
}

module.exports = { analyze, findProductLink, grade, GROUPS, PRODUCT_PATH };
