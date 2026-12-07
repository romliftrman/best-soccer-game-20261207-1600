// Senja Cup — brains for the nine players the human does not control.
// One job: turn the match state into a move vector and an action for one AI
// player. Roles decide home spots; the ball decides who presses and who runs.

import { PITCH, GOAL_MOUTH, SPEED, BALL } from './config.js';
import { clamp, dist, passTarget } from './physics.js';

/** The goal a team attacks: SENJA right, OMBAK left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

export function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.w;
}

/** Home spot of a player, shifted toward the ball when their team attacks. */
export function homeSpot(world, p) {
  // p.home is already an absolute pitch position (see World.resetPositions).
  const ball = world.ball;
  const push = p.role === 'FW' ? 0.16 : p.role === 'MF' ? 0.1 : 0.04;
  const shiftX = (ball.x - (PITCH.x + PITCH.w / 2)) * push;
  const shiftY = (ball.y - (PITCH.y + PITCH.h / 2)) * 0.12;
  return { x: p.home.x + shiftX, y: p.home.y + shiftY };
}

function toward(px, py, tx, ty) {
  const dx = tx - px;
  const dy = ty - py;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 4) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}

/**
 * Decide one AI player's move for this tick.
 * Returns { mx, my, sprint, pass, shoot, charge } — the same shape the human
 * input produces, so the world treats both alike.
 */
export function decideAI(world, p) {
  const out = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, charge: 0 };
  const ball = world.ball;
  const myTeam = world.players.filter((q) => q.team === p.team);
  const owner = world.ownerIndex >= 0 ? world.players[world.ownerIndex] : null;
  const weHaveIt = owner !== null && owner.team === p.team;
  const ballX = ball.x;
  const ballY = ball.y;

  if (p.role === 'GK') {
    // Stay on the line, track the ball, charge out for a slow ball nearby.
    const gx = ownGoalX(p.team) + (p.team === 0 ? 14 : -14);
    const gy = PITCH.y + PITCH.h / 2 + clamp(ballY - (PITCH.y + PITCH.h / 2), -GOAL_MOUTH / 2, GOAL_MOUTH / 2) * 0.7;
    const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    const loose = world.ownerIndex < 0 && ballSpeed < 260;
    const near = dist(p.x, p.y, ballX, ballY) < 190;
    if (loose && near && Math.abs(ballX - ownGoalX(p.team)) < 320) {
      const m = toward(p.x, p.y, ballX, ballY);
      out.mx = m.x;
      out.my = m.y;
      out.sprint = true;
    } else if (world.ownerIndex < 0 && ballSpeed > 480) {
      // A shot is incoming: react late and dive slow — a close-range shot
      // to the corner beats the keeper, a long one gives him time.
      const m = toward(p.x, p.y, gx, ballY);
      out.mx = m.x;
      out.my = m.y;
      out.slow = true;
    } else {
      const m = toward(p.x, p.y, gx, gy);
      out.mx = m.x;
      out.my = m.y;
    }
    return out;
  }

  if (owner === p) {
    // On the ball: dribble at goal, shoot in range, pass when pressed.
    const gx = attackGoalX(p.team);
    const gy = PITCH.y + PITCH.h / 2;
    const dGoal = dist(p.x, p.y, gx, gy);
    const nearestFoe = closestFoe(world, p);
    const pressed = nearestFoe !== null && dist(p.x, p.y, nearestFoe.x, nearestFoe.y) < 46;
    if (dGoal < 300 && world.rng.chance(0.008)) {
      out.shoot = true;
      out.charge = 0.55 + world.rng.next() * 0.45;
      return out;
    }
    if (pressed && world.rng.chance(0.02)) {
      out.pass = true;
      return out;
    }
    // Dribble at goal with a fixed lane offset per shirt number (no jitter).
    const lane = p.num % 2 === 0 ? 42 : -42;
    const m = toward(p.x, p.y, gx, gy + lane);
    out.mx = m.x;
    out.my = m.y;
    out.sprint = dGoal > 320;
    return out;
  }

  if (weHaveIt) {
    // Support: run into space ahead of the ball, stay onside of the carrier.
    const spot = homeSpot(world, p);
    const ahead = p.team === 0 ? 1 : -1;
    const tx = clamp(spot.x + ahead * 70, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    const ty = clamp(spot.y + (world.rng.next() - 0.5) * 10, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    const m = toward(p.x, p.y, tx, ty);
    out.mx = m.x;
    out.my = m.y;
    return out;
  }

  // Defending: the two nearest outfielders press the carrier (or the loose
  // ball); everyone else drops to a goal-side spot.
  const pressers = myTeam
    .filter((q) => q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ballX, ballY) - dist(b.x, b.y, ballX, ballY))
    .slice(0, 2);
  if (pressers.includes(p)) {
    const lead = 0.22;
    const tx = ballX + ball.vx * lead;
    const ty = ballY + ball.vy * lead;
    const m = toward(p.x, p.y, tx, ty);
    out.mx = m.x;
    out.my = m.y;
    out.sprint = dist(p.x, p.y, ballX, ballY) > 130;
    return out;
  }
  const spot = homeSpot(world, p);
  const gx = ownGoalX(p.team);
  const tx = spot.x + (gx - spot.x) * 0.18;
  const m = toward(p.x, p.y, tx, spot.y);
  out.mx = m.x;
  out.my = m.y;
  return out;
}

function closestFoe(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/**
 * Autopilot: drives the human-controlled player too, so a staged screenshot
 * plays the real match forward with nobody at the keyboard. It returns a
 * human-shaped input frame (move vector, passPressed, shootNow), so the
 * world treats it exactly like a person at the keys.
 */
export function autopilotInput(world, p) {
  const ball = world.ball;
  const owner = world.ownerIndex >= 0 ? world.players[world.ownerIndex] : null;
  if (owner === p) {
    const ai = decideAI(world, p);
    return {
      mx: ai.mx, my: ai.my, sprint: ai.sprint,
      passPressed: ai.pass, shootNow: ai.shoot, shootPower: ai.charge || 0.7,
    };
  }
  const out = { mx: 0, my: 0, sprint: false, passPressed: false, shootNow: false, shootPower: 0 };
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  if (world.ownerIndex < 0 || (owner !== null && owner.team !== p.team)) {
    const m = toward(p.x, p.y, ball.x + ball.vx * 0.2, ball.y + ball.vy * 0.2);
    out.mx = m.x;
    out.my = m.y;
    out.sprint = dBall > 150;
    return out;
  }
  // Teammate has it: get open ahead of the ball.
  const ahead = p.team === 0 ? 1 : -1;
  const spot = homeSpot(world, p);
  const m = toward(p.x, p.y, clamp(spot.x + ahead * 90, PITCH.x + 20, PITCH.x + PITCH.w - 20), spot.y);
  out.mx = m.x;
  out.my = m.y;
  return out;
}

/** Pick the best pass target for `p` given a direction hint (dx, dy). */
export function choosePassMate(world, p, dx, dy) {
  let best = null;
  let bestScore = -Infinity;
  for (const q of world.players) {
    if (q.team !== p.team || q === p || q.role === 'GK') continue;
    const t = passTarget(p, q);
    const len = Math.sqrt(t.dx * t.dx + t.dy * t.dy);
    if (len < 30) continue;
    const align = (t.dx * dx + t.dy * dy) / len;
    const score = align * 2 - len / 700;
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

export { SPEED, BALL };
