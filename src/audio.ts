/**
 * All sound is synthesised with the Web Audio API: no audio files are shipped or fetched.
 * The AudioContext is created lazily on the first user gesture, as browsers require.
 */

export type AmbientKind = 'off' | 'brown' | 'rain' | 'waves';

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (!ctx) {
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

/** Call from a user gesture so later chimes (fired by timers) are allowed to play. */
export function unlockAudio(): void {
  audio();
}

function bellNote(ac: AudioContext, out: AudioNode, freq: number, at: number, gain: number): void {
  // A soft bell: a fundamental plus two inharmonic partials, each decaying at its own rate.
  const partials: Array<[number, number, number]> = [
    [1, 1, 2.6],
    [2.76, 0.28, 1.4],
    [5.4, 0.08, 0.7],
  ];
  for (const [ratio, level, decay] of partials) {
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * level), at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
}

/** Gentle three-note chime: rising when a break begins, falling back when focus begins. */
export function chime(volume: number, kind: 'break' | 'focus'): void {
  const ac = audio();
  if (!ac || volume <= 0) return;
  const master = ac.createGain();
  master.gain.value = 0.22 * volume;
  master.connect(ac.destination);
  const now = ac.currentTime + 0.02;
  const notes = kind === 'break' ? [523.25, 659.25, 783.99] : [783.99, 659.25, 587.33];
  notes.forEach((f, i) => bellNote(ac, master, f, now + i * 0.22, 0.9 - i * 0.12));
}

/** Short, quiet tick for start and pause. */
export function tap(volume: number, up: boolean): void {
  const ac = audio();
  if (!ac || volume <= 0) return;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  const t = ac.currentTime;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(up ? 520 : 600, t);
  osc.frequency.exponentialRampToValueAtTime(up ? 760 : 420, t + 0.09);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.08 * volume, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(env).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.16);
}

/** Builds a seamless looping noise buffer; the tail is cross-faded into the head. */
function noiseBuffer(ac: AudioContext, colour: 'brown' | 'pink'): AudioBuffer {
  const seconds = 8;
  const fade = Math.floor(ac.sampleRate * 0.5);
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(2, length, ac.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const raw = new Float32Array(length + fade);
    if (colour === 'brown') {
      let last = 0;
      for (let i = 0; i < raw.length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        raw[i] = last * 3.2;
      }
    } else {
      // Paul Kellet's economy pink-noise filter.
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < raw.length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
      }
    }
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) data[i] = raw[i];
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      data[i] = raw[i] * t + raw[length + i] * (1 - t);
    }
  }
  return buffer;
}

interface AmbientGraph {
  stop: () => void;
  output: GainNode;
}

function buildAmbient(ac: AudioContext, kind: Exclude<AmbientKind, 'off'>, destination: AudioNode): AmbientGraph {
  const output = ac.createGain();
  output.gain.value = 0;
  output.connect(destination);
  const nodes: AudioScheduledSourceNode[] = [];

  const source = ac.createBufferSource();
  source.buffer = noiseBuffer(ac, kind === 'rain' ? 'pink' : 'brown');
  source.loop = true;
  nodes.push(source);

  if (kind === 'brown') {
    const low = ac.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 900;
    source.connect(low).connect(output);
  } else if (kind === 'rain') {
    const high = ac.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 450;
    const low = ac.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 7000;
    const level = ac.createGain();
    level.gain.value = 0.55;
    source.connect(high).connect(low).connect(level).connect(output);
  } else {
    // Waves: brown noise whose loudness and brightness swell slowly, like surf.
    const low = ac.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 600;
    const swell = ac.createGain();
    swell.gain.value = 0.55;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.085;
    const depth = ac.createGain();
    depth.gain.value = 0.42;
    lfo.connect(depth).connect(swell.gain);
    const cutoffDepth = ac.createGain();
    cutoffDepth.gain.value = 380;
    lfo.connect(cutoffDepth).connect(low.frequency);
    source.connect(low).connect(swell).connect(output);
    nodes.push(lfo);
  }
  for (const n of nodes) n.start();
  return {
    output,
    stop: () => {
      for (const n of nodes) {
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
      }
      output.disconnect();
    },
  };
}

let ambient: { kind: AmbientKind; graph: AmbientGraph } | null = null;

/** Starts, changes or stops the ambient sound with short fades. */
export function setAmbient(kind: AmbientKind, volume: number): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  if (ambient && ambient.kind === kind) {
    ambient.graph.output.gain.setTargetAtTime(kind === 'off' ? 0 : volume * 0.5, t, 0.15);
    return;
  }
  if (ambient) {
    const old = ambient.graph;
    old.output.gain.setTargetAtTime(0, t, 0.2);
    window.setTimeout(() => old.stop(), 1200);
    ambient = null;
  }
  if (kind === 'off') return;
  const graph = buildAmbient(ac, kind, ac.destination);
  graph.output.gain.setTargetAtTime(volume * 0.5, t, 0.4);
  ambient = { kind, graph };
}
