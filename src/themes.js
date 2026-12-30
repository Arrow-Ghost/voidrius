// The 20 sectors, named after electronics and computer science ideas that match how each one looks. Each one has its own surface shader (surf = index into surfaces.js),
// tunnel cross-section, palette, atmosphere, props and music.
// Colours are linear-ish hex; `glow` values above 1 feed the bloom pass.
export const THEMES = [
  { name: 'Hello World',         sides: 8,  round: 0,    bend: 0.5, twist: 0.000, fog: '#050a1c', base: '#0b1226', accent: '#5fd8ff', second: '#ff2e6e', enemy: '#ff2e55', ring: '#ffe14a', far: '#1b4a8c', air: 'dust',    prop: 'fin',     fogD: 0.0105, music: { bpm: 122, root: 45, mode: 'minor',    kit: 0 } },
  { name: 'Thermal Runaway',     sides: 7,  round: 0.35, bend: 0.9, twist: 0.002, fog: '#1c0502', base: '#17100e', accent: '#ff5a12', second: '#ffc23d', enemy: '#39e6ff', ring: '#ffffff', far: '#ff4a0a', air: 'ember',   prop: 'rock',    fogD: 0.0120, music: { bpm: 126, root: 43, mode: 'phrygian', kit: 1 } },
  { name: 'Circuit Board',       sides: 6,  round: 0,    bend: 0.4, twist: 0.004, fog: '#01140c', base: '#05291b', accent: '#3dffa2', second: '#ffd166', enemy: '#ffffff', ring: '#ffd13b', far: '#0e8f55', air: 'spark',   prop: 'chip',    fogD: 0.0110, music: { bpm: 128, root: 48, mode: 'dorian',   kit: 2 } },
  { name: 'Cold Boot',           sides: 12, round: 1,    bend: 1.3, twist: 0.000, fog: '#0d3350', base: '#7fc4e8', accent: '#c9f4ff', second: '#2f8fd6', enemy: '#ff5a3c', ring: '#fff07a', far: '#9fe0ff', air: 'snow',    prop: 'crystal', fogD: 0.0115, music: { bpm: 118, root: 50, mode: 'lydian',   kit: 0 } },
  { name: 'Honeypot',            sides: 5,  round: 0.15, bend: 0.8, twist: 0.005, fog: '#1f0208', base: '#5a0a16', accent: '#ff3b4e', second: '#ffb03a', enemy: '#e9fbff', ring: '#5dfff0', far: '#c0122e', air: 'spore',   prop: 'pod',     fogD: 0.0110, boss: 'saucer', music: { bpm: 134, root: 41, mode: 'phrygian', kit: 3 } },
  { name: 'Drift Current',       sides: 14, round: 1,    bend: 1.6, twist: 0.000, fog: '#02202e', base: '#0f4a55', accent: '#4dfff0', second: '#2a7bff', enemy: '#ff7ad1', ring: '#ffe45e', far: '#0a7a8c', air: 'bubble',  prop: 'coral',   fogD: 0.0130, music: { bpm: 112, root: 46, mode: 'dorian',   kit: 0 } },
  { name: 'Smart Grid',          sides: 4,  round: 0,    bend: 0.7, twist: 0.003, fog: '#2a0738', base: '#170426', accent: '#ff3fb4', second: '#ff9a3d', enemy: '#4df3ff', ring: '#fff2a8', far: '#ff6a4d', air: 'streak',  prop: 'fin',     fogD: 0.0095, music: { bpm: 116, root: 45, mode: 'minor',    kit: 4 } },
  { name: 'Legacy Code',         sides: 8,  round: 0.1,  bend: 0.6, twist: 0.006, fog: '#141006', base: '#4d3a2a', accent: '#a6ff2b', second: '#ff8a1f', enemy: '#ff3d2e', ring: '#f4ffe0', far: '#7a8f1a', air: 'dust',    prop: 'pipe',    fogD: 0.0125, music: { bpm: 130, root: 40, mode: 'phrygian', kit: 1 } },
  { name: 'Cipher Vault',        sides: 6,  round: 0,    bend: 0.3, twist: 0.000, fog: '#1c1002', base: '#c98a24', accent: '#25e8d0', second: '#ffcf5a', enemy: '#ff3f6b', ring: '#7dfff2', far: '#e0972a', air: 'dust',    prop: 'pillar',  fogD: 0.0115, music: { bpm: 120, root: 47, mode: 'harmonic', kit: 2 } },
  { name: 'Cloud Burst',         sides: 16, round: 1,    bend: 1.5, twist: 0.007, fog: '#1c2740', base: '#5a6d92', accent: '#b7d4ff', second: '#8a6bff', enemy: '#ffd23d', ring: '#ff9df0', far: '#7f94c4', air: 'rain',    prop: 'none',    fogD: 0.0135, boss: 'mother', music: { bpm: 138, root: 38, mode: 'minor', kit: 3 } },
  { name: 'Crystal Oscillator',  sides: 9,  round: 0.5,  bend: 1.1, twist: 0.004, fog: '#14052b', base: '#5a2a9c', accent: '#c78bff', second: '#ff7ae0', enemy: '#7dff6b', ring: '#fff3a0', far: '#7a35e0', air: 'spark',   prop: 'crystal', fogD: 0.0110, music: { bpm: 124, root: 49, mode: 'lydian',   kit: 0 } },
  { name: 'Karnaugh Map',        sides: 4,  round: 0,    bend: 1.0, twist: 0.012, fog: '#0a0a0b', base: '#e9e6df', accent: '#ffffff', second: '#0b0b0c', enemy: '#ff1f2d', ring: '#ff1f2d', far: '#d8d4cc', air: 'none',    prop: 'none',    fogD: 0.0120, music: { bpm: 132, root: 44, mode: 'harmonic', kit: 2 } },
  { name: 'Syntactic Sugar',     sides: 10, round: 0.7,  bend: 1.2, twist: 0.010, fog: '#d94f8c', base: '#ff5a9d', accent: '#8dffe0', second: '#fff4d6', enemy: '#5b2bd6', ring: '#2b63ff', far: '#ff9ec7', air: 'confetti',prop: 'lolly',   fogD: 0.0100, music: { bpm: 140, root: 52, mode: 'major',    kit: 4 } },
  { name: 'Sandbox',             sides: 12, round: 0.9,  bend: 1.7, twist: 0.002, fog: '#c9793a', base: '#d99a56', accent: '#ffe3a6', second: '#8a3f1c', enemy: '#1e6dff', ring: '#f7fbff', far: '#ffd48a', air: 'sand',    prop: 'rock',    fogD: 0.0125, music: { bpm: 114, root: 45, mode: 'harmonic', kit: 1 } },
  { name: 'Race Condition',      sides: 6,  round: 0,    bend: 0.5, twist: 0.008, fog: '#000a05', base: '#010805', accent: '#2bff88', second: '#c8ffe0', enemy: '#ff2f8a', ring: '#ffffff', far: '#0b7a3c', air: 'spark',   prop: 'none',    fogD: 0.0105, boss: 'twins', music: { bpm: 144, root: 42, mode: 'minor', kit: 2 } },
  { name: 'Random Forest',       sides: 11, round: 0.8,  bend: 1.5, twist: 0.003, fog: '#0a1c0c', base: '#2c5a22', accent: '#8dffb8', second: '#ffb84d', enemy: '#ff4d8d', ring: '#fff2a0', far: '#8fd45a', air: 'spore',   prop: 'shroom',  fogD: 0.0130, music: { bpm: 118, root: 50, mode: 'dorian',   kit: 0 } },
  { name: 'Graph Coloring',      sides: 8,  round: 0,    bend: 0.3, twist: 0.002, fog: '#0c0818', base: '#14101c', accent: '#ffd27a', second: '#5a7bff', enemy: '#ffffff', ring: '#ffffff', far: '#ffcf8a', air: 'dust',    prop: 'pillar',  fogD: 0.0095, music: { bpm: 126, root: 48, mode: 'harmonic', kit: 3 } },
  { name: 'Breakdown Voltage',   sides: 5,  round: 0.05, bend: 0.9, twist: 0.006, fog: '#07070a', base: '#0d0d12', accent: '#ffc65a', second: '#fff0c9', enemy: '#ff4a3d', ring: '#8fe9ff', far: '#6b5424', air: 'goldleaf',prop: 'none',    fogD: 0.0105, music: { bpm: 136, root: 43, mode: 'phrygian', kit: 2 } },
  { name: 'Stack Overflow',      sides: 18, round: 1,    bend: 1.8, twist: 0.010, fog: '#3a0a02', base: '#ff5a10', accent: '#ffe9a8', second: '#ff2d5e', enemy: '#1b2bff', ring: '#9dfcff', far: '#ffb45a', air: 'ember',   prop: 'none',    fogD: 0.0110, music: { bpm: 148, root: 45, mode: 'minor',    kit: 1 } },
  { name: '/dev/null',           sides: 24, round: 1,    bend: 0.6, twist: 0.016, fog: '#000003', base: '#020208', accent: '#ff9b4a', second: '#6a8bff', enemy: '#ffffff', ring: '#7dffea', far: '#ffb26b', air: 'streak',  prop: 'none',    fogD: 0.0080, boss: 'core', music: { bpm: 152, root: 36, mode: 'phrygian', kit: 3 } },
];

// What each name means, shown on the title screen.
const ABOUT = [
  'The first program everyone writes. Start here.',
  'Heat raises current, current raises heat, and the transistor cooks itself.',
  'Copper traces carry every signal. Follow them.',
  'Power on from nothing, with no warm memory to lean on.',
  'A trap dressed up as an easy target.',
  'Charge pushed along by an electric field.',
  'A power network that senses its own load and reroutes it.',
  'Old, rusty and undocumented. Nobody dares touch it.',
  'Everything is in plain sight, if you hold the key.',
  'When demand outgrows your servers, it spills into the cloud.',
  'A sliver of quartz that keeps every clock in time.',
  'Group the ones, simplify the logic.',
  'Same meaning, sweeter to write.',
  'Run anything you like. Nothing gets out.',
  'Two threads, one resource. The order decides who wins.',
  'Many decision trees, one vote.',
  'No two neighbours may share a colour.',
  'Push an insulator hard enough and it conducts.',
  'One call too deep.',
  'Whatever you send here is gone for good.',
];
THEMES.forEach((t, i) => { t.about = ABOUT[i]; });

export const RINGS_PER_SECTOR = 5;
export const themeFor = (sector) => THEMES[(sector - 1) % THEMES.length];
