import { recognize } from "./gestures.js";
let modelPromise;
function loadModel() {
  if (!modelPromise) {
    modelPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const locateFile = window.localHandAsset ?? ((file) => "/" + file);
      script.src = locateFile("hands.js");
      script.onerror = reject;
      script.onload = async () => {
        try {
          const model = new window.Hands({ locateFile });
          model.setOptions({
            selfieMode: true,
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.65,
            minTrackingConfidence: 0.6,
          });
          await model.initialize();
          resolve(model);
        } catch (error) {
          reject(error);
        }
      };
      document.head.append(script);
    });
  }
  return modelPromise;
}

export function setupCamera({ unlock, chord }) {
  const video = document.querySelector("video");
  const canvas = document.querySelector("#joints");
  const ctx = canvas.getContext("2d");
  const stage = document.querySelector(".stage");
  const button = document.querySelector("#camera");
  const status = document.querySelector("#status");
  const consent = document.querySelector("#consent");
  const message = document.querySelector("#error");
  let session = null;

  function stop() {
    session = null;
    video.srcObject?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    stage.classList.remove("live");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    button.querySelector("span").textContent = "Enable camera";
    status.textContent = "Camera off";
    chord(null);
  }

  function draw(points, right) {
    const x = (i) => points[i].x * canvas.width;
    const y = (i) => points[i].y * canvas.height;
    ctx.strokeStyle = ctx.fillStyle = right ? "#d479ff" : "#38e3ff";
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of window.HAND_CONNECTIONS) {
      ctx.moveTo(x(a), y(a));
      ctx.lineTo(x(b), y(b));
    }
    ctx.stroke();
    points.forEach((_, i) => {
      ctx.beginPath();
      ctx.arc(x(i), y(i), i === 8 ? 8 : 3, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  async function start() {
    const token = (session = {});
    message.hidden = true;
    status.textContent = "Starting…";
    button.querySelector("span").textContent = "Stop camera";
    let phase = "camera";
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Unavailable");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 960 },
          aspectRatio: { ideal: 16 / 9 },
        },
        audio: false,
      });
      if (session !== token) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (session === token) stop();
      };
      video.srcObject = stream;
      await video.play();
      if (session !== token) return;
      phase = "model";
      status.textContent = "Loading tracker…";
      const model = await loadModel();
      if (session !== token) return;
      stage.style.setProperty(
        "--camera-ratio",
        video.videoWidth / video.videoHeight,
      );
      stage.classList.add("live");
      let candidate = "",
        changedAt = 0;
      model.onResults((result) => {
        if (session !== token) return;
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
        const pair = { Left: -1, Right: -1 };
        result.multiHandLandmarks.forEach((points, i) => {
          const side = result.multiHandedness[i].label;
          draw(points, side === "Right");
          pair[side] = recognize(points, video.videoWidth / video.videoHeight);
        });
        const now = performance.now();
        const id = pair.Left + "/" + pair.Right;
        if (candidate !== id) {
          candidate = id;
          changedAt = now;
        }
        const ready = pair.Left >= 0 && pair.Right >= 0;
        status.textContent = ready
          ? "Tracking both hands"
          : "Show both gestures";
        if (now - changedAt >= 90) chord(ready ? pair : null);
      });
      while (session === token) {
        await model.send({ image: video });
        await new Promise(requestAnimationFrame);
      }
    } catch (error) {
      if (session !== token) return;
      stop();
      if (phase === "model") modelPromise = null;
      message.textContent =
        phase === "model"
          ? "Tracking failed. Try a WebGL-enabled browser or play the pads."
          : error.name === "NotAllowedError"
            ? "Camera access denied. Allow it in browser settings or play the pads."
            : "Camera unavailable. Use HTTPS or localhost with a connected camera, or play the pads.";
      message.hidden = false;
    }
  }
  button.onclick = () => {
    if (session) return stop();
    consent.returnValue = "";
    consent.showModal();
  };
  consent.querySelector("[value=allow]").onclick = () => {
    unlock();
    start();
  };
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  return stop;
}
