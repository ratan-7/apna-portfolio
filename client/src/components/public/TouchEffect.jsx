import { useEffect, useRef } from "react";

function hexToRgb(hex, fallback) {
  const h = (hex || "").trim().replace("#", "");
  if (h.length !== 6) return fallback;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const quant = (v) => Math.ceil(Math.max(0, Math.min(1, v)) * 4) / 4;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function createTouchEffect(canvas) {
  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const effects = [];
  const downs = new Map();
  let raf = 0;
  let lastTs = 0;
  let P = 4;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    P = window.innerWidth < 640 ? 3 : 4;
  }

  function palette() {
    const cs = getComputedStyle(document.documentElement);
    return [
      hexToRgb(cs.getPropertyValue("--accent-cyan"), [249, 115, 22]),
      hexToRgb(cs.getPropertyValue("--accent-amber"), [250, 204, 21]),
      hexToRgb(cs.getPropertyValue("--text-primary"), [254, 215, 170]),
    ];
  }

  const block = (x, y, s, color, a) => {
    ctx.fillStyle = rgba(color, a);
    ctx.fillRect(Math.floor(x / P) * P, Math.floor(y / P) * P, s * P, s * P);
  };

  function drawEffect(fx, dt) {
    const RING = 0.45;
    if (fx.t < RING) {
      const k = fx.t / RING;
      const r = easeOut(k) * 40;
      const a = quant(1 - k);
      const n = Math.max(10, Math.round((Math.PI * 2 * r) / (P * 1.4)));
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        block(
          fx.x + Math.cos(ang) * r,
          fx.y + Math.sin(ang) * r,
          1,
          fx.main,
          a,
        );
      }
    }

    if (fx.t < 0.2) {
      const a = quant(1 - fx.t / 0.2);
      block(fx.x, fx.y, 1, fx.soft, a);
      for (let d = 1; d <= 2; d++) {
        block(fx.x + d * P, fx.y, 1, fx.soft, a);
        block(fx.x - d * P, fx.y, 1, fx.soft, a);
        block(fx.x, fx.y + d * P, 1, fx.soft, a);
        block(fx.x, fx.y - d * P, 1, fx.soft, a);
      }
    }

    for (const p of fx.particles) {
      const age = fx.t / p.life;
      if (age >= 1) continue;
      const drag = Math.max(0, 1 - 3.2 * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + 55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      block(p.x, p.y, p.size, p.color, quant(1 - age));
    }
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let e = effects.length - 1; e >= 0; e--) {
      const fx = effects[e];
      fx.t += dt;
      drawEffect(fx, dt);
      if (fx.t > 1) effects.splice(e, 1);
    }

    raf = effects.length ? requestAnimationFrame(frame) : 0;
  }

  function spawn(x, y) {
    if (reduceMotion.matches) return;
    const [main, amber, soft] = palette();
    const colors = [main, main, amber, soft];
    const count = 14;
    const particles = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = 70 + Math.random() * 90;
      return {
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: Math.random() < 0.7 ? 1 : 2,
        life: 0.45 + Math.random() * 0.35,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    });
    effects.push({ x, y, t: 0, particles, main, soft });
    if (!raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  const onDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onUp = (e) => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!d) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) return;
    spawn(e.clientX, e.clientY);
  };
  const onCancel = (e) => downs.delete(e.pointerId);
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onCancel, { passive: true });

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
  };
}

export default function TouchEffect() {
  const canvasRef = useRef(null);

  useEffect(() => createTouchEffect(canvasRef.current), []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[200] h-full w-full"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
