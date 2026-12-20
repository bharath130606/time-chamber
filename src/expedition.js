import { check, fields, integer, plain } from './util.js'

export function validatePack(pack) {
  fields(pack, ['format','version','id','title','description','brief','transfer','resources','stages'])
  check(pack.format === 'chamber' && pack.version === 1, 'Unsupported chamber format or version.')
  check(plain(pack.id, 32) && /^pack-[a-z0-9-]+$/.test(pack.id), 'Use a unique pack- id.')
  check(plain(pack.title, 50) && plain(pack.description, 160) && plain(pack.brief, 500)
    && plain(pack.transfer, 400), 'Check the chamber title, description, brief and transfer.')
  const { resources, stages } = pack
  check(Array.isArray(resources) && integer(resources.length, 1, 5)
    && Array.isArray(stages) && integer(stages.length, 2, 8), 'Use 1–5 resources and 2–8 stages.')
  for (const r of resources) {
    fields(r, ['name','initial','goal'])
    check(plain(r.name, 24) && integer(r.initial, 0, 999) && integer(r.goal, 0, 999), 'Invalid resource.')
  }
  check(new Set(resources.map(r => r.name)).size === resources.length, 'Resource names must be unique.')
  for (const stage of stages) {
    fields(stage, ['prompt','hint','choices'])
    check(plain(stage.prompt, 400) && plain(stage.hint, 300) && Array.isArray(stage.choices) &&
      integer(stage.choices.length, 2, 3), 'Each stage needs a prompt, hint and 2–3 choices.')
    for (const c of stage.choices) {
      fields(c, ['label','delta','result'])
      check(plain(c.label, 80) && plain(c.result, 300) && Array.isArray(c.delta)
        && c.delta.length === resources.length && c.delta.every(n => integer(n, -999, 999)),
      'Each choice needs a label, result and one integer change per resource.')
    }
  }
  const engine = expedition(pack)
  check(engine.best(engine.start).wins > 0, 'This chamber has no winning route.')
  check(engine.best(engine.start).losses > 0, 'All routes win. Add a trade-off.')
  return pack
}

export function expedition(pack) {
  const { resources, stages } = pack
  const start = { turn: 0, stats: resources.map(r => r.initial) }
  const deficit = s => s.stats.map((v, i) => Math.max(0, resources[i].goal - v))
  const done = s => s.turn === stages.length || s.stats.some(v => v < 0)
  const won = s => done(s) && !deficit(s).some(Boolean)
  function play(s, move) {
    const choices = stages[s.turn].choices
    check(integer(move, 0, choices.length - 1))
    const c = choices[move]
    return { turn: s.turn + 1, stats: s.stats.map((v, i) => v + c.delta[i]), action: c.label, detail: c.result }
  }
  function best(s) {
    if (done(s)) return { wins: Number(won(s)), losses: Number(!won(s)) }
    let wins = 0, losses = 0, choice
    stages[s.turn].choices.forEach((c, i) => {
      const next = best(play(s, i))
      if (next.wins && !choice) choice = c.label
      wins += next.wins
      losses += next.losses
    })
    return { wins, losses, choice }
  }
  function mentor(s, history) {
    const plan = best(s)
    const first = history.findIndex(state => !best(state).wins)
    const short = deficit(s).map((n,i) => n && `${resources[i].name} short by ${n}`).filter(Boolean).join(', ')
    return {
      rewind: first > 0 ? first - 1 : null,
      note: won(s) ? 'All targets met. Which commitment gave you the most room to adapt?' :
        !plan.wins ? `${done(s) ? short + '. ' : ''}Move ${first} closed off the last winning route. Rewind before it and protect your tightest resource.` :
          stages[s.turn].hint,
      hint: 'Work backwards from the final minimums. A resource can drop below its target along the way, but never below zero.',
      help: plan.choice ? `“${plan.choice}” keeps at least one route open.` : 'Compare your first two decisions with another path.',
      transfer: pack.transfer
    }
  }
  return { start, pack, play, best, mentor, done, won, summary: s => resources.map((r,i) => `${r.name} ${s.stats[i]}`).join(' · ') }
}
