module.exports = {
  id: 'endpoint', group: 'access', label: 'Machine endpoint (product JSON / feed)', max: 2, network: true,
  run: ({ extras }) => ({ got: extras.endpoint ? 2 : 0, detail: extras.endpoint || 'none found' }),
  fix: 'Expose a machine-readable product endpoint or feed so agents don\'t have to scrape HTML.',
};
