// Runtime-agnostic settings: Node reads process.env; the Supabase Edge entry
// injects values with setEnv() before the app is created.
const overrides = {};
export function setEnv(values) { Object.assign(overrides, values); }
export function getEnv(key) {
  if (overrides[key] !== undefined) return overrides[key];
  return typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
}
