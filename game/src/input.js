// Senja Cup — keyboard and mouse.
// One job: turn keys and clicks into one input frame per tick, with edges
// (pressed / released) the world can act on exactly once.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0 };
    this.clicked = null; // { x, y } consumed by one frame
    this.shootHeld = false;
    this.shootReleased = false;
    this.passPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.anyKey = false;
    this.canvas = canvas;
    this.attach();
  }

  attach() {
    globalThis.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        this.anyKey = true;
        if (e.key === ' ') this.shootHeld = true;
        if (e.key === 'x' || e.key === 'X') this.passPressed = true;
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') this.pausePressed = true;
        if (e.key === 'm' || e.key === 'M') this.mutePressed = true;
      }
      this.keys.add(e.key.toLowerCase());
    });
    globalThis.addEventListener('keyup', (e) => {
      if (e.key === ' ') {
        this.shootHeld = false;
        this.shootReleased = true;
      }
      this.keys.delete(e.key.toLowerCase());
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * this.canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * this.canvas.height;
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * this.canvas.width;
      const y = ((e.clientY - r.top) / r.height) * this.canvas.height;
      this.mouse.x = x;
      this.mouse.y = y;
      this.clicked = { x, y };
    });
  }

  /** Movement vector from WASD or arrows, normalized. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.sqrt(x * x + y * y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  sprinting() {
    return this.keys.has('shift');
  }

  /** One frame for the world. Edges are consumed here, so each fires once. */
  frame() {
    const mv = this.moveVector();
    const out = {
      mx: mv.x,
      my: mv.y,
      sprint: this.sprinting(),
      shootHeld: this.shootHeld,
      shootReleased: this.shootReleased,
      passPressed: this.passPressed,
      pausePressed: this.pausePressed,
      mutePressed: this.mutePressed,
      anyKey: this.anyKey,
    };
    if (this.clicked) {
      out.clickX = this.clicked.x;
      out.clickY = this.clicked.y;
      // A click is also a pass toward that point while playing.
      out.passPressed = true;
    }
    this.shootReleased = false;
    this.passPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.anyKey = false;
    this.clicked = null;
    return out;
  }
}
