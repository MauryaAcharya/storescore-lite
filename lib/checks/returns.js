module.exports = {
  id: 'returns', group: 'purchase', label: 'Return policy', max: 5,
  run: ({ sd }) => ({ got: sd.returns ? 5 : 0, detail: sd.returns ? 'found' : 'not in structured data' }),
  fix: 'Add hasMerchantReturnPolicy. Agents buying for someone check if they can return it.',
};
