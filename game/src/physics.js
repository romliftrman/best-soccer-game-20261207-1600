// Senja Cup — ball and player physics.
// One job: move bodies, bounce the ball off boards and posts, spot goals.
// No DOM here: pure numbers in, pure numbers out.

import { PITCH, GOAL_MOUTH, GOAL_DEPTH, POST_R, BALL_R, PLAYER_R, BALL } from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Goal mouth centre-y for a goal on the given side. */
export function goalMouthY() {
  return PITCH.y + PITCH.h / 2;
}

/** True when (x, y) is inside the mouth of the goal on side 'left' | 'right'. */
export function insideMouth(y, side) {
  void side;
  const cy = goalMouthY();
  return y > cy - GOAL_MOUTH / 2 && y < cy + GOAL_MOUTH / 2;
}

/**
 * Step a free ball one tick. Boards keep the ball in play (street-league rule),
 * except inside a goal mouth, where the ball may cross the line for a goal.
 * Returns 'goal-left' | 'goal-right' | null.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const decay = Math.exp(-BALL.friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (Math.abs(ball.vx) < 2) ball.vx = 0;
  if (Math.abs(ball.vy) < 2) ball.vy = 0;
  // Shot height (visual rise) decays back to the grass.
  if (ball.z > 0) ball.z = Math.max(0, ball.z - ball.vz * dt);

  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;

  // Goal line crossings: only inside the mouth, and only while moving outward.
  // The goal counts as soon as the ball is clearly over the line, so a slow
  // ball can never stall inside the net without a whistle.
  if (ball.x - BALL_R < left && ball.vx < 0 && insideMouth(ball.y, 'left')) {
    if (ball.x < left - 4) return 'goal-left';
  }
  if (ball.x + BALL_R > right && ball.vx > 0 && insideMouth(ball.y, 'right')) {
    if (ball.x > right + 4) return 'goal-right';
  }

  // Boards: bounce off the touchlines and off the goal line outside the mouth.
  if (ball.x - BALL_R < left && !insideMouth(ball.y, 'left')) {
    ball.x = left + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.6;
  }
  if (ball.x + BALL_R > right && !insideMouth(ball.y, 'right')) {
    ball.x = right - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  if (ball.y - BALL_R < top) {
    ball.y = top + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.6;
  }
  if (ball.y + BALL_R > bottom) {
    ball.y = bottom - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  // Posts: two circles at each mouth corner; the ball bounces off them.
  const cy = goalMouthY();
  const posts = [
    { x: left, y: cy - GOAL_MOUTH / 2 },
    { x: left, y: cy + GOAL_MOUTH / 2 },
    { x: right, y: cy - GOAL_MOUTH / 2 },
    { x: right, y: cy + GOAL_MOUTH / 2 },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const min = BALL_R + POST_R;
    if (d > 0 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.85;
        ball.vy *= 0.85;
      }
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
    }
  }
  return null;
}

/**
 * Step one player toward a desired velocity. `speed` is the player's current
 * top speed (stamina already applied by the caller).
 */
export function stepPlayer(p, wantVx, wantVy, speed, dt) {
  const wantLen = Math.sqrt(wantVx * wantVx + wantVy * wantVy);
  let tx = 0;
  let ty = 0;
  if (wantLen > 0.01) {
    tx = (wantVx / wantLen) * speed;
    ty = (wantVy / wantLen) * speed;
  }
  const accel = 1400;
  p.vx += clamp(tx - p.vx, -accel * dt, accel * dt);
  p.vy += clamp(ty - p.vy, -accel * dt, accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Players stay on the pitch (goalkeepers may step a little into the goal).
  const margin = p.role === 'GK' ? GOAL_DEPTH : 0;
  p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  p.y = clamp(p.y, PITCH.y, PITCH.y + PITCH.h);
}

/** Soft separation so players never stack on one spot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** Where a pass from `from` should travel to reach `mate`, leading the run. */
export function passTarget(from, mate) {
  return {
    x: mate.x + mate.vx * 0.28,
    y: mate.y + mate.vy * 0.28,
    dx: mate.x + mate.vx * 0.28 - from.x,
    dy: mate.y + mate.vy * 0.28 - from.y,
  };
}
