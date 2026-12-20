import { check, fields, integer, plain } from './util.js'
import { crossing } from './crossing.js'
import { signal } from './signal.js'
import { memory, answers } from './memory.js'
import { expedition, validatePack } from './expedition.js'

export const builtins = [
  { id: 'crossing', title: 'The Last Crossing', category: 'Strategy', icon: 'route',
    description: 'Get ten hikers across a flooding valley before the last route home disappears.',
    time: '8–12 min', image: 'crossing', levels: ['Rising water', 'New valley'] },
  { id: 'memory', title: 'Memory Palace', category: 'Practical skill', icon: 'brain',
    description: 'Turn a room into a memory map and recall eight unrelated words in order.',
    time: '5–8 min', image: 'room', levels: ['Learn the route', 'Fresh list'] },
  { id: 'signal', title: 'Signal Hunter', category: 'Deduction', icon: 'radio',
    description: 'Pinpoint a hidden transmitter with six scans and a single chance to lock on.',
    time: '6–10 min', image: 'signal', levels: ['Clear sky', 'Interference'] }
]
export const library = data => [...builtins, ...data.packs.map(p => ({
  ...p, category: 'Imported', icon: 'box', time: p.stages.length + ' decisions', levels: ['Scenario']
}))]
export const empty = () => ({ format: 'time-chamber', version: 1, packs: [], runs: [] })
export const createRun = (kind, level, seed, custom = null) => ({
  kind, level, seed, custom, active: 0, paths: [{ from: null, moves: [], draft: null }]
})

const engines = new WeakMap()
const factories = new Map([['crossing', crossing], ['memory', memory], ['signal', signal]])
export function engine(data, run) {
  if (!engines.has(run)) {
    const factory = factories.get(run.kind)
    const pack = data.packs.find(p => p.id === run.kind)
    check(factory || pack, 'Unknown chamber.')
    engines.set(run, factory ? factory(run) : expedition(pack))
  }
  return engines.get(run)
}

export const pathOf = run => run.paths[run.active]
export function replay(e, path) {
  const history = [e.start]
  for (const move of path.moves) {
    check(!e.done(history.at(-1)), 'Actions after the end of a timeline.')
    history.push(e.play(history.at(-1), move))
  }
  return history
}

export function fork(run, path, step) {
  const moves = run.paths[path].moves
  check(integer(step, 0, moves.length - 1), 'Choose a decision to rewind.')
  run.active = run.paths.length
  run.paths.push({ from: [path, step], moves: moves.slice(0, step), draft: null })
}

// Compare equal-length prefixes so a later result isn't passed off as the
// immediate consequence of a different decision.
export function compare(e, run, path) {
  const current = run.paths[path]
  if (!current.from) return null
  const [parent, step] = current.from
  const before = replay(e, run.paths[parent])
  const after = replay(e, current)
  let i = step + 1
  while (i < Math.min(before.length, after.length) &&
    JSON.stringify(current.moves[i-1]) === JSON.stringify(run.paths[parent].moves[i-1])) i++
  return { parent, step, before, after, difference: i < Math.min(before.length, after.length) ? i : null }
}

function validateRun(data, run) {
  fields(run, ['kind','level','seed','custom','paths','active'])
  check(plain(run.kind, 32) && integer(run.seed, 0, 4294967295) &&
    integer(run.level, 0, factories.has(run.kind) ? 1 : 0))
  check(run.custom === null || (run.kind === 'memory' && run.level === 1 && answers(run.custom) &&
    run.custom.every(word => plain(word, 40)) && new Set(run.custom.map(v => v.trim().toLowerCase())).size === 8),
  'Use eight different words or short phrases, up to 40 characters each.')
  check(Array.isArray(run.paths) && integer(run.active, 0, run.paths.length - 1))
  const e = engine(data, run)
  for (const [i, path] of run.paths.entries()) {
    fields(path, ['from','moves','draft'])
    check(Array.isArray(path.moves))
    if (!i) check(path.from === null)
    else {
      const origin = path.from
      check(Array.isArray(origin) && origin.length === 2 && integer(origin[0], 0, i - 1))
      const original = run.paths[origin[0]].moves
      const step = origin[1]
      check(integer(step, 0, original.length - 1) && path.moves.length >= step &&
        JSON.stringify(path.moves.slice(0, step)) === JSON.stringify(original.slice(0, step)), 'Broken timeline history.')
    }
    const state = replay(e, path).at(-1)
    if (path.draft !== null) check(answers(path.draft) && ['baseline','recall'].includes(state.phase))
  }
}

export function validate(data) {
  fields(data, ['format','version','packs','runs'])
  check(data.format === 'time-chamber' && data.version === 1, 'Unsupported backup format or version.')
  check(Array.isArray(data.packs) && Array.isArray(data.runs))
  data.packs.forEach(validatePack)
  check(new Set(data.packs.map(p => p.id)).size === data.packs.length, 'Duplicate chamber id.')
  data.runs.forEach(run => validateRun(data, run))
  check(new Set(data.runs.map(r => r.seed)).size === data.runs.length, 'Duplicate run identifier.')
  return data
}

export const key = 'stone-world.time-chamber.v1'
export const recoveryKey = key + '.before-import'
export const previousKey = key + '.previous'
export const maxBytes = 1500000
export function parseFile(raw) {
  check(new Blob([raw]).size <= maxBytes, 'That file exceeds 1.5 MB.')
  let data
  try { data = JSON.parse(raw) } catch { throw Error('Unreadable JSON file.') }
  return data?.format === 'chamber' ? validatePack(data) : validate(data)
}

export function load(storage) {
  let damaged = false
  for (const slot of [key, previousKey, recoveryKey]) {
    const value = storage.getItem(slot)
    if (!value) continue
    try {
      return { data: validate(JSON.parse(value)), damaged }
    } catch { damaged = true }
  }
  return { data: empty(), damaged }
}

function encode(data) {
  const raw = JSON.stringify(data)
  check(new Blob([raw]).size <= maxBytes, 'Local archive full. Export a backup and remove older runs from Timelines.')
  return raw
}

export function save(storage, data, { restoring = false, damaged = false } = {}) {
  const raw = encode(data)
  const old = storage.getItem(key)
  if (old && !damaged && old !== raw) {
    storage.setItem(previousKey, old)
    if (restoring) storage.setItem(recoveryKey, old)
  }
  storage.setItem(key, raw)
}

export function restore(storage, data, damaged = false) {
  validate(data)
  save(storage, data, { restoring: true, damaged })
  return data
}
