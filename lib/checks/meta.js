module.exports = {
  id: 'meta', group: 'hygiene', label: 'Title and meta description', max: 3,
  run: ({ titleText, description }) => ({
    got: (titleText ? 1 : 0) + (description ? 2 : 0),
    detail: [titleText ? 'title' : '', description ? 'description' : ''].filter(Boolean).join(' + ') || 'missing',
  }),
  fix: 'Add a clear <title> and meta description.',
};
