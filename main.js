import "@fontsource-variable/dm-sans";
import { createIcons, Music2, X } from "lucide";
import "./track.js";
import * as synth from "./synth.js";
import { animate } from "./waves.js";
import { setupCamera } from "./tracking.js";
import { natural, names, types, intervals, chordName } from "./gestures.js";
import { prefs, pose, mapping, persist } from "./preferences.js";
import { played, shift, pausePractice, refreshGuide } from "./lesson.js";
import { renderLibrary } from "./library.js";
import { pauseVideo } from "./video-guide.js";

const get = (id) => document.getElementById(id);
createIcons({ icons: { Music2, X } });
get("logo").innerHTML = [14, 27, 37, 21, 30, 13]
  .map((h) => '<i style="height:' + h + 'px"></i>')
  .join("");
get("help").onclick = () => get("guide").showModal();
animate(get("waves"));
animate(get("hero-art"));
const letters = "ASDFGHJ";
let root = 0,
  quality = 0,
  owner = null,
  lastVolume = 65;
const volume = get("volume"),
  patch = get("patch"),
  expression = get("expression");
for (const name of Object.keys(synth.patches)) patch.add(new Option(name));
function dynamics() {
  synth.shape(+volume.value / 100, +expression.value / 100);
  document.querySelector("audio").muted = volume.value === "0";
  get("mute").textContent = volume.value === "0" ? "Unmute" : "Mute";
}
function render() {
  const offset = location.hash === "#learn" ? shift : 0;
  const notes = intervals[quality].map(
    (n) => 48 + natural[root] + n + (offset > 6 ? offset - 12 : offset),
  );
  const melodyNote = notes[0] + 12;
  const inversion = get("voicing").selectedIndex;
  for (let i = 0; i < inversion; i++) notes.push(notes.shift() + 12);
  get("chord").textContent = chordName(root, quality, offset);
  get("notes").textContent = notes.map((n) => names[n % 12]).join("   ·   ");
  get("sound-state").textContent = owner === null ? "Ready" : "Playing";
  get("left").textContent =
    "L  " + pose("Left", quality) + " · " + types[quality];
  get("right").textContent =
    "R  " + pose("Right", root) + " · " + names[natural[root]];
  get("waves").classList.toggle("playing", owner !== null);
  get("hero-art").classList.toggle("playing", owner !== null);
  for (let i = 0; i < 7; i++) {
    get("qualities").children[i].classList.toggle("active", i === quality);
    get("pads").children[i].classList.toggle(
      "active",
      owner !== null && i === root,
    );
  }
  if (owner !== null) {
    const melody =
      location.hash === "#learn" && get("level").selectedIndex === 1;
    synth.play(melody ? [melodyNote] : notes, patch.value);
    if (melody) {
      get("chord").textContent = names[(natural[root] + offset) % 12];
      get("notes").textContent = "Melody";
    }
  }
  played(owner === null ? null : { root, quality });
}
function play(index, type, source) {
  if (owner === source && root === index && quality === type) return;
  synth.unlock();
  dynamics();
  owner = source;
  root = index;
  quality = type;
  render();
}
function stop(source) {
  if (owner === null || owner !== source) return;
  owner = null;
  synth.release();
  render();
}
function bindPad(button, index, type) {
  const press = (source) => play(index, type ?? quality, source);
  button.onpointerdown = (e) => {
    if (e.button !== 0) return;
    button.setPointerCapture(e.pointerId);
    press(e.pointerId);
  };
  button.onlostpointercapture = (e) => stop(e.pointerId);
  button.onclick = (e) => {
    if (e.detail === 0) {
      const token = Symbol();
      press(token);
      setTimeout(() => stop(token), 650);
    }
  };
}
function makePads() {
  get("qualities").replaceChildren();
  get("pads").replaceChildren();
  types.forEach((type, i) => {
    const button = document.createElement("button");
    button.innerHTML =
      "<kbd>" +
      (i + 1) +
      "</kbd><b>" +
      type +
      "</b><span>" +
      pose("Left", i) +
      "</span>";
    button.onclick = () => {
      quality = i;
      render();
    };
    get("qualities").append(button);
    const pad = document.createElement("button");
    pad.innerHTML =
      "<kbd>" +
      letters[i] +
      "</kbd><b>" +
      names[natural[i]] +
      "</b><span>" +
      pose("Right", i) +
      "</span>";
    bindPad(pad, i);
    get("pads").append(pad);
  });
  get("examples").replaceChildren();
  for (const [index, type] of [
    [0, 0],
    [5, 1],
    [4, 2],
  ]) {
    const button = document.createElement("button");
    button.innerHTML =
      "<b>" +
      chordName(index, type) +
      "</b><span>L · " +
      pose("Left", type) +
      "<br>R · " +
      pose("Right", index) +
      "</span>";
    bindPad(button, index, type);
    get("examples").append(button);
  }
}
for (const id of [
  "patch",
  "voicing",
  "expression",
  "volume",
  "mode",
  "level",
]) {
  const input = get(id);
  if (prefs[id] !== undefined) input.value = prefs[id];
  input.addEventListener("input", () => {
    if (id === "patch") synth.prepare(patch.value);
    prefs[id] = input.value;
    persist();
    dynamics();
    if (id === "patch" || id === "voicing") render();
  });
}
get("mute").onclick = () => {
  if (+volume.value) {
    lastVolume = volume.value;
    volume.value = 0;
  } else volume.value = lastVolume;
  dynamics();
};
window.addEventListener("keydown", (e) => {
  if (
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches("input,select,textarea") ||
    document.querySelector("dialog[open]") ||
    get("studio").hidden
  )
    return;
  if (/^[1-7]$/.test(e.key)) {
    quality = Number(e.key) - 1;
    render();
  }
  const index = letters.indexOf(e.code.slice(3));
  if (e.code.startsWith("Key") && index >= 0) play(index, quality, e.code);
});
window.addEventListener("keyup", (e) => stop(e.code));
window.addEventListener("blur", () => stop(owner));
const stopCamera = setupCamera({
  unlock: synth.unlock,
  chord(pair) {
    if (!pair) stop("camera");
    else if (owner === null || owner === "camera")
      play(prefs.Right[pair.Right], prefs.Left[pair.Left], "camera");
  },
});
document.addEventListener("transpose", render);
function navigate() {
  const route = location.hash.slice(1) || "home";
  const page = ["play", "learn", "library", "settings"].includes(route)
    ? route
    : "home";
  stop(owner);
  if (page !== "learn") {
    pausePractice();
    pauseVideo();
  }
  for (const id of ["home", "library", "settings"])
    get(id).hidden = page !== id;
  get("studio").hidden = !["play", "learn"].includes(page);
  if (get("studio").hidden) stopCamera();
  get("studio-title").textContent =
    page === "learn" ? "Learn a song" : "Free Play";
  document.querySelector(".track").hidden = get("practice").hidden =
    page !== "learn";
  get("workspace").classList.toggle("learning", page === "learn");
  get("chart").hidden = true;
  document
    .querySelectorAll("nav a")
    .forEach((a) => a.classList.toggle("selected", a.hash === "#" + page));
  get(page === "settings" ? "sound-settings" : "studio").append(
    get("controls"),
  );
  get("suggest").hidden = page !== "learn" || !get("suggest").textContent;
  makePads();
  mapping();
  renderLibrary();
  render();
  refreshGuide();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", navigate);
synth.prepare(patch.value);
dynamics();
navigate();
