import { useEffect, useRef } from "react";

// A static sampled surface. The canvas takes the current theme's accent.
export function ParticleField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    function draw() {
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (!width || !height || !ctx) return;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(
        (scale * width) / 620,
        0,
        0,
        (scale * height) / 200,
        0,
        0,
      );
      ctx.fillStyle = getComputedStyle(canvas).color;
      for (let j = 0; j < 52; j++) {
        const t = j / 51;
        for (let i = -4; i < 144; i++) {
          const x = i * 4.7 + 16 * Math.sin(t * 4 + i * 0.04);
          const a = x / 620;
          const y =
            92 -
            43 * Math.cos(a * 8.9 - 0.25 + 2.6 * t) +
            34 * Math.sin(a * 10.3 + 1.9 * t) -
            49 * Math.sin(t * 3.5) +
            t * 73;
          const r =
            0.73 + 0.51 * Math.sin(t * Math.PI) + 0.16 * Math.cos(i * 0.08);
          ctx.globalAlpha = 0.24 + 0.72 * Math.pow(Math.sin(t * Math.PI), 1.4);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const resize = new ResizeObserver(draw);
    const theme = new MutationObserver(draw);
    resize.observe(canvas);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    draw();
    return () => {
      resize.disconnect();
      theme.disconnect();
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="particle-field" />;
}
