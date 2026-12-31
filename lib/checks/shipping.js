module.exports = {
  id: 'shipping', group: 'purchase', label: 'Shipping details', max: 5,
  run: ({ sd }) => ({ got: sd.shipping ? 5 : 0, detail: sd.shipping ? 'found' : 'not in structured data' }),
  fix: 'Add offers.shippingDetails (cost and delivery time). An agent can\'t quote a total price without it.',
};
