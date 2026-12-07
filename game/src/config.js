// Senja Cup — configuration: pitch, teams, modes, ladder, medals.
// One job: every number and name the rest of the game shares.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// Pitch rect inside the canvas (stands sit around it, HUD above it).
export const PITCH = { x: 70, y: 110, w: 1140, h: 620 };
export const GOAL_MOUTH = 132; // goal mouth height (px)
export const GOAL_DEPTH = 30;
export const POST_R = 6;

export const STEP = 1 / 60;
export const MATCH_REAL_SECONDS = 150; // real seconds for a full 90' match
export const MATCH_MINUTES = 90;

export const BALL_R = 7;
export const PLAYER_R = 13;

// Team definitions: original fictional clubs, readable kits.
export const TEAMS = [
  {
    key: 'SEN',
    name: 'SENJA FC',
    short: 'SEN',
    kit: '#f2a41c', // amber
    kitDark: '#b97a08',
    trim: '#fff3d6',
    attackRight: true,
  },
  {
    key: 'OMB',
    name: 'OMBAK FC',
    short: 'OMB',
    kit: '#17b8c4', // teal
    kitDark: '#0d7d88',
    trim: '#dffaff',
    attackRight: false,
  },
];

// 5v5 squads: goalkeeper + 4 outfielders, each with a name and a home spot
// (fractions of the pitch, measured from the team's own goal line).
export const SQUADS = [
  [
    { name: 'BIMA', num: 1, role: 'GK', hx: 0.04, hy: 0.5 },
    { name: 'ARKA', num: 2, role: 'DF', hx: 0.24, hy: 0.3 },
    { name: 'DIMAS', num: 3, role: 'DF', hx: 0.24, hy: 0.7 },
    { name: 'FAJAR', num: 4, role: 'MF', hx: 0.5, hy: 0.5 },
    { name: 'GILANG', num: 5, role: 'FW', hx: 0.74, hy: 0.5 },
  ],
  [
    { name: 'RIZKY', num: 1, role: 'GK', hx: 0.04, hy: 0.5 },
    { name: 'BAYU', num: 2, role: 'DF', hx: 0.24, hy: 0.3 },
    { name: 'AGUS', num: 3, role: 'DF', hx: 0.24, hy: 0.7 },
    { name: 'DEWA', num: 4, role: 'MF', hx: 0.5, hy: 0.5 },
    { name: 'PUTRA', num: 5, role: 'FW', hx: 0.74, hy: 0.5 },
  ],
];

// Movement speeds (px/s). Stamina scales these.
export const SPEED = {
  walk: 165,
  sprint: 235,
  gk: 190,
  accel: 1400,
  dribble: 150,
};

// Stamina: sprint drains, everything else regens.
export const STAMINA = { max: 100, drain: 26, regen: 13, lowAt: 25 };

// Ball physics.
export const BALL = {
  friction: 0.55, // exponential decay per second while rolling free
  passSpeed: 560,
  shotMin: 620,
  shotMax: 1010,
  trapSpeed: 600, // a pass arrives below this; a shot (620+) never traps
  trapDist: 17,
  stealDist: 30, // must clear the 24px player-separation gap
  stealHold: 0.35,
};

// The Senja Ladder: 12 rungs, each a stronger fictional opponent.
// Form and crowd favour carry over from rung to rung.
export const LADDER = [
  { rung: 1, name: 'FC PAGI', strength: 0.82 },
  { rung: 2, name: 'FC EMBUN', strength: 0.86 },
  { rung: 3, name: 'FC PELANGI', strength: 0.9 },
  { rung: 4, name: 'FC ANGIN', strength: 0.94 },
  { rung: 5, name: 'FC BADAI', strength: 0.98 },
  { rung: 6, name: 'FC KILAT', strength: 1.02 },
  { rung: 7, name: 'FC RIMBA', strength: 1.06 },
  { rung: 8, name: 'FC SAMUDRA', strength: 1.1 },
  { rung: 9, name: 'FC BINTANG', strength: 1.14 },
  { rung: 10, name: 'FC GARUDA', strength: 1.18 },
  { rung: 11, name: 'FC NAGA', strength: 1.22 },
  { rung: 12, name: 'FC SENJA RAYA', strength: 1.27 },
];

// Medal catalogue: 24 achievements, earned across modes and ladder runs.
export const MEDALS = [
  { id: 'first-goal', name: 'Gol Perdana', desc: 'Cetak gol pertamamu' },
  { id: 'first-win', name: 'Kemenangan Perdana', desc: 'Menangkan satu laga' },
  { id: 'hat-trick', name: 'Hat-trick Senja', desc: 'Satu pemain cetak 3 gol dalam satu laga' },
  { id: 'clean-sheet', name: 'Gawang Perawan', desc: 'Menang tanpa kebobolan' },
  { id: 'five-goals', name: 'Pesta Gol', desc: 'Cetak 5 gol dalam satu laga' },
  { id: 'comeback', name: 'Comeback', desc: 'Menang setelah sempat tertinggal' },
  { id: 'shootout-win', name: 'Raja Penalti', desc: 'Menangkan adu penalti' },
  { id: 'long-shot', name: 'Tembakan Jauh', desc: 'Gol dari luar kotak penalti' },
  { id: 'press-master', name: 'Mesin Pressing', desc: 'Rebut bola 10 kali dalam satu laga' },
  { id: 'pass-100', name: 'Arsitek', desc: '100 operan sukses (karier)' },
  { id: 'goals-10', name: 'Sepuluh Gol', desc: '10 gol (karier)' },
  { id: 'goals-25', name: 'Dua Puluh Lima', desc: '25 gol (karier)' },
  { id: 'wins-5', name: 'Lima Beruntun', desc: '5 kemenangan beruntun' },
  { id: 'stamina-hero', name: 'Baterai Penuh', desc: 'Menang dengan rata-rata stamina di atas 70' },
  { id: 'saves-5', name: 'Tembok Senja', desc: 'Kiper selamatkan 5 tembakan dalam satu laga' },
  { id: 'ladder-3', name: 'Anak Tangga 3', desc: 'Lolos rung 3 tangga Senja' },
  { id: 'ladder-6', name: 'Anak Tangga 6', desc: 'Lolos rung 6 tangga Senja' },
  { id: 'ladder-9', name: 'Anak Tangga 9', desc: 'Lolos rung 9 tangga Senja' },
  { id: 'ladder-12', name: 'Juara Senja', desc: 'Tuntaskan rung 12 tangga Senja' },
  { id: 'training-ace', name: 'Latihan Sempurna', desc: 'Kena semua target di mode latihan' },
  { id: 'crowd-favourite', name: 'Idola Tribun', desc: 'Crowd favour mencapai 90' },
  { id: 'derby-win', name: 'Derby Senja', desc: 'Kalahkan OMBAK FC di kandang' },
  { id: 'no-sprint-win', name: 'Tanpa Sprint', desc: 'Menang tanpa sekali pun sprint' },
  { id: 'golden-goal', name: 'Gol Emas', desc: 'Gol penentu di menit 85 ke atas' },
];

export const MODES = [
  { key: 'kickoff', num: 1, title: 'KICK-OFF', desc: 'Laga 90 menit vs OMBAK FC' },
  { key: 'shootout', num: 2, title: 'ADU PENALTI', desc: '5 tendangan, bergantian, sudden death' },
  { key: 'ladder', num: 3, title: 'TANGGA SENJA', desc: '12 rung, form & favour terbawa' },
  { key: 'training', num: 4, title: 'LATIHAN', desc: 'Tembak target, tanpa jam' },
];

// Crowd: seeded dots in the stands around the pitch.
export const CROWD_ROWS = 5;
export const CROWD_COLS = 64;
