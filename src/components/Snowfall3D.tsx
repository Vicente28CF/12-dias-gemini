"use client";

import { useEffect, useRef } from "react";

type DepthLayer = 0 | 1 | 2; // 0: fondo, 1: intermedio, 2: primer plano

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  rotation: number;
  rotationSpeed: number;
  layer: DepthLayer;
  isCrystal: boolean;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createFlake(
  width: number,
  height: number,
  layer: DepthLayer,
  startAtTop = false
): Snowflake {
  const isCrystal = layer > 0 && Math.random() < (layer === 2 ? 0.5 : 0.45);

  if (layer === 0) {
    return {
      x: Math.random() * width,
      y: startAtTop ? -randomBetween(5, 40) : Math.random() * height,
      radius: randomBetween(1.8, 3.2),
      speedY: randomBetween(0.4, 0.75),
      driftAmp: randomBetween(0.18, 0.4),
      driftFreq: randomBetween(0.008, 0.016),
      phase: Math.random() * Math.PI * 2,
      opacity: randomBetween(0.35, 0.58),
      rotation: 0,
      rotationSpeed: 0,
      layer,
      isCrystal: false,
    };
  }

  if (layer === 1) {
    return {
      x: Math.random() * width,
      y: startAtTop ? -randomBetween(10, 50) : Math.random() * height,
      radius: randomBetween(3.8, 6.2),
      speedY: randomBetween(0.9, 1.55),
      driftAmp: randomBetween(0.4, 0.85),
      driftFreq: randomBetween(0.01, 0.022),
      phase: Math.random() * Math.PI * 2,
      opacity: randomBetween(0.6, 0.88),
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: isCrystal ? randomBetween(-0.016, 0.016) : 0,
      layer,
      isCrystal,
    };
  }

  // Primer plano: copos grandes, rápidos y ligeramente desenfocados
  return {
    x: Math.random() * width,
    y: startAtTop ? -randomBetween(14, 65) : Math.random() * height,
    radius: randomBetween(7.5, 12.5),
    speedY: randomBetween(1.65, 2.6),
    driftAmp: randomBetween(0.7, 1.35),
    driftFreq: randomBetween(0.012, 0.026),
    phase: Math.random() * Math.PI * 2,
    opacity: randomBetween(0.65, 0.92),
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: isCrystal ? randomBetween(-0.022, 0.022) : 0,
    layer,
    isCrystal,
  };
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  opacity: number,
  blurred: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = blurred ? Math.max(1.4, radius * 0.16) : Math.max(1.1, radius * 0.16);
  ctx.lineCap = "round";

  // Sin shadowBlur: es la llamada más cara del canvas y se paga en cada copo
  // y en cada frame. El brillo se consigue con el trazo blanco a plena opacidad.

  const branchLen = radius * 0.36;
  const branchPos = radius * 0.62;

  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.moveTo(0, -branchPos);
    ctx.lineTo(-branchLen * 0.7, -(branchPos + branchLen * 0.7));
    ctx.moveTo(0, -branchPos);
    ctx.lineTo(branchLen * 0.7, -(branchPos + branchLen * 0.7));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSoftFlake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opacity: number,
  blurred: boolean
) {
  const outerRadius = blurred ? radius * 1.4 : radius;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, outerRadius);
  gradient.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
  gradient.addColorStop(
    blurred ? 0.5 : 0.7,
    `rgba(255, 255, 255, ${opacity * (blurred ? 0.55 : 0.75)})`
  );
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, outerRadius, 0, Math.PI * 2);
  ctx.fill();
}

export function Snowfall3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Snowflake[] = [];
    let tick = 0;

    function initFlakes() {
      const isMobile = width < 640;
      const total = isMobile
        ? 38
        : Math.min(80, Math.max(50, Math.floor((width * height) / 20000)));
      const nextFlakes: Snowflake[] = [];

      for (let i = 0; i < total; i += 1) {
        const roll = i / total;
        const layer: DepthLayer = roll < 0.45 ? 0 : roll < 0.82 ? 1 : 2;
        nextFlakes.push(createFlake(width, height, layer, false));
      }

      flakes = nextFlakes;
    }

    function drawFrame() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        const blurred = flake.layer === 2;
        if (flake.isCrystal) {
          drawCrystal(
            ctx,
            flake.x,
            flake.y,
            flake.radius,
            flake.rotation,
            flake.opacity,
            blurred
          );
        } else {
          drawSoftFlake(
            ctx,
            flake.x,
            flake.y,
            flake.radius,
            flake.opacity,
            blurred
          );
        }
      }
    }

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      initFlakes();
      if (motionQuery.matches) {
        drawFrame();
      }
    }

    function render() {
      if (!ctx) return;
      if (document.hidden) {
        animationFrameId = window.requestAnimationFrame(render);
        return;
      }

      tick += 1;
      const wind =
        Math.sin(tick * 0.0045) * 0.35 + Math.cos(tick * 0.0019) * 0.2;

      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        const windFactor =
          flake.layer === 0 ? 0.35 : flake.layer === 1 ? 0.75 : 1.15;

        flake.y += flake.speedY;
        flake.x +=
          Math.sin(tick * flake.driftFreq + flake.phase) * flake.driftAmp +
          wind * windFactor;
        flake.rotation += flake.rotationSpeed;

        if (flake.y - flake.radius * 2 > height) {
          flakes[i] = createFlake(width, height, flake.layer, true);
          continue;
        }

        if (flake.x < -24) {
          flake.x = width + 20;
        } else if (flake.x > width + 24) {
          flake.x = -20;
        }
      }

      drawFrame();
      animationFrameId = window.requestAnimationFrame(render);
    }

    resize();
    if (motionQuery.matches) {
      drawFrame();
    } else {
      animationFrameId = window.requestAnimationFrame(render);
    }

    const handleMotionChange = (event: MediaQueryListEvent) => {
      window.cancelAnimationFrame(animationFrameId);
      if (event.matches) {
        drawFrame();
      } else {
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener("resize", resize);
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full"
    />
  );
}
