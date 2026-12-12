import { poses, types, names, natural } from "./gestures.js";
const defaults = () => [0, 1, 2, 3, 4, 5, 6];
export const prefs = {
  Left: defaults(),
  Right: defaults(),
  ...JSON.parse(localStorage.getItem("gs-options") || "{}"),
};
export function persist() {
  localStorage.setItem("gs-options", JSON.stringify(prefs));
}
export function pose(side, index) {
  return poses[prefs[side].indexOf(index)];
}
export function mapping() {
  const container = document.getElementById("mapping");
  container.innerHTML = "<b>Gesture</b><b>Left · Type</b><b>Right · Root</b>";
  poses.forEach((name, i) => {
    const text = document.createElement("span");
    text.textContent = name;
    container.append(text);
    for (const side of ["Left", "Right"]) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", side + " " + name);
      const options = side === "Left" ? types : natural.map((n) => names[n]);
      options.forEach((label) => select.add(new Option(label)));
      const values = prefs[side];
      select.selectedIndex = values[i];
      select.onchange = () => {
        const other = values.indexOf(select.selectedIndex);
        [values[other], values[i]] = [values[i], values[other]];
        persist();
        mapping();
      };
      container.append(select);
    }
  });
}
document.getElementById("defaults").onclick = () => {
  prefs.Left = defaults();
  prefs.Right = defaults();
  persist();
  mapping();
};
