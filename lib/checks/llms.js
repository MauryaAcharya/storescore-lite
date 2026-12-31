module.exports = {
  id: 'llms', group: 'access', label: 'llms.txt published', max: 3, network: true,
  run: ({ extras }) => ({ got: extras.llms ? 3 : 0, detail: extras.llms ? 'found at /llms.txt' : 'not found' }),
  fix: 'Publish /llms.txt: a short plain-text guide to your store, categories and policies for AI agents.',
};
