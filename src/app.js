import { engine, library, createRun, pathOf, fork, compare, replay, empty, validate, save, load,
  parseFile, recoveryKey, maxBytes, restore } from './model.js'
import { btn, esc, icon, link, title, para, mentorIcon } from './ui.js'
import { board, instructions } from './boards.js'
import { coordinate } from './signal.js'
import { check } from './util.js'

const $ = selector => document.querySelector(selector)
const main = $('#main')
const dialog = $('dialog')
let data = empty()
let damaged = false
let saved = true
let offlineReady = false
let pending = null
let installPrompt
const resetUI = () => ({ site: null, revisit: null, scene: 0, hint: 0 })
let ui = resetUI()

function notify(message) {
  $('#alert').textContent = message
}
function modal(heading, contents) {
  dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${esc(heading)}</h2>
    ${btn('close',icon('close',20),'square','aria-label="Close"')}</div>
    <div class="dialog-body">${contents}<p id="error" role="alert"></p></div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('button')?.focus()
}
function error(err) {
  const message = err.name === 'QuotaExceededError' ? 'Device storage full. Export a backup before leaving.' : err.message
  if (dialog.open) $('#error').textContent = message
  else modal('Couldn’t complete that action',para(message))
}
function persist() {
  try {
    save(localStorage,data,{ damaged })
    damaged = false
    saved = true
    notify('')
  } catch {
    saved = false
    notify('This change is in memory only. Export from Settings before leaving. Check storage or remove old runs.')
  }
}

function describe(run) {
  const meta = library(data).find(c => c.id === run.kind)
  const e = engine(data,run)
  const history = replay(e,pathOf(run))
  const s = history.at(-1)
  return { meta, e, history, s, done: e.done(s), run }
}
// A run's URL must survive deletions of older runs.
const index = () => data.runs.findIndex(r => '#run-' + r.seed === location.hash)
const openRun = i => navigate('#run-' + data.runs[i].seed)
const current = () => describe(data.runs[index()])
const runName = run => (run.custom ? 'Personal list' : library(data).find(c => c.id === run.kind).levels[run.level])
const status = (e,s) => e.done(s) ? (e.won(s) ? 'Completed' : 'Ended') : 'In progress'

function navigate(hash) {
  dialog.close()
  ui = resetUI()
  if (location.hash !== hash) location.hash = hash
  else render(true)
}
function start(kind, level = 0, custom = null) {
  let id
  do { id = crypto.getRandomValues(new Uint32Array(1))[0] } while (data.runs.some(r => r.seed === id))
  const run = createRun(kind, level, id, custom)
  validate({ ...data, runs: [run] })
  data.runs.push(run)
  persist()
  openRun(data.runs.length-1)
}

function topBar(history) {
  const tab = (name, symbol, label, selected) => `<a href="#${name}" ${selected ? 'aria-current="page"' : ''}>${icon(symbol)} ${label}</a>`
  $('#bar').innerHTML = `<div class="wrap">
    <a class="brand" href="#chambers"><img src="./art/mark.svg" width="35" height="35" alt="">Time Chamber</a>
    <nav>${tab('chambers','grid','Chambers',!history)}${tab('timelines','time','Timelines',history)}</nav>
    <div class="tools"><span class="saved ${saved?'':'warning'}">${saved ? 'Saved locally' : 'Not saved'}</span>
      ${btn('settings',icon('gear',21),'square','aria-label="Settings" title="Settings"')}</div></div>`
}

function home() {
  const active = data.runs.findLast(r => !describe(r).done)
  const last = active || data.runs.at(-1)
  let advice = 'Bharath, I’d start with <b>The Last Crossing</b>. Make your first move without a hint. We can always rewind it together.'
  if (last) {
    const { meta,e,s,history } = describe(last)
    advice = '<b>' + esc(meta.title) + '</b> · ' + esc(e.mentor(s,history).note)
  }
  const cards = library(data).map(c => {
    const i = data.runs.findLastIndex(r => r.kind === c.id && !describe(r).done)
    const previous = data.runs.some(r => r.kind === c.id)
    const progress = i === -1 ? null : describe(data.runs[i])
    const resume = i !== -1
    const action = resume ? 'open:'+i : previous ? 'again:'+c.id : 'start:'+c.id
    const label = resume ? 'Resume' : previous ? 'Play again' : 'Enter chamber'
    return `<article class="card ${c.image || 'pack'}">
      ${c.image ? `<img src="./art/${c.image}.svg" alt="" width="800" height="420">` : '<div class="pack-art">'+icon('box',64)+'</div>'}
      <div class="card-body">${title(c.icon,c.category)}<h2>${esc(c.title)}</h2>
        ${para(resume ? runName(data.runs[i]) + ' · ' + progress.e.summary(progress.s) : c.description)}
        <div class="card-bottom">${btn(action,label + icon('right',17),'primary')}
          ${resume ? link('again:'+c.id,'New run') : `<span class="duration">${icon('clock',16)}${esc(c.time)}</span>`}</div>
      </div></article>`
  }).join('')
  return `<div class="page-title"><div><h1>Training chambers</h1><p>Choose a challenge. You can rewind any decision and explore a different outcome.</p></div>
    ${btn('import',icon('upload',17)+'Import chamber','import','aria-label="Import chamber" title="Import chamber"')}</div>
    <section class="cards" aria-label="Chambers">${cards}</section>
    <section class="intro">${mentorIcon}<div><h3>Mentor’s note</h3><p>${advice}</p></div>
      ${link('about','How it works ' + icon('chevron',16))}</section>`
}

function timelines() {
  const items = data.runs.map((run,i) => {
    const {meta,e,s,done} = describe(run)
    return `<article class="run-item">${meta.image ? `<img src="./art/${meta.image}.svg" alt="">` : icon('box',44)}
      <div><small>Run ${i+1} · ${esc(runName(run))} · ${status(e,s)}</small><h3>${esc(meta.title)}</h3>
        <p>${esc(e.summary(s))}</p></div>
      <div class="row">${btn('open:'+i,done ? 'Review' : 'Resume','primary')}
        ${btn('paths:'+i,icon('split')+run.paths.length+(run.paths.length===1?' path':' paths'))}
        ${btn('delete:'+i,icon('trash'),'square','aria-label="Delete run '+ (i+1)+'"')}</div></article>`
  }).reverse().join('')
  return `<div class="page-title"><div><h1>Timelines</h1><p>Resume a run or revisit a decision. Rewinding keeps the original path.</p></div></div>
    ${items || `<section class="empty panel">${icon('split',32)}<h2>No runs yet</h2>
      <p>Enter a chamber to start your first timeline.</p>${btn('home','Explore chambers ' + icon('right'),'primary')}</section>`}`
}

// Surface a specific pattern from earlier attempts, without personal scores.
function previousLesson({run,history,e}) {
  if (history.length > 1) return ''
  const previous = data.runs.slice(0,index()).findLast(r => r.kind === run.kind && describe(r).done)
  if (!previous) return ''
  const old = describe(previous)
  if (run.kind === 'crossing') {
    if (!old.e.won(old.s)) {
      const first = old.history.find(s => old.e.best(s).safe < old.e.total)
      return `Last time, ${first.action} cost you the full rescue. Check the deadlines on this map before repeating that route.`
    }
    return e.limit === old.e.limit && run.level === 0 ? 'You’ve cleared this valley before. Try to do it without leaving any seats empty on a return trip.' :
      'You cleared the last valley. Here, look for the earliest bridge closure before choosing a camp.'
  }
  if (run.kind === 'signal') return old.s.candidates.length > 1 ?
    `You locked with ${old.s.candidates.length} possibilities last time. Try to get down to one before committing.` :
    'You isolated the last signal. Try predicting the worst possible result before each scan.'
  if (run.kind === 'memory') {
    const firstTry = old.history.find(s => s.count === 1)
    const gaps = firstTry.attempts[0].correct.flatMap((ok,i) => ok ? [] : [i+1])
    if (gaps.length) return 'Last time you needed a second look at stops ' + gaps.join(', ') + '. Give those images extra movement.'
    return 'You recalled all eight on your first pass last time. Try another chamber between placing the words and recalling them.'
  }
  return ''
}

function mentorPage(ctx) {
  const {e,s,history,done} = ctx
  const notes = e.mentor(s,history)
  const lastLesson = previousLesson(ctx)
  return `<aside class="mentor panel">
    <div class="row">${mentorIcon}<h3>Your mentor</h3></div>
    <div aria-live="polite">${para(notes.note)}${lastLesson ? para(lastLesson) : ''}
      ${done ? '<h4>Outside the chamber</h4>' + para(notes.transfer) :
        (ui.hint ? para(notes.hint) : '') + (ui.hint === 2 ? para(notes.help) : '')}</div>
    ${!done && ui.hint < 2 ? link('hint',icon('hint') + (ui.hint ? 'A stronger hint' : 'Give me a hint')) : ''}
    ${notes.rewind != null ? '<div>'+link('fork:'+index()+':'+ctx.run.active+':'+notes.rewind,icon('rewind',15)+' Rewind before move '+(notes.rewind+1))+'</div>' : ''}
    </aside>`
}

function differences(e,run,i) {
  const diff = compare(e, run, i)
  if (!diff) return ''
  const {parent,step,before,after,difference} = diff
  const line = (path,states) => {
    const state = states[difference]
    let note = ''
    if (e.roads) note = ' · at most ' + e.best(state).safe + ' can get home'
    if (e.image && state.index > 0 && state.action.startsWith('Stop')) {
      note = ' · image ' + (state.scenes.at(-1) ? 'B' : 'A')
    }
    if (e.pack) note = e.best(state).wins ? ' · goal reachable' : ' · goal out of reach'
    return `<div><b>Path ${path+1} · ${esc(state.action)}</b>
      ${para(e.summary(state)+note)}<small>${status(e,states.at(-1))} · ${esc(e.summary(states.at(-1)))}</small></div>`
  }
  return `<div class="compare">${difference ?
    `<h3>First difference · move ${difference}</h3>${line(parent,before)}${line(i,after)}` :
    para('Branched from path '+(parent+1)+' after '+step+' moves. Choose a different action to compare the paths.')}</div>`
}

function playPage(ctx) {
  const {meta,e,history,s,run,done} = ctx
  const [goal,...rules] = instructions(e,run)
  const n = history.length - 1
  const result = e.won(s) ? { crossing:'Everyone is safe', signal:'Signal located', memory:'Route recalled' }[run.kind] || 'All targets met' :
    { crossing:'Rescue ended', signal:'Lock missed' }[run.kind] || 'Target missed'
  const forked = pathOf(run).from
  return `<div class="play-title"><a href="#chambers">${icon('back',16)} Chambers</a>
    <div class="row">
    ${n ? btn('rewind', icon('rewind',15) + ' Rewind') : ''}
    ${btn('paths:'+index(),icon('split',16)+' Path '+(run.active+1)+icon('down',14))}</div></div>
    <div class="mission"><h1>${esc(meta.title)}</h1>${title(meta.icon,runName(run))}</div>
    <p class="goal">${esc(goal)} ${link('rules','How to play')}</p>
    <div class="play-grid">
      <section class="panel board ${meta.image || 'pack'}">
        ${done ? `<div class="outcome ${e.won(s)?'success':''}"><div><h2>${esc(result)}</h2>
          ${para(s.detail)}</div>${btn('again:'+run.kind,'New run '+icon('right'),'primary')}</div>` :
          s.detail && run.kind !== 'memory' ? `<div class="feedback" role="status"><b>${esc(s.action)}</b> ${esc(s.detail)}</div>` : ''}
        ${board(e,s,run,ui)}
        ${done ? `<div class="end-row">${btn('rewind',icon('rewind')+' Try another path')}${link('home','Back to chambers')}</div>` : ''}
      </section>
      <div class="side">${mentorPage(ctx)}
      ${forked ? `<div class="panel inset">${differences(e,run,run.active)}</div>` : ''}
      ${done ? '' : `<details class="panel inset" ${run.kind==='crossing'||e.pack?'open':''}>
        <summary>Rules</summary>${rules.map(para).join('')}</details>`}
      </div>
    </div>`
}

function render(scroll = false) {
  const history = location.hash === '#timelines'
  topBar(history)
  const run = data.runs[index()]
  document.title = (run ? describe(run).meta.title : history ? 'Timelines' : 'Chambers') + ' · Time Chamber'
  main.innerHTML = run ? playPage(current()) : history ? timelines() : home()
  if (scroll) window.scrollTo(0,0)
}

function showPaths(i, p = data.runs[i].active) {
  const run = data.runs[i]
  const e = engine(data,run)
  const states = replay(e, run.paths[p])
  const tabs = run.paths.map((path,j) => btn(`view:${i}:${j}`,'Path '+(j+1),p===j?'primary':'' )).join('')
  const rows = states.map((s,j) => `<li><div><b>${j ? j+'. '+esc(s.action) : 'Start'}</b>
    ${s.detail ? para(s.detail) : ''}<small>${esc(e.summary(s))}</small></div>
    ${j < states.length-1 ? btn(`fork:${i}:${p}:${j}`,icon('rewind',14)+' Rewind here') : ''}</li>`).join('')
  modal('Decision timeline',`<div class="row">${tabs}</div>
    <p>Rewind from any point to try a different next move. Both paths stay here.</p>
    ${differences(e,run,p)}<ol class="events">${rows}</ol>
    ${btn(`use:${i}:${p}`,'Open path '+(p+1)+icon('right'),'primary')}`)
}

function showNew(kind) {
  const labels = {
    crossing: ['Original valley','New valley · different loads and deadlines'],
    signal: ['Clear sky · new location','Interference · one reading may lie'],
    memory: ['First recall & guided route','Fresh list · skip first recall']
  }[kind] || ['Restart scenario']
  const prior = kind === 'memory' ? data.runs.findLastIndex(r => r.kind === kind && describe(r).done) : -1
  const coldRecall = prior === -1 ? '' : btn('cold:'+prior,'Recall the last list without seeing it '+icon('repeat'))
  modal('New run',`<p>Previous runs stay in Timelines.</p><div class="choices">
    ${labels.map((v,i) => btn('start:'+kind+':'+i, v + icon('right'))).join('')}
    ${kind === 'memory' ? btn('custom','Use my own list ' + icon('right')) + coldRecall : ''}</div>`)
}

function settings() {
  let recovery
  try { recovery = localStorage.getItem(recoveryKey) } catch { /* storage unavailable */ }
  modal('Settings',`
    <h3>On this device</h3>
    ${para(offlineReady ? 'Ready offline. The browser has cached all three chambers.' : 'Offline cache not confirmed. Keep this tab online until the first load finishes.')}
    ${installPrompt ? btn('install','Install Time Chamber') : para('To install, use Install app or Add to Home Screen in a supported browser.')}
    <h3>Backups</h3><p>Your runs and imported chambers live only in this browser. Save a copy before clearing site data or switching devices.</p>
    <div class="row">${btn('export',icon('download')+' Export backup','primary')}${btn('restore','Restore backup')}
    ${recovery ? btn('recover','Recover before last restore') : ''}</div>
    <h3>Chambers</h3><div class="row">${btn('import',icon('upload')+' Import chamber')}${link('about','How it works')}</div>`)
}

function previewBackup(value) {
  pending = validate(value)
  modal('Restore backup?',`<p>This replaces local history with ${value.runs.length} runs and ${value.packs.length} imported chambers. Your current data will be kept as a recovery copy.</p>
    <div class="row">${btn('confirm','Restore now','primary')}${btn('close','Cancel')}</div>`)
}
function download() {
  const a = document.createElement('a')
  const file = new Blob([JSON.stringify(data)],{type:'application/json'})
  a.href = URL.createObjectURL(file)
  a.download = 'time-chamber-v1-' + new Date().toISOString().slice(0,10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href),1000)
}

$('#file').addEventListener('change', async event => {
  const [file] = event.target.files
  if (!file) return
  try {
    check(file.size <= maxBytes, 'Choose a JSON file under 1.5 MB.')
    const value = parseFile(await file.text())
    if (value.format === 'chamber') {
      check(!data.packs.some(p => p.id === value.id), 'That chamber is already in your library.')
      pending = value
      modal('Import chamber?', `<h3>${esc(value.title)}</h3>${para(value.description)}
        <p>${value.stages.length} decisions · ${value.resources.length} resources</p>
        ${btn('add','Add to chambers','primary')}`)
    } else previewBackup(value)
  } catch (err) { error(err) }
  event.target.value = ''
})

function decide(move) {
  const {run,e,s} = current()
  e.play(s, move)
  pathOf(run).moves.push(move)
  pathOf(run).draft = null
  persist()
  ui = resetUI()
  dialog.close()
  render()
  if ($('.board').getBoundingClientRect().top < 0) $('.board').scrollIntoView({block:'start'})
}

async function act(command) {
  const [action,a,b,c] = command.split(':')
  switch (action) {
    case 'home': navigate('#chambers'); break
    case 'settings': settings(); break
    case 'about':
      modal('How it works',`<h3>Try a move first</h3>
        <p>Each chamber gives you a problem to solve. There’s no countdown. In the valley, the clock moves only when you drive.</p>
        <h3>Learn from the result</h3><p>Your mentor uses the rules, your decisions and local solvers. It can identify a missed connection or suggest a better experiment. Ask for a hint when you want one.</p>
        <h3>Change one decision</h3><p>Open Rewind and choose the point before that decision. Your new path uses the same starting conditions. Compare paths in Timelines, even after a run ends.</p>
        <p>Everything runs on your device. The mentor has no chat service or external AI.</p>${btn('close','Got it','primary')}`)
      break
    case 'install':
      await installPrompt.prompt()
      installPrompt = null
      if (dialog.open) settings()
      break
    case 'import':
      modal('Import chamber',`<p>Add a version 1 chamber JSON file. Imported scenarios use fixed resource rules and run locally.</p>
        <div class="row">${btn('choose','Choose JSON file','primary')}
        <a class="link" href="./examples/night-market.json" download>Download example ${icon('download',16)}</a></div>`)
      break
    case 'choose': case 'restore': $('#file').click(); break
    case 'add': {
      const updated = { ...data, packs: [...data.packs,pending] }
      validate(updated)
      save(localStorage,updated,{damaged})
      data = updated
      saved = true
      damaged = false
      navigate('#chambers')
      requestAnimationFrame(() => main.querySelector('.card:last-child')?.scrollIntoView({block:'nearest'}))
      break
    }
    case 'recover': previewBackup(JSON.parse(localStorage.getItem(recoveryKey))); break
    case 'confirm':
      data = restore(localStorage,pending,damaged)
      saved = true
      damaged = false
      notify('Backup restored.')
      navigate('#chambers')
      break
    case 'export': download(); break
    case 'again': showNew(a); break
    case 'custom':
      modal('Your own list',`<p>Use eight different items, one per line. Keep each under 41 characters.</p>
        <form id="custom"><textarea rows="8" aria-label="Eight items" required></textarea>
        <button class="primary">Build the route ${icon('right')}</button></form>`)
      break
    case 'cold': {
      const run = data.runs[a]
      const step = pathOf(run).moves.indexOf('ready') + 1
      fork(run, run.active, step)
      persist()
      openRun(a)
      break
    }
    case 'start': start(a,Number(b||0)); break
    case 'open': openRun(a); break
    case 'rules': modal('How to play', instructions(current().e,current().run).map(para).join('')); break
    case 'close': dialog.close(); break
    case 'move': decide(/^\d+$/.test(a) ? Number(a) : a); break
    case 'hint':
      ui.hint++
      render()
      $('.mentor').scrollIntoView({block:'nearest'})
      break
    case 'swap': ui.scene = 1-ui.scene; render(); break
    case 'revisit': ui.revisit = Number(a); render(); break
    case 'site':
      ui.site = Number(a)
      render()
      main.querySelector(`[data-do="site:${a}"]`).focus({preventScroll:true})
      break
    case 'lock':
      modal('Lock on '+coordinate(ui.site)+'?',`<p>This ends the search. You can still rewind it later.</p>
        <div class="row">${btn('move:'+(81+ui.site),'Confirm lock','primary')}${btn('close','Keep looking')}</div>`)
      break
    case 'paths': showPaths(Number(a)); break
    case 'view': showPaths(Number(a),Number(b)); break
    case 'rewind': showPaths(index()); break
    case 'fork': case 'use': {
      const run = data.runs[a]
      if (action === 'fork') fork(run, Number(b), Number(c))
      else run.active = Number(b)
      persist()
      openRun(a)
      break
    }
    case 'delete':
      modal('Delete this run?',`<p>All paths in this run will be removed. Export a backup first if you might need them.</p>
        <div class="row">${btn('remove:'+a,'Delete run','primary')}${btn('close','Cancel')}</div>`)
      break
    case 'remove':
      data.runs.splice(Number(a),1)
      persist()
      dialog.close()
      render()
      break
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-do]')
  if (button) act(button.dataset.do).catch(error)
})
// A single tab stop for the 81 scan sites. Arrow keys preview a site without
// spending a scan. The same buttons work by touch or pointer.
document.addEventListener('keydown', event => {
  if (!event.target.matches('.sky-grid button')) return
  const site = Number(event.target.dataset.do.split(':')[1])
  const next = { ArrowUp: site-9, ArrowDown: site+9,
    ArrowLeft: site%9 ? site-1 : site, ArrowRight: site%9 === 8 ? site : site+1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  if (next >= 0 && next < 81) act('site:'+next).catch(error)
})
document.addEventListener('input', event => {
  if (event.target.name === 'word') {
    pathOf(data.runs[index()]).draft = new FormData($('#recall')).getAll('word')
    const before = saved
    persist()
    if (saved !== before) topBar(false)
  }
})
document.addEventListener('submit', event => {
  event.preventDefault()
  try {
    if (event.target.id === 'custom') start('memory',1,$('textarea').value.trim().split('\n').map(s => s.trim()))
    else decide(new FormData(event.target).getAll('word'))
  } catch (err) { error(err) }
})
window.addEventListener('hashchange', () => {
  dialog.close()
  ui = resetUI()
  render(true)
})
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  installPrompt = e
  if (dialog.open && $('#dialog-title').textContent === 'Settings') settings()
})

try {
  const result = load(localStorage)
  data = result.data
  damaged = result.damaged
  if (damaged) notify('A local save was unreadable. Loaded the latest usable copy. You can restore a backup in Settings.')
} catch {
  saved = false
  notify('Storage unavailable. Export before closing this tab.')
}
render()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => {
      offlineReady = true
      if (dialog.open && $('#dialog-title').textContent === 'Settings') settings()
    })
    .catch(() => notify('Offline cache unavailable. Reconnect and reload to try again.'))
}
