export function summarize(points, count) {
  const accuracy = count ? points / (count * 1000) : 0;
  return accuracy >= 0.95
    ? "S"
    : accuracy >= 0.85
      ? "A"
      : accuracy >= 0.7
        ? "B"
        : accuracy >= 0.55
          ? "C"
          : "D";
}
export function judgement(delay) {
  if (delay <= 0.22) return ["Perfect", 1000];
  if (delay <= 0.48) return ["Great", 750];
  if (delay <= 0.95) return ["Good", 500];
  return ["Miss", 0];
}
export function sections(data, level) {
  const output = [];
  data.lanes.forEach((lane, i) => {
    const edit = data.changes?.[i];
    const melody = level === 1 && data.melody?.[i] >= 0;
    const root = edit?.root ?? (melody ? data.melody[i] : lane);
    const quality =
      edit?.quality ??
      (melody
        ? 0
        : level === 2
          ? [3, 4, 4, 3, 2, 4, 5][lane]
          : [0, 1, 1, 0, 0, 1, 5][lane]);
    const last = output.at(-1);
    if (
      last &&
      last.end === i &&
      last.root === root &&
      last.quality === quality
    )
      last.end++;
    else output.push({ start: i, end: i + 1, root, quality });
  });
  return output;
}
