module.exports = {
  id: 'nojs', group: 'access', label: 'Readable without JavaScript', max: 8,
  run: ({ text }) => ({
    got: text.length > 1500 ? 8 : text.length > 400 ? 4 : 0,
    detail: `${text.length.toLocaleString('en-IN')} characters of text in the raw HTML`,
  }),
  fix: 'Most of the page only appears after JavaScript runs. Many agents read raw HTML, so render key content on the server.',
};
