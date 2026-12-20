// BALLAST procedural audio: no samples, everything synthesised. Wind rises
// with speed, the rail winch creaks while the crate stack slides, rings
// chime, a dropped crate whistles away, touchdown thuds by sink rate, and
// the stall warning is a honest horn. Starts on first input (autoplay law).

export class BallastAudio {
  constructor() {
    this.ctx = null;
    this.windGain = null;
    this.creakGain = null;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = this.ctx = new AudioCtor();

    // Wind: filtered noise, gain and brightness follow airspeed.
    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 480;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter).connect(this.windGain).connect(ctx.destination);
    noise.start();

    // Rail creak: slow sawtooth through a narrow filter, only while sliding.
    this.creakOsc = ctx.createOscillator();
    this.creakOsc.type = 'sawtooth';
    this.creakOsc.frequency.value = 72;
    const creakFilter = ctx.createBiquadFilter();
    creakFilter.type = 'bandpass';
    creakFilter.frequency.value = 340;
    creakFilter.Q.value = 6;
    this.creakGain = ctx.createGain();
    this.creakGain.gain.value = 0;
    this.creakOsc.connect(creakFilter).connect(this.creakGain).connect(ctx.destination);
    this.creakOsc.start();

    // Engine: low square hum tracking throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'square';
    this.engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();
  }

  update(plane, railMoving) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const speedFrac = plane.speed / 118;
    this.windGain.gain.setTargetAtTime(plane.airborne ? 0.02 + speedFrac * 0.16 : 0, t, 0.12);
    this.windFilter.frequency.setTargetAtTime(320 + speedFrac * 900, t, 0.12);
    this.creakGain.gain.setTargetAtTime(railMoving ? 0.035 : 0, t, 0.05);
    if (railMoving) this.creakOsc.frequency.setTargetAtTime(64 + Math.abs(plane.rail) * 36, t, 0.05);
    this.engineGain.gain.setTargetAtTime(plane.airborne ? 0.012 + plane.throttle * 0.05 : 0, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(48 + plane.throttle * 52, t, 0.1);
  }

  tone(freq, seconds, type, gain, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  ringChime(index) {
    this.tone(660 + index * 55, 0.5, 'sine', 0.16);
    this.tone(990 + index * 55, 0.7, 'sine', 0.1);
  }

  crateDrop() { this.tone(900, 0.85, 'sine', 0.07, 240); }
  crateSplash() { this.tone(220, 0.3, 'triangle', 0.12, 90); }
  stallHorn() { this.tone(196, 0.34, 'square', 0.07); }
  touchdown(sink) { this.tone(88, 0.45, 'sine', Math.min(0.4, 0.1 + sink * 0.035), 42); }
  crash() {
    this.tone(64, 0.9, 'sawtooth', 0.3, 30);
    this.tone(140, 0.5, 'square', 0.16, 55);
  }
}
