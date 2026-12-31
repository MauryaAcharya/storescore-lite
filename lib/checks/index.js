// The checks, in report order. Each one lives in its own file, so adding or changing one touches one place.
//
//   id       short name used by --require, the API and the tests
//   group    one of GROUPS below
//   label    what the report shows
//   max      points. All checks together must add up to 100 (a test enforces it)
//   network  true if it needs a live site (robots.txt, timing). Skipped when scoring a local HTML file
//   run(ctx) returns { got, detail }. ctx is built in ../analyze.js
//   fix      string, or a function of ctx, telling the store owner what to change
const GROUPS = {
  data: 'Product data',
  purchase: 'Purchase readiness',
  access: 'Agent access',
  hygiene: 'Speed and hygiene',
};

const CHECKS = [
  require('./schema'),
  require('./price'),
  require('./availability'),
  require('./consistency'),
  require('./basics'),
  require('./ids'),
  require('./shipping'),
  require('./returns'),
  require('./reviews'),
  require('./robots'),
  require('./nojs'),
  require('./llms'),
  require('./endpoint'),
  require('./ttfb'),
  require('./meta'),
  require('./canonical'),
];

module.exports = { CHECKS, GROUPS };
