// Deterministic streams keep a fork independent of the order of other attempts.
export function random(seed) {
  return limit => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor(seed / 4294967296 * limit)
  }
}

export function shuffle(values, next) {
  const copy = [...values]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = next(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max
export function check(condition, message = 'Invalid decision or data.') {
  if (!condition) throw new Error(message)
}

export function fields(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
    'Missing or unexpected fields. Check the file format.')
}

export function plain(value, max) {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0
    && !/[\u0000-\u001f\u007f]/.test(value)
}
