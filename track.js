import { active, remember, detach } from "./library.js";
import { mountVideo, removeVideo } from "./video-guide.js";
import { message, resetLesson, teach, restore } from "./lesson.js";
const audio = document.querySelector("audio");
const fileInput = document.getElementById("track-file");
const title = document.getElementById("track-name");
const player = document.getElementById("player");
const error = document.getElementById("track-error");
const timeline = document.getElementById("timeline");
const seek = document.getElementById("seek");
const canvas = document.getElementById("waveform");
const youtube = document.getElementById("youtube");
const link = document.getElementById("song-url");
let trackUrl, request;

function clearTrack() {
  request?.abort();
  detach();
  removeVideo();
  resetLesson();
  youtube.replaceChildren();
  youtube.hidden = true;
  audio.hidden = false;
  audio.onloadedmetadata = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (trackUrl?.startsWith("blob:")) URL.revokeObjectURL(trackUrl);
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
  const block = (samples.length * stride) / width;
  for (let x = 0; x < width; x += stride) {
    const end = Math.min(
      samples.length,
      Math.floor(((x + stride) * samples.length) / width),
    );
    let peak = 0;
    for (
      let i = Math.floor((x * samples.length) / width);
      i < end;
      i += Math.max(1, Math.floor(block / 4000))
    ) {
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
  seek.setAttribute(
    "aria-valuetext",
    Math.floor(audio.currentTime) + " seconds",
  );
  timeline.style.setProperty(
    "--played",
    (100 * audio.currentTime) / audio.duration + "%",
  );
}

async function analyze(file, url, signal) {
  message("Reading audio…");
  try {
    // Downsample only the visualization. Playback uses the original file.
    const decoder = new OfflineAudioContext(1, 1, 8000);
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
    if (signal?.aborted || url !== trackUrl) return;
    drawWaveform(buffer);
    progress();
    timeline.hidden = false;
    teach(buffer);
  } catch {
    if (signal?.aborted || url !== trackUrl) return;
    message("Audio analysis unavailable. Use the player to seek.");
  }
}

document.getElementById("import").onclick = () => fileInput.click();
document.getElementById("remove").onclick = clearTrack;
fileInput.onchange = () => {
  const file = fileInput.files[0];
  if (!file) return;
  fileInput.value = "";
  loadFile(file);
};
function loadFile(file) {
  clearTrack();
  remember(
    "file:" + file.name + ":" + file.size + ":" + file.lastModified,
    file.name,
    file,
  );
  trackUrl = URL.createObjectURL(file);
  audio.src = trackUrl;
  title.textContent = file.name;
  player.hidden = false;
  audio.onloadedmetadata = () => {
    if (audio.currentSrc !== trackUrl) return;
    progress();
    if (file.size <= 100 * 1024 * 1024 && audio.duration <= 3600) {
      analyze(file, trackUrl);
    } else
      message("For gesture guidance, import a song under 100 MB and one hour.");
  };
}
audio.onerror = () => {
  if (!audio.error || !trackUrl) return;
  const remote = trackUrl.startsWith("https:");
  clearTrack();
  error.textContent = remote
    ? "This link won’t play. Try a direct audio URL or a YouTube video."
    : "Couldn’t play that file. Try an MP3 or WAV.";
  error.hidden = false;
};
audio.ontimeupdate = audio.onseeked = progress;
seek.oninput = () => {
  audio.currentTime = Number(seek.value);
  progress();
};

function parseSong(value) {
  const url = new URL(
    value.replace(
      /^(?=(?:www\.|music\.|m\.)?(?:youtube\.com|youtu\.be)\/)/i,
      "https://",
    ),
  );
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Use an HTTPS link.");
  }
  const host = url.hostname.replace(/^www\./, "");
  const youtubeHosts = [
    "youtube.com",
    "music.youtube.com",
    "m.youtube.com",
    "youtube-nocookie.com",
    "youtu.be",
  ];
  if (!youtubeHosts.includes(host)) return { audioUrl: url };

  const [, path, item] = url.pathname.split("/");
  let id;
  if (host === "youtu.be") id = path;
  else if (path === "watch") id = url.searchParams.get("v");
  else if (["shorts", "embed", "live"].includes(path)) id = item;
  if (!id || !/^[\w-]{11}$/.test(id)) throw new Error("Missing video ID");
  return { videoId: id };
}

document.getElementById("link-form").onsubmit = (event) => {
  event.preventDefault();
  let song;
  try {
    song = parseSong(link.value.trim());
  } catch {
    error.textContent = "Enter a YouTube video link or an HTTPS audio link.";
    error.hidden = false;
    return;
  }
  clearTrack();
  if (song.videoId) {
    const saved = remember("yt:" + song.videoId, "YouTube · " + song.videoId);
    const frame = document.createElement("iframe");
    frame.title = "YouTube backing track";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "encrypted-media; picture-in-picture; fullscreen";
    frame.id = "song-video";
    frame.allow += "; autoplay";
    frame.src =
      "https://www.youtube-nocookie.com/embed/" +
      song.videoId +
      "?enablejsapi=1&playsinline=1&origin=" +
      encodeURIComponent(location.origin);
    const fallback = document.createElement("a");
    fallback.href = "https://www.youtube.com/watch?v=" + song.videoId;
    fallback.target = "_blank";
    fallback.rel = "noopener noreferrer";
    fallback.textContent = "Open on YouTube ↗";
    youtube.append(frame, fallback);
    audio.hidden = true;
    youtube.hidden = false;
    title.textContent = saved.title;
    mountVideo(frame, youtube);
  } else {
    trackUrl = song.audioUrl.href;
    title.textContent =
      song.audioUrl.pathname.split("/").pop() || song.audioUrl.hostname;
    remember(trackUrl, title.textContent);
    audio.src = trackUrl;
    request = new AbortController();
    if (active?.result) restore(active.result);
    else analyzeLink(trackUrl, request.signal);
  }
  player.hidden = false;
  link.value = "";
  link.blur();
};

async function analyzeLink(url, signal) {
  message("Checking audio for gesture guidance…");
  try {
    const response = await fetch(url, { signal, credentials: "omit" });
    const bytes = Number(response.headers.get("content-length"));
    if (!response.ok || !bytes || bytes > 100 * 1024 * 1024) {
      await response.body?.cancel();
      throw new Error("Unavailable audio size");
    }
    const file = await response.blob();
    if (!signal.aborted) await analyze(file, url, signal);
  } catch {
    if (!signal.aborted)
      message("Playback only. Import the audio file to get gesture guidance.");
  }
}

document.addEventListener("clear-song", clearTrack);
document.addEventListener("open-song", ({ detail: { song, file } }) => {
  if (file) loadFile(file);
  else {
    link.value = song.id.startsWith("yt:")
      ? "https://youtu.be/" + song.id.slice(3)
      : song.id;
    document.getElementById("link-form").requestSubmit();
  }
});
