/** master gain at full volume (0.6, the default, gives the mix of the versions up to 0.7.0) */
const MASTER = 0.35 / 0.6;

/**
 * Sound effects synthesized live with WebAudio (like Spidi Race): no files, works offline.
 * The context starts on the first user gesture (browser autoplay rules).
 */
class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 0.6;

  /** 0 (off) .. 1; anything else is ignored */
  setVolume(v: number) {
    if (!(v >= 0 && v <= 1)) return;
    this.volume = v;
    if (this.master) this.master.gain.value = v * MASTER;
  }

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * MASTER;
        this.master.connect(this.ctx.destination);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** A tone gliding from f0 to f1 Hz, starting `delay` seconds from now. */
  private tone(f0: number, f1: number, dur: number, type: OscillatorType = 'square', vol = 0.3, delay = 0) {
    const c = this.ctx;
    if (!c || !this.master || !this.volume) return;
    const t = c.currentTime + delay;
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
    if (!c || !this.master || !this.volume) return;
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
  bubble() {
    [300, 420, 560].forEach((f, i) => this.tone(f, f * 1.5, 0.18, 'sine', 0.22, i * 0.09));
  }
  bubblePop() {
    this.tone(900, 1700, 0.06, 'sine', 0.3);
    this.noise(0.05, 3000, 0.2, 'highpass');
  }
  portal() {
    [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone(f, f * 1.5, 0.3, 'sine', 0.16, i * 0.07));
    this.noise(0.6, 900, 0.18, 'bandpass');
  }
  respawn() {
    this.tone(880, 220, 0.4, 'triangle', 0.2);
  }
  coin() {
    this.tone(988, 988, 0.06, 'square', 0.1);
    this.tone(1319, 1319, 0.16, 'square', 0.1, 0.06);
  }
  redCoin() {
    [880, 1109, 1319, 1760].forEach((f, i) => this.tone(f, f, 0.08, 'triangle', 0.18, i * 0.05));
  }
  star() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, f * 1.01, 0.18, 'square', 0.12, i * 0.08));
  }
  /** a short fanfare when the level is done */
  finish() {
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => this.tone(f, f, i === 6 ? 0.6 : 0.16, 'square', 0.12, i * 0.13));
  }
  heart() {
    this.tone(660, 990, 0.2, 'sine', 0.25);
    this.tone(990, 1320, 0.2, 'sine', 0.2, 0.1);
  }
  checkpoint() {
    [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.12, 'triangle', 0.2, i * 0.07));
  }
  spring() {
    this.tone(180, 720, 0.35, 'sine', 0.35);
  }
  crate() {
    this.noise(0.18, 900, 0.45, 'bandpass');
    this.tone(220, 110, 0.12, 'square', 0.12);
  }
  enemyDown() {
    this.tone(700, 160, 0.18, 'square', 0.16);
  }
  hurt() {
    this.tone(520, 180, 0.35, 'sawtooth', 0.2);
  }
  attack() {
    this.noise(0.12, 2600, 0.2, 'highpass');
  }
  spin() {
    this.noise(0.45, 1600, 0.25, 'bandpass');
    this.tone(300, 900, 0.4, 'triangle', 0.08);
  }
  reflect() {
    this.tone(1400, 2200, 0.12, 'triangle', 0.25);
  }
  shoot() {
    this.tone(260, 140, 0.12, 'square', 0.12);
  }
  slam() {
    this.tone(90, 30, 0.6, 'sine', 0.7);
    this.noise(0.5, 220, 0.6);
  }
  bossHit() {
    this.tone(300, 80, 0.5, 'sawtooth', 0.3);
    this.tone(1200, 400, 0.3, 'square', 0.12, 0.05);
  }
  ko() {
    [523, 440, 349, 262].forEach((f, i) => this.tone(f, f * 0.98, 0.2, 'triangle', 0.2, i * 0.16));
  }
  menuMove() {
    this.tone(600, 650, 0.04, 'square', 0.06);
  }
  menuOk() {
    this.tone(700, 1050, 0.08, 'square', 0.1);
  }
}

export const audio = new Audio();
