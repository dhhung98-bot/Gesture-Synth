import "@fontsource-variable/dm-sans";
import {
  createIcons,
  CircleHelp,
  Volume2,
  VolumeX,
  Video,
  Music2,
  ChevronDown,
  AudioLines,
  Layers,
  SlidersHorizontal,
  X,
} from "lucide";
import "./track.js";
import { played } from "./lesson.js";
import { degrees } from "./harmony.js";
import * as synth from "./synth";
import { animate } from "./waves";
import { setupCamera } from "./tracking";

const get = (id) => document.getElementById(id);
const icons = {
  CircleHelp,
  Volume2,
  VolumeX,
  Video,
  Music2,
  ChevronDown,
  AudioLines,
  Layers,
  SlidersHorizontal,
  X,
};
createIcons({ icons });
get("logo").innerHTML = [14, 27, 37, 21, 30, 13]
  .map((h) => '<b style="height:' + h + 'px"></b>')
  .join("");
get("help").onclick = () => get("guide").showModal();
animate(get("waves"));

const letters = "ASDFGHJ";
const colors = [
  "#ff926f",
  "#ffb874",
  "#f5d982",
  "#b8db9b",
  "#91d9ce",
  "#a7c5f7",
  "#ceb3f4",
];
const roots = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

const qualities = ["maj7", "m7", "m7", "maj7", "7", "m7", "ø7"];
const key = get("key");
const voicing = get("voicing");
const expression = get("expression");
const volume = get("volume");
const patch = get("patch");
let selected = 0;
let source = null;
let scale;
roots.forEach((root) => key.add(new Option(root + " major")));
const pads = Array.from(letters, (letter, index) => {
  const pad = document.createElement("button");
  pad.className = "pad";
  pad.style.setProperty("--pad", colors[index]);
  pad.innerHTML = "<span></span><kbd>" + letter + "</kbd>";
  pad.onpointerdown = (e) => {
    if (e.button !== 0) return;
    pad.setPointerCapture(e.pointerId);
    trigger(index, e.pointerId);
  };
  pad.onlostpointercapture = (e) => stop(e.pointerId);
  pad.oncontextmenu = (e) => e.preventDefault();
  pad.onclick = (e) => {
    if (e.detail === 0) {
      const token = Symbol();
      trigger(index, token);
      setTimeout(() => stop(token), 700);
    }
  };
  get("pads").append(pad);
  get("lanes").append(document.createElement("span"));
  return pad;
});

function changeKey() {
  const tonic = key.selectedIndex;
  const naturals = "CDEFGAB";
  scale = degrees.map((offset, i) => {
    const letter = naturals[(naturals.indexOf(roots[tonic][0]) + i) % 7];
    const difference = (tonic + offset - roots.indexOf(letter) + 12) % 12;
    return letter + (difference === 11 ? "♭" : difference === 1 ? "♯" : "");
  });
  pads.forEach((pad, i) => {
    pad.firstChild.textContent = scale[i] + qualities[i];
    get("lanes").children[i].textContent = (i + 1) + " · " + scale[i];
  });
  render();
}
function render() {
  played(source === null ? null : selected);
  const inversion = voicing.selectedIndex;
  const order = [0, 2, 4, 6]
    .map((step, i) => selected + step + (i < inversion ? 7 : 0))
    .sort((a, b) => a - b);
  get("chord").textContent = scale[selected] + qualities[selected];
  get("notes").innerHTML = order
    .map((n) => "<span>" + scale[n % 7] + "</span>")
    .join("");
  pads.forEach((pad, i) => {
    const active = source !== null && selected === i;
    pad.classList.toggle("active", active);
    get("lanes").children[i].classList.toggle("active", active);
  });
  get("waves").classList.toggle("playing", source !== null);
  if (source !== null) {
    const base = 48 + key.selectedIndex - (key.selectedIndex > 6 ? 12 : 0);
    synth.play(
      order.map((n) => base + degrees[n % 7] + 12 * Math.floor(n / 7)),
      patch.selectedIndex,
    );
  }
}
function trigger(index, owner) {
  if (source === owner && selected === index) return;
  synth.unlock();
  dynamics();
  source = owner;
  selected = index;
  render();
}
function stop(owner) {
  if (source !== owner) return;
  source = null;
  synth.release();
  render();
}
let previousVolume = 65;
function dynamics() {
  for (const input of [volume, expression])
    input.style.setProperty("--fill", input.value + "%");
  get("percent").textContent = expression.value + "%";
  synth.shape(volume.value / 100, expression.value / 100);
}
function updateVolume() {
  const muted = volume.value === "0";
  document.querySelector("audio").muted = muted;
  get("mute").setAttribute("aria-label", muted ? "Unmute" : "Mute");
  get("mute").innerHTML =
    '<i data-lucide="' + (muted ? "volume-x" : "volume-2") + '"></i>';
  createIcons({ icons });
  dynamics();
}
get("mute").onclick = () => {
  if (+volume.value) {
    previousVolume = volume.value;
    volume.value = 0;
  } else volume.value = previousVolume;
  updateVolume();
};
volume.oninput = updateVolume;
expression.oninput = dynamics;
voicing.onchange = patch.onchange = render;
key.onchange = changeKey;
changeKey();
dynamics();
window.addEventListener("keydown", (e) => {
  if (
    e.target === get("song-url") ||
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    document.querySelector("dialog[open]")
  )
    return;
  if (e.code.startsWith("Key") && letters.includes(e.code.slice(3)))
    trigger(letters.indexOf(e.code.slice(3)), e.code);
});
window.addEventListener("keyup", (e) => stop(e.code));
window.addEventListener("blur", () => stop(source));
setupCamera({
  unlock: synth.unlock,
  chord(index) {
    if (index === null) stop("camera");
    else if (source === null || source === "camera") trigger(index, "camera");
  },
  shape(inversion, level) {
    expression.value = level;
    dynamics();
    if (inversion !== voicing.selectedIndex) {
      voicing.selectedIndex = inversion;
      render();
    }
  },
});
