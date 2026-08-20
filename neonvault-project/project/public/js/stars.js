/* stars.js — interactive 3D-perspective starfield.
 * Stars drift slowly toward the camera (classic warp-tunnel projection),
 * shift with a smoothed mouse parallax, and can be "burst" into streaks
 * for a moment (used when an order is sent or an account is delivered).
 */

(function () {
  const canvas = document.getElementById("starfield");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  let W, H, cx, cy, dpr;
  const STAR_COUNT = 420;
  const FOCAL = 300;
  const DEPTH = 1000;
  const BASE_SPEED = 14; // depth units / second

  const COLORS = ["#eaf6ff", "#eaf6ff", "#eaf6ff", "#8fdfff", "#ff8fe8", "#b98cff"];

  let stars = [];
  let mouseX = 0,
    mouseY = 0; // smoothed, -1..1
  let targetMouseX = 0,
    targetMouseY = 0;
  let warpFactor = 0;
  let warpTarget = 0;
  let last = performance.now();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    cx = W / 2;
    cy = H / 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeStar() {
    return {
      x: (Math.random() * 2 - 1) * W * 1.1,
      y: (Math.random() * 2 - 1) * H * 1.1,
      z: Math.random() * DEPTH + 1,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      pz: 0, // previous projected z, set on first frame
      px: null,
      py: null,
    };
  }

  function init() {
    resize();
    stars = Array.from({ length: STAR_COUNT }, makeStar);
  }

  function project(star, mx, my) {
    const scale = FOCAL / star.z;
    const parallax = 1 - star.z / DEPTH; // closer stars parallax more
    const x = cx + star.x * scale + mx * 60 * parallax;
    const y = cy + star.y * scale + my * 60 * parallax;
    return { x, y, scale };
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    // smooth mouse + warp easing
    mouseX += (targetMouseX - mouseX) * 0.04;
    mouseY += (targetMouseY - mouseY) * 0.04;
    warpFactor += (warpTarget - warpFactor) * 0.055;

    ctx.clearRect(0, 0, W, H);

    const speed = BASE_SPEED * (1 + warpFactor * 26);

    for (const star of stars) {
      const before = project(star, mouseX, mouseY);

      star.z -= speed * dt;
      if (star.z <= 1) {
        Object.assign(star, makeStar(), { z: DEPTH });
        star.px = null;
        continue;
      }

      const after = project(star, mouseX, mouseY);
      const depthFrac = 1 - star.z / DEPTH; // 0 far -> 1 near
      const radius = Math.max(0.3, depthFrac * 1.8);
      const alpha = Math.min(1, 0.25 + depthFrac * 0.9);

      if (star.px === null) {
        star.px = after.x;
        star.py = after.y;
      }

      const dx = after.x - star.px;
      const dy = after.y - star.py;
      const streak = Math.hypot(dx, dy);

      ctx.strokeStyle = star.color;
      ctx.fillStyle = star.color;
      ctx.globalAlpha = alpha;

      if (streak > 1.4) {
        ctx.lineWidth = radius;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(star.px, star.py);
        ctx.lineTo(after.x, after.y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(after.x, after.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      star.px = after.x;
      star.py = after.y;
    }

    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);

  window.addEventListener(
    "pointermove",
    (e) => {
      targetMouseX = (e.clientX / W) * 2 - 1;
      targetMouseY = (e.clientY / H) * 2 - 1;
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerleave",
    () => {
      targetMouseX = 0;
      targetMouseY = 0;
    },
    { passive: true }
  );

  // Public API: a brief hyperspace burst, used on submit / delivery moments.
  window.starfieldWarp = function (duration = 260) {
    warpTarget = 1;
    setTimeout(() => {
      warpTarget = 0;
    }, duration);
  };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  init();
  if (!reduceMotion) {
    requestAnimationFrame((t) => {
      last = t;
      requestAnimationFrame(frame);
    });
  } else {
    // draw a single static-ish frame set for reduced-motion users
    frame(performance.now());
  }
})();
