module.exports = {
  id: 'ids', group: 'data', label: 'SKU / GTIN / MPN and brand', max: 5,
  run: ({ ids, brand }) => ({
    got: ids.length * 2 + (brand ? 3 : 0), // capped at max by the runner
    detail: [...ids, brand && `brand: ${brand}`].filter(Boolean).join(', ') || 'none',
  }),
  fix: 'Add sku, gtin and brand so an agent can match this product across stores.',
};
