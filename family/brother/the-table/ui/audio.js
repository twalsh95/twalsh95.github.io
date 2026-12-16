// Optional extras (off by default): soft synthesized ambience and read-aloud narration.
let ctx = null, master = null, nodes = [];

export function ambientStart(volume = 0.3, mood = 'wind') {
  try {
    ctx = ctx || new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    ambientStop();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    master.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, volume)) * 0.25, ctx.currentTime + 2);
    // wind: filtered noise with a slow wobble
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; // audio texture only, not game randomness
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = mood === 'fire' ? 900 : 420; bp.Q.value = 0.7;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 180; lfo.connect(lg); lg.connect(bp.frequency);
    src.connect(bp); bp.connect(master); src.start(); lfo.start();
    // low drone
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mood === 'tense' ? 61 : 55; const og = ctx.createGain(); og.gain.value = 0.18; o.connect(og); og.connect(master); o.start();
    nodes = [src, lfo, o];
  } catch { /* audio unavailable */ }
}
export function ambientVolume(v) { if (master && ctx) master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.25, ctx.currentTime, 0.3); }
export function ambientStop() { for (const n of nodes) { try { n.stop(); } catch { /* */ } } nodes = []; if (master) { try { master.disconnect(); } catch { /* */ } master = null; } }

export function speak(text, enabled) {
  if (!enabled || !globalThis.speechSynthesis) return;
  try { const u = new SpeechSynthesisUtterance(text.replace(/[🔒✦]/g, '')); u.rate = 1; speechSynthesis.speak(u); } catch { /* */ }
}
export function stopSpeaking() { try { globalThis.speechSynthesis?.cancel(); } catch { /* */ } }
