// Step player shared by every 3D scene.
//
// A scene describes its animation as an ordered list of steps
// ({ caption, dur }) plus a deterministic apply(stepIndex, progress)
// function. The player owns time: t runs from 0 to steps.length.
// Step i animates while t is in (i, i+1]. Because apply() is
// deterministic, Back, Next and the scrub bar can jump anywhere.

import { clamp } from './util.js';

export class Player {
  constructor({ ui, steps, apply, loop = false, onLoop = null, speed = 1 }) {
    this.ui = ui;
    this.steps = steps;
    this.apply = apply;
    this.loop = loop;
    this.onLoop = onLoop;
    this.speed = speed;
    this.t = 0;
    this.playing = false;
    this.stopAt = null;
    this.lastCaption = null;
    this.bind();
    this.buildDots();
    this.render();
  }

  get n() {
    return this.steps.length;
  }

  bind() {
    const { playBtn, prevBtn, nextBtn, scrub } = this.ui;
    playBtn.onclick = () => this.toggle();
    prevBtn.onclick = () => this.prev();
    nextBtn.onclick = () => this.next();
    scrub.oninput = () => {
      this.pause();
      this.seek((scrub.value / 1000) * this.n);
    };
  }

  buildDots() {
    const wrap = this.ui.dots;
    if (!wrap) return;
    wrap.replaceChildren();
    this.dots = this.steps.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step-dot';
      b.setAttribute('aria-label', `Step ${i + 1}`);
      b.addEventListener('click', () => this.playStep(i));
      wrap.append(b);
      return b;
    });
    wrap.hidden = this.steps.length > 12; // long sequences use the scrub bar
  }

  /** Index of the step currently animating (or just finished). */
  get index() {
    return clamp(Math.ceil(this.t - 1e-6) - 1, 0, this.n - 1);
  }

  play() {
    if (this.t >= this.n - 1e-6) {
      this.t = 0;
      this.onLoop?.();
    }
    this.playing = true;
    this.stopAt = null;
    this.render();
  }

  pause() {
    this.playing = false;
    this.stopAt = null;
    this.render();
  }

  toggle() {
    this.playing ? this.pause() : this.play();
  }

  /** Animate the next step, then pause. */
  next() {
    if (this.t >= this.n - 1e-6) {
      if (!this.loop) return;
      this.t = 0;
      this.onLoop?.();
    }
    const target = Math.min(Math.floor(this.t + 1e-6) + 1, this.n);
    this.playing = true;
    this.stopAt = target;
    this.render();
  }

  prev() {
    this.playing = false;
    this.stopAt = null;
    this.seek(Math.max(0, Math.ceil(this.t - 1e-6) - 1));
  }

  seek(t) {
    this.t = clamp(t, 0, this.n);
    this.render();
  }

  /** Jump to the start of a step and play just that step. */
  playStep(i) {
    this.t = i;
    this.playing = true;
    this.stopAt = i + 1;
    this.render();
  }

  restart({ play = true } = {}) {
    this.t = 0;
    this.playing = play;
    this.stopAt = null;
    this.render();
  }

  tick(dt) {
    if (!this.playing) return;
    const step = this.steps[Math.min(Math.floor(this.t), this.n - 1)];
    this.t += (dt * this.speed) / (step.dur || 2);
    if (this.stopAt != null && this.t >= this.stopAt) {
      this.t = this.stopAt;
      this.playing = false;
      this.stopAt = null;
    } else if (this.t >= this.n) {
      if (this.loop) {
        this.t = 0;
        this.onLoop?.();
      } else {
        this.t = this.n;
        this.playing = false;
      }
    }
    this.render();
  }

  caption(i = this.index) {
    const c = this.steps[i].caption;
    return typeof c === 'function' ? c() : c;
  }

  /** Re-apply the current state, e.g. after a toggle changes the scene. */
  render() {
    const i = this.index;
    const p = clamp(this.t - i);
    this.apply(i, p, this.t);
    const { playBtn, scrub, stepLabel, caption } = this.ui;
    playBtn.textContent = this.playing ? 'Pause' : this.t >= this.n - 1e-6 ? 'Replay' : 'Play';
    playBtn.setAttribute('aria-label', this.playing ? 'Pause animation' : 'Play animation');
    scrub.value = String(Math.round((this.t / this.n) * 1000));
    scrub.setAttribute('aria-valuetext', `Step ${i + 1} of ${this.n}`);
    stepLabel.textContent = `Step ${i + 1} of ${this.n}`;
    const text = this.caption(i);
    if (text !== this.lastCaption) {
      caption.textContent = text;
      this.lastCaption = text;
      caption.classList.remove('cap-in');
      void caption.offsetWidth; // restart the fade-in
      caption.classList.add('cap-in');
    }
    this.dots?.forEach((d, k) => {
      const state = k < i ? 'done' : k === i ? 'current' : '';
      if (d.dataset.state !== state) {
        d.dataset.state = state;
        if (state === 'current') d.setAttribute('aria-current', 'step');
        else d.removeAttribute('aria-current');
      }
    });
  }
}
