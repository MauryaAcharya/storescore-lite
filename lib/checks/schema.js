module.exports = {
  id: 'schema', group: 'data', label: 'schema.org Product in JSON-LD', max: 16,
  run({ product, sd }) {
    if (!product) return { got: 0, detail: sd.broken ? `${sd.broken} JSON-LD block(s) are unreadable JSON` : 'not found' };
    if (sd.repaired) return { got: 8, detail: 'found, but the JSON has syntax errors (e.g. a trailing comma): strict parsers reject it' };
    return { got: 16, detail: `found${sd.broken ? `; ${sd.broken} other JSON-LD block(s) are unreadable` : ''}` };
  },
  fix: ({ product, sd }) => (sd.repaired && product
    ? 'Fix the syntax errors in your product JSON-LD (trailing commas, raw line breaks). Lenient parsers cope, but strict ones used by many agents drop the whole block.'
    : 'Add a schema.org Product block in JSON-LD. Without it an agent has to guess which number on the page is the price.'),
};
