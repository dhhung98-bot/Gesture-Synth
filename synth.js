let audio, filter, master;
let voices = [];
const patches = [
  [
    ["triangle", 0, 0],
    ["sine", -12, 0],
    ["triangle", 0, 6],
  ],
  [
    ["sine", 0, 0],
    ["sine", 12, 0],
    ["sine", 19, 2],
  ],
  [
    ["sine", 0, 0],
    ["sine", 12, 0],
    ["sine", -12, 0],
  ],
  [
    ["sawtooth", 0, -6],
    ["sawtooth", 0, 6],
    ["triangle", -12, 0],
  ],
];
export function unlock() {
  if (!audio) {
    audio = new AudioContext();
    filter = audio.createBiquadFilter();
    master = audio.createGain();
    filter.connect(master).connect(audio.destination);
  }
  return audio.resume();
}
export function shape(volume, expression) {
  if (!audio) return;
  master.gain.setTargetAtTime(
    (volume * (0.06 + 0.94 * expression)) / 16,
    audio.currentTime,
    0.025,
  );
  filter.frequency.setTargetAtTime(
    300 + 5200 * expression ** 2,
    audio.currentTime,
    0.04,
  );
}
export function release() {
  for (const { envelope, oscillator } of voices) {
    const now = audio.currentTime;
    envelope.gain.setTargetAtTime(0, now, 0.07);
    oscillator.stop(now + 0.5);
  }
  voices = [];
}
export function play(notes, patch) {
  release();
  for (const midi of notes) {
    for (const [type, offset, detune] of patches[patch]) {
      const oscillator = audio.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = 440 * 2 ** ((midi + offset - 69) / 12);
      oscillator.detune.value = detune;
      const envelope = audio.createGain();
      envelope.gain.value = 0;
      envelope.gain.setTargetAtTime(
        1,
        audio.currentTime,
        patch === 0 ? 0.055 : 0.012,
      );
      oscillator.connect(envelope).connect(filter);
      oscillator.start();
      voices.push({ envelope, oscillator });
    }
  }
}
