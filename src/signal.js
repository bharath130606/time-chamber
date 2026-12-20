import { random, check, integer } from './util.js'

export const cells = Array.from({ length: 81 }, (_, i) => i)
export const coordinate = i => 'ABCDEFGHI'[i % 9] + (1 + Math.floor(i / 9))
export const bands = ['Strong', 'Faint', 'Silent']
function range(a, b) {
  const d = (a % 9 - b % 9) ** 2 + (Math.floor(a / 9) - Math.floor(b / 9)) ** 2
  return d <= 4 ? 0 : d <= 16 ? 1 : 2
}
const readings = cells.map(a => cells.map(b => range(a, b)))

export function signal(run) {
  const next = random(run.seed)
  const target = next(81)
  const storm = run.level === 1
  const interference = storm ? 2 + next(5) : -1
  const offset = 1 + next(2)
  const budget = storm ? 10 : 6
  const start = { scans: [], candidates: cells, errors: cells.map(() => 0), lock: null }
  // A reading can eliminate a site only if it exceeds the error allowance.
  function partitions(s, site) {
    const sizes = [0, 0, 0]
    for (const i of s.candidates) {
      if (storm && !s.errors[i]) sizes.forEach((_, j) => sizes[j]++)
      else sizes[readings[site][i]]++
    }
    return sizes
  }
  function recommend(s) {
    // Minimize worst-case remaining possibilities, breaking ties by total
    // squared group sizes without using the private transmitter coordinate.
    return cells.map(site => {
      const counts = [0, 0, 0]
      for (const i of s.candidates) counts[readings[site][i]] += storm && !s.errors[i] ? 2 : 1
      const score = Math.max(...counts) * 100000 + counts.reduce((n, v) => n + v * v, 0)
      return { site, score, counts }
    }).sort((a, b) => a.score - b.score)[0]
  }
  function play(s, move) {
    check(integer(move, 0, 161))
    if (move >= 81) {
      const lock = move - 81
      return { ...s, lock, action: `Lock on ${coordinate(lock)}`,
        detail: `The transmitter was at ${coordinate(target)}.${storm && s.scans.length >= interference ? ' Scan ' + interference + ' was distorted.' : ''}` }
    }
    check(s.scans.length < budget)
    const band = (readings[move][target] + (s.scans.length + 1 === interference ? offset : 0)) % 3
    const errors = s.errors.map((n, i) => n + Number(readings[move][i] !== band))
    const candidates = s.candidates.filter(i => errors[i] <= run.level)
    return { scans: [...s.scans, { site: move, band }], candidates, errors, lock: null,
      action: `Scan ${coordinate(move)} · ${bands[band]}`,
      detail: `${s.candidates.length - candidates.length} ruled out. ${candidates.length} possible ${candidates.length === 1 ? 'site' : 'sites'} left.` }
  }
  function mentor(s, history) {
    const count = s.candidates.length
    const prev = history.at(-2)
    const n = s.scans.length
    const wasted = prev && prev.candidates.length === count
    const { site, counts } = recommend(s)
    const exact = count === 1
    let note = 'A strong reading alone can leave 13 sites. Aim for a scan that tells you something even if it comes back silent.'
    if (storm) note = 'One reading may lie. Every site gets a second chance. A second contradiction rules it out.'
    if (n && !storm) note = 'Use the edge of a ring to cut through the remaining sites. Aiming directly at the cluster can put them all in one band.'
    if (wasted) note = storm && n === 1 ? 'Each point can survive one mismatch. Now try cutting across the first scan.' :
      `That scan left the same ${count} sites. ${storm ? 'It may have used up their allowance for error. Check which sites still have it.' : 'Look for a boundary between close neighbours.'}`
    if (exact) note = 'Only one site fits the evidence. Select it and lock on.'
    else if (budget === n) note = 'No scans left. Choose a remaining site or rewind to find a more informative scan.'
    if (s.lock !== null) note = s.lock === target ?
      (exact ? `You isolated the source in ${n} scans. Every other site contradicted the readings.` : `You found it, but ${count} sites still fit. Can you prove the location on a replay?`) :
      !s.candidates.includes(s.lock) ? 'That lock contradicted your readings. Rewind and choose a site still lit.' :
      `You still had ${count} possibilities. Rewind and try to split them before committing.`
    const weak = history.findIndex((step,i) => i > run.level && step.lock === null &&
      history[i-1].candidates.length === step.candidates.length)
    return { note, rewind: s.lock !== null && !exact ? (weak > 0 ? weak - 1 : n) : null,
      hint: exact ? 'The remaining bright site is your target.' : storm ? 'A site marked with a dot still fits every reading. Try to separate those sites first.' :
        'Before scanning, compare the three possible counts. Try to make the biggest one smaller.',
      help: exact ? `Lock on ${coordinate(s.candidates[0])}.` : n === budget ? 'Rewind to a scan that ruled out few sites.' :
        `Try ${coordinate(site)}. ${storm ? 'This balances the bands, counting sites with no contradictions twice.' :
          'The three readings would leave ' + counts.join(', ') + ' sites respectively.'}`,
      transfer: 'Before troubleshooting a device, list the possible causes. Pick a test whose positive and negative outcomes both eliminate something.' }
  }
  return { start, storm, target, budget, play, partitions, recommend, mentor,
    done: s => s.lock !== null, won: s => s.lock === target,
    summary: s => s.lock === null ? `${s.candidates.length} possible · ${s.scans.length} scans` :
      `${s.lock === target ? 'Found' : 'Missed'} · ${s.scans.length} scans` }
}
