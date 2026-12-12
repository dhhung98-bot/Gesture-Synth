let audio, filter, master;
let voices = [];
// Oscillator, attack, decay, sustain, harmonic and detune.
export const patches = {
  "Grand Piano": ["triangle", 0.006, 1.1, 0.08, 12, 1],
  "Acoustic Guitar": ["triangle", 0.004, 0.55, 0.04, 19, 3],
  "Electric Guitar": ["sawtooth", 0.008, 0.9, 0.25, 12, 4],
  Violin: ["sawtooth", 0.12, 0.6, 0.8, 12, 2],
  Strings: ["sawtooth", 0.24, 0.7, 0.75, 0, 9],
  Synth: ["square", 0.025, 0.3, 0.45, -12, 2],
  "Future Bass": ["sawtooth", 0.06, 0.45, 0.58, -12, 12],
  "Lo-fi": ["triangle", 0.05, 0.5, 0.32, 0, 10],
  EDM: ["square", 0.005, 0.22, 0.23, 7, 6],
  "Ambient Pad": ["sine", 0.25, 1, 0.86, 19, 5],
  "Warm pad": ["triangle", 0.16, 0.5, 0.8, -12, 6],
  "Glass keys": ["sine", 0.008, 0.75, 0.18, 19, 2],
  "Soft organ": ["sine", 0.03, 0.4, 0.93, 12, 0],
  "Saw strings": ["sawtooth", 0.1, 0.9, 0.7, 0, 6],
};
export function unlock() {
  if (!audio) {
    audio = new AudioContext();
    filter = audio.createBiquadFilter();
    master = audio.createGain();
    filter
      .connect(master)
      .connect(audio.createDynamicsCompressor())
      .connect(audio.destination);
  }
  return audio.resume();
}
export function shape(volume, expression) {
  if (!audio) return;
  master.gain.setTargetAtTime(
    (volume * (0.05 + 0.95 * expression)) / 8,
    audio.currentTime,
    0.02,
  );
  filter.frequency.setTargetAtTime(
    350 + 5100 * expression ** 2,
    audio.currentTime,
    0.04,
  );
}
export function release() {
  for (const { envelope, oscillator } of voices) {
    const now = audio.currentTime;
    envelope.gain.cancelScheduledValues(now);
    envelope.gain.setTargetAtTime(0, now, 0.045);
    oscillator.stop(now + 0.35);
  }
  voices = [];
}
export function play(notes, patch) {
  release();
  const [type, attack, decay, sustain, harmonic, detune] = patches[patch];
  notes.forEach((midi, i) => {
    const start =
      audio.currentTime + (patch.includes("Guitar") ? i * 0.018 : 0);
    if (sampledVoice(patch, midi, start)) return;
    for (const [offset, cents, gain] of [
      [0, 0, 0.8],
      [harmonic, detune, 0.24],
      [0, -detune, 0.23],
    ]) {
      const oscillator = audio.createOscillator();
      oscillator.type = offset ? "sine" : type;
      oscillator.frequency.value = 440 * 2 ** ((midi + offset - 69) / 12);
      oscillator.detune.value = cents;
      const envelope = audio.createGain();
      envelope.gain.value = 0;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(gain, start + attack);
      envelope.gain.setTargetAtTime(gain * sustain, start + attack, decay);
      oscillator.connect(envelope).connect(filter);
      oscillator.start(start);
      voices.push({ envelope, oscillator });
    }
  });
}

const soundfonts = {
  "Grand Piano": "acoustic_grand_piano",
  "Acoustic Guitar": "acoustic_guitar_steel",
  "Electric Guitar": "electric_guitar_clean",
  Violin: "violin",
  Strings: "string_ensemble_1",
};
const banks = new Map();
export async function prepare(patch) {
  if (!soundfonts[patch] || banks.has(patch) || location.protocol === "file:")
    return;
  const samples = new Map();
  banks.set(patch, samples);
  try {
    const response = await fetch(
      "https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/" +
        soundfonts[patch] +
        "-mp3.js",
      { credentials: "omit" },
    );
    if (!response.ok) throw new Error("Instrument unavailable");
    const text = await response.text();
    const decoder = new OfflineAudioContext(1, 1, 44100);
    // Extract audio data only. Never execute the remote SoundFont script.
    for (const match of text.matchAll(
      /"(C|Eb|Gb|A)([3-6])":\s*"data:audio\/mp3;base64,([^"]+)"/g,
    )) {
      const midi =
        (Number(match[2]) + 1) * 12 +
        ["C", "Eb", "Gb", "A"].indexOf(match[1]) * 3;
      const bytes = Uint8Array.from(atob(match[3]), (c) => c.charCodeAt(0));
      samples.set(midi, await decoder.decodeAudioData(bytes.buffer));
    }
  } catch {
    banks.delete(patch);
  }
}
function sampledVoice(patch, midi, start) {
  const bank = banks.get(patch);
  if (!bank?.size) return false;
  const nearest = [...bank.keys()].reduce((a, b) =>
    Math.abs(a - midi) < Math.abs(b - midi) ? a : b,
  );
  if (Math.abs(nearest - midi) > 5) return false;
  const oscillator = audio.createBufferSource();
  oscillator.buffer = bank.get(nearest);
  oscillator.playbackRate.value = 2 ** ((midi - nearest) / 12);
  const envelope = audio.createGain();
  envelope.gain.value = 2.6;
  oscillator.connect(envelope).connect(filter);
  oscillator.start(start);
  voices.push({ oscillator, envelope });
  return true;
}
