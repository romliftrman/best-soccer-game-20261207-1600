// Senja Cup — the match itself: state, rules, goals, shootouts, ladder, medals.
// One job: own every rule of the game. No DOM, no canvas: a Node test can
// run a whole match headlessly by calling step() with fixed inputs.

import {
  PITCH, GOAL_MOUTH, STEP, MATCH_REAL_SECONDS, MATCH_MINUTES,
  TEAMS, SQUADS, SPEED, STAMINA, BALL, LADDER, MEDALS, PLAYER_R, BALL_R,
} from './config.js';
import { makeRng } from './rng.js';
import { clamp, dist, stepBall, stepPlayer, separatePlayers, passTarget } from './physics.js';
import { decideAI, autopilotInput, choosePassMate, attackGoalX, ownGoalX } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_SAVE = 4;
export const EVENT_SHOOTOUT_END = 8;
export const EVENT_KICK = 16;
export const EVENT_STEAL = 32;

const SPOT_X = 0.78; // penalty spot, fraction of pitch from the kicker's own goal

function homeXY(team, slot) {
  const dir = team === 0 ? 1 : -1;
  const hx = slot.hx;
  // Mirror the home spot for the team attacking left.
  const fx = team === 0 ? hx : 1 - hx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.hy * PITCH.h,
  };
}

export class World {
  constructor(seed = 1, mode = 'kickoff') {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.mode = mode;
    this.players = [];
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0 };
    this.ownerIndex = -1;
    this.score = [0, 0];
    this.clock = 0;
    this.phase = 'title';
    this.kickoffTimer = 0;
    this.goalBanner = 0;
    this.lastGoal = null; // { team, name, minute }
    this.lastTouch = -1; // player index of the last shot/pass
    this.lastShot = null; // { x, y, team } where the last shot was taken
    this.crowd = 0.3;
    this.controlledIndex = 4;
    this.charge = 0;
    this.charging = false;
    this.stealClock = new Map();
    this.possessSince = 0;
    this.pendingPass = null;
    this.events = 0;
    this.newMedals = [];
    this.medals = new Set();
    this.career = { goals: 0, passes: 0, steals: 0, wins: 0, streak: 0, bestStreak: 0 };
    this.match = this.freshMatchStats();
    this.ladder = { rung: 0, form: 50, favour: 50, wins: 0 };
    this.opponent = TEAMS[1].name;
    this.opponentStrength = 1;
    this.shootout = null;
    this.training = { targets: [], points: 0, hits: 0, shots: 0 };
    this.trailed = false;
    this.sprinted = false;
    this.loadSave();
    this.resetPositions();
  }

  freshMatchStats() {
    return {
      goalsBy: new Map(), passes: 0, steals: 0, saves: 0, shots: 0,
      shotsOnTarget: 0, conceded: 0, scored: 0,
    };
  }

  // ---- persistence (guarded: the hosted site may refuse storage) ----
  loadSave() {
    try {
      const raw = globalThis.localStorage?.getItem('senja-cup-save');
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.career) this.career = { ...this.career, ...s.career };
      if (Array.isArray(s.medals)) this.medals = new Set(s.medals);
      if (s.ladder) this.ladder = { ...this.ladder, ...s.ladder };
    } catch { /* storage unavailable: play session-only */ }
  }

  saveGame() {
    try {
      globalThis.localStorage?.setItem('senja-cup-save', JSON.stringify({
        career: this.career,
        medals: [...this.medals],
        ladder: this.ladder,
      }));
    } catch { /* ignore */ }
  }

  // ---- setup ----
  resetPositions(kickoffTeam = 0) {
    this.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let i = 0; i < 5; i += 1) {
        const slot = SQUADS[team][i];
        const at = homeXY(team, slot);
        this.players.push({
          team, role: slot.role, name: slot.name, num: slot.num,
          x: at.x, y: at.y, vx: 0, vy: 0,
          home: at, stamina: STAMINA.max, controlled: false,
        });
      }
    }
    this.ball.x = PITCH.x + PITCH.w / 2;
    this.ball.y = PITCH.y + PITCH.h / 2;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
    this.ball.vz = 0;
    // Kick-off: the midfielders stand over the ball; the kick-off team owns it.
    const mf = this.players[kickoffTeam * 5 + 3];
    mf.x = this.ball.x - (kickoffTeam === 0 ? 16 : -16);
    mf.y = this.ball.y;
    this.ownerIndex = kickoffTeam * 5 + 3;
    this.possessSince = 0;
    this.stealClock.clear();
    this.pendingPass = null;
    this.switchControl();
  }

  startKickoff() {
    this.mode = 'kickoff';
    this.opponent = TEAMS[1].name;
    this.opponentStrength = 1;
    this.score = [0, 0];
    this.clock = 0;
    this.match = this.freshMatchStats();
    this.trailed = false;
    this.sprinted = false;
    this.newMedals = [];
    this.resetPositions(0);
    this.phase = 'play';
    this.kickoffTimer = 0.8;
  }

  startLadder() {
    this.mode = 'ladder';
    const rung = LADDER[Math.min(this.ladder.rung, LADDER.length - 1)];
    this.opponent = rung.name;
    this.opponentStrength = rung.strength;
    this.score = [0, 0];
    this.clock = 0;
    this.match = this.freshMatchStats();
    this.trailed = false;
    this.sprinted = false;
    this.newMedals = [];
    this.resetPositions(0);
    this.phase = 'play';
    this.kickoffTimer = 0.8;
  }

  startTraining() {
    this.mode = 'training';
    this.score = [0, 0];
    this.clock = 0;
    this.match = this.freshMatchStats();
    this.training = { targets: [], points: 0, hits: 0, shots: 0 };
    this.spawnTargets();
    this.resetPositions(0);
    this.phase = 'training';
    this.kickoffTimer = 0;
  }

  spawnTargets() {
    const cy = PITCH.y + PITCH.h / 2;
    const gx = PITCH.x + PITCH.w;
    this.training.targets = [
      { x: gx - 12, y: cy - GOAL_MOUTH / 2 + 18, r: 20, alive: true },
      { x: gx - 12, y: cy, r: 16, alive: true },
      { x: gx - 12, y: cy + GOAL_MOUTH / 2 - 18, r: 20, alive: true },
    ];
  }

  startShootout() {
    this.mode = 'shootout';
    this.score = [0, 0];
    this.clock = 0;
    this.match = this.freshMatchStats();
    this.shootout = {
      round: 1, kicks: [], turn: 0, state: 'aim',
      aimY: 0, power: 0, timer: 0, kicker: 0, result: null,
    };
    this.resetPositions(0);
    this.setupShootoutKick();
    this.phase = 'shootout';
  }

  setupShootoutKick() {
    const s = this.shootout;
    const kickingTeam = s.turn;
    const gx = attackGoalX(kickingTeam);
    const cy = PITCH.y + PITCH.h / 2;
    // Kicker at the spot, goalkeeper on the line, everyone else watches.
    this.resetPositions(kickingTeam);
    const kicker = this.players[kickingTeam * 5 + 4];
    const spotX = kickingTeam === 0
      ? PITCH.x + SPOT_X * PITCH.w
      : PITCH.x + (1 - SPOT_X) * PITCH.w;
    kicker.x = spotX;
    kicker.y = cy;
    this.ball.x = spotX + (kickingTeam === 0 ? 18 : -18);
    this.ball.y = cy;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
    this.ownerIndex = kickingTeam * 5 + 4;
    s.kicker = kickingTeam * 5 + 4;
    s.state = 'aim';
    s.aimY = 0;
    s.power = 0;
    s.timer = 0;
    s.result = null;
    this.controlledIndex = kickingTeam === 0 ? s.kicker : -1;
    this.players.forEach((p) => { p.controlled = false; });
    if (kickingTeam === 0) this.players[s.kicker].controlled = true;
  }

  // ---- clock ----
  matchMinute() {
    return (this.clock / MATCH_REAL_SECONDS) * MATCH_MINUTES;
  }

  clockText() {
    const m = this.matchMinute();
    const mm = Math.floor(m);
    const ss = Math.floor((m - mm) * 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  switchControl() {
    // Control the outfielder nearest the ball on the human team (team 0).
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < 5; i += 1) {
      const p = this.players[i];
      if (p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    this.players.forEach((p) => { p.controlled = false; });
    if (best >= 0) {
      this.controlledIndex = best;
      this.players[best].controlled = true;
    }
  }

  // ---- actions ----
  doPass(p, dx, dy) {
    const mate = choosePassMate(this, p, dx, dy);
    if (!mate) return false;
    const t = passTarget(p, mate);
    const len = Math.sqrt(t.dx * t.dx + t.dy * t.dy) || 1;
    this.ball.vx = (t.dx / len) * BALL.passSpeed;
    this.ball.vy = (t.dy / len) * BALL.passSpeed;
    this.ball.z = 0;
    this.ownerIndex = -1;
    this.lastTouch = this.players.indexOf(p);
    this.pendingPass = { receiver: this.players.indexOf(mate), until: this.clock + 1.4 };
    this.possessSince = 0;
    this.events |= EVENT_KICK;
    return true;
  }

  doShoot(p, power, aimY) {
    const gx = attackGoalX(p.team);
    const cy = PITCH.y + PITCH.h / 2;
    const ty = clamp(cy + aimY, cy - GOAL_MOUTH / 2 + 6, cy + GOAL_MOUTH / 2 - 6);
    const dx = gx - p.x;
    const dy = ty - p.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = BALL.shotMin + power * (BALL.shotMax - BALL.shotMin);
    this.ball.vx = (dx / len) * speed;
    this.ball.vy = (dy / len) * speed;
    this.ball.z = 6 + power * 26;
    this.ball.vz = 26;
    this.ownerIndex = -1;
    this.lastTouch = this.players.indexOf(p);
    this.lastShot = { x: p.x, y: p.y, team: p.team };
    this.pendingPass = null;
    this.match.shots += 1;
    if (p.team === 0) this.crowd = Math.min(1, this.crowd + 0.25);
    this.events |= EVENT_KICK;
  }

  // ---- main step ----
  step(dt, input = {}) {
    this.events = 0;
    if (this.phase === 'play' || this.phase === 'training') {
      this.stepPlay(dt, input);
    } else if (this.phase === 'goal') {
      this.goalBanner -= dt;
      this.stepCrowd(dt);
      if (this.goalBanner <= 0) {
        this.resetPositions(this.lastGoal.team === 0 ? 1 : 0);
        this.phase = this.mode === 'training' ? 'training' : 'play';
        this.kickoffTimer = 0.8;
      }
    } else if (this.phase === 'shootout') {
      this.stepShootout(dt, input);
    }
    // Clock only runs in real play.
    if (this.phase === 'play') {
      this.clock += dt;
      if (this.clock >= MATCH_REAL_SECONDS) this.endMatch();
    }
    return this.events;
  }

  stepCrowd(dt) {
    this.crowd += (0.3 - this.crowd) * 0.25 * dt;
  }

  stepPlay(dt, input) {
    if (this.kickoffTimer > 0) {
      this.kickoffTimer -= dt;
      return;
    }
    const human = this.controlledIndex >= 0 ? this.players[this.controlledIndex] : null;

    // 1. Decide every player's intent.
    const intents = new Array(this.players.length);
    for (let i = 0; i < this.players.length; i += 1) {
      const p = this.players[i];
      if (p.controlled && human === p && this.ownerIndex >= 0) {
        intents[i] = this.humanIntent(p, input);
      } else if (p.controlled && human === p) {
        intents[i] = this.humanIntent(p, input);
      } else {
        intents[i] = decideAI(this, p);
      }
    }

    // 2. Move everyone (stamina gates sprint).
    for (let i = 0; i < this.players.length; i += 1) {
      const p = this.players[i];
      const it = intents[i];
      let speed = p.role === 'GK' ? SPEED.gk : SPEED.walk;
      const wantSprint = it.sprint && p.stamina > STAMINA.lowAt;
      if (wantSprint) {
        speed = SPEED.sprint;
        p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
        if (p.controlled) this.sprinted = true;
      } else {
        p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
      }
      if (p.stamina < STAMINA.lowAt) speed *= 0.72;
      if (it.slow) speed *= 0.5; // a keeper reacting to a shot dives late
      const strength = p.team === 1 ? this.opponentStrength : 1;
      stepPlayer(p, it.mx, it.my, speed * strength, dt);
    }
    separatePlayers(this.players);

    // 3. Human actions (pass / charged shot) on the controlled owner.
    if (human && this.ownerIndex === this.controlledIndex) {
      if (input.passPressed) {
        const dx = input.clickX !== undefined
          ? input.clickX - human.x
          : (input.mx !== 0 || input.my !== 0 ? input.mx : (human.team === 0 ? 1 : -1));
        const dy = input.clickY !== undefined
          ? input.clickY - human.y
          : (input.mx !== 0 || input.my !== 0 ? input.my : 0);
        this.doPass(human, dx, dy);
      }
      if (input.shootNow) {
        // Autopilot (or a scripted frame): shoot at once with the given power.
        const aimY = input.clickY !== undefined ? (input.clickY - (PITCH.y + PITCH.h / 2)) * 0.5 : 0;
        this.doShoot(human, input.shootPower ?? 0.7, aimY);
        this.charging = false;
        this.charge = 0;
      }
      if (input.shootHeld) {
        this.charging = true;
        this.charge = Math.min(1, this.charge + dt / 0.9);
      } else if (this.charging && input.shootReleased) {
        const aimY = input.clickY !== undefined ? (input.clickY - (PITCH.y + PITCH.h / 2)) * 0.5 : 0;
        this.doShoot(human, this.charge, aimY);
        this.charging = false;
        this.charge = 0;
      }
      if (!input.shootHeld) {
        this.charging = false;
        this.charge = 0;
      }
    } else {
      this.charging = false;
      this.charge = 0;
    }

    // 4. AI owners act (decideAI already asked to pass/shoot).
    for (let i = 0; i < this.players.length; i += 1) {
      const p = this.players[i];
      if (p.controlled || this.ownerIndex !== i) continue;
      const it = intents[i];
      if (it.pass) {
        const gx = attackGoalX(p.team);
        this.doPass(p, gx - p.x, (PITCH.y + PITCH.h / 2) - p.y);
      } else if (it.shoot) {
        this.doShoot(p, it.charge || 0.6, (this.rng.next() - 0.5) * GOAL_MOUTH * 0.7);
      }
    }

    // 4b. A goalkeeper who collects the ball distributes it after a beat.
    if (this.ownerIndex >= 0) {
      const o = this.players[this.ownerIndex];
      if (o.role === 'GK' && this.possessSince > 0.8) {
        const gx = attackGoalX(o.team);
        this.doPass(o, gx - o.x, (PITCH.y + PITCH.h / 2) - o.y);
      }
    }

    // 5. Ball: dribble with its owner, or roll free.
    if (this.ownerIndex >= 0) {
      const o = this.players[this.ownerIndex];
      const dirx = o.vx;
      const diry = o.vy;
      const len = Math.sqrt(dirx * dirx + diry * diry);
      const nx = len > 1 ? dirx / len : (o.team === 0 ? 1 : -1);
      const ny = len > 1 ? diry / len : 0;
      this.ball.x = o.x + nx * (PLAYER_R + BALL_R + 2);
      this.ball.y = o.y + ny * (PLAYER_R + BALL_R + 2);
      this.ball.vx = o.vx;
      this.ball.vy = o.vy;
      this.ball.z = 0;
      this.possessSince += dt;
    } else {
      const goal = stepBall(this.ball, dt);
      if (goal) {
        this.onGoal(goal === 'goal-right' ? 0 : 1);
        return;
      }
      this.tryTrap();
    }

    // 6. Pressing steals the ball from the carrier.
    if (this.ownerIndex >= 0 && this.possessSince > 0.6) {
      const carrier = this.players[this.ownerIndex];
      for (let i = 0; i < this.players.length; i += 1) {
        const p = this.players[i];
        if (p.team === carrier.team) continue;
        const d = dist(p.x, p.y, carrier.x, carrier.y);
        const key = i;
        if (d < BALL.stealDist) {
          const held = (this.stealClock.get(key) || 0) + dt;
          this.stealClock.set(key, held);
          if (held > BALL.stealHold) {
            this.ownerIndex = i;
            this.possessSince = 0;
            this.stealClock.clear();
            this.match.steals += 1;
            if (p.team === 0) this.career.steals += 1;
            this.events |= EVENT_STEAL;
            this.switchControl();
            break;
          }
        } else {
          this.stealClock.set(key, 0);
        }
      }
    }

    // 7. Goalkeeper save: a fast ball at the keeper is parried, not trapped.
    if (this.ownerIndex < 0) {
      for (let i = 0; i < this.players.length; i += 1) {
        const p = this.players[i];
        if (p.role !== 'GK') continue;
        const speed = Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy);
        const d = dist(p.x, p.y, this.ball.x, this.ball.y);
        if (speed > 480 && d < 16) {
          const away = p.team === 0 ? 1 : -1;
          this.ball.vx = away * 260 + (this.rng.next() - 0.5) * 240;
          this.ball.vy = (this.rng.next() - 0.5) * 420;
          this.ball.z = 10;
          this.ball.vz = 20;
          this.match.saves += 1;
          this.crowd = Math.min(1, this.crowd + 0.2);
          this.events |= EVENT_SAVE;
          break;
        }
      }
    }

    // 8. Training targets: a shot that crosses a live ring scores.
    if (this.mode === 'training' && this.ownerIndex < 0) {
      for (const t of this.training.targets) {
        if (!t.alive) continue;
        if (dist(this.ball.x, this.ball.y, t.x, t.y) < t.r + BALL_R) {
          t.alive = false;
          this.training.points += t.r === 16 ? 30 : 20;
          this.training.hits += 1;
          this.crowd = 1;
          this.events |= EVENT_GOAL;
          if (this.training.targets.every((q) => !q.alive)) {
            this.awardMedal('training-ace');
            this.spawnTargets();
          }
          break;
        }
      }
    }

    this.stepCrowd(dt);

    // Trailing tracking for the comeback medal.
    if (this.score[0] < this.score[1]) this.trailed = true;
  }

  tryTrap() {
    const speed = Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy);
    if (speed > BALL.trapSpeed) return;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.players.length; i += 1) {
      const p = this.players[i];
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0 && bestD < BALL.trapDist) {
      // A pending pass that reaches its man counts as completed.
      if (this.pendingPass && this.pendingPass.receiver === best && this.clock < this.pendingPass.until) {
        this.match.passes += 1;
        this.career.passes += 1;
      }
      this.pendingPass = null;
      this.ownerIndex = best;
      this.possessSince = 0;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.switchControl();
    }
  }

  humanIntent(p, input) {
    const out = { mx: input.mx || 0, my: input.my || 0, sprint: !!input.sprint, pass: false, shoot: false, charge: 0 };
    return out;
  }

  onGoal(scoringTeam) {
    this.score[scoringTeam] += 1;
    const shooter = this.lastTouch >= 0 ? this.players[this.lastTouch] : null;
    const minute = this.matchMinute();
    const scorerName = shooter && shooter.team === scoringTeam ? shooter.name : TEAMS[scoringTeam].name;
    this.lastGoal = { team: scoringTeam, name: scorerName, minute };
    this.goalBanner = 2.4;
    this.crowd = 1;
    this.phase = 'goal';
    this.match.scored += scoringTeam === 0 ? 1 : 0;
    this.match.conceded += scoringTeam === 1 ? 1 : 0;
    if (scoringTeam === 0) {
      this.career.goals += 1;
      const key = scorerName;
      this.match.goalsBy.set(key, (this.match.goalsBy.get(key) || 0) + 1);
      this.awardMedal('first-goal');
      if (this.match.goalsBy.get(key) >= 3) this.awardMedal('hat-trick');
      if (this.match.scored >= 5) this.awardMedal('five-goals');
      if (minute >= 85) this.awardMedal('golden-goal');
      if (this.lastShot && this.lastShot.team === 0) {
        const d = dist(this.lastShot.x, this.lastShot.y, attackGoalX(0), PITCH.y + PITCH.h / 2);
        if (d > 430) this.awardMedal('long-shot');
      }
    }
    this.events |= EVENT_GOAL;
  }

  endMatch() {
    this.phase = 'fulltime';
    const won = this.score[0] > this.score[1];
    const drawn = this.score[0] === this.score[1];
    if (won) {
      this.career.wins += 1;
      this.career.streak += 1;
      this.career.bestStreak = Math.max(this.career.bestStreak, this.career.streak);
      this.awardMedal('first-win');
      if (this.career.streak >= 5) this.awardMedal('wins-5');
      if (this.match.conceded === 0) this.awardMedal('clean-sheet');
      if (this.trailed) this.awardMedal('comeback');
      const avgStamina = this.players.slice(0, 5).reduce((s, p) => s + p.stamina, 0) / 5;
      if (avgStamina > 70) this.awardMedal('stamina-hero');
      if (!this.sprinted) this.awardMedal('no-sprint-win');
      if (this.mode === 'kickoff' && this.opponent === TEAMS[1].name) this.awardMedal('derby-win');
    } else {
      this.career.streak = 0;
    }
    if (this.match.steals >= 10) this.awardMedal('press-master');
    if (this.match.saves >= 5) this.awardMedal('saves-5');
    if (this.career.passes >= 100) this.awardMedal('pass-100');
    if (this.career.goals >= 10) this.awardMedal('goals-10');
    if (this.career.goals >= 25) this.awardMedal('goals-25');
    if (this.ladder.favour >= 90) this.awardMedal('crowd-favourite');
    if (this.mode === 'ladder') {
      if (won) {
        this.ladder.wins += 1;
        this.ladder.form = clamp(this.ladder.form + 8, 0, 100);
        this.ladder.favour = clamp(this.ladder.favour + 6, 0, 100);
        this.ladder.rung = Math.min(this.ladder.rung + 1, LADDER.length - 1);
        if (this.ladder.rung >= 3) this.awardMedal('ladder-3');
        if (this.ladder.rung >= 6) this.awardMedal('ladder-6');
        if (this.ladder.rung >= 9) this.awardMedal('ladder-9');
        if (this.ladder.wins >= 12) this.awardMedal('ladder-12');
      } else {
        this.ladder.form = clamp(this.ladder.form - 6, 0, 100);
        this.ladder.favour = clamp(this.ladder.favour - 4, 0, 100);
      }
    }
    this.saveGame();
    this.events |= EVENT_FULLTIME;
  }

  // ---- shootout ----
  stepShootout(dt, input) {
    const s = this.shootout;
    if (!s) return;
    if (s.state === 'aim') {
      // Aim with mouse (click sets the corner) or keys; Space/click kicks.
      if (input.clickY !== undefined) {
        const cy = PITCH.y + PITCH.h / 2;
        s.aimY = clamp(input.clickY - cy, -GOAL_MOUTH / 2 + 8, GOAL_MOUTH / 2 - 8);
      }
      if (input.my) s.aimY = clamp(s.aimY + input.my * 260 * dt, -GOAL_MOUTH / 2 + 8, GOAL_MOUTH / 2 - 8);
      if (s.turn === 0) {
        if (input.shootHeld) {
          s.power = Math.min(1, s.power + dt / 0.8);
        } else if (s.power > 0.05 && input.shootReleased) {
          this.takeShootoutKick(s.aimY, s.power);
        }
        if (input.passPressed) this.takeShootoutKick(s.aimY, 0.6);
      } else {
        // AI kicker: a beat of thought, then a kick at a random corner.
        s.timer += dt;
        if (s.timer > 0.9) {
          this.takeShootoutKick((this.rng.next() - 0.5) * GOAL_MOUTH * 0.8, 0.45 + this.rng.next() * 0.5);
        }
      }
      // Idle keepers shuffle on the line.
      this.idleKeeper(dt);
    } else if (s.state === 'flight') {
      // A keeper who guessed right parries the ball when it reaches him.
      const gk = this.players[(1 - s.turn) * 5];
      if (s.saved && dist(this.ball.x, this.ball.y, gk.x, gk.y) < 46) {
        this.ball.vx = -this.ball.vx * 0.25;
        this.ball.vy = (this.rng.next() - 0.5) * 380;
        this.ball.z = 8;
        this.ball.vz = 18;
        this.resolveShootoutKick(false);
        return;
      }
      const goal = stepBall(this.ball, dt);
      this.idleKeeper(dt);
      if (goal) {
        this.resolveShootoutKick(true);
      } else if (s.timer > 0) {
        s.timer -= dt;
        if (s.timer <= 0) this.resolveShootoutKick(false);
      }
      const speed = Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy);
      if (speed < 30 && s.state === 'flight') this.resolveShootoutKick(false);
    } else if (s.state === 'done') {
      s.timer -= dt;
      if (s.timer <= 0) this.nextShootoutKick();
    }
    this.stepCrowd(dt);
  }

  idleKeeper(dt) {
    const s = this.shootout;
    const defendingTeam = 1 - s.turn;
    const gk = this.players[defendingTeam * 5];
    const cy = PITCH.y + PITCH.h / 2;
    s.shuffle = (s.shuffle || 0) + dt;
    const target = cy + Math.sin(s.shuffle * 2 + s.round) * 26;
    gk.y += clamp(target - gk.y, -140 * dt, 140 * dt);
  }

  takeShootoutKick(aimY, power) {
    const s = this.shootout;
    const kicker = this.players[s.kicker];
    const gx = attackGoalX(s.turn);
    const cy = PITCH.y + PITCH.h / 2;
    const ty = clamp(cy + aimY, cy - GOAL_MOUTH / 2 + 4, cy + GOAL_MOUTH / 2 - 4);
    const dx = gx - kicker.x;
    const dy = ty - kicker.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = 640 + power * 320;
    this.ball.vx = (dx / len) * speed;
    this.ball.vy = (dy / len) * speed;
    this.ball.z = 8 + power * 20;
    this.ball.vz = 22;
    this.ownerIndex = -1;
    // The keeper guesses a corner: a right guess at low power is a save.
    const gk = this.players[(1 - s.turn) * 5];
    const guess = (this.rng.next() - 0.5) * GOAL_MOUTH;
    const correct = Math.abs(guess - aimY) < 34;
    s.saved = correct && power < 0.82;
    s.gkDive = guess;
    gk.vy = Math.sign(guess) * 420;
    s.state = 'flight';
    s.timer = 1.6;
    this.events |= EVENT_KICK;
  }

  resolveShootoutKick(scored) {
    const s = this.shootout;
    if (s.saved) scored = false;
    s.result = scored ? 'GOAL' : s.saved ? 'SAVED' : 'MISS';
    if (scored) {
      this.score[s.turn] += 1;
      this.crowd = 1;
      if (s.turn === 0) this.career.goals += 1;
    } else if (s.saved) {
      this.match.saves += 1;
    }
    s.kicks.push({ team: s.turn, scored, round: s.round });
    s.state = 'done';
    s.timer = 1.4;
    this.events |= EVENT_GOAL;
  }

  nextShootoutKick() {
    const s = this.shootout;
    const taken = [0, 0];
    for (const k of s.kicks) taken[k.team] += 1;
    // Early decision: one side cannot catch up inside 5 rounds.
    const remaining = (t) => 5 - taken[t];
    if (taken[0] >= 5 && taken[1] >= 5) {
      if (this.score[0] !== this.score[1]) return this.endShootout();
      // Sudden death: keep going one kick each.
    } else if (taken[0] === 5 && taken[1] === 5) {
      return this.endShootout();
    } else if (taken[0] >= 3 && this.score[0] > this.score[1] + remaining(1)) {
      return this.endShootout();
    } else if (taken[1] >= 3 && this.score[1] > this.score[0] + remaining(0)) {
      return this.endShootout();
    }
    if (taken[0] === taken[1]) {
      s.round = taken[0] + 1;
      s.turn = 0;
    } else {
      s.turn = 1;
    }
    this.setupShootoutKick();
  }

  endShootout() {
    const s = this.shootout;
    const won = this.score[0] > this.score[1];
    if (won) {
      this.awardMedal('shootout-win');
      this.career.wins += 1;
      this.career.streak += 1;
    } else {
      this.career.streak = 0;
    }
    this.saveGame();
    s.state = 'over';
    this.phase = 'fulltime';
    this.events |= EVENT_SHOOTOUT_END | EVENT_FULLTIME;
  }

  // ---- medals ----
  awardMedal(id) {
    if (this.medals.has(id)) return false;
    const def = MEDALS.find((m) => m.id === id);
    if (!def) return false;
    this.medals.add(id);
    this.newMedals.push(def);
    return true;
  }

  medalList() {
    return MEDALS.map((m) => ({ ...m, earned: this.medals.has(m.id) }));
  }
}
