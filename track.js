const audio = document.querySelector("audio");
const fileInput = document.getElementById("track-file");
const title = document.getElementById("track-name");
const player = document.getElementById("player");
const error = document.getElementById("track-error");
const timeline = document.getElementById("timeline");
const seek = document.getElementById("seek");
const canvas = document.getElementById("waveform");
let trackUrl;

function clearTrack() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (trackUrl) URL.revokeObjectURL(trackUrl);
  trackUrl = null;
  player.hidden = timeline.hidden = error.hidden = true;
  title.textContent = "Backing track";
}

function drawWaveform(buffer) {
  const context = canvas.getContext("2d");
  const samples = buffer.getChannelData(0);
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#242320";
  const stride = 6;
  const block = samples.length * stride / width;
  for (let x = 0; x < width; x += stride) {
    const end = Math.min(samples.length, Math.floor((x + stride) * samples.length / width));
    let peak = 0;
    for (let i = Math.floor(x * samples.length / width); i < end; i += Math.max(1, Math.floor(block / 4000))) {
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    const size = Math.max(3, Math.sqrt(peak) * height);
    context.fillRect(x, (height - size) / 2, 4, size);
  }
}

function progress() {
  if (!Number.isFinite(audio.duration) || !audio.duration) return;
  seek.max = audio.duration;
  seek.value = audio.currentTime;
  seek.setAttribute("aria-valuetext", Math.floor(audio.currentTime) + " seconds");
  timeline.style.setProperty("--played", (100 * audio.currentTime / audio.duration) + "%");
}

async function analyze(file, url) {
  try {
    // Downsample only the visualization. Playback uses the original file.
    const decoder = new OfflineAudioContext(1, 1, 8000);
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
    if (url !== trackUrl) return;
    drawWaveform(buffer);
    progress();
    timeline.hidden = false;
  } catch {
    if (url !== trackUrl) return;
    error.textContent = "Waveform unavailable. Use the player to seek.";
    error.hidden = false;
  }
}

document.getElementById("import").onclick = () => fileInput.click();
document.getElementById("remove").onclick = clearTrack;
fileInput.onchange = () => {
  const file = fileInput.files[0];
  if (!file) return;
  fileInput.value = "";
  clearTrack();
  trackUrl = URL.createObjectURL(file);
  audio.src = trackUrl;
  title.textContent = file.name;
  player.hidden = false;
  audio.onloadedmetadata = () => {
    if (audio.currentSrc !== trackUrl) return;
    progress();
    if (file.size <= 100 * 1024 * 1024 && audio.duration <= 3600) {
      analyze(file, trackUrl);
    }
  };
};
audio.onerror = () => {
  if (!audio.error || !trackUrl) return;
  clearTrack();
  error.textContent = "Couldn’t play that file. Try an MP3 or WAV.";
  error.hidden = false;
};
audio.ontimeupdate = audio.onseeked = progress;
seek.oninput = () => {
  audio.currentTime = Number(seek.value);
  progress();
};
