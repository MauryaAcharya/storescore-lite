module.exports = {
  id: 'reviews', group: 'purchase', label: 'Ratings an agent can read', max: 5,
  run: ({ rating }) => ({
    got: rating ? 5 : 0,
    detail: rating ? `${rating.ratingValue} from ${rating.reviewCount || rating.ratingCount || '?'} reviews` : 'none',
  }),
  fix: 'Expose aggregateRating. Agents use it to choose between similar products.',
};
