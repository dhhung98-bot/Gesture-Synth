import LessonWorker from "./lesson-worker.js?worker&inline";
import { step } from "./harmony.js";
import { chordName, natural, names, types } from "./gestures.js";
import { pose } from "./preferences.js";
import { active, save } from "./library.js";
import { sections, judgement, summarize } from "./practice.js";

const get = (id) => document.getElementById(id);
const audio = document.querySelector("audio");
let worker,
  video,
  data,
  chart = [],
  cue,
  held,
  waiting = false,
  listening = false,
  finished = false;
let points = 0,
  combo = 0,
  best = 0,
  count = 0,
  previousTime = 0,
  retrying = false;
let judged = new Set();
let waitingSince = 0;
export let shift = 0;
const level = () => get("level").selectedIndex;
const mode = () => get("mode").selectedIndex;
const learning = () => location.hash === "#learn";
const currentTime = () => (video ? video.getCurrentTime() : audio.currentTime);
const running = () => (video ? video.getPlayerState() === 1 : !audio.paused);
const pause = () => (video ? video.pauseVideo() : audio.pause());
function play() {
  if (video) video.playVideo();
  else audio.play().catch(() => message("Press play to continue."));
}
function seek(seconds) {
  if (video) video.seekTo(seconds, true);
  else audio.currentTime = seconds;
}
export function pausePractice() {
  waiting = false;
  audio.pause();
}
export function message(text) {
  get("analysis").hidden = false;
  get("analysis").textContent = text;
}
function score() {
  get("score").textContent =
    points.toLocaleString() + " pts · " + combo + "× combo";
}
function restart() {
  points = combo = best = count = previousTime = 0;
  waiting = finished = retrying = false;
  judged.clear();
  cue = null;
  get("rating").textContent = "";
  score();
}
function mark(label, value) {
  if (!cue || judged.has(cue.start)) return;
  judged.add(cue.start);
  count++;
  points += value;
  combo = value ? combo + 1 : 0;
  best = Math.max(best, combo);
  get("rating").textContent = label;
  get("rating").className = value ? "hit" : "miss";
  if (
    value === 1000 &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    get("rating").animate?.(
      [{ transform: "scale(1.4)" }, { transform: "scale(1)" }],
      { duration: 320 },
    );
  }
  score();
}
function finish() {
  if (finished) return;
  finished = true;
  waiting = false;
  if (cue?.root >= 0) mark("Miss", 0);
  const rank = summarize(points, count);
  get("rating").textContent = count ? "Grade " + rank : "Finished";
  get("target").textContent = "Best combo · " + best;
  get("gesture").textContent = "Replay to practise again";
  get("upcoming").textContent = "—";
  if (active && count) {
    active.best = Math.max(active.best, points);
    active.combo = Math.max(active.combo, best);
    active.last = Date.now();
    active.history.unshift(
      new Date().toLocaleString() +
        " · " +
        rank +
        " · " +
        points +
        " pts · " +
        best +
        "×",
    );
    active.history.length = Math.min(20, active.history.length);
    save();
  }
  highlight(null);
}
function highlight(item) {
  for (const [id, index] of [
    ["pads", item?.root],
    ["qualities", item?.quality],
  ]) {
    [...get(id).children].forEach((button, i) =>
      button.classList.toggle("target", i === index),
    );
  }
}
function match() {
  return held && held.root === cue.root && held.quality === cue.quality;
}
function check(time) {
  if (!cue || cue.root < 0 || finished || !learning()) return;
  const correct = match();
  get("lesson").classList.toggle("matched", !!correct);
  get("lesson").classList.toggle("wrong", !!held && !correct);
  if (listening || judged.has(cue.start) || (!running() && !waiting)) return;
  if (correct) {
    retrying = false;
    const delay = waiting
      ? Math.min(0.95, (performance.now() - waitingSince) / 1000)
      : Math.max(0, time - cue.start * step);
    mark(...judgement(delay));
    if (waiting) {
      waiting = false;
      play();
    }
  } else if (mode() === 0 && running()) {
    if (!waiting) waitingSince = performance.now();
    waiting = true;
    pause();
    get("rating").textContent = "Your turn";
  }
}
export function played(value) {
  held = value;
  if (data && learning()) check(currentTime());
}
function describe(item) {
  if (!item || item.root < 0) return "Rest · Make a fist";
  return (
    "L " + pose("Left", item.quality) + "  /  R " + pose("Right", item.root)
  );
}
function display(item, next) {
  get("target").textContent =
    item?.root >= 0 ? chordName(item.root, item.quality, shift) : "Rest";
  get("gesture").textContent = describe(item);
  get("upcoming").textContent = next
    ? (next.root >= 0
        ? chordName(next.root, next.quality, shift) + " · "
        : "") + describe(next)
    : "—";
  get("lesson").classList.remove("matched", "wrong");
  highlight(item);
  get("segments").querySelector(".selected")?.classList.remove("selected");
  const button = item?.button;
  if (button) {
    button.classList.add("selected");
    const strip = get("segments");
    if (
      button.offsetLeft < strip.scrollLeft ||
      button.offsetLeft + button.offsetWidth >
        strip.scrollLeft + strip.clientWidth
    )
      strip.scrollLeft = button.offsetLeft - 12;
  }
}
function update(time, ended = false) {
  if (!data || !learning() || !Number.isFinite(time)) return;
  if (finished && !ended && !running()) return;
  if (ended && !listening) return finish();
  if (finished) restart();
  const index = Math.floor(time / step);
  const position = chart.findIndex(
    (item) => index >= item.start && index < item.end,
  );
  const nextCue = chart[position];
  const jumped = time < previousTime - 0.2 || time > previousTime + 1.2;
  previousTime = time;
  if (jumped && waiting) waiting = false;
  if (nextCue !== cue) {
    if (
      !listening &&
      !jumped &&
      cue?.root >= 0 &&
      !judged.has(cue.start) &&
      running()
    ) {
      const missed = cue;
      mark("Miss", 0);
      if (mode() === 2 && !retrying) {
        retrying = true;
        judged.delete(missed.start);
        cue = null;
        seek(Math.max(0, missed.start * step - 1));
        return;
      }
      retrying = false;
    }
    if (waiting && cue && cue.start !== nextCue?.start) waiting = false;
    cue = nextCue;
    display(cue, position < 0 ? null : chart[position + 1]);
  }
  check(time);
}
function drawChart() {
  get("editor").hidden = true;
  chart = sections(data, level());
  const strip = get("segments");
  strip.replaceChildren();
  for (const item of chart) {
    const button = document.createElement("button");
    button.textContent =
      (item.start * step).toFixed(1) +
      "s  " +
      (item.root < 0 ? "Rest" : chordName(item.root, item.quality, shift));
    button.onclick = () => {
      waiting = false;
      seek(item.start * step);
    };
    item.button = button;
    strip.append(button);
  }
  cue = null;
}
function apply(result, live = false) {
  data = result;
  shift = data.key;
  listening = live;
  get("lesson").hidden = false;
  get("chart").hidden = live || !learning();
  get("transposition").textContent =
    "Auto transpose · C shapes → " + names[shift] + " major";
  if (!live) {
    drawChart();
    const recommended =
      data.bpm > 125
        ? "EDM"
        : data.bpm > 95
          ? "Acoustic Guitar"
          : data.bpm
            ? "Grand Piano"
            : "Ambient Pad";
    const suggest = get("suggest");
    suggest.textContent = "Try " + recommended;
    suggest.hidden = !learning();
    suggest.onclick = () => {
      get("patch").value = recommended;
      get("patch").dispatchEvent(new Event("input"));
    };
    message(
      "Estimated " +
        names[shift] +
        " major" +
        (data.bpm ? " · " + data.bpm + " BPM" : "") +
        " · Follow both hands",
    );
  } else {
    chart = sections(data, level());
    cue = null;
  }
  if (!live) document.dispatchEvent(new Event("transpose"));
}
export function refreshGuide() {
  get("level-help").textContent = [
    "Basic chords · Hold both gestures until the cue changes.",
    "Melody · Follow the strongest estimated note with your right hand. Use Major on the left.",
    "Two hands · Follow seventh chords and changes in chord type.",
  ][level()];
  if (!learning()) {
    get("transposition").textContent = "Fixed roots";
    highlight(null);
    return;
  }
  if (data) {
    apply(data, listening);
    update(currentTime());
  }
}
export function resetLesson() {
  worker?.terminate();
  worker = video = data = null;
  shift = 0;
  chart = [];
  listening = false;
  restart();
  highlight(null);
  for (const id of ["lesson", "analysis", "chart", "editor", "suggest"])
    get(id).hidden = true;
  get("suggest").textContent = get("transposition").textContent = "";
  audio.playbackRate = 1;
  get("speed").value = "1";
  document.dispatchEvent(new Event("transpose"));
}
export function restore(result) {
  if (!result?.score) return;
  apply(result);
  update(0);
}
export function teach(buffer) {
  if (active?.result) return restore(active.result);
  message("Finding chords…");
  const task = new LessonWorker();
  worker = task;
  task.onerror = () => message("Chord analysis unavailable.");
  task.onmessage = ({ data: result }) => {
    if (task !== worker) return;
    task.terminate();
    if (!result.score) return message("No clear chords detected.");
    if (active) {
      active.result = result;
      save();
    }
    restore(result);
  };
  const samples = buffer.getChannelData(0).slice();
  task.postMessage({ samples, rate: buffer.sampleRate }, [samples.buffer]);
}
export function videoGuide(player, result, time, ended = false, live = false) {
  if (!result?.score || !learning()) return;
  video = player;
  if (data !== result || live !== listening) {
    if (!live) restart();
    apply(result, live);
  }
  update(time, ended);
}
get("level").onchange = () => {
  restart();
  refreshGuide();
};
get("mode").onchange = () => {
  if (waiting) {
    waiting = false;
    play();
  }
};
get("speed").onchange = (event) => {
  const speed = Number(event.target.value);
  if (video) video.setPlaybackRate(speed);
  else audio.playbackRate = speed;
};
natural.forEach((n) => get("edit-root").add(new Option(names[n])));
types.forEach((type) => get("edit-type").add(new Option(type)));
let editing;
get("edit").onclick = () => {
  if (!cue || listening) return;
  pause();
  editing = cue;
  get("edit-root").selectedIndex = Math.max(0, cue.root);
  get("edit-type").selectedIndex = cue.quality ?? 0;
  get("editor").hidden = false;
};
get("cancel").onclick = () => (get("editor").hidden = true);
get("editor").onsubmit = (event) => {
  event.preventDefault();
  const root = get("edit-root").selectedIndex,
    quality = get("edit-type").selectedIndex;
  data.changes ??= {};
  for (let i = editing.start; i < editing.end; i++)
    data.changes[i] = { root, quality };
  if (active) {
    active.result = data;
    active.edits.unshift(
      editing.start * step + "s → " + chordName(root, quality, shift),
    );
    save();
  }
  get("editor").hidden = true;
  refreshGuide();
};
audio.addEventListener("ended", () => {
  if (!video && data) finish();
});
audio.addEventListener("seeked", () => {
  if (!video) update(audio.currentTime);
});
setInterval(() => {
  if (!video && data && !audio.paused) update(audio.currentTime);
}, 60);
