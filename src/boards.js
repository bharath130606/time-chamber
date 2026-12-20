import { btn, esc, icon, link, para } from './ui.js'
import { stops } from './crossing.js'
import { bands, cells, coordinate } from './signal.js'
import { landmarks } from './memory.js'

const stat = (label, value) => `<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`
const move = (n, label, primary = false) => btn('move:' + n, label, primary ? 'primary' : '')

export function instructions(e, run) {
  switch (run.kind) {
    case 'crossing': return [
      `Get all ${e.total} hikers back to Base within ${e.limit} hours. Choose a connected stop to drive there.`,
      `Your rover automatically picks up as many hikers as will fit (${e.capacity} seats). Return to Base to drop them off. You can visit empty camps and drive both ways.`,
      'Road labels give travel time. An orange deadline is the latest hour you can arrive on that bridge, in either direction. Other roads stay open until the rescue ends.'
    ]
    case 'memory': return [
      'Recall eight items in order. Use the objects in the room to hold their places.',
      'Try the first list unaided. For the next list, picture each item interacting with its landmark. The more ridiculous the image, the easier it can be to retrieve.',
      'Enter items from memory in the same order. Capitalization and outer spaces don’t matter. You can leave gaps. Spelling counts.'
    ]
    case 'signal': return [
      `Find the hidden transmitter. You have ${e.budget} scans and one final lock.`,
      'Select any square, then scan. Distance is measured in a straight line between square centres. A strong reading means up to 2 squares away, faint means over 2 through 4, silent means farther than 4.',
      e.storm ? 'Up to one scan can give a false reading. Eliminate a site only after two contradictions. A dot marks sites with none. You may repeat a scan.' :
        'Lit squares still fit every reading. You can scan anywhere, even in a ruled-out area. When you have enough evidence, select your target and lock on.'
    ]
    default: return [e.pack.brief, 'Finish at or above each target. A negative balance immediately ends the run.']
  }
}

function mapGraphic(e, s, compact = false) {
  const points = compact ? [[55,211],[202,56],[416,56],[202,366],[416,366]] : [[64,160],[274,56],[545,56],[274,264],[545,264]]
  const options = e.options(s)
  const roads = e.roads.map(([a,b,cost,by]) => {
    const [x,y] = points[a], [u,v] = points[b]
    const shut = by && by < s.time + cost
    const open = !shut && [a,b].includes(s.at) && s.time + cost <= e.limit
    const caption = shut ? 'Closed' : cost + ' h' + (by ? ' · by ' + by : '')
    const width = by ? 102 : 52
    return `<g class="road ${shut ? 'shut' : open ? 'open' : ''}">
      <line x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>
      <g transform="translate(${(x+u)/2} ${(y+v)/2})" class="${by ? 'bridge' : ''}">
        <rect x="${-width/2}" y="-15" width="${width}" height="30" rx="9"/>
        <text y="6">${caption}</text>
      </g></g>`
  }).join('')
  const camps = points.map(([x,y], i) => `<g transform="translate(${x} ${y})" ${!e.done(s) && options.some(o => o.to === i) ? 'data-do="move:'+i+'"' : ''} class="stop ${i === s.at ? 'here' : ''}">
    <rect x="-53" y="-34" width="106" height="68" rx="13"/>
    <text y="-6">${stops[i]}</text><text class="sub" y="18">${i === 0 ? s.safe + ' safe' : s.left[i] + ' waiting'}</text>
    ${i === s.at ? '<circle cx="0" cy="-34" r="7"/>' : ''}</g>`).join('')
  return `<div class="map ${compact ? 'compact' : 'wide'}"><svg viewBox="${compact ? '0 0 471 422' : '0 0 610 320'}" role="img" aria-label="${esc('Rover at ' + stops[s.at] + '. ' + s.left.slice(1).map((n,i) => stops[i+1] + ' ' + n + ' waiting').join(', ') + '. ' + e.roads.map(([a,b,cost,by]) => stops[a] + ' to ' + stops[b] + ' ' + cost + ' h' + (by ? ' by hour ' + by : '')).join('. '))}">
    <path fill="none" stroke="#cee8e6" stroke-width="39" transform="${compact?'scale(.75 1.36)':'scale(1)'}" d="M180-10C137 33 212 124 297 125S457-2 440 71 89 270 120 335"/>
    ${roads}${camps}</svg></div>`
}

function valley(e,s) {
  const options = e.options(s)
  return `<div class="stats">${stat('Safe at Base', s.safe + ' / ' + e.total)}${stat('Aboard', s.on + ' / ' + e.capacity)}${stat('Hour', s.time + ' / ' + e.limit)}</div>
    ${mapGraphic(e,s)}${mapGraphic(e,s,true)}
    <p class="caption">Orange bridges must be crossed by the hour shown.</p>
    ${e.done(s) ? '' : `<h3>Drive from ${stops[s.at]}</h3><div class="row options">${options.map(o => move(o.to, `${stops[o.to]} <small>${o.cost} h</small> ${icon('right',16)}`)).join('')}</div>`}`
}

function recallForm(run) {
  return `<form id="recall" autocomplete="off">
    <div class="recall-inputs">${landmarks.map((_, i) => `<label><span>${i+1}</span>
      <input name="word" maxlength="40" aria-label="Item ${i+1}" spellcheck="false" value="${esc(run.paths[run.active].draft?.[i] || '')}"></label>`).join('')}</div>
    <button type="submit" class="primary">Check recall ${icon('right')}</button></form>`
}
function results(list, result, e, s) {
  return `<ol class="results">${list.map((word, i) => {
    const correct = result.correct[i]
    return `<li class="${correct ? 'ok' : ''}"><span>${i+1}</span><div><b>${esc(word)}</b>
      ${correct ? icon('check', 16) : '<small>' + (result.values[i] ? 'You wrote “' + esc(result.values[i]) + '”' : 'Left blank') + '</small>'}
      ${!correct && s.phase === 'repair' ? para(landmarks[i][0] + ' · ' + e.image(i,s.scenes[i])) : ''}</div></li>`
  }).join('')}</ol>`
}
function room(e, s, run, ui) {
  const scene = (i, rehearse = false) => `<div class="scene">
    <img src="./art/room.svg" alt="A room with a door, clock, shelf, lamp, desk, chair, window and plant">
    ${landmarks.map(([name,x,y],j) => {
      const attrs = `style="left:${x}%;top:${y}%" title="${name}"`
      const css = 'pin ' + (j === i ? 'focus' : j < s.index ? 'placed' : '')
      return rehearse ? btn('revisit:'+j,j+1,css,attrs+' aria-label="'+name+'"') :
        `<span class="${css}" ${attrs}>${j+1}</span>`
    }).join('')}</div>`
  switch (s.phase) {
    case 'study':
      return `<h2>First, try it your way</h2>${para('Memorize these words in order. Take as long as you like, then hide the list and type what you remember.')}
        <ol class="words">${e.baseline.map((w,i) => `<li><small>${i+1}</small>${esc(w)}</li>`).join('')}</ol>
        ${move('hide','Hide list & recall ' + icon('right'),true)}`
    case 'recall':
    case 'baseline':
      return `<h2>${s.phase === 'recall' ? 'Walk through the room' : 'What stayed with you?'}</h2>
        ${para('Enter the words in order. Skip gaps if you need to. Spelling counts, capitalization doesn’t.')}
        ${recallForm(run)}`
    case 'review':
      return `<h2>${s.base.count} of 8 in order</h2>${para('Now try a new list. This time you’ll place each word in a room, then revisit each spot in your mind.')}
        ${results(e.baseline,s.base,e,s)}${move('learn','Build the route ' + icon('right'),true)}`
    case 'place': {
      const i = s.index
      return `${scene(i)}
        <small>Stop ${i+1} of 8 · ${landmarks[i][0]}</small>
        <h2 class="word">${esc(e.list[i])}</h2>
        ${para(e.image(i, ui.scene))}
        <div class="row">${move(ui.scene, (i < 7 ? 'Place & continue ' : 'Place & rehearse ') + icon('right'),true)}
          ${link('swap',icon('repeat',16) + ' Another image')}</div>`
    }
    case 'walk': {
      const i = ui.revisit
      return `${scene(i,true)}
        <h2>Walk the route once</h2>
        ${para('Picture the object at each stop. Tap a number to revisit an image if you get stuck.')}
        ${i !== null ? '<p><b>'+landmarks[i][0]+'</b> · '+esc(e.image(i,s.scenes[i]))+'</p>' : ''}
        <div class="row">${move('ready','Hide room & recall '+icon('right'),true)}</div>`
    }
    default: {
      const last = s.attempts.at(-1)
      return `<h2>${last.count} of 8 in order</h2>
        ${para(s.phase === 'repair' ? 'Replay the missing images, then hide the answers and try the whole route again.' : 'You can now use the same room with your own list.')}
        ${results(e.list,last,e,s)}
        ${s.phase === 'repair' ? move('retry','Hide & try again ' + icon('repeat'),true) : ''}`
    }
  }
}

function sky(e, s, ui) {
  const selected = ui.site
  const end = e.done(s)
  const last = s.scans.at(-1)
  const n = e.budget - s.scans.length
  const counts = !end && selected !== null && n ? e.partitions(s, selected) : null
  const circle = i => `<svg viewBox="0 0 90 90" class="rings" aria-hidden="true">
    ${[20,40].map(r => `<circle cx="${i%9*10+5}" cy="${Math.floor(i/9)*10+5}" r="${r}"/>`).join('')}</svg>`
  const board = `<div class="grid-frame">
    <div class="letters">${'ABCDEFGHI'.split('').map(c => '<span>'+c+'</span>').join('')}</div>
    <div class="numbers">${cells.slice(0,9).map(c => '<span>'+(c+1)+'</span>').join('')}</div>
    <div class="sky-grid" role="group" aria-label="Scan sites. Use arrow keys to aim.">${cells.map(i => {
      const eligible = s.candidates.includes(i)
      const marker = end && i === e.target ? icon('radio') : (end ? s.lock : selected) === i ? icon('target') :
        s.scans.some(r => r.site === i) ? String(1+s.scans.findLastIndex(r => r.site === i)) : e.storm && !s.errors[i] ? '•' : ''
      return btn('site:'+i, marker, `${eligible ? 'possible' : ''} ${(end ? s.lock : selected) === i ? 'selected' : ''} ${end && i === e.target ? 'target' : ''}`,
        `tabindex="${i === (selected ?? 40) ? 0 : -1}" aria-label="${coordinate(i)}${eligible ? ' possible' : ' excluded'}" ${end ? 'disabled' : ''}`)
    }).join('')}${selected !== null && !end ? circle(selected) : ''}</div></div>`
  return `<div class="stats">${stat('Possible sites', s.candidates.length)}${stat('Scans left',n)}${stat('Last reading',last ? bands[last.band] : '—')}</div>
    <div class="sky">${board}
    <div class="instruments">${end ? '<h3>Source at ' + coordinate(e.target) + '</h3>' :
      `<h3>${selected === null ? 'Select a square' : 'Aim at ' + coordinate(selected)}</h3>
      <p class="caption">${counts ? 'Possible sites left if you read…' : 'Lit sites fit the evidence. You can scan any square.'}</p>
      <div class="band-list">${bands.map((b,i) => `<div>${b} <small>${['≤ 2','> 2 to 4','> 4'][i]}</small><b>${counts ? counts[i] : ''}</b></div>`).join('')}</div>
      <div class="row">${n ? btn('move:'+selected,icon('radio')+' Scan','primary',selected === null ? 'disabled' : '') : ''}
      ${btn('lock',icon('target')+' Lock on','',selected === null ? 'disabled' : '')}</div>`}
      ${s.scans.length ? `<div class="readings">${s.scans.map((r,i) => `<span>${i+1}. ${coordinate(r.site)} · ${bands[r.band]}</span>`).join('')}</div>` : ''}
    </div></div>`
}

function scenario(e,s) {
  const stage = e.pack.stages[s.turn]
  return `<div class="stats">${s.stats.map((n,i) => stat(e.pack.resources[i].name + ' · min ' + e.pack.resources[i].goal,n)).join('')}</div>
    ${e.done(s) ? '' : `<small>Decision ${s.turn+1} of ${e.pack.stages.length}</small>
      <h2>${esc(stage.prompt)}</h2>
      <div class="choices">${stage.choices.map((c,i) => move(i,esc(c.label) + '<small>' +
        esc(c.delta.map((n,j) => n && (n>0?'+':'')+n+' '+e.pack.resources[j].name).filter(Boolean).join(' · ')) + '</small>')).join('')}</div>`}`
}

export function board(e,s,run,ui) {
  if (e.pack) return scenario(e,s)
  if (run.kind === 'crossing') return valley(e,s)
  if (run.kind === 'signal') return sky(e,s,ui)
  return room(e,s,run,ui)
}
