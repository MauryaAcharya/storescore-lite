module.exports = {
  id: 'ttfb', group: 'hygiene', label: 'Time to first byte', max: 5, network: true,
  run({ extras }) {
    const ms = extras.ttfb ?? null;
    if (ms == null) return { got: 0, detail: 'not measured' };
    return { got: ms < 800 ? 5 : ms < 2000 ? 3 : ms < 4000 ? 1 : 0, detail: `${ms} ms` };
  },
  fix: 'The server is slow to respond. Agents work on timeouts and move on; cache product pages at the edge.',
};
