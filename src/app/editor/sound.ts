/** Short synthesised sounds; nothing is loaded from files. */
let ctx: AudioContext | null = null,
  noise: AudioBuffer | null = null;
const audio = () => {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
  return ctx;
};
/** two bricks clicking together: a sharp tick with two short plastic tones */
export function click(pitch = 1, delay = 0, volume = 0.7) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay / 1000;
  if (!noise) {
    noise = c.createBuffer(1, 2400, 48000);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 160);
  }
  const out = c.createGain();
  out.gain.value = volume * 0.16;
  out.connect(c.destination);
  const n = c.createBufferSource();
  n.buffer = noise;
  n.playbackRate.value = pitch;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 3400 * pitch;
  f.Q.value = 0.8;
  n.connect(f).connect(out);
  n.start(t);
  for (const [hz, g, d] of [
    [1750, 0.5, 0.035],
    [2900, 0.28, 0.022],
    [620, 0.45, 0.05],
  ]) {
    const o = c.createOscillator(),
      a = c.createGain();
    o.frequency.setValueAtTime(hz * pitch, t);
    o.frequency.exponentialRampToValueAtTime(hz * pitch * 0.82, t + d);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + 0.0015);
    a.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(a).connect(out);
    o.start(t);
    o.stop(t + d + 0.01);
  }
}
/** the hum of electric motors: two detuned tones whose pitch follows the speed and whose strength follows the load */
export class Hum {
  private a: { o: OscillatorNode[]; g: GainNode; f: BiquadFilterNode } | null = null;
  set(speed: number, load: number) {
    const c = audio();
    if (!c) return;
    if (!this.a) {
      if (speed < 0.02) return;
      const g = c.createGain();
      g.gain.value = 0;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      f.connect(g).connect(c.destination);
      const o = [1, 1.51, 3.02].map((_, i) => {
        const x = c.createOscillator();
        x.type = i === 1 ? 'triangle' : 'sawtooth';
        const q = c.createGain();
        q.gain.value = [0.5, 0.35, 0.12][i];
        x.connect(q).connect(f);
        x.start();
        return x;
      });
      this.a = { o, g, f };
    }
    const t = c.currentTime;
    const hz = 55 + Math.min(1.4, speed) * 210;
    this.a.o.forEach((o, i) => o.frequency.setTargetAtTime(hz * [1, 1.51, 3.02][i], t, 0.05));
    this.a.f.frequency.setTargetAtTime(500 + speed * 1500, t, 0.05);
    this.a.g.gain.setTargetAtTime(speed < 0.02 ? 0 : 0.012 + 0.03 * Math.min(1, load), t, 0.06);
  }
  stop() {
    if (!this.a) return;
    const { o, g } = this.a;
    this.a = null;
    try {
      g.gain.setTargetAtTime(0, ctx!.currentTime, 0.03);
      o.forEach(x => x.stop(ctx!.currentTime + 0.2));
    } catch {
      /* already closed */
    }
  }
}
/** something breaking or hitting: a low knock with a rattle */
export function knock(strength = 0.6) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const g = c.createGain();
  g.gain.setValueAtTime(0.22 * strength, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.16);
  g.connect(c.destination);
  const o = c.createOscillator();
  o.frequency.setValueAtTime(230, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  o.connect(g);
  o.start(t);
  o.stop(t + 0.18);
  for (let i = 0; i < 3; i++) click(0.7 + Math.random() * 0.5, 20 + i * 34 + Math.random() * 20, 0.35 * strength);
}
