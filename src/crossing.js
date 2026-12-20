import { random, check } from './util.js'

export const stops = ['Base', 'Mill', 'Ridge', 'Pines', 'Lake']
const sum = list => list.reduce((a, b) => a + b, 0)

export function crossing(run) {
  const next = random(run.seed)
  const varied = run.level > 0
  const capacity = varied ? 4 + next(3) : 5
  const people = varied ? [0, ...stops.slice(1).map(() => 1 + next(capacity - 1))] : [0, 3, 2, 3, 2]
  const total = sum(people)
  // [endpoints, travel time, latest arrival]. The permanent routes form a spanning tree.
  const roads = varied && next(2) ? [
    [0, 1, 2],
    [0, 3, 1, 3 + next(5)],
    [1, 2, 1 + next(2)],
    [3, 4, 1, 4 + next(6)],
    [1, 3, 2],
    [2, 4, 2],
    [1, 4, 1, 5 + next(5)]
  ] : [
    [0, 1, 1, varied ? 3 + next(6) : 4],
    [0, 3, 2],
    [1, 2, 1, varied ? 5 + next(6) : 6],
    [3, 4, varied ? 1 + next(2) : 2],
    [1, 3, 2],
    [2, 4, 1, varied ? 5 + next(6) : 8],
    [2, 3, varied ? 2 + next(2) : 3]
  ]
  const start = { at: 0, time: 0, on: 0, safe: 0, left: people }
  let limit = 32
  const options = s => roads.filter(([a, b, cost, by = limit]) =>
    (a === s.at || b === s.at) && s.time + cost <= Math.min(limit, by))
    .map(([a, b, cost]) => ({ to: s.at === a ? b : a, cost }))

  function drive(s, { to, cost }) {
    const pickup = Math.min(capacity - s.on, s.left[to])
    const left = s.left.slice()
    left[to] -= pickup
    return {
      at: to, time: s.time + cost, left,
      on: to ? s.on + pickup : 0, safe: s.safe + (to ? 0 : s.on)
    }
  }

  // Earliest possible finish via uniform-cost search. At the same load, location
  // and remaining demand an earlier arrival can always do what a later one can.
  function fastest() {
    const queue = Array.from({ length: limit + 1 }, () => [])
    queue[0].push(start)
    const seen = new Set()
    for (const bucket of queue) {
      for (const s of bucket) {
        if (s.safe === total) return s.time
        const key = [s.at, s.on, ...s.left].join()
        if (seen.has(key)) continue
        seen.add(key)
        for (const o of options(s)) queue[s.time + o.cost].push(drive(s, o))
      }
    }
    throw Error('No feasible mission')
  }
  const record = fastest()
  limit = record + (varied ? 0 : 1)

  // A second solver answers a different question, including after a mistake.
  // Maximize passengers delivered by the deadline, then minimize time.
  const memo = new Map()
  function best(s) {
    const key = [s.at, s.time, s.on, ...s.left].join()
    if (memo.has(key)) return memo.get(key)
    let result = { safe: s.safe, time: s.time }
    for (const o of s.safe === total ? [] : options(s)) {
      const end = best(drive(s, o))
      if (end.safe > result.safe || (end.safe === result.safe && end.time < result.time))
        result = { safe: end.safe, time: end.time, to: o.to }
    }
    memo.set(key, result)
    return result
  }

  function play(s, move) {
    const road = options(s).find(o => o.to === move)
    check(road)
    const after = drive(s, road)
    const pickup = after.on - s.on
    const detail = !move ? `Dropped off ${s.on} at Base.` : pickup
      ? `Picked up ${pickup} at ${stops[move]}.`
      : s.on === capacity ? 'The rover is full. Return to Base to free seats.' : 'This camp is empty.'
    return { ...after, action: `${stops[s.at]} → ${stops[move]}`, detail }
  }
  function mentor(s, history) {
    const plan = best(s)
    const previous = history.at(-2)
    const lost = previous && best(previous).safe - plan.safe
    const first = history.findIndex((state, i) => i && best(state).safe < total)
    const turn = first < 0 ? '' : ` Move ${first} (${history[first].action}) was the first point where you could no longer save everyone.`
    const missed = first < 0 ? [] : roads.filter(([, , cost, by]) =>
      by && history[first-1].time + cost <= by && history[first].time + cost > by)
    const cause = missed.length ? ` The ${stops[missed[0][0]]}–${stops[missed[0][1]]} bridge slipped out of reach on that leg.` :
      first > 0 ? ' You ran short of time for the remaining pickups and return trips.' : ''
    const full = s.on === capacity
    const problem = lost ? `That leg put ${lost} more out of reach. At most ${plan.safe} can still get home.` :
      full ? 'All seats are taken. Calling at another camp won’t help unless it’s on the way back.' :
      s.at && s.left[s.at] ? 'You left people behind here. Budget for a second trip.' :
      s.time === 0 ? `You have ${capacity} seats. Which camps can you pair into one trip before the first bridge closes?` :
      `You have ${limit - s.time} h left. Count the return leg too. Only people back at Base are safe.`
    return {
      rewind: first > 0 ? first - 1 : null,
      note: s.safe === total ? `Everyone made it home in ${s.time} h. ${record === s.time ? 'That’s the fastest possible rescue on this map.' : 'There’s a route that finishes in ' + record + ' h. Which detour could you cut?'}` :
        done(s) ? `${total - s.safe} missed the deadline, including ${s.on} aboard.${turn}${cause}` : problem,
      hint: plan.safe < total ? `Your best remaining outcome is ${plan.safe} safe.${turn}${cause}` :
        'Work backwards from Base. A cheap bridge on the way out may be gone on the way back. Check the arrival hour.',
      help: plan.to == null ? 'No further drop-off is possible. Rewind a leg and protect the route home.' :
        `Head to ${stops[plan.to]}. From there a route exists to get ${plan.safe} home by hour ${plan.time}.`,
      transfer: 'For a real trip with a hard deadline, write down the last safe departure for each connection. Which one forces the order of the entire trip?'
    }
  }
  const done = s => s.safe === total || !options(s).length
  return { capacity, roads, limit, total, record, start, options, play, best, done, mentor,
    won: s => s.safe === total,
    summary: s => `${s.safe}/${total} safe · ${s.time} h used` }
}
