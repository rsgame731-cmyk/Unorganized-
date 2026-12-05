// Procedural early-2000s PS2-era midnight lounge background music using Web Audio API.
// Zero external dependencies; starts on user gesture and supports clean fade-in/out toggling.

interface BarSpec {
  bass: number;
  chord: number[];
}

const BARS: BarSpec[] = [
  // Dm9
  {bass: 73.42, chord: [146.83, 174.61, 220.0, 261.63, 329.63]},
  // Bbmaj7
  {bass: 58.27, chord: [116.54, 146.83, 174.61, 220.0, 261.63]},
  // Gm9
  {bass: 49.0, chord: [98.0, 116.54, 146.83, 174.61, 220.0]},
  // A7sus4
  {bass: 55.0, chord: [110.0, 146.83, 164.81, 196.0, 246.94]},
];

const BELL_STEPS: Record<number, number> = {
  2: 440.0, // A4
  5: 523.25, // C5
  7: 659.25, // E5
  10: 587.33, // D5
  13: 440.0, // A4
  15: 523.25, // C5
  18: 392.0, // G4
  21: 440.0, // A4
  23: 587.33, // D5
  26: 493.88, // B4
  29: 440.0, // A4
  31: 329.63, // E4
};

const STEP_DURATION = 0.375; // 80 BPM eighth-note grid
const TOTAL_STEPS = 32;

export class MidnightBgm {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: BiquadFilterNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private playing = false;

  public isPlaying(): boolean {
    return this.playing;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.connect(ctx.destination);

      const dryBus = ctx.createBiquadFilter();
      dryBus.type = 'lowpass';
      dryBus.frequency.setValueAtTime(2200, ctx.currentTime);
      dryBus.Q.setValueAtTime(0.7, ctx.currentTime);
      dryBus.connect(masterGain);

      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.setValueAtTime(STEP_DURATION, ctx.currentTime);

      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1100, ctx.currentTime);

      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.28, ctx.currentTime);

      const delayWet = ctx.createGain();
      delayWet.gain.setValueAtTime(0.24, ctx.currentTime);

      const delaySend = ctx.createGain();
      delaySend.gain.setValueAtTime(1.0, ctx.currentTime);

      delaySend.connect(delayNode);
      delayNode.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delayNode);
      delayFilter.connect(delayWet);
      delayWet.connect(dryBus);

      const bufferLength = Math.floor(ctx.sampleRate * 0.05);
      const noiseBuffer = ctx.createBuffer(1, bufferLength, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferLength; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.dryBus = dryBus;
      this.delaySend = delaySend;
      this.noiseBuffer = noiseBuffer;
    }

    return this.ctx;
  }

  private schedulePad(time: number, notes: number[]): void {
    if (!this.ctx || !this.dryBus) return;

    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(1250, time);
    padFilter.connect(this.dryBus);

    const padEnv = this.ctx.createGain();
    padEnv.gain.setValueAtTime(0.0001, time);
    padEnv.gain.linearRampToValueAtTime(0.055, time + 0.09);
    padEnv.gain.exponentialRampToValueAtTime(0.0008, time + STEP_DURATION * 7.8);
    padEnv.connect(padFilter);

    for (const freq of notes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(-3, time);
      osc.connect(padEnv);
      osc.start(time);
      osc.stop(time + STEP_DURATION * 8);

      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq, time);
      subOsc.detune.setValueAtTime(3, time);
      subOsc.connect(padEnv);
      subOsc.start(time);
      subOsc.stop(time + STEP_DURATION * 8);
    }
  }

  private scheduleBass(time: number, freq: number, duration: number): void {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.22, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private scheduleBell(time: number, freq: number): void {
    if (!this.ctx || !this.dryBus || !this.delaySend) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.045, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, time + 0.75);

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(this.delaySend);
    osc.start(time);
    osc.stop(time + 0.8);
  }

  private scheduleKick(time: number): void {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.22, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private scheduleHat(time: number, accent: boolean): void {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accent ? 3600 : 5400, time);
    filter.Q.setValueAtTime(accent ? 2.2 : 3.5, time);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(accent ? 0.045 : 0.022, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0005, time + (accent ? 0.07 : 0.04));

    src.connect(filter);
    filter.connect(env);
    env.connect(this.dryBus);
    src.start(time);
    src.stop(time + 0.08);
  }

  private scheduleStep(step: number, time: number): void {
    const barIndex = Math.floor(step / 8);
    const barStep = step % 8;
    const bar = BARS[barIndex];

    if (barStep === 0) {
      this.schedulePad(time, bar.chord);
      this.scheduleBass(time, bar.bass, STEP_DURATION * 3.6);
    } else if (barStep === 4) {
      this.scheduleBass(time, bar.bass, STEP_DURATION * 3.4);
    }

    if (barStep === 0 || barStep === 5) {
      this.scheduleKick(time);
    }

    this.scheduleHat(time, barStep === 2 || barStep === 6);

    const bellFreq = BELL_STEPS[step];
    if (bellFreq !== undefined) {
      this.scheduleBell(time, bellFreq);
    }
  }

  private tick = (): void => {
    if (!this.ctx || !this.playing) return;
    const lookAhead = 0.18;
    while (this.nextStepTime < this.ctx.currentTime + lookAhead) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += STEP_DURATION;
      this.currentStep = (this.currentStep + 1) % TOTAL_STEPS;
    }
  };

  public async start(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state !== 'running') {
      return false;
    }

    if (this.playing) {
      return true;
    }

    this.playing = true;
    this.nextStepTime = ctx.currentTime + 0.04;
    this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.25);

    this.tick();
    this.timerId = window.setInterval(this.tick, 80);
    return true;
  }

  public stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
