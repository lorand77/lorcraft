// The few sounds of the plan: digging, building, hitting, being hurt, dying. Made here, no sound files.
let ctx: AudioContext | null = null, noise: AudioBuffer | null = null;
export type Sound = 'dig' | 'tap' | 'put' | 'hit' | 'hurt' | 'death' | 'pick' | 'eat' | 'break' | 'bell' | 'coin' | 'bow' | 'shield' | 'smash' | 'arrow' | 'throw' | 'load' | 'snip' | 'growl' | 'roar' | 'grunt' | 'smith' | 'crack' | 'sweep' | 'level' | 'light' | 'fuse' | 'boom' | 'rail' | 'neigh' | 'hiss' | 'crackle' | 'hoof';
/** Browsers allow sound only after a click or tap. */
export function wakeSound(): void {
  try {
    ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => { /* the next tap tries again */ });      // iPhones call it 'interrupted' after a phone call
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  } catch { /* no sound here */ }
}
/** volume 0..1; how far away it is, in blocks. */
export function play(s: Sound, volume: number, far = 0): void {
  const v = volume * Math.max(0, 1 - far / (s === 'bell' || s === 'boom' ? 100 : s === 'growl' || s === 'roar' ? 36 : 20)); if (!ctx || !noise || ctx.state !== 'running' || v < 0.01) return;
  const t = ctx.currentTime, c = ctx;
  const out = (loud: number, long: number, wait = 0): GainNode => { const g = c.createGain(); g.gain.setValueAtTime(loud * v, t + wait); g.gain.exponentialRampToValueAtTime(0.001, t + wait + long); g.connect(c.destination); return g; };
  const hiss = (pitch: number, loud: number, long: number, wait = 0): void => { const n = c.createBufferSource(), f = c.createBiquadFilter(); n.buffer = noise; n.playbackRate.value = 0.8 + Math.random() * 0.4; f.type = 'bandpass'; f.frequency.value = pitch * (0.85 + Math.random() * 0.3); f.Q.value = 0.9; n.connect(f).connect(out(loud, long, wait)); n.start(t + wait, Math.random() * 0.2, long); };
  const tone = (from: number, to: number, loud: number, long: number, type: OscillatorType = 'triangle', wait = 0): void => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t + wait); o.frequency.exponentialRampToValueAtTime(to, t + wait + long); o.connect(out(loud, long, wait)); o.start(t + wait); o.stop(t + wait + long); };
  if (s === 'bell') { for (const [k, loud, long] of [[.5, .3, 3.2], [1, .42, 2.6], [1.19, .2, 1.7], [1.5, .16, 1.3], [2, .2, 1.1], [2.74, .1, .6]]) tone(523 * k, 521 * k, loud, long, 'sine'); hiss(2600, .25, .04); }
  else if (s === 'tap') hiss(700, 0.28, 0.06); else if (s === 'dig') { hiss(520, 0.9, 0.16); tone(170, 70, 0.3, 0.1); }
  else if (s === 'put') { hiss(380, 0.7, 0.09); tone(210, 110, 0.35, 0.08); } else if (s === 'hit') { hiss(900, 0.6, 0.08); tone(260, 90, 0.5, 0.12); }
  else if (s === 'hurt') { tone(330, 150, 0.45, 0.2, 'sawtooth'); hiss(600, 0.4, 0.1); } else if (s === 'death') { tone(300, 60, 0.5, 0.9, 'sawtooth'); tone(200, 45, 0.4, 1.1, 'triangle', 0.1); }
  else if (s === 'bow') { tone(190, 90, 0.4, 0.14, 'triangle'); hiss(1500, 0.35, 0.12); } else if (s === 'arrow') { hiss(420, 0.7, 0.07); tone(240, 120, 0.4, 0.07); }
  else if (s === 'throw') { hiss(620, 0.55, 0.2); hiss(1100, 0.25, 0.12, 0.05); } else if (s === 'load') { tone(420, 260, 0.22, 0.05, 'square'); hiss(1900, 0.5, 0.05); tone(300, 170, 0.35, 0.09, 'triangle', 0.09); }
  else if (s === 'snip') { for (const w of [0, 0.15]) { hiss(3400, 0.5, 0.06, w); tone(1500, 900, 0.08, 0.05, 'square', w + 0.03); } }
  else if (s === 'shield') { hiss(300, 0.8, 0.1); tone(150, 95, 0.55, 0.16); tone(620, 560, 0.12, 0.2, 'square'); }
  else if (s === 'smash') { hiss(700, 0.9, 0.14); hiss(1700, 0.5, 0.1, 0.03); tone(260, 60, 0.6, 0.3, 'sawtooth'); }
  else if (s === 'growl') { for (let k = 0; k < 7; k++) tone(118 - k * 4, 84, 0.3, 0.09, 'sawtooth', k * 0.075); hiss(300, 0.35, 0.5); }
  else if (s === 'roar') { for (let k = 0; k < 9; k++) tone(92 - k * 4, 48, 0.42, 0.13, 'sawtooth', k * 0.09); hiss(220, 0.6, 0.5); hiss(180, 0.5, 0.45, 0.4); }
  else if (s === 'grunt') { for (const w of [0, 0.17, 0.3]) { tone(170, 95, 0.4, 0.11, 'sawtooth', w); hiss(520, 0.3, 0.09, w); } }
  else if (s === 'smith') for (const w of [0, 0.22, 0.44]) { tone(1240, 1190, 0.22, 0.3, 'triangle', w); tone(2090, 2060, 0.1, 0.4, 'sine', w); hiss(3000, 0.35, 0.03, w); }      // a hammer on an anvil
  else if (s === 'crack') { hiss(1700, 0.8, 0.09); tone(520, 140, 0.45, 0.14, 'square'); } else if (s === 'sweep') { hiss(800, 0.5, 0.16); hiss(1900, 0.3, 0.12, 0.06); }
  else if (s === 'level') [523, 659, 880].forEach((f, i) => tone(f, f, .16, .28, 'sine', i * .09));
  else if (s === 'light') { hiss(3600, .5, .05); hiss(2600, .4, .07, .08); hiss(700, .3, .3, .14); } else if (s === 'fuse') for (let k = 0; k < 9; k++) hiss(4200, .22, .5, k * .42);
  else if (s === 'boom') { hiss(160, 2.4, .5); hiss(90, 2.2, .5, .12); hiss(420, 1, .35); tone(95, 28, 1, .9, 'sawtooth'); tone(60, 24, .9, 1.3, 'sine', .05); }
  else if (s === 'neigh') { for (let k = 0; k < 9; k++) tone(980 - k * 62 + (k & 1 ? 110 : 0), 860 - k * 60, .16, .1, 'sawtooth', k * .075); hiss(1300, .3, .5, .05); hiss(700, .35, .25, .6); }
  else if (s === 'hiss') { hiss(3200, .4, .5); hiss(2300, .35, .4, .1); for (let k = 0; k < 5; k++) hiss(1500, .3, .02, k * .07); }
  else if (s === 'crackle') { for (let k = 0, w = 0; k < 2 + Math.random() * 4; k++, w += .03 + Math.random() * .16) hiss(1400 + Math.random() * 2600, .1 + Math.random() * .3, .015 + Math.random() * .03, w); hiss(210, .16, .5); }
  else if (s === 'hoof') { for (const w of [0, .06]) { hiss(260, .6, .07, w); tone(150, 80, .3, .07, 'triangle', w); } }
  else if (s === 'rail') { for (const w of [0, .07]) { hiss(1500, .22, .035, w); tone(170, 120, .16, .05, 'triangle', w); } }
  else if (s === 'coin') { tone(1900, 1860, 0.16, 0.12, 'sine'); tone(2540, 2500, 0.14, 0.22, 'sine', 0.06); }
  else if (s === 'pick') tone(520, 880, 0.18, 0.09, 'sine'); else if (s === 'eat') { hiss(1100, 0.4, 0.07); hiss(900, 0.4, 0.07, 0.13); hiss(1000, 0.35, 0.07, 0.26); } else if (s === 'break') { hiss(2200, 0.5, 0.12); tone(700, 200, 0.3, 0.15, 'square'); }
}
