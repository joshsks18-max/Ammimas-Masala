"use client";

/**
 * Cinematic sound for the homepage stage, synthesised with the Web Audio API (no audio files).
 *
 * - rustle:   filtered noise that follows scroll speed, like powder shifting in a jar
 * - whoosh:   a swept noise gust at each new scene
 * - thump:    a deep impact with a puff of powder when the chillies burst
 * - clink:    a glass-and-metal ring when the jar is sealed and when the free jar lands
 * - ambience: a low warm drone with faint ember crackle while the stage is on screen
 *
 * Browsers only allow audio after a user gesture, so `enable()` must be called from a click/tap/key handler.
 */
class SoundFX {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fxBus!: GainNode;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private rustleGain!: GainNode;
  private rustleFilter!: BiquadFilterNode;
  private ambienceGain!: GainNode;
  private crackleTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private last: Record<string, number> = {};
  private stageActive = true;
  enabled = false;

  private build() {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp).connect(ctx.destination);

    // a short, warm room reverb from a generated impulse response
    this.reverb = ctx.createConvolver();
    const len = Math.round(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    this.reverb.connect(wet).connect(this.master);
    this.fxBus = ctx.createGain();
    this.fxBus.connect(this.master);
    this.fxBus.connect(this.reverb);

    // shared noise source material
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < nd.length; i++) {
      // brown-ish noise: softer, more "granular" than white noise
      b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      nd[i] = b * 3.5 + (Math.random() * 2 - 1) * 0.15;
    }

    // continuous rustle, silent until the page scrolls
    const rustleSrc = ctx.createBufferSource();
    rustleSrc.buffer = this.noise;
    rustleSrc.loop = true;
    this.rustleFilter = ctx.createBiquadFilter();
    this.rustleFilter.type = "bandpass";
    this.rustleFilter.frequency.value = 900;
    this.rustleFilter.Q.value = 0.9;
    this.rustleGain = ctx.createGain();
    this.rustleGain.gain.value = 0;
    rustleSrc.connect(this.rustleFilter).connect(this.rustleGain).connect(this.master);
    rustleSrc.start();

    // ambience: a low warm drone that breathes, plus soft room noise
    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = 0;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 260;
    droneFilter.connect(this.ambienceGain).connect(this.master);
    [55, 82.41, 110.3].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? "triangle" : "sine";
      o.frequency.value = f;
      o.detune.value = (i - 1) * 6;
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.12 : 0.32;
      o.connect(g).connect(droneFilter);
      o.start();
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(droneFilter.frequency);
    lfo.start();
  }

  async enable() {
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    if (ctx.state !== "running") await ctx.resume();
    this.enabled = true;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.85, now, 0.25);
    this.setStageActive(this.stageActive);
  }

  disable() {
    this.enabled = false;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    this.stopCrackle();
    setTimeout(() => !this.enabled && this.ctx?.suspend(), 600);
  }

  /** Fade the drone and crackle in while the 3D stage is on screen, out when it isn't. */
  setStageActive(active: boolean) {
    this.stageActive = active;
    if (!this.ctx || !this.enabled) return;
    this.ambienceGain.gain.setTargetAtTime(active ? 0.05 : 0, this.ctx.currentTime, 0.8);
    if (active) this.startCrackle();
    else this.stopCrackle();
  }

  /** Scroll speed in px/s: drives the rustle's loudness and brightness. */
  velocity(v: number) {
    if (!this.ctx || !this.enabled) return;
    const speed = Math.min(1, Math.abs(v) / 4500);
    const t = this.ctx.currentTime;
    this.rustleGain.gain.setTargetAtTime(speed * 0.2, t, 0.06);
    this.rustleFilter.frequency.setTargetAtTime(500 + speed * 2600, t, 0.08);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.ctx && this.rustleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15), 140);
  }

  private throttle(key: string, ms: number) {
    const now = performance.now();
    if (now - (this.last[key] ?? 0) < ms) return false;
    this.last[key] = now;
    return true;
  }

  private noiseBurst(dest: AudioNode, start: number, dur: number) {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.connect(dest);
    src.start(start, Math.random() * 1.5, dur + 0.05);
    return src;
  }

  whoosh(direction: 1 | -1 = 1) {
    if (!this.ctx || !this.enabled || !this.throttle("whoosh", 350)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(direction > 0 ? 260 : 1800, t);
    bp.frequency.exponentialRampToValueAtTime(direction > 0 ? 2400 : 300, t + 0.45);
    bp.frequency.exponentialRampToValueAtTime(700, t + 0.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.7 * direction, t);
    pan.pan.linearRampToValueAtTime(0.7 * direction, t + 0.85);
    bp.connect(g).connect(pan).connect(this.fxBus);
    this.noiseBurst(bp, t, 0.95);
  }

  thump() {
    if (!this.ctx || !this.enabled || !this.throttle("thump", 600)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // sub impact
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.9, t + 0.012);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(og).connect(this.fxBus);
    o.start(t);
    o.stop(t + 0.8);
    // the powder puff
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(320, t + 0.7);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    lp.connect(ng).connect(this.fxBus);
    this.noiseBurst(lp, t, 0.95);
    // a dry crack on top
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2800;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.35, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    hp.connect(cg).connect(this.fxBus);
    this.noiseBurst(hp, t, 0.07);
  }

  /** Glass and metal ring: inharmonic partials with staggered decays. */
  clink(pitch = 1320) {
    if (!this.ctx || !this.enabled || !this.throttle(`clink${pitch}`, 500)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [
      [1, 0.22, 1.6],
      [2.76, 0.12, 0.9],
      [5.4, 0.07, 0.45],
      [8.93, 0.035, 0.25],
    ].forEach(([mul, amp, dec]) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = pitch * mul * (1 + (Math.random() - 0.5) * 0.004);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(this.fxBus);
      o.start(t);
      o.stop(t + dec + 0.05);
    });
  }

  private startCrackle() {
    if (this.crackleTimer || !this.ctx) return;
    const tick = () => {
      if (!this.ctx || !this.enabled || !this.stageActive) {
        this.crackleTimer = null;
        return;
      }
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 1800 + Math.random() * 3000;
      const g = ctx.createGain();
      const dur = 0.004 + Math.random() * 0.012;
      g.gain.setValueAtTime(0.012 + Math.random() * 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      hp.connect(g).connect(pan).connect(this.master);
      this.noiseBurst(hp, t, dur);
      this.crackleTimer = setTimeout(tick, 60 + Math.random() * 380);
    };
    this.crackleTimer = setTimeout(tick, 200);
  }

  private stopCrackle() {
    if (this.crackleTimer) clearTimeout(this.crackleTimer);
    this.crackleTimer = null;
  }

  /** Story cues as the homepage timeline moves from `prev` to `next` (timeline units, see stage.ts). */
  cues(prev: number, next: number, offerAt: number) {
    if (!this.enabled || prev === next) return;
    const forward = next > prev;
    const crossed = (x: number) => (forward ? prev < x && next >= x : prev > x && next <= x);
    if (Math.floor(prev) !== Math.floor(next) && next <= offerAt + 1) this.whoosh(forward ? 1 : -1);
    if (forward && crossed(1.34)) this.thump(); // chillies break into powder
    if (forward && crossed(1.88)) this.clink(1320); // the jar fills and is sealed
    if (forward && crossed(offerAt + 0.45)) {
      this.thump();
      this.clink(1760); // the free 200g jar lands
    }
  }
}

export const sound = new SoundFX();

const PREF = "am_sound";
export function readSoundPref(): boolean {
  try {
    return localStorage.getItem(PREF) === "on";
  } catch {
    return false;
  }
}
export function saveSoundPref(on: boolean) {
  try {
    localStorage.setItem(PREF, on ? "on" : "off");
  } catch {
    /* private mode: preference lasts for this visit */
  }
}
