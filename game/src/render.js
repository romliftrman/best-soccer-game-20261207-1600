// Senja Cup — everything the eye sees, drawn on one canvas.
// One job: pitch, stands, crowd, players, ball, HUD, banners and screens.
// Nothing here changes the match: it only reads world state.

import { CANVAS_W, CANVAS_H, PITCH, GOAL_MOUTH, GOAL_DEPTH, TEAMS, MODES, MEDALS } from './config.js';
import { makeRng } from './rng.js';
import { attackGoalX } from './ai.js';

const CROWD_COLORS = ['#e8e4d8', '#d94f3d', '#f2c14e', '#4e9bd9', '#7bc96f', '#e88bb1', '#c9c2b4', '#8f7bd9'];
const crowdDots = buildCrowd();

function buildCrowd() {
  const rng = makeRng(20261207);
  const dots = [];
  const add = (x0, x1, y0, y1, n) => {
    for (let i = 0; i < n; i += 1) {
      dots.push({
        x: rng.range(x0, x1), y: rng.range(y0, y1),
        c: rng.pick(CROWD_COLORS), ph: rng.range(0, Math.PI * 2),
        s: rng.range(2.2, 3.4),
      });
    }
  };
  add(PITCH.x - 52, PITCH.x - 8, PITCH.y - 6, PITCH.y + PITCH.h + 6, 260);
  add(PITCH.x + PITCH.w + 8, PITCH.x + PITCH.w + 52, PITCH.y - 6, PITCH.y + PITCH.h + 6, 260);
  add(PITCH.x - 52, PITCH.x + PITCH.w + 52, PITCH.y - 34, PITCH.y - 8, 420);
  add(PITCH.x - 52, PITCH.x + PITCH.w + 52, PITCH.y + PITCH.h + 8, PITCH.y + PITCH.h + 34, 420);
  return dots;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, weight = 700, align = 'center') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawWorld(ctx, world, ui) {
  drawSky(ctx, world);
  drawPitch(ctx, world);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawHud(ctx, world, ui);
  if (world.phase === 'goal' && world.lastGoal) drawGoalBanner(ctx, world);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
  if (ui.screen === 'title') drawTitle(ctx, world, ui);
  if (ui.screen === 'paused') drawPaused(ctx);
  if (world.mode === 'shootout' && world.phase === 'shootout') drawShootout(ctx, world);
}

function drawSky(ctx, world) {
  // Dusk over the stands: deep blue melting to floodlit amber at the horizon.
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, '#1b2340');
  g.addColorStop(0.45, '#2c3358');
  g.addColorStop(1, '#3a2f4d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Floodlight glow in the four corners.
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffe9a8';
  for (const [x, y] of [[40, 40], [CANVAS_W - 40, 40], [40, CANVAS_H - 40], [CANVAS_W - 40, CANVAS_H - 40]]) {
    ctx.beginPath();
    ctx.arc(x, y, 90, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Stands: dark terraces ringing the pitch.
  ctx.fillStyle = '#232a45';
  ctx.fillRect(PITCH.x - 58, PITCH.y - 40, PITCH.w + 116, PITCH.h + 80);
  // Crowd dots, bouncing with the excitement.
  const t = world.clock + world.goalBanner;
  for (const d of crowdDots) {
    const bounce = world.crowd > 0.55 ? Math.abs(Math.sin(t * 7 + d.ph)) * 7 * world.crowd : 0;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx, world) {
  const { x, y, w, h } = PITCH;
  // Mowing stripes.
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#378f45';
    ctx.fillRect(x + (w / 12) * i, y, w / 12 + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), y + h / 2 - 190, 150, 380);
    ctx.strokeRect(Math.min(gx, gx + dir * 62), y + h / 2 - 110, 62, 220);
    ctx.beginPath();
    ctx.arc(gx + dir * 150, y + h / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    // Corner arcs (quarter circles, opening onto the pitch).
    const corners = [
      { cx: x, cy: y, a0: 0, a1: Math.PI / 2 },
      { cx: x + w, cy: y, a0: Math.PI / 2, a1: Math.PI },
      { cx: x, cy: y + h, a0: -Math.PI / 2, a1: 0 },
      { cx: x + w, cy: y + h, a0: Math.PI, a1: Math.PI * 1.5 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 18, c.a0, c.a1);
      ctx.stroke();
    }
  }
  // Goals: posts, net and mouth.
  const cy = y + h / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + dir * GOAL_DEPTH), cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(gx, gx + dir * GOAL_DEPTH), cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
    ctx.fillStyle = '#ffffff';
    for (const py of [cy - GOAL_MOUTH / 2, cy + GOAL_MOUTH / 2]) {
      ctx.beginPath();
      ctx.arc(gx, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(gx + dir * (GOAL_DEPTH / 4) * i, cy - GOAL_MOUTH / 2);
      ctx.lineTo(gx + dir * (GOAL_DEPTH / 4) * i, cy + GOAL_MOUTH / 2);
      ctx.stroke();
    }
  }
  // Training targets: rings inside the right goal mouth.
  if (world.mode === 'training') {
    for (const t of world.training.targets) {
      if (!t.alive) continue;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayers(ctx, world) {
  for (const p of world.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 13, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Kit circle with darker rim and shirt number.
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    text(ctx, String(p.num), p.x, p.y + 0.5, 13, '#101828', 800);
    // Facing tick.
    const len = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (len > 20) {
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + (p.vx / len) * 18, p.y + (p.vy / len) * 18);
      ctx.stroke();
    }
    // Controlled player: white ring, name tag and stamina arc.
    if (p.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(16,24,40,0.85)';
      const label = `${p.name} • ${p.role}`;
      ctx.font = '700 12px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      rr(ctx, p.x - tw / 2 - 7, p.y - 36, tw + 14, 19, 9);
      ctx.fill();
      text(ctx, label, p.x, p.y - 26, 12, '#ffffff', 700);
      // Stamina ring.
      ctx.strokeStyle = p.stamina > 25 ? '#7be495' : '#ff6b5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Motion trail when the ball flies.
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (speed > 320) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - (b.vx / speed) * 26, b.y - (b.vy / speed) * 26);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Shadow stays on the grass; the ball lifts with z (a rising shot).
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 8, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - (b.z || 0);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#101828';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#101828';
  ctx.beginPath();
  ctx.arc(b.x - 2, by - 1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 3, by + 2.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, world, ui) {
  // Top scoreboard bar.
  ctx.fillStyle = 'rgba(13,18,36,0.92)';
  rr(ctx, CANVAS_W / 2 - 330, 12, 660, 62, 12);
  ctx.fill();
  const minute = world.matchMinute();
  const half = world.mode === 'shootout' ? 'ADU PENALTI' : world.mode === 'training' ? 'LATIHAN' : minute < 45 ? '1ST HALF' : '2ND HALF';
  text(ctx, 'SENJA FC', CANVAS_W / 2 - 258, 36, 22, TEAMS[0].kit, 800, 'left');
  text(ctx, 'OMBAK FC', CANVAS_W / 2 + 258, 36, 22, TEAMS[1].kit, 800, 'right');
  text(ctx, `${world.score[0]}  -  ${world.score[1]}`, CANVAS_W / 2, 34, 30, '#ffffff', 800);
  text(ctx, `${world.mode === 'shootout' ? '—' : world.clockText()}  •  ${world.mode === 'training' ? 'LATIHAN' : half}`, CANVAS_W / 2, 60, 13, '#c9d2e8', 600);
  // Mode / ladder strip under the bar, on its own dark pill so it reads
  // over the crowd.
  const strip = world.mode === 'ladder'
    ? `TANGGA SENJA — RUNG ${world.ladder.rung + 1}/12 vs ${world.opponent}  •  FORM ${Math.round(world.ladder.form)}  •  FAVOUR ${Math.round(world.ladder.favour)}`
    : world.mode === 'shootout'
      ? `ADU PENALTI — RONDE ${world.shootout ? world.shootout.round : 1}/5`
      : world.mode === 'training'
        ? `LATIHAN — POIN ${world.training.points}  •  TARGET KENA ${world.training.hits}/${world.training.hits + world.training.targets.filter((t) => t.alive).length}`
        : 'KICK-OFF — SENJA vs OMBAK';
  ctx.font = '600 13px system-ui, sans-serif';
  const stripW = ctx.measureText(strip).width;
  ctx.fillStyle = 'rgba(13,18,36,0.85)';
  rr(ctx, CANVAS_W / 2 - stripW / 2 - 12, 78, stripW + 24, 22, 11);
  ctx.fill();
  text(ctx, strip, CANVAS_W / 2, 89, 13, '#e8e4d8', 600);
  // Bottom-left: stamina of the controlled player.
  const controlled = world.controlledIndex >= 0 ? world.players[world.controlledIndex] : null;
  if (controlled && world.phase !== 'title') {
    ctx.fillStyle = 'rgba(13,18,36,0.85)';
    rr(ctx, 14, CANVAS_H - 44, 250, 30, 9);
    ctx.fill();
    text(ctx, 'STAMINA', 26, CANVAS_H - 29, 12, '#c9d2e8', 700, 'left');
    ctx.fillStyle = '#2c3358';
    rr(ctx, 96, CANVAS_H - 36, 150, 14, 7);
    ctx.fill();
    ctx.fillStyle = controlled.stamina > 25 ? '#7be495' : '#ff6b5e';
    rr(ctx, 96, CANVAS_H - 36, Math.max(14, 150 * (controlled.stamina / 100)), 14, 7);
    ctx.fill();
  }
  // Shot power bar while charging.
  if (world.charging) {
    ctx.fillStyle = 'rgba(13,18,36,0.85)';
    rr(ctx, CANVAS_W / 2 - 130, CANVAS_H - 44, 260, 30, 9);
    ctx.fill();
    text(ctx, 'POWER', CANVAS_W / 2 - 118, CANVAS_H - 29, 12, '#ffd23e', 700, 'left');
    ctx.fillStyle = '#2c3358';
    rr(ctx, CANVAS_W / 2 - 62, CANVAS_H - 36, 180, 14, 7);
    ctx.fill();
    ctx.fillStyle = world.charge > 0.8 ? '#ff6b5e' : '#ffd23e';
    rr(ctx, CANVAS_W / 2 - 62, CANVAS_H - 36, Math.max(14, 180 * world.charge), 14, 7);
    ctx.fill();
  }
  // Bottom-right: controls hint, on a dark pill so it reads over the crowd.
  const hint = 'WASD gerak • X / klik oper • tahan SPASI tembak • SHIFT sprint • P jeda';
  ctx.font = '500 12px system-ui, sans-serif';
  const hintW = ctx.measureText(hint).width;
  ctx.fillStyle = 'rgba(13,18,36,0.85)';
  rr(ctx, CANVAS_W - 16 - hintW - 16, CANVAS_H - 44, hintW + 16, 30, 9);
  ctx.fill();
  text(ctx, hint, CANVAS_W - 24, CANVAS_H - 29, 12, 'rgba(232,228,216,0.9)', 500, 'right');
}

function drawGoalBanner(ctx, world) {
  const g = world.lastGoal;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.goalBanner);
  ctx.fillStyle = 'rgba(13,18,36,0.55)';
  ctx.fillRect(0, CANVAS_H / 2 - 92, CANVAS_W, 150);
  text(ctx, 'GOOOL!', CANVAS_W / 2, CANVAS_H / 2 - 38, 84, '#ffd23e', 900);
  text(ctx, `${g.name}  •  ${TEAMS[g.team].name}  •  ${Math.floor(g.minute)}'`, CANVAS_W / 2, CANVAS_H / 2 + 28, 26, '#ffffff', 700);
  ctx.restore();
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(10,14,28,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#141a30';
  rr(ctx, CANVAS_W / 2 - 320, CANVAS_H / 2 - 190, 640, 380, 18);
  ctx.fill();
  ctx.strokeStyle = '#f2a41c';
  ctx.lineWidth = 2;
  ctx.stroke();
  const title = world.mode === 'shootout' ? 'ADU PENALTI SELESAI' : 'FULL TIME';
  text(ctx, title, CANVAS_W / 2, CANVAS_H / 2 - 152, 34, '#ffd23e', 900);
  text(ctx, `SENJA FC  ${world.score[0]}  -  ${world.score[1]}  OMBAK FC`, CANVAS_W / 2, CANVAS_H / 2 - 100, 30, '#ffffff', 800);
  const result = world.mode === 'shootout'
    ? world.score[0] > world.score[1] ? 'SENJA MENANG ADU PENALTI!' : 'OMBAK MENANG ADU PENALTI.'
    : world.score[0] > world.score[1] ? 'SENJA FC MENANG!' : world.score[0] === world.score[1] ? 'IMBANG.' : 'OMBAK FC MENANG.';
  text(ctx, result, CANVAS_W / 2, CANVAS_H / 2 - 58, 20, '#e8e4d8', 700);
  if (world.mode === 'ladder') {
    text(ctx, `Tangga Senja: rung ${world.ladder.rung + 1}/12  •  form ${Math.round(world.ladder.form)}  •  favour ${Math.round(world.ladder.favour)}`, CANVAS_W / 2, CANVAS_H / 2 - 24, 16, '#c9d2e8', 600);
  }
  if (world.newMedals.length > 0) {
    text(ctx, 'MEDALI BARU', CANVAS_W / 2, CANVAS_H / 2 + 14, 15, '#7be495', 800);
    world.newMedals.slice(0, 3).forEach((m, i) => {
      text(ctx, `★ ${m.name} — ${m.desc}`, CANVAS_W / 2, CANVAS_H / 2 + 42 + i * 24, 15, '#ffffff', 600);
    });
  }
  text(ctx, 'Tekan ENTER untuk kembali ke menu  •  R untuk main lagi', CANVAS_W / 2, CANVAS_H / 2 + 152, 15, '#c9d2e8', 600);
}

function drawTitle(ctx, world, ui) {
  ctx.fillStyle = 'rgba(10,14,28,0.66)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  text(ctx, 'SENJA CUP', CANVAS_W / 2, 150, 88, '#ffd23e', 900);
  text(ctx, '5v5 di Lapangan Senja — di bawah lampu sorot, di depan tribun yang bernyanyi', CANVAS_W / 2, 208, 20, '#e8e4d8', 600);
  const earned = world.medals.size;
  text(ctx, `★ ${earned}/${MEDALS.length} MEDALI  •  TANGGA SENJA: RUNG ${world.ladder.rung + 1}/12  •  FORM ${Math.round(world.ladder.form)}`, CANVAS_W / 2, 244, 15, '#7be495', 700);
  // Mode cards.
  const cardW = 250;
  const gap = 24;
  const total = MODES.length * cardW + (MODES.length - 1) * gap;
  const x0 = (CANVAS_W - total) / 2;
  MODES.forEach((m, i) => {
    const x = x0 + i * (cardW + gap);
    const y = 300;
    const selected = ui.menuIndex === i;
    ctx.fillStyle = selected ? '#f2a41c' : '#1b2340';
    rr(ctx, x, y, cardW, 150, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : '#3a4368';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();
    text(ctx, String(m.num), x + cardW / 2, y + 34, 26, selected ? '#101828' : '#ffd23e', 900);
    text(ctx, m.title, x + cardW / 2, y + 72, 21, selected ? '#101828' : '#ffffff', 800);
    ctx.fillStyle = selected ? '#3a2a08' : '#c9d2e8';
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    wrapText(ctx, m.desc, x + cardW / 2, y + 106, cardW - 28, 18);
  });
  text(ctx, 'Pilih mode: tekan 1–4 atau klik kartunya  •  ENTER mulai', CANVAS_W / 2, 500, 17, '#ffffff', 700);
  text(ctx, 'WASD / panah gerak  •  X atau klik kiri oper  •  tahan SPASI lalu lepas untuk tembak', CANVAS_W / 2, 534, 15, '#c9d2e8', 500);
  text(ctx, 'SHIFT sprint (pakai stamina)  •  P jeda  •  M bisu  •  papan reklame menahan bola — street league', CANVAS_W / 2, 560, 15, '#c9d2e8', 500);
  text(ctx, 'SENJA CUP — game orisinal. Bukan tiruan game komersial apa pun.', CANVAS_W / 2, 640, 13, 'rgba(232,228,216,0.6)', 500);
}

function wrapText(ctx, str, x, y, maxW, lineH) {
  const words = str.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,14,28,0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  text(ctx, 'JEDA', CANVAS_W / 2, CANVAS_H / 2 - 10, 54, '#ffffff', 900);
  text(ctx, 'Tekan P untuk lanjut', CANVAS_W / 2, CANVAS_H / 2 + 40, 18, '#c9d2e8', 600);
}

function drawShootout(ctx, world) {
  const s = world.shootout;
  if (!s) return;
  // Kick history dots under the scoreboard strip.
  const cy = 118;
  s.kicks.forEach((k, i) => {
    const x = CANVAS_W / 2 - (s.kicks.length * 26) / 2 + i * 26 + 13;
    ctx.fillStyle = k.scored ? '#7be495' : k.team === 0 ? '#ff6b5e' : '#5aa2ff';
    ctx.beginPath();
    ctx.arc(x, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, k.scored ? '✓' : '✕', x, cy + 0.5, 12, '#101828', 900);
  });
  if (s.state === 'aim') {
    const kicker = world.players[s.kicker];
    const gx = attackGoalX(s.turn);
    const goalY = PITCH.y + PITCH.h / 2 + s.aimY;
    // Aim arrow from the ball to the chosen corner.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(world.ball.x, world.ball.y);
    ctx.lineTo(gx, goalY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(gx, goalY, 8, 0, Math.PI * 2);
    ctx.fill();
    if (s.turn === 0) {
      const hint = 'Arahkan dengan mouse / ↑ ↓, tahan SPASI untuk power, lepas untuk tendang';
      ctx.font = '700 16px system-ui, sans-serif';
      const hw = ctx.measureText(hint).width;
      ctx.fillStyle = 'rgba(13,18,36,0.88)';
      rr(ctx, CANVAS_W / 2 - hw / 2 - 14, CANVAS_H - 82, hw + 28, 30, 10);
      ctx.fill();
      text(ctx, hint, CANVAS_W / 2, CANVAS_H - 67, 16, '#ffffff', 700);
      if (s.power > 0) {
        ctx.fillStyle = '#2c3358';
        rr(ctx, CANVAS_W / 2 - 110, CANVAS_H - 52, 220, 12, 6);
        ctx.fill();
        ctx.fillStyle = s.power > 0.8 ? '#ff6b5e' : '#ffd23e';
        rr(ctx, CANVAS_W / 2 - 110, CANVAS_H - 52, Math.max(12, 220 * s.power), 12, 6);
        ctx.fill();
      }
    } else {
      const hint = `${world.opponent} bersiap menendang…`;
      ctx.font = '700 16px system-ui, sans-serif';
      const hw = ctx.measureText(hint).width;
      ctx.fillStyle = 'rgba(13,18,36,0.88)';
      rr(ctx, CANVAS_W / 2 - hw / 2 - 14, CANVAS_H - 82, hw + 28, 30, 10);
      ctx.fill();
      text(ctx, hint, CANVAS_W / 2, CANVAS_H - 67, 16, '#ffffff', 700);
    }
  }
  if (s.state === 'done' && s.result) {
    text(ctx, s.result === 'GOAL' ? 'GOL!' : s.result === 'SAVED' ? 'DISELAMATKAN!' : 'MELESET!', CANVAS_W / 2, CANVAS_H / 2 - 120, 44, s.result === 'GOAL' ? '#7be495' : '#ff6b5e', 900);
  }
}
