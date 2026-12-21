// Animated background: dusk sky, glowing sun, three swaying hill layers and drifting pollen/fireflies.
(function () {
  const canvas = document.getElementById("bg");
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W, H, DPR, dots = [];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.width = innerWidth * DPR;
    H = canvas.height = innerHeight * DPR;
    dots = Array.from({ length: Math.round(innerWidth / 18) }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: (Math.random() * 1.8 + 0.6) * DPR,
      s: (Math.random() * 0.25 + 0.08) * DPR,
      p: Math.random() * 6.28,
      c: Math.random() > 0.5 ? "240,192,90" : "143,212,187",
    }));
  }

  const layers = [
    { base: 0.72, amp: 0.045, f: 1.6, sp: 0.00012, col: "#0e5a55", sway: 0.6 },
    { base: 0.80, amp: 0.05,  f: 2.2, sp: 0.00020, col: "#0a4a47", sway: 0.8 },
    { base: 0.90, amp: 0.04,  f: 3.1, sp: 0.00032, col: "#063235", sway: 1.0 },
  ];

  function draw(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#082f33");
    g.addColorStop(0.55, "#0b4347");
    g.addColorStop(1, "#1d6a5f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // sun glow, breathing slowly
    const sx = W * 0.78, sy = H * 0.5, pulse = 1 + Math.sin(t * 0.0006) * 0.04;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.55 * pulse);
    sg.addColorStop(0, "rgba(240,192,90,.55)");
    sg.addColorStop(0.25, "rgba(232,128,106,.22)");
    sg.addColorStop(1, "rgba(232,128,106,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath();
    ctx.arc(sx, sy, H * 0.05, 0, 6.283);
    ctx.fillStyle = "rgba(255,225,154,.9)";
    ctx.fill();

    // hills
    layers.forEach((L, i) => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 8 * DPR) {
        const nx = x / W;
        const y = H * L.base
          + Math.sin(nx * L.f * 6.283 + t * L.sp * 6.283 + i) * H * L.amp
          + Math.sin(nx * L.f * 2.7 * 6.283 - t * L.sp * 3) * H * L.amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = L.col;
      ctx.fill();
    });

    // swaying crop rows on the front hill
    ctx.strokeStyle = "rgba(143,212,187,.16)";
    ctx.lineWidth = 1.2 * DPR;
    for (let x = 0; x < W; x += 22 * DPR) {
      const sway = Math.sin(t * 0.0013 + x * 0.01) * 5 * DPR;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.quadraticCurveTo(x + sway * 0.5, H * 0.95, x + sway, H * 0.92);
      ctx.stroke();
    }

    // pollen / fireflies
    dots.forEach((d) => {
      d.y -= d.s;
      d.x += Math.sin(t * 0.001 + d.p) * 0.3 * DPR;
      if (d.y < -10) { d.y = H + 10; d.x = Math.random() * W; }
      const a = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.0015 + d.p));
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, 6.283);
      ctx.fillStyle = `rgba(${d.c},${a})`;
      ctx.shadowColor = `rgba(${d.c},.8)`;
      ctx.shadowBlur = 8 * DPR;
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function loop(t) { draw(t); if (!reduce) requestAnimationFrame(loop); }
  addEventListener("resize", () => { resize(); if (reduce) draw(0); });
  resize();
  requestAnimationFrame(loop);
})();
