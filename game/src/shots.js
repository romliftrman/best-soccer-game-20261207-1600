// Senja Cup — screenshot staging.
// One job: play the REAL match forward from a seeded state with the autopilot
// until a chosen moment, then freeze it. Every screenshot is a frame the
// game's own rules produced — never a hand-drawn mock-up.

import { STEP, PITCH, GOAL_MOUTH } from './config.js';
import { autopilotInput } from './ai.js';

const TICK = STEP;

/** Run `seconds` of match time, everyone on autopilot. Goals play out fully
 * (banner, kick-off) and the clock keeps running — the caller decides when
 * the frame is taken. */
function playForward(world, seconds) {
  const steps = Math.round(seconds / TICK);
  for (let i = 0; i < steps; i += 1) {
    const controlled = world.controlledIndex >= 0 ? world.players[world.controlledIndex] : null;
    const input = controlled ? autopilotInput(world, controlled) : {};
    world.step(TICK, input);
    if (world.phase === 'fulltime') break;
  }
}

/**
 * Stage one named scene on `world` and return the screen to draw.
 * - goal: a set-piece finish — a real shot from the edge of the box, the
 *   ball crossing the line through the real physics, frozen on the GOOOL!
 *   banner with the crowd up.
 * - play: open play mid-match, a pass travelling, stamina visible.
 * - shootout: a penalty, aim arrow on a corner, score 3-2.
 * - fulltime: the final whistle, full-time panel and medals.
 */
export function stageShot(name, world) {
  if (name === 'goal') {
    world.startKickoff();
    world.score = [1, 1];
    world.clock = (67.4 / 90) * 150; // 67:24 on the clock
    // Set-piece: striker owns the ball at the edge of the box, then takes
    // a real shot at the far corner; the sim plays it out to the whistle.
    world.resetPositions(0);
    const striker = world.players[4];
    striker.x = PITCH.x + PITCH.w - 300;
    striker.y = PITCH.y + PITCH.h / 2 - 40;
    world.ball.x = striker.x + 20;
    world.ball.y = striker.y;
    world.ownerIndex = 4;
    world.possessSince = 1;
    world.switchControl();
    world.doShoot(striker, 0.85, 52);
    // Play the shot out through the real physics. If the keeper somehow
    // claims it, reset the set-piece and try the other corner instead.
    for (let attempt = 0; attempt < 3 && world.phase !== 'goal'; attempt += 1) {
      for (let i = 0; i < 240 && world.phase !== 'goal'; i += 1) world.step(TICK, {});
      if (world.phase !== 'goal' && attempt < 2) {
        world.resetPositions(0);
        const retry = world.players[4];
        retry.x = PITCH.x + PITCH.w - 300;
        retry.y = PITCH.y + PITCH.h / 2 - 40;
        world.ball.x = retry.x + 20;
        world.ball.y = retry.y;
        world.ownerIndex = 4;
        world.possessSince = 1;
        world.doShoot(retry, 0.9, attempt === 0 ? -52 : 30);
      }
    }
    // Let the banner fly for half a second of celebration.
    for (let i = 0; i < 30 && world.phase === 'goal'; i += 1) world.step(TICK, {});
    return { screen: 'game' };
  }
  if (name === 'play') {
    world.startKickoff();
    world.score = [0, 0];
    world.clock = (23.2 / 90) * 150; // 23:12
    playForward(world, 14);
    return { screen: 'game' };
  }
  if (name === 'shootout') {
    world.startShootout();
    world.score = [3, 2];
    // Three kicks each already taken: SEN 3-2 ahead, fourth round, SEN to kick.
    world.shootout.kicks = [
      { team: 0, scored: true, round: 1 },
      { team: 1, scored: true, round: 1 },
      { team: 0, scored: true, round: 2 },
      { team: 1, scored: false, round: 2 },
      { team: 0, scored: true, round: 3 },
      { team: 1, scored: true, round: 3 },
    ];
    world.shootout.round = 4;
    world.shootout.turn = 0;
    world.setupShootoutKick();
    world.shootout.aimY = -GOAL_MOUTH / 2 + 14;
    return { screen: 'game' };
  }
  if (name === 'fulltime') {
    world.startKickoff();
    world.score = [2, 1];
    world.match.scored = 2;
    world.match.conceded = 1; // keep the medals honest about the forced score
    world.clock = (88.5 / 90) * 150; // 88:30, late drama
    playForward(world, 30); // plays to the whistle (or a late goal)
    if (world.phase !== 'fulltime') {
      // Force the whistle if the sim ran long without ending.
      world.clock = 150;
      world.endMatch();
    }
    return { screen: 'game' };
  }
  // Default: kick-off formation under the lights.
  world.startKickoff();
  return { screen: 'game' };
}
