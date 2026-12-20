const drawings = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  time: '<path d="M3 4v5h5M3.8 8A9 9 0 1 1 3 14m9-7v5l3 2"/>',
  gear: '<path d="M10 2h4l.7 2.4 2 .9 2.3-1.1 2.7 3-1.3 2.2.5 2 2 1.3-1 3.8-2.5.2-1.5 1.7.2 2.3-3.6 1.6-1.8-1.9h-2l-1.5 1.8-3.7-1.9.4-2.5-1.3-1.6-2.5-.4-.7-3.8 2.2-1.3.5-1.8L3 6.6l3-2.7L8 5l1.6-.6z"/><circle cx="12" cy="12" r="3.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 14v5q0 1 1 1h14q1 0 1-1v-5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 14v5q0 1 1 1h14q1 0 1-1v-5"/>',
  route: '<path d="M3 20h13q3 0 3-3t-3-3H7q-3 0-3-3t3-3h4m-3-3 3 3-3 3M16 11V2l6 2-6 2"/>',
  brain: '<path d="M12 5a3 3 0 0 0-6 0q-4 1-3 6-3 4 2 7 1 6 7 2 6 4 7-2 5-3 2-7 1-5-3-6a3 3 0 0 0-6 0v15M6 5q0 3 2 3m10-3q0 3-2 3M5 18q0-3 3-4m11 4q0-3-3-4"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M8 8q-4 4 0 8m8-8q4 4 0 8M5 5q-7 7 0 14M19 5q7 7 0 14"/>',
  mentor: '<path d="m12 2 3.1 6.9L22 12l-6.9 3.1L12 22l-3.1-6.9L2 12l6.9-3.1z" fill="currentColor"/><circle cx="12" cy="12" r="2.9" fill="white" stroke="none"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  rewind: '<path d="m12 5-10 7 10 7zm10 0-10 7 10 7z"/>',
  split: '<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 16V8m12 0q0 6-12 6"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zm9 5-9 5-9-5m9 5v10"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  hint: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6m0-10v.4"/>',
  repeat: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  people: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M16 4q6 3 0 7m2 4q4 1 4 6"/>',
  target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/>',
  trash: '<path d="M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3M10 10v7m4-7v7"/>'
}
export const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85" aria-hidden="true">${drawings[name]}</svg>`
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = s => String(s).replace(/[&<>"']/g, c => entities[c])
export const btn = (action, label, css = '', extra = '') =>
  `<button type="button" data-do="${esc(action)}" class="${css}" ${extra}>${label}</button>`
export const link = (action, label) => btn(action, label, 'link')
export const title = (name, label) => `<span class="label">${icon(name,17)}${esc(label)}</span>`
export const para = text => `<p>${esc(text)}</p>`
export const mentorIcon = `<span class="mentor-mark">${icon('mentor',24)}</span>`
