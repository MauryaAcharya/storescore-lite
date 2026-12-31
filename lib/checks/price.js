module.exports = {
  id: 'price', group: 'data', label: 'Price and currency, machine-readable', max: 12,
  run: ({ price, currency }) => ({
    got: (price !== '' ? 8 : 0) + (currency ? 4 : 0),
    detail: price !== '' ? `${currency || '?'} ${price}` : 'not found',
  }),
  fix: 'Put price and priceCurrency in the Product offers so an agent can compare and buy.',
};
