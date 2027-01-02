/** Tiny Web Audio chimes (no audio files). Call unlockAudio() from a user gesture once. */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume();
}

export function chime(kind: 'order' | 'ready' = 'order') {
  const c = getCtx();
  if (!c) return;
  const notes = kind === 'order' ? [988, 1319, 988, 1319] : [880, 1175];
  const step = 0.16;
  notes.forEach((freq, i) => {
    const t = c.currentTime + i * step;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + step);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + step + 0.02);
  });
}
