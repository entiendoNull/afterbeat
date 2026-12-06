const RATE = 44100;

const write = async (path: string, samples: Float32Array, peak: number) => {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const gain = peak / max;
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); data.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, RATE, true); data.setUint32(28, RATE * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  text(36, 'data'); data.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s * gain)) * 32767), true));
  await Bun.write(path, data.buffer);
};

let seed = 7;
const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };

const biquad = (kind: 'lp' | 'hp' | 'bp', freq: number, q: number) => {
  const w = 2 * Math.PI * freq / RATE, a = Math.sin(w) / (2 * q), c = Math.cos(w);
  const b = kind === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
  const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x: number) => {
    const y = (b[0] * x + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
};

const render = (seconds: number, f: (t: number) => number) => {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = f(i / RATE);
  const fade = Math.round(0.004 * RATE);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
};

const kick = () => {
  let phase = 0;
  return render(0.6, (t) => {
    phase += 2 * Math.PI * (43.65 + 120 * Math.exp(-t / 0.03)) / RATE;
    const click = t < 0.004 ? noise() * (1 - t / 0.004) * 0.3 : 0;
    return Math.tanh(1.6 * (Math.sin(phase) * Math.exp(-t / 0.42) * Math.min(1, t / 0.001) + click));
  });
};

const clap = () => {
  const band = biquad('bp', 1250, 1.4);
  return render(0.32, (t) => {
    const burst = [0, 0.011, 0.022].reduce((sum, at) => sum + (t >= at && t < 0.03 ? Math.exp(-(t - at) / 0.006) : 0), 0);
    const tail = t >= 0.03 ? Math.exp(-(t - 0.03) / 0.075) : 0;
    return band(noise()) * (burst + tail);
  });
};

const hat = () => {
  const high = biquad('hp', 7200, 0.9), top = biquad('hp', 7200, 0.9);
  const partials = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => f * 1.7);
  return render(0.11, (t) => {
    const metal = partials.reduce((sum, f) => sum + Math.sign(Math.sin(2 * Math.PI * f * t)), 0) / 6;
    return top(high(metal * 0.6 + noise() * 0.5)) * Math.exp(-t / 0.028);
  });
};

const stab = () => {
  const notes = [174.61, 207.65, 261.63, 349.23];
  const phases = notes.flatMap(() => [0, 0.37]);
  let low = 0, band = 0;
  return render(0.42, (t) => {
    let saw = 0;
    notes.forEach((f, n) => [0.996, 1.004].forEach((d, k) => {
      const i = n * 2 + k;
      phases[i] = (phases[i] + f * d / RATE) % 1;
      saw += phases[i] * 2 - 1;
    }));
    const g = 2 * Math.sin(Math.PI * (600 + 3400 * Math.exp(-t / 0.07)) / RATE);
    low += g * band;
    band += g * (saw / 8 - low - 0.9 * band);
    return low * Math.min(1, t / 0.003) * Math.exp(-t / 0.16);
  });
};

await write('assets/kick.wav', kick(), 0.92);
await write('assets/clap.wav', clap(), 0.7);
await write('assets/hat.wav', hat(), 0.42);
await write('assets/stab.wav', stab(), 0.55);
