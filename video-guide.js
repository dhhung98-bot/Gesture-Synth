import { active, save } from "./library.js";
import { profilesFor, classify, step, tempo } from "./harmony.js";
import { message, videoGuide } from "./lesson.js";

let api;
let session;

function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!api) {
    api = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      script.onerror = () => {
        api = null;
        reject(new Error("YouTube unavailable"));
      };
      script.src = "https://www.youtube.com/iframe_api";
      document.head.append(script);
    });
  }
  return api;
}

function stopListening(state) {
  const stream = state.stream;
  state.stream = null;
  stream?.getTracks().forEach((track) => track.stop());
  state.context?.close();
  state.context = null;
  state.analyser = null;
  state.learn.textContent = "Learn song";
  state.replay.hidden = !state.result?.score;
}

function finish(state) {
  if (state.stream && state.result?.score && active) {
    active.result = state.result;
    save();
  }
  stopListening(state);
  message(
    state.result?.score
      ? "Ready · Replay the learned section and match the two hand cues."
      : "No clear chords yet. Play the video with tab audio enabled and try again.",
  );
}

export function removeVideo() {
  if (!session) return;
  const state = session;
  session = null;
  clearInterval(state.timer);
  stopListening(state);
  state.player?.destroy();
}

function follow(state) {
  if (location.hash !== "#learn") return;
  const player = state.player;
  if (!state.analyser && !state.result) return;
  const playing = player.getPlayerState() === 1;
  const time = player.getCurrentTime();
  if (!Number.isFinite(time)) return;
  if (state.analyser && playing) {
    const index = Math.floor(time / step);
    if (state.last !== index && time >= step) {
      state.last = index;
      state.analyser.getFloatTimeDomainData(state.samples);
      const [profile] = profilesFor(
        state.samples.subarray(state.samples.length - state.windowSize),
        state.context.sampleRate,
      );
      state.profiles[index - 1] = profile;
      state.result = classify(state.profiles);
      if (state.energy.length < 6000) {
        const size = Math.round(state.context.sampleRate / 100);
        for (
          let i = Math.max(0, state.samples.length - state.windowSize);
          i + size <= state.samples.length;
          i += size
        ) {
          let energy = 0;
          for (let j = i; j < i + size; j++) energy += state.samples[j] ** 2;
          state.energy.push(Math.sqrt(energy));
        }
      }
      state.result.bpm = tempo(state.energy, 100);
      if (state.result.score) {
        state.replay.hidden = false;
        message("Learning · Follow both hands, or replay for timed cues.");
      } else if (index > 8) {
        message(
          "No chords detected yet. Check the video volume and shared tab.",
        );
      }
    }
  }
  if (state.result?.score) {
    // Live cues use the last complete window. Replay uses the video clock directly.
    const cueTime = state.analyser ? Math.max(0, time - step) : time;
    videoGuide(
      player,
      state.result,
      cueTime,
      player.getPlayerState() === 0,
      !!state.analyser,
    );
  }
}

async function listen(state) {
  if (state.stream) return finish(state);
  state.learn.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      systemAudio: "exclude",
      video: { displaySurface: "browser" },
      audio: { suppressLocalAudioPlayback: false },
    });
    if (state !== session || location.hash !== "#learn") {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    state.stream = stream;
    const video = stream.getVideoTracks()[0];
    if (
      !stream.getAudioTracks().length ||
      video?.getSettings().displaySurface !== "browser"
    ) {
      stopListening(state);
      message("Choose the Gesture Synth tab and turn on Share tab audio.");
      return;
    }
    // Display capture requires a video track. Never read or render its frames.
    video.enabled = false;
    for (const track of stream.getTracks()) {
      track.onended = () => {
        if (state.stream === stream) finish(state);
      };
    }
    const context = new AudioContext();
    state.context = context;
    await context.resume();
    if (state.stream !== stream) return;
    const analyser = context.createAnalyser();
    state.windowSize = Math.round(context.sampleRate * step);
    analyser.fftSize = Math.min(
      32768,
      2 ** Math.ceil(Math.log2(state.windowSize)),
    );
    context.createMediaStreamSource(stream).connect(analyser);
    state.samples = new Float32Array(analyser.fftSize);
    state.profiles = [];
    state.result = null;
    state.replay.hidden = true;
    state.energy = [];
    state.analyser = analyser;
    state.last = -1;
    state.learn.textContent = "Stop listening";
    state.player.setPlaybackRate(1);
    document.getElementById("speed").value = "1";
    state.player.playVideo();
    message(
      "Listening locally · Press Play on YouTube if the video is paused.",
    );
  } catch {
    if (state !== session) return;
    stopListening(state);
    message(
      "Sharing stopped. To learn, choose this tab and enable Share tab audio.",
    );
  } finally {
    state.learn.disabled = false;
  }
}

export async function mountVideo(frame, container) {
  const learn = document.createElement("button");
  const replay = document.createElement("button");
  const controls = document.createElement("div");
  controls.className = "video-actions";
  learn.textContent = "Learn song";
  learn.disabled = true;
  replay.textContent = "Replay lesson";
  replay.hidden = true;
  controls.append(learn, replay);
  container.prepend(controls);
  const state = { learn, replay, profiles: [], result: active?.result };
  replay.hidden = !state.result?.score;
  replay.disabled = true;
  session = state;
  if (!navigator.mediaDevices?.getDisplayMedia && !state.result) {
    message("For lessons, use desktop Chrome or Edge with tab audio sharing.");
    return;
  }
  message(
    "Choose Learn song, then share this Gesture Synth tab with tab audio. Audio is analysed locally.",
  );
  learn.onclick = () => listen(state);
  replay.onclick = () => {
    finish(state);
    const start = state.result.lanes.findIndex((lane) => lane != null);
    state.player.seekTo(Math.max(0, start * step), true);
    state.player.playVideo();
  };
  try {
    const YT = await loadApi();
    if (state !== session) return;
    state.player = new YT.Player(frame, {
      events: {
        onReady() {
          if (state !== session) return;
          replay.disabled = false;
          learn.disabled = !navigator.mediaDevices?.getDisplayMedia;
          const title = state.player.getVideoData()?.title;
          if (title && active) {
            active.title = title;
            document.getElementById("track-name").textContent = title;
            save();
          }
          state.timer = setInterval(() => follow(state), 100);
        },
        onStateChange(event) {
          if (state !== session) return;
          if (event.data === 0 && state.stream) finish(state);
        },
        onError() {
          if (state !== session) return;
          stopListening(state);
          message(
            "This video cannot play here. Try another YouTube video or import audio.",
          );
        },
      },
    });
  } catch {
    if (state === session)
      message("YouTube controls unavailable. Reload or import an audio file.");
  }
}

export function pauseVideo() {
  if (session?.stream) finish(session);
  session?.player?.pauseVideo?.();
}
