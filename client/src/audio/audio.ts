/**
 * Sound effects synthesized live with WebAudio (like Spidi Race): no files, works offline.
 * The context starts on the first user gesture (browser autoplay rules).
 */
class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** A tone gliding from f0 to f1 Hz. */
  private tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.3) {
    const c = this.ctx;
    if (!c || !this.master || this.muted) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Filtered noise burst (whoosh, thump). */
  private noise(dur: number, freq: number, vol = 0.3, type: BiquadFilterType = 'lowpass') {
    const c = this.ctx;
    if (!c || !this.master || this.muted) return;
    const t = c.currentTime;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  /** jumps 1–3 of a chain sound higher and higher */
  jump(chain: number) {
    const base = [0, 330, 420, 520][chain] ?? 330;
    this.tone(base, base * 2.2, 0.16, 'square', 0.18);
  }
  land() {
    this.noise(0.08, 400, 0.25);
  }
  pound() {
    this.tone(160, 40, 0.3, 'sine', 0.5);
    this.noise(0.25, 300, 0.5);
  }
  poundStart() {
    this.tone(700, 1100, 0.12, 'triangle', 0.15);
  }
  roll() {
    this.noise(0.22, 1800, 0.18, 'bandpass');
  }
  dive() {
    this.noise(0.3, 1200, 0.2, 'bandpass');
  }
  respawn() {
    this.tone(880, 220, 0.4, 'triangle', 0.2);
  }
  menuMove() {
    this.tone(600, 650, 0.04, 'square', 0.06);
  }
  menuOk() {
    this.tone(700, 1050, 0.08, 'square', 0.1);
  }
}

export const audio = new Audio();
