module.exports = {
  id: 'availability', group: 'data', label: 'Stock status', max: 8,
  run: ({ availability }) => ({ got: availability ? 8 : 0, detail: availability || 'not found' }),
  fix: 'Add offers.availability (InStock / OutOfStock). Agents skip products they can\'t confirm are in stock.',
};
