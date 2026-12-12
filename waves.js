export function animate(canvas) {
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let last = -100;
  function frame(now) {
    requestAnimationFrame(frame);
    const playing = canvas.classList.contains("playing");
    if (now - last < (playing ? 32 : 65)) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(2, devicePixelRatio);
    if (
      canvas.width !== Math.round(w * scale) ||
      canvas.height !== Math.round(h * scale)
    ) {
      canvas.width = w * scale;
      canvas.height = h * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    } else if (reduced.matches && last > 0) return;
    last = now;
    ctx.clearRect(0, 0, w, h);
    const t = now / 1500;
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    const colors = [
      "#00dfff",
      "#33dfff",
      "#407aff",
      "#975cff",
      "#ad89ff",
      "#ce43ff",
      "#ff68e9",
    ];
    colors.forEach((color, i) => gradient.addColorStop(i / 6, color));
    if (playing) {
      ctx.fillStyle = gradient;
      for (let i = 0; i < 48; i++) {
        const phase = (i * 0.61 + t * 0.55) % 1;
        ctx.globalAlpha = 0.85 * Math.sin(phase * Math.PI);
        ctx.beginPath();
        ctx.arc(
          w * ((i * 0.381966) % 1),
          h * (1 - phase),
          1 + (i % 3),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1;
    for (let band = 0; band < 3; band++) {
      for (let i = 0; i < 46; i++) {
        const u = i / 45;
        ctx.beginPath();
        ctx.globalAlpha = (band === 0 ? 0.62 : 0.32) * (1.1 - 0.8 * u);
        for (let pixel = 0; pixel <= w + 3; pixel += 3) {
          const x = pixel / w;
          const edge = Math.pow(Math.abs(2 * x - 1), 1.6);
          const phase =
            12 * x + band * 1.9 + 0.6 * Math.sin(t + band) + u * 1.6;
          const amplitude = (0.058 + edge * 0.15) * (playing ? 1.22 : 1);
          const y =
            (canvas.id === "hero-art" ? 0.62 : 0.83) -
            edge * 0.24 +
            u * 0.14 +
            amplitude * Math.sin(phase - 2) +
            (0.04 + edge * 0.1) *
              Math.cos(18 * x + u * 3.6 - band + 0.5 * Math.cos(t)) +
            (playing ? 0.025 * Math.sin(x * 37 + t * 9 + u) : 0);
          ctx.lineTo(pixel, y * h);
        }
        ctx.stroke();
      }
    }
  }
  requestAnimationFrame(frame);
}
