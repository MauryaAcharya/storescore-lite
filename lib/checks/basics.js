module.exports = {
  id: 'basics', group: 'data', label: 'Product name and image', max: 5,
  run: ({ name, image }) => ({ got: (name ? 2 : 0) + (image ? 3 : 0), detail: name.slice(0, 70) || 'no name' }),
  fix: 'Give the Product a name and an image (or at least og:title and og:image).',
};
