// Tiny in-memory TTL cache with in-flight de-duplication (two requests for the same store share one fetch).
// On serverless it lives per warm instance, which is enough to absorb refreshes and repeat clicks.
const store = new Map();
const MAX = 500;

async function wrap(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.value;
  const value = Promise.resolve().then(fn);
  store.set(key, { exp: Date.now() + ttlMs, value });
  if (store.size > MAX) store.delete(store.keys().next().value);
  try { return await value; } catch (e) { store.delete(key); throw e; }
}

const clear = () => store.clear();
module.exports = { wrap, clear };
