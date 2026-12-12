// Each half-second is scored against the seven pads in all twelve major keys.
export const degrees = [0, 2, 4, 5, 7, 9, 11];
export const step = 0.5;

export function estimate(samples, rate) {
  const result = classify(profilesFor(samples, rate));
  result.bpm = tempo(samples, rate);
  return result;
}

export function profilesFor(samples, rate) {
  const hop = Math.round(rate * step);
  const window = Float32Array.from(
    { length: hop },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / hop),
  );
  const frame = new Float32Array(hop);
  const coefficients = Array.from(
    { length: 60 },
    (_, i) =>
      2 * Math.cos((2 * Math.PI * 440 * 2 ** ((i + 36 - 69) / 12)) / rate),
  );
  const profiles = [];

  for (let start = 0; start < samples.length; start += hop) {
    let energy = 0;
    for (let i = 0; i < hop; i++) {
      frame[i] = (samples[start + i] || 0) * window[i];
      energy += frame[i] ** 2;
    }

    const notes = new Float32Array(12);
    // Goertzel filters measure pitch energy without storing a full spectrogram.
    if (energy > 1e-6)
      coefficients.forEach((coefficient, index) => {
        let previous = 0,
          older = 0;
        for (let i = 0; i < hop; i++) {
          const value = frame[i] + coefficient * previous - older;
          older = previous;
          previous = value;
        }
        const power =
          previous ** 2 + older ** 2 - coefficient * previous * older;
        notes[index % 12] += Math.sqrt(Math.max(0, power));
      });
    const total = notes.reduce((sum, value) => sum + value, 0);
    if (total) for (let i = 0; i < 12; i++) notes[i] /= total;
    profiles.push({ notes, energy });
  }
  return profiles;
}

export function classify(profiles) {
  let loudest = 0;
  profiles.forEach(({ energy }) => {
    loudest = Math.max(loudest, energy);
  });
  let best = { score: -Infinity };
  for (let key = 0; key < 12; key++) {
    const scale = degrees.map((offset) => (offset + key) % 12);
    let score = 0;
    const lanes = profiles.map(({ notes, energy }) => {
      if (energy <= Math.max(1e-6, loudest * 0.0005)) return -1;
      const weights = scale.map((note) => notes[note]);
      const fit = weights.map(
        (root, i) => root + weights[(i + 2) % 7] + weights[(i + 4) % 7],
      );
      const peak = Math.max(...fit);
      if (peak < 0.38) return -1;
      score +=
        peak +
        0.5 * weights.reduce((sum, weight) => sum + weight, 0) +
        0.03 * (weights[0] + weights[5]);
      return fit.indexOf(peak);
    });
    if (score > best.score) best = { score, key, lanes };
  }
  // Suppress isolated changes between two matching estimates.
  best.lanes = best.lanes.map((lane, i, list) =>
    lane >= 0 && i > 0 && list[i - 1] === list[i + 1] ? list[i - 1] : lane,
  );
  best.melody = profiles.map(({ notes }, i) => {
    if (best.lanes[i] < 0) return -1;
    const strengths = degrees.map((n) => notes[(n + best.key) % 12]);
    return strengths.indexOf(Math.max(...strengths));
  });
  return best;
}

// Correlate energy onsets at 100 Hz across plausible beat periods.
export function tempo(samples, rate) {
  const stride = Math.round(rate / 100);
  const onsets = [];
  let last = 0;
  for (let i = 0; i + stride <= samples.length; i += stride) {
    let power = 0;
    for (let j = i; j < i + stride; j++) power += samples[j] ** 2;
    const energy = Math.sqrt(power);
    onsets.push(Math.max(0, energy - last));
    last = energy;
  }
  let best = 0,
    period = 0;
  for (let lag = 33; lag <= 100; lag++) {
    let score = 0;
    for (let i = lag; i < onsets.length; i++)
      score += onsets[i] * onsets[i - lag];
    if (score > best) {
      best = score;
      period = lag;
    }
  }
  return period ? Math.round(6000 / period) : null;
}
