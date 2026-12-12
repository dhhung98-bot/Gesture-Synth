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

const clamp = (x) => Math.min(1, Math.max(0, x));
function zone(value, count, previous) {
  const position = clamp(value) * count;
  // Keep a small dead band around the current lane to prevent flicker.
  if (previous !== null && Math.abs(position - previous - 0.5) < 0.59)
    return previous;
  return Math.min(count - 1, Math.floor(position));
}

export function setupCamera({ unlock, chord, shape }) {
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
    ctx.strokeStyle = ctx.fillStyle = right ? "#ff9977" : "#7cf4ea";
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
      let lastPoint = 0,
        lane = null,
        inversion = null,
        level = null;
      model.onResults((result) => {
        if (session !== token) return;
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
        const hands = result.multiHandLandmarks;
        status.textContent = hands.length
          ? "Tracking · " +
            hands.length +
            " hand" +
            (hands.length > 1 ? "s" : "")
          : "Show your hands";
        const now = performance.now();
        hands.forEach((points, i) => {
          const right = result.multiHandedness[i].label === "Right";
          draw(points, right);
          const tip = points[8];
          if (right) {
            const position = (tip.x - 0.38) / 0.59;
            if (
              tip.y < points[6].y &&
              tip.y < points[5].y &&
              position >= 0 &&
              position <= 1
            ) {
              lane = zone(position, 7, lane);
              lastPoint = now;
              chord(lane);
            }
          } else {
            const distance = (a, b) =>
              Math.hypot(
                (points[a].x - points[b].x) * video.videoWidth,
                (points[a].y - points[b].y) * video.videoHeight,
              );
            const openness = clamp(
              (distance(4, 8) / Math.max(1, distance(5, 17)) - 0.12) / 1.35,
            );
            level = level === null ? openness : 0.7 * level + 0.3 * openness;
            inversion = zone((0.85 - points[9].y) / 0.65, 4, inversion);
            shape(inversion, Math.round(level * 100));
          }
        });
        if (now - lastPoint > 150) {
          lane = null;
          chord(null);
        }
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
}
