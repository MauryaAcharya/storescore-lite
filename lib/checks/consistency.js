const { priceInText } = require('../extract');

module.exports = {
  id: 'consistency', group: 'data', label: 'Price in the data matches the page', max: 4,
  run({ price, text }) {
    if (price === '') return { got: 0, detail: 'no price in the data to compare' };
    return priceInText(price, text) ? { got: 4, detail: 'matches' } : { got: 0, detail: `${price} isn't visible in the page HTML` };
  },
  fix: 'The price in your structured data doesn\'t appear in the page text. Make sure both show the same, current price.',
};
