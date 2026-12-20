import { random, shuffle, check, integer } from './util.js'

export const landmarks = [
  ['Door', 11, 43, 'is wedged in the door. Hear the hinges squeak.', 'bursts through the door in a cloud of splinters.'],
  ['Clock', 34, 17, 'swings from the minute hand like a pendulum.', 'spins so fast it flings the clock hands off.'],
  ['Shelf', 29, 64, 'crushes the books. Feel the shelf buckle.', 'makes a tiny nest between two books.'],
  ['Lamp', 55, 42, 'glows inside the lampshade, too bright to touch.', 'dangles from the lamp cord and pulls it down.'],
  ['Desk', 53, 66, 'leaps off the open page and onto your face.', 'skates across the desk, leaving a trail of ink.'],
  ['Chair', 67, 70, 'bounces on the seat. Hear the springs pop.', 'grows so big the chair tips over backwards.'],
  ['Window', 81, 26, 'taps against the glass, demanding to come in.', 'melts into a sticky streak across the glass.'],
  ['Plant', 90, 71, 'sprouts from the soil and shakes off the dirt.', 'eats every leaf with a deafening crunch.']
]
const words = ('anchor apple arrow balloon banana bell bicycle boot bottle bridge brush bucket button candle carrot castle chain cheese cherry compass crown cup diamond drum eagle feather fish flag flower fork frog guitar hammer hat helmet honey key kite ladder lemon lion magnet mask mirror moon mouse mushroom needle onion orange owl paint panda piano pillow pineapple pizza rabbit radio ring rocket rose sailboat sandwich scarf shell shoe snake sock spoon star suitcase sword telephone tiger tomato train turtle umbrella violin volcano watch watermelon whale wheel whistle windowpane wrench zebra').split(' ')
export const answers = values => Array.isArray(values) && values.length === 8 &&
  values.every(v => typeof v === 'string' && v.length <= 40 && !/[\u0000-\u001f]/.test(v))
const normalize = v => v.trim().toLowerCase().normalize('NFC')

export function memory(run) {
  const deck = shuffle(words, random(run.seed))
  const baseline = deck.slice(0, 8)
  const list = run.custom ?? deck.slice(8, 16)
  const start = { phase: run.level ? 'place' : 'study', index: 0, scenes: [], attempts: [], count: 0, base: null }
  function score(values, expected) {
    check(answers(values))
    const actual = values.map(normalize)
    const correct = expected.map((word, i) => normalize(word) === actual[i])
    const misplaced = expected.map((word, i) => !correct[i] && actual.includes(normalize(word)))
    return { values, correct, misplaced, count: correct.filter(Boolean).length }
  }
  function play(s, move) {
    if (s.phase === 'study') {
      check(move === 'hide')
      return { ...s, phase: 'baseline', action: 'Hide the first list', detail: 'Ready for unaided recall.' }
    }
    if (s.phase === 'baseline') {
      const base = score(move, baseline)
      return { ...s, base, phase: 'review', action: 'First recall', detail: `${base.count}/8 in order without the room.` }
    }
    if (s.phase === 'review') {
      check(move === 'learn')
      return { ...s, phase: 'place', action: 'Use a memory palace', detail: 'A fresh list on the same eight-stop route.' }
    }
    if (s.phase === 'place') {
      check(integer(move, 0, 1))
      const index = s.index + 1
      return { ...s, scenes: [...s.scenes, move], index, phase: index === 8 ? 'walk' : 'place',
        action: `Stop ${index} · ${landmarks[s.index][0]}`, detail: 'Image placed.' }
    }
    if (s.phase === 'walk') {
      check(move === 'ready')
      return { ...s, phase: 'recall', action: 'Hide the room', detail: 'Ready for unaided recall.' }
    }
    if (s.phase === 'repair') {
      check(move === 'retry')
      return { ...s, phase: 'recall', action: 'Walk the route again', detail: 'Images hidden.' }
    }
    check(s.phase === 'recall')
    const result = score(move, list)
    return { ...s, phase: result.count === 8 ? 'finish' : 'repair', attempts: [...s.attempts.slice(-1), result], count: s.count + 1,
      action: 'Recall the route', detail: `${result.count}/8 in the right position.` }
  }

  const image = (i, scene) => `The ${list[i]} ${landmarks[i][scene + 3]}`
  function mentor(s) {
    const result = s.attempts.at(-1) || s.base
    const gap = result?.correct.indexOf(false)
    const misplaced = result?.misplaced.filter(Boolean).length
    const notes = {
      study: 'Start with your usual method. Notice which items vanish when you look away. We’ll use that gap in a minute.',
      baseline: 'Enter what you remember. Skip a position if it’s blank. Even a partial attempt gives us a starting point.',
      review: s.base?.count === 8 ? 'All eight in order. Now build a route you can revisit after a delay.' :
        `${misplaced ? 'You remembered ' + misplaced + ' more out of order.' : 'The first gap was at position ' + (gap + 1) + '.'} Give each new word a fixed address in a familiar room.`,
      place: s.index === 0 ? 'Picture yourself walking from left to right. Imagine the word doing something impossible at the highlighted stop. Hold the image until you can see it.' :
        s.index === 7 ? 'Before you hide the room, walk the whole route in your head. Can you see something happen at each stop?' :
        `Connect this image to the previous stop, the ${landmarks[s.index - 1]?.[0].toLowerCase()}. Add sound or movement if it feels flat.`,
      walk: 'Test the link both ways. Can you picture the object from the place and the place from the object?',
      recall: 'Walk through the room in your mind. At each stop, ask what happened there. Skip a blank and come back from the other direction.',
      repair: `${misplaced ? misplaced + (misplaced === 1 ? ' item' : ' items') + ' came back in the wrong place. ' : ''}Rebuild stop ${gap + 1} first. ${s.attempts.length > 1 && !s.attempts.at(-2).correct[gap] ? 'It slipped twice. Swap the action in your mind and exaggerate it.' : 'Make the object change its surroundings.'}`,
      finish: `You retrieved all eight in order${s.base ? ' after getting ' + s.base.count + '/8 on a different list' : ''}. Try recalling this route again over breakfast tomorrow.`
    }
    return { note: notes[s.phase],
      hint: 'Your route is door → clock → shelf → lamp → desk → chair → window → plant. Say each place first, then retrieve its object.',
      help: 'Try a real place you know well. Start at the entrance, move clockwise, and always use the same order. One object per stop.',
      transfer: 'Ask someone to name eight objects. Place one at each stop as you listen, then say them back in order. Try going backwards too.' }
  }
  return { start, list, baseline, image, play, mentor, done: s => s.phase === 'finish', won: s => s.phase === 'finish',
    summary: s => s.attempts.length ? `${s.attempts.at(-1).count}/8 in order · attempt ${s.count}` :
      s.phase === 'place' || s.phase === 'walk' || s.phase === 'recall' ? `${s.index}/8 placed` : s.base ? `${s.base.count}/8 first recall` : 'First list' }
}
