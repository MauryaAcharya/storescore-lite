// Public API of the npm package. Types are in index.d.ts next to this file.
const { analyze, grade } = require('./analyze');
const { scoreUrl, scoreStore, scoreHtml } = require('./score-url');
const { CHECKS, GROUPS } = require('./checks');
const robots = require('./robots');

module.exports = {
  scoreHtml,
  scoreUrl,
  scoreStore,
  analyze,
  grade,
  CHECKS,
  GROUPS,
  AI_BOTS: robots.AI_BOTS,
  parseRobots: robots.parse,
  robotsAllows: robots.allows,
};
