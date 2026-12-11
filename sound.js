// Lightweight Web Audio API sound effects (no external audio assets required)

(function (root) {
  'use strict';

  class SoundManager {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    _ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _tone(freq, duration, type = 'sine', gainVal = 0.12, delay = 0) {
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playRoll() {
      this._tone(240, 0.06, 'triangle', 0.08, 0);
      this._tone(320, 0.06, 'triangle', 0.08, 0.06);
      this._tone(280, 0.06, 'triangle', 0.08, 0.12);
      this._tone(380, 0.08, 'triangle', 0.1, 0.18);
    }

    playStep() {
      this._tone(520, 0.07, 'sine', 0.09, 0);
    }

    playUnlock() {
      this._tone(440, 0.1, 'sine', 0.11, 0);
      this._tone(660, 0.14, 'sine', 0.12, 0.08);
    }

    playBonusTen() {
      this._tone(523.25, 0.1, 'triangle', 0.12, 0);
      this._tone(659.25, 0.1, 'triangle', 0.12, 0.09);
      this._tone(783.99, 0.18, 'triangle', 0.14, 0.18);
    }

    playCapture() {
      this._tone(220, 0.12, 'sawtooth', 0.11, 0);
      this._tone(130, 0.2, 'sawtooth', 0.12, 0.08);
    }

    playHome() {
      this._tone(587.33, 0.1, 'sine', 0.12, 0);
      this._tone(739.99, 0.1, 'sine', 0.12, 0.08);
      this._tone(880, 0.22, 'sine', 0.14, 0.16);
    }

    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._tone(n, 0.22, 'triangle', 0.14, idx * 0.11);
      });
    }
  }

  root.LudoSound = new SoundManager();
})(typeof window !== 'undefined' ? window : globalThis);
