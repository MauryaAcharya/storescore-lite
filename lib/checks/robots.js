module.exports = {
  id: 'robots', group: 'access', label: 'AI agents allowed in robots.txt', max: 12, network: true,
  run({ bots, extras }) {
    const blocked = bots.filter(b => !b.allowed).map(b => b.bot);
    return {
      got: 12 * (bots.length - blocked.length) / bots.length,
      detail: blocked.length ? `blocked: ${blocked.join(', ')}` : extras.robotsFound === false ? 'no robots.txt (everything allowed)' : 'all allowed',
    };
  },
  fix: ({ bots }) => `robots.txt blocks ${bots.filter(b => !b.allowed).map(b => b.bot).join(', ') || 'some AI agents'}. Allow the agents you want sending you buyers.`,
};
