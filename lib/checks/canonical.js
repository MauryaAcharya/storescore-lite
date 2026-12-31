module.exports = {
  id: 'canonical', group: 'hygiene', label: 'Canonical URL', max: 2,
  run: ({ canonical }) => ({ got: canonical ? 2 : 0, detail: canonical || 'missing' }),
  fix: 'Add <link rel="canonical"> so agents don\'t treat variant URLs as different products.',
};
