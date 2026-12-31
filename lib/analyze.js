// Scoring v2: what can an AI shopping agent read on this product page, and can it finish a purchase?
// Pure function: (html, robots, extras) -> score, checks, fixes. No network, so it's fully unit-testable.
// The rules themselves live in ./checks, one file each. This file reads the page once and runs them.
const { structured, meta, link, visibleText, title: pageTitle, decode } = require('./extract');
const robotsLib = require('./robots');
const { CHECKS, GROUPS } = require('./checks');

// Everything a check may look at, read from the page once.
function readPage({ html, robots, url, extras }) {
  const path = (() => { try { const u = new URL(url); return u.pathname + u.search; } catch { return '/'; } })();
  const sd = structured(html);
  const { product, offer, offers } = sd;
  const parsedRobots = robotsLib.parse(robots);
  return {
    html, url, extras, sd, product, offer, offers,
    text: visibleText(html),
    name: decode(product?.name || meta(html, 'og:title') || ''),
    price: offer?.price ?? offer?.priceSpecification?.price ?? meta(html, 'product:price:amount') ?? '',
    currency: offer?.priceCurrency || offer?.priceSpecification?.priceCurrency || meta(html, 'product:price:currency') || '',
    availability: String(offer?.availability || meta(html, 'product:availability') || '').replace(/^https?:\/\/schema\.org\//, ''),
    image: [].concat(product?.image || [])[0] || meta(html, 'og:image'),
    ids: ['sku', 'gtin', 'gtin13', 'gtin12', 'gtin14', 'gtin8', 'mpn'].filter(k => product?.[k] || offer?.[k]),
    brand: typeof product?.brand === 'string' ? product.brand : product?.brand?.name || '',
    rating: product?.aggregateRating || sd.group?.aggregateRating,
    bots: robotsLib.AI_BOTS.map(b => ({ bot: b, allowed: robotsLib.allows(parsedRobots, b, path) })),
    canonical: link(html, 'canonical'),
    description: meta(html, 'description'),
    titleText: pageTitle(html),
  };
}

// `skip` lists check ids that could not be measured (for example robots.txt when scoring a local file).
// Skipped checks earn nothing and cost nothing: the score is scaled to the points that were measurable.
function analyze({ html, robots = '', url, extras = {}, skip = [] }) {
  const ctx = readPage({ html, robots, url, extras });
  const { product, offer, offers, sd, name, price, currency, availability, brand, image, rating, bots } = ctx;

  const checks = CHECKS.filter(c => !skip.includes(c.id)).map(c => {
    const { got, detail } = c.run(ctx);
    return {
      group: c.group, id: c.id, label: c.label, max: c.max,
      got: Math.max(0, Math.min(c.max, Math.round(got))),
      detail,
      fix: typeof c.fix === 'function' ? c.fix(ctx) : c.fix,
    };
  });

  const total = checks.reduce((s, c) => s + c.got, 0);
  const measurable = checks.reduce((s, c) => s + c.max, 0);
  const score = measurable ? Math.round((total / measurable) * 100) : 0;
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
    skipped: CHECKS.filter(c => skip.includes(c.id)).map(c => c.id),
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
