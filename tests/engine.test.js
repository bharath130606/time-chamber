import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { crossing } from '../src/crossing.js'
import { signal, cells } from '../src/signal.js'
import { memory } from '../src/memory.js'
import { expedition, validatePack } from '../src/expedition.js'
import { esc } from '../src/ui.js'
import { createRun, pathOf, fork, replay, compare, engine, empty, validate, parseFile,
  load, save, restore, key, recoveryKey, previousKey } from '../src/model.js'

const market = JSON.parse(readFileSync(new URL('../examples/night-market.json', import.meta.url)))
const trace = (e, moves) => replay(e, {moves})
const state = (e, moves) => trace(e,moves).at(-1)
const blanks = Array(8).fill('')
const mutate = (value, change) => {
  const copy = structuredClone(value)
  change(copy)
  return copy
}
const seedAt = i => Math.imul(75227,i) >>> 0

test('Rescue deadline includes a bridge arrival at the last hour, never later', () => {
  const e = crossing({level:0})
  assert.equal(e.total,10)
  assert.equal(e.record,12)
  const full = state(e,[1,2,1])
  assert.equal(full.on,5)
  assert.equal(full.safe,0)
  assert.equal(e.play(full,0).safe,5)
  assert.throws(() => e.play(state(e,[1,3,1]),0))
  assert.throws(() => e.play(e.start,2))
  const win = state(e,[1,2,1,0,3,4,3,0])
  assert.equal(e.won(win),true)
  assert.equal(win.time,12)
  assert.throws(() => state(e,[1,2,1,0,3,4,3,0,3]))
})

test('An identical start permits divergent rescues and identifies the first lost option', () => {
  const e = crossing({level:0})
  const bad = trace(e,[3,4,3,0,3,1])
  assert.equal(e.best(bad[1]).safe,6)
  assert.equal(e.done(bad.at(-1)),true)
  assert.equal(bad.at(-1).safe,5)
  assert.equal(e.mentor(bad.at(-1),bad).rewind,0)
  assert.equal(e.best(state(e,[1,2,4])).safe,8)
  assert.equal(e.best(state(e,[1,2,1])).safe,10)
})

test('500 rescue variations conserve seats and passengers and have executable optimal routes', () => {
  const routes = new Set()
  const openings = new Set()
  for (let j=0; j<500; j++) {
    const e = crossing({level:1,seed:seedAt(j)})
    let s = e.start, route = ''
    while (!e.done(s)) {
      const move = e.best(s).to
      s = e.play(s,move)
      route += move
      assert.ok(s.on <= e.capacity)
      assert.equal(s.on+s.safe+s.left.reduce((a,b)=>a+b),e.total)
    }
    assert.equal(s.time,e.limit)
    assert.equal(s.safe,e.total)
    openings.add(route[0])
    routes.add(route)
  }
  assert.equal(openings.size,2)
  assert.ok(routes.size > 40)
})

test('Time travel keeps the parent, replays the shared prefix, and compares the actual divergent decisions', () => {
  const run = createRun('crossing',0,23)
  const e = engine(empty(),run)
  pathOf(run).moves.push(1,2,4,3)
  fork(run,0,1)
  pathOf(run).moves.push(2,1,0)
  assert.deepEqual(run.paths[0].moves,[1,2,4,3])
  const diff = compare(e,run,1)
  assert.equal(diff.difference,3)
  assert.deepEqual(diff.before.slice(0,3),diff.after.slice(0,3))
  assert.equal(diff.before[3].at,4)
  assert.equal(diff.after[3].at,1)
  assert.throws(()=>fork(run,0,4))
  fork(run,1,2)
  assert.equal(compare(e,run,2).difference,null)
})

test('Signal bands, evidence preview and a finite lock work independently of the target', () => {
  const e = signal({level:0,seed:3})
  assert.deepEqual(e.partitions(e.start,40),[13,36,32])
  let s = e.start
  for (const site of [0,12,36,71,80,80]) {
    const preview = e.partitions(s,site)
    const after = e.play(s,site)
    assert.equal(preview[after.scans.at(-1).band],after.candidates.length)
    assert.ok(after.candidates.includes(e.target))
    s = after
  }
  assert.throws(()=>e.play(s,1))
  assert.throws(()=>e.play(s,162))
  assert.equal(e.won(e.play(s,81+e.target)),true)
  assert.equal(e.won(e.play(s,81+(e.target+1)%81)),false)
  assert.deepEqual(e.recommend(e.start),signal({level:0,seed:4242}).recommend(e.start))
})

test('Evidence-only scan advice isolates all 81 clear and all 810 single-error configurations', () => {
  for (const level of [0,1]) {
    const cases = new Set()
    for (let j=0;j<20000 && cases.size < (level ? 810 : 81);j++) {
      const e = signal({level,seed:seedAt(j)})
      // Six probes at the same place uniquely expose error index and offset.
      const signature = [e.target,...state(e,[0,0,0,0,0,0]).scans.map(r=>r.band)].join()
      if (cases.has(signature)) continue
      cases.add(signature)
      let s = e.start
      while (s.scans.length<e.budget && s.candidates.length>1) {
        const {site} = e.recommend(s)
        const sizes = e.partitions(s,site)
        s = e.play(s,site)
        assert.equal(sizes[s.scans.at(-1).band],s.candidates.length)
      }
      assert.deepEqual(s.candidates,[e.target])
    }
    assert.equal(cases.size,level ? 810 : cells.length)
  }
})

test('Interference, target and outcomes survive timeline serialization and rewind', () => {
  const data = empty(), run = createRun('signal',1,917)
  data.runs.push(run)
  const moves = [5,12,19,2,1,45,33,105]
  pathOf(run).moves.push(...moves)
  fork(run,0,1)
  pathOf(run).moves.push(...moves.slice(1))
  const copy = parseFile(JSON.stringify(data))
  const e = engine(copy,copy.runs[0])
  assert.deepEqual(trace(e,moves),replay(engine(data,run),pathOf(run)))
  assert.equal(compare(e,copy.runs[0],1).difference,null)
})

test('Memory uses fresh items, detects transposition, supports rehearsal, repair and unaided retrieval', () => {
  const e = memory({seed:303,level:0,custom:null})
  assert.equal(new Set([...e.baseline,...e.list]).size,16)
  const swapped = [...e.list]
  ;[swapped[1],swapped[3]] = [swapped[3],swapped[1]]
  const initial = ['hide',blanks,'learn',1,0,0,0,0,0,0,0]
  assert.equal(state(e,initial).phase,'walk')
  const history = trace(e,[...initial,'ready',swapped])
  const s = history.at(-1)
  assert.equal(s.phase,'repair')
  assert.equal(s.attempts[0].count,6)
  assert.match(e.mentor(s,history).note,/2 items/)
  assert.equal(s.scenes[0],1)
  assert.equal(e.won(e.play(e.play(s,'retry'),e.list.map(w=>' '+w.toUpperCase()))),true)
  assert.throws(()=>state(e,['hide',['not eight']]))
  assert.throws(()=>state(e,['learn']))
})

test('The example JSON has reachable success, failure, resource exhaustion and distinct winning strategies', () => {
  const e = expedition(validatePack(market))
  assert.deepEqual(e.best(e.start),{choice:'Rent the fitted gate stall',wins:2,losses:59})
  const end = state(e,[0,0,0,0,1])
  assert.deepEqual(end.stats,[63,0,55])
  assert.ok(e.won(end))
  assert.ok(e.won(state(e,[0,2,1,0,0])))
  const failure = state(e,[1,0,0])
  assert.ok(e.done(failure) && !e.won(failure))
  assert.throws(()=>state(e,[1,0,0,0]))
})

test('JSON content has no executable fields and may only express bounded, nontrivial scenarios', () => {
  for (const change of [
    p=>p.id='signal', p=>p.version=99, p=>p.script='alert(0)',
    p=>p.stages[0].choices[0].delta[0]='-5',p=>p.resources[0].goal=900,
    p=>p.stages[0].choices[0].onClick='launch()', p=>p.stages[0].choices.pop(),
    p=>p.stages[0].choices[0].delta.pop(),p=>p.stages.push(...p.stages),
    p=>p.resources.forEach(r=>{r.goal=0;r.initial=500})
  ]) assert.throws(()=>parseFile(JSON.stringify(mutate(market,change))))
  assert.equal(esc('<button onclick="x">'), '&lt;button onclick=&quot;x&quot;&gt;')
  assert.throws(()=>parseFile('not json'))
  assert.throws(()=>parseFile(' '.repeat(1500001)))
  assert.throws(()=>parseFile('null'))
})

function fakeStorage() {
  const db = new Map()
  return {getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}
}
function populated() {
  const data = empty()
  const puzzle = createRun('crossing',0,14)
  pathOf(puzzle).moves.push(1,2,1)
  fork(puzzle,0,2)
  pathOf(puzzle).moves.push(4)
  const recall = createRun('memory',1,56,'A B C D E F G H'.split(' '))
  pathOf(recall).moves.push(0,0,1,1,1,0,1,0,'ready')
  pathOf(recall).draft = ['a',...blanks.slice(1)]
  data.packs.push(market)
  data.runs.push(puzzle,recall,createRun(market.id,0,42))
  return data
}

test('Backup restores imported content, in-progress forks and partially typed recall, then recovers the previous save', () => {
  const storage = fakeStorage()
  const data = validate(populated())
  save(storage,empty())
  restore(storage,JSON.parse(JSON.stringify(data)))
  assert.deepEqual(load(storage).data,data)
  const prior = JSON.parse(storage.getItem(recoveryKey))
  assert.deepEqual(prior,empty())
  restore(storage,prior)
  assert.deepEqual(load(storage).data,empty())
  assert.deepEqual(JSON.parse(storage.getItem(recoveryKey)),data)
})

test('Tampered histories and unknown versions fail before replacing anything', () => {
  const storage = fakeStorage()
  const data = populated()
  save(storage,data)
  for (const change of [
    d=>d.version=2,d=>d.runs[0].paths[1].moves[0]=3,d=>d.runs[0].paths[1].moves[2]=5,
    d=>d.runs[0].paths[1].from=[1,2],d=>d.runs[0].paths[0].moves[0]=null,
    d=>d.runs[0].seed=1.1,d=>d.runs[1].custom[2]='A',d=>pathOf(d.runs[1]).draft=[2],
    d=>d.runs[1].active=-1,d=>d.packs.push(market),d=>d.packs.pop(),d=>d.runs[0].kind='__proto__'
  ]) {
    assert.throws(()=>restore(storage,mutate(data,change)))
    assert.deepEqual(load(storage).data,data)
    assert.equal(storage.getItem(recoveryKey),null)
  }
})

test('Unreadable primary save falls back to the last valid state, then to the pre-import archive', () => {
  const storage = fakeStorage(), data = populated()
  save(storage,data)
  restore(storage,empty())
  storage.setItem(key,'{')
  assert.deepEqual(load(storage),{data,damaged:true})
  storage.setItem(previousKey,'null')
  assert.deepEqual(load(storage),{data,damaged:true})
  storage.setItem(recoveryKey,'[]')
  assert.deepEqual(load(storage),{data:empty(),damaged:true})
})
