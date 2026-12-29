// Soft surf and a little chime, made on the spot. Off until the owner turns it on.
let ctx: AudioContext | null = null, out: GainNode | null = null, on = false;

function begin() {
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = 0;
  out.connect(ctx.destination);
  const n = ctx.sampleRate * 6, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let low = 0;
  for (let i = 0; i < n; i++) { low = 0.96 * low + 0.04 * (Math.random() * 2 - 1); d[i] = low * 4; }
  // Fade the ends together so the loop has no click.
  for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
  // Three layers of waves that roll in at their own pace.
  for (const [cut, vol, pace, rate] of [[420, 0.5, 0.09, 0.8], [1100, 0.22, 0.13, 1], [2600, 0.1, 0.07, 1.3]]) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), a = ctx.createGain();
    s.buffer = buf; s.loop = true; s.loopEnd = (n - 4000) / ctx.sampleRate; s.playbackRate.value = rate;
    f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.value = vol; l.frequency.value = pace; a.gain.value = vol * 0.7;
    l.connect(a).connect(g.gain);
    s.connect(f).connect(g).connect(out);
    s.start(); l.start();
  }
}
export function setSound(want: boolean) {
  on = want;
  if (want && !ctx) begin();
  if (!ctx || !out) return;
  if (want) void ctx.resume();
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(want ? 0.5 : 0, ctx.currentTime, 0.4);
}
/** One half-beat of the boombox. `n` counts them. */
export function groove(n: number) {
  if (!on || !ctx || !out) return;
  const t = ctx.currentTime, play = (hz: number, to: number, vol: number, long: number, type: OscillatorType) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + long);
    o.connect(g).connect(out!);
    o.start(t); o.stop(t + long);
  };
  if (n % 2 === 0) play(130, 45, 0.5, 0.18, 'sine');
  const tune = [220, 0, 262, 330, 0, 294, 262, 0, 175, 0, 220, 262, 196, 0, 247, 294][n % 16];
  if (tune) play(tune, tune, 0.14, 0.22, 'triangle');
}
function hit(notes: number[], long: number, vol: number, type: OscillatorType) {
  if (!on || !ctx || !out) return;
  for (const hz of notes) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + long);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + long);
  }
}
/** Iron on iron as a lift locks out. */
export const clank = () => hit([523, 1244, 2093], 0.35, 0.16, 'triangle');
/** The bar comes down for good. */
export const thud = () => hit([58, 87], 0.4, 0.6, 'sine');
/** Two soft notes when a bot writes back. */
export function chime() {
  if (!on || !ctx || !out) return;
  [659, 988].forEach((hz, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.12;
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(g).connect(out!);
    o.start(t); o.stop(t + 0.75);
  });
}
