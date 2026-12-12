import LessonWorker from "./lesson-worker.js?worker&inline";
import { step } from "./harmony.js";

const get = id => document.getElementById(id);
const audio = document.querySelector("audio");
const panel = get("lesson");
const key = get("key");
let worker, lanes, originalKey, frame;
let current = -1;
let playing = null;
let finished = false;
let videoPlayer;

function feedback() {
  const matched = current >= 0 && current === playing;
  panel.classList.toggle("matched", matched);
  let hint = "Point your right index finger up in the highlighted lane";
  if (current < 0) hint = "Rest · Curl your right index finger";
  else if (matched) hint = "On target · Hold your finger here";
  else if (playing !== null) hint = playing < current ? "Move right →" : "← Move left";
  get("gesture").textContent = hint;
}

export function played(index) {
  playing = index;
  if (lanes) feedback();
}

function update() {
  if (videoPlayer) return;
  showCue(audio.currentTime, audio.ended);
}

function showCue(time, ended) {
  if (!lanes) return;
  const index = Math.floor(time / step);
  const unknown = !ended && lanes[index] === undefined;
  const target = ended ? -1 : lanes[index] ?? -1;
  if (current === target && finished === ended && !videoPlayer) return;
  finished = ended;
  current = target;
  const pads = [...get("pads").children];
  pads.forEach((pad, i) => {
    pad.classList.toggle("target", i === current);
    get("lanes").children[i].classList.toggle("target", i === current);
  });
  const describe = lane => lane < 0 ? "Rest" :
    pads[lane].firstChild.textContent + " · Lane " + (lane + 1) + " (" + pads[lane].lastChild.textContent + ")";
  get("target").textContent = ended ? "Finished" : describe(current);
  let next = index + 1;
  while (next < lanes.length && lanes[next] === current) next++;
  get("upcoming").textContent = !ended && lanes[next] !== undefined
    ? "Next · " + describe(lanes[next]) : "";
  feedback();
  if (unknown) {
    get("target").textContent = "No cue yet";
    get("gesture").textContent = "Play this section with Learn song to add cues";
  }
  if (ended) get("gesture").textContent = "Replay to practise again";
}

function tick() {
  update();
  if (!audio.paused && lanes) frame = requestAnimationFrame(tick);
}
audio.addEventListener("play", () => {
  cancelAnimationFrame(frame);
  tick();
});
for (const event of ["seeked", "timeupdate", "ended"]) audio.addEventListener(event, update);

export function resetLesson() {
  videoPlayer = null;
  worker?.terminate();
  worker = null;
  cancelAnimationFrame(frame);
  lanes = null;
  current = -1;
  panel.hidden = true;
  get("analysis").hidden = true;
  document.querySelectorAll(".target").forEach(el => el.classList.remove("target"));
  if (originalKey !== undefined) {
    key.disabled = false;
    key.selectedIndex = originalKey;
    originalKey = undefined;
    key.dispatchEvent(new Event("change"));
  }
  audio.playbackRate = 1;
  get("speed").value = "1";
}

export function message(text) {
  get("analysis").textContent = text;
  get("analysis").hidden = false;
}

export function teach(buffer) {
  message("Finding chords…");
  const task = new LessonWorker();
  worker = task;
  worker.onerror = () => message("Chord guide unavailable for this song.");
  task.onmessage = ({ data }) => {
    if (task !== worker) return;
    task.terminate();
    if (!data.score) return message("No clear chords detected. Try a different recording.");
    originalKey = key.selectedIndex;
    key.selectedIndex = data.key;
    key.disabled = true;
    key.dispatchEvent(new Event("change"));
    lanes = data.lanes;
    current = null;
    panel.hidden = false;
    message("Estimated accompaniment · " + key.value + " pads");
    tick();
  };
  const samples = buffer.getChannelData(0).slice();
  worker.postMessage({ samples, rate: buffer.sampleRate }, [samples.buffer]);
}

export function videoGuide(player, result, time, ended = false) {
  if (!result?.score) return;
  videoPlayer = player;
  if (originalKey === undefined) originalKey = key.selectedIndex;
  if (key.selectedIndex !== result.key) {
    key.selectedIndex = result.key;
    key.dispatchEvent(new Event("change"));
  }
  key.disabled = true;
  lanes = result.lanes;
  panel.hidden = false;
  showCue(time, ended);
}

get("speed").onchange = event => {
  const speed = Number(event.target.value);
  if (videoPlayer) videoPlayer.setPlaybackRate(speed);
  else audio.playbackRate = speed;
};
