export const poses = [
  "☝️ Index",
  "✌️ Peace",
  "🤟 ILY",
  "4 · Thumb in",
  "🖐️ Open palm",
  "👍 Thumb",
  "👌 OK",
];
export const types = ["Major", "Minor", "7", "maj7", "m7", "dim", "sus4"];
export const names = [
  "C",
  "D♭",
  "D",
  "E♭",
  "E",
  "F",
  "G♭",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];
export const intervals = [
  [0, 4, 7],
  [0, 3, 7],
  [0, 4, 7, 10],
  [0, 4, 7, 11],
  [0, 3, 7, 10],
  [0, 3, 6],
  [0, 5, 7],
];
export const natural = [0, 2, 4, 5, 7, 9, 11];

export const symbols = ["", "m", "7", "maj7", "m7", "dim", "sus4"];
export const chordName = (root, quality, shift = 0) =>
  names[(natural[root] + shift) % 12] + symbols[quality];

export function recognize(points, ratio = 1) {
  const distance = (a, b) =>
    Math.hypot((points[a].x - points[b].x) * ratio, points[a].y - points[b].y);
  const width = distance(5, 17);
  if (width < 0.01) return -1;
  const fingers = [8, 12, 16, 20].map(
    (tip) =>
      distance(tip, 0) > distance(tip - 2, 0) * 1.12 &&
      distance(tip, tip - 3) > distance(tip - 2, tip - 3) * 1.35,
  );
  const thumb = distance(4, 9) > width * 0.92 && distance(4, 5) > width * 0.62;
  const mask = fingers.map(Number).join("");
  if (distance(4, 8) < width * 0.42 && fingers.slice(1).every(Boolean))
    return 6;
  if (mask === "1000") return 0;
  if (mask === "1100") return 1;
  if (mask === "1001" && thumb) return 2;
  if (mask === "1111") return thumb ? 4 : 3;
  if (
    mask === "0000" &&
    thumb &&
    points[4].y < points[3].y &&
    distance(4, 0) > distance(3, 0)
  )
    return 5;
  return -1;
}
