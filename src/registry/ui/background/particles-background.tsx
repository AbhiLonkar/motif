import * as React from "react";
import { cn } from "@/lib/utils";
import { useCanvas, type CanvasFrame } from "@/lib/use-canvas";
import { getPointerState, subscribePointer } from "@/lib/use-pointer";
import { useIsTouch } from "@/lib/use-media-query";
import {
  BackgroundLayer,
  clampNumber,
  readCssNumber,
  useBackgroundState,
  type BackgroundProps,
  type SlotClassNames,
} from "./background";

export type ParticlesBackgroundSlot = "canvas" | "fallback";

export type ParticlesBackgroundProps = BackgroundProps & {
  /** Upper bound for the particle count (it scales with the area and `density`). 0–300, default 80. */
  max?: number;
  /** Draw lines between nearby particles. Default true. */
  links?: boolean;
  /** Max distance (px) for a link; also `--particles-link-distance`. Default 110. */
  linkDistance?: number;
  /** Particles move away from the pointer (fine pointers only, never on touch). Default true. */
  repel?: boolean;
  /** Class names for the `canvas` and the pre-mount CSS `fallback`. */
  classNames?: SlotClassNames<ParticlesBackgroundSlot>;
};

const MAX_PARTICLES = 300;
const DEFAULT_MAX = 80;
/** Links are O(n²): only the first N particles are linked. */
const MAX_LINKED = 140;
/** One particle per this many px² at density 1. */
const AREA_PER_PARTICLE = 9000;
/** Layers narrower than this (phones) get fewer particles. */
const SMALL_WIDTH = 640;
const SMALL_SCALE = 0.55;
/** Drift speed in px/ms at `--bg-speed: 1`. */
const BASE_VELOCITY = 0.02;
const REPEL_RADIUS = 110;
const REPEL_PX_PER_MS = 0.25;
/** A long frame (tab switch, jank) never teleports particles. */
const MAX_DELTA = 50;
const LINK_ALPHA = 0.35;
const LINK_BUCKETS = 3;
const TAU = Math.PI * 2;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Simulation {
  particles: Particle[];
  color: string;
  speed: number;
  density: number;
  radius: number;
  linkDistance: number;
  /** Last canvas metrics, for redrawing a static frame outside useCanvas (theme change). */
  width: number;
  height: number;
  dpr: number;
}

function targetCount(width: number, height: number, density: number, max: number) {
  const scale = width < SMALL_WIDTH ? SMALL_SCALE : 1;
  const count = Math.round(((width * height) / AREA_PER_PARTICLE) * density * scale);
  return Math.max(0, Math.min(max, count));
}

// Called from resize / effect callbacks only (never during render).
function spawn(width: number, height: number, radius: number): Particle {
  const angle = Math.random() * TAU;
  const velocity = BASE_VELOCITY * (0.4 + Math.random());
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: Math.cos(angle) * velocity,
    vy: Math.sin(angle) * velocity,
    r: radius * (0.6 + Math.random() * 0.8),
  };
}

const wrap = (value: number, size: number, margin: number) =>
  value < -margin
    ? value + size + margin * 2
    : value > size + margin
      ? value - size - margin * 2
      : value;

/** CSS dot sprinkle shown until the canvas has drawn (SSR / before hydration). */
const FALLBACK_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(circle at center,var(--particles-color) 1.2px,transparent 1.8px),radial-gradient(circle at center,var(--particles-color) 0.8px,transparent 1.4px)",
  backgroundSize: "97px 89px,61px 67px",
  backgroundPosition: "0 0,31px 23px",
};

/**
 * Drifting particles on a canvas (`useCanvas`: DPR capped at 2, redrawn on resize, animated on
 * the shared frame loop only while on screen and the tab is visible). The count scales with the
 * area and `--bg-density`, drops on small layers and never exceeds `max`. Optional links join
 * particles closer than `linkDistance` (drawn in three alpha batches, O(n²) over at most 140).
 * Optional pointer repulsion reads the shared pointer (one page-wide listener, fine pointers
 * only). Zero React renders per frame. Reduced motion draws one static frame. Before mount (SSR)
 * a CSS dot pattern stands in.
 *
 * Colours and numbers are read from CSS at runtime (`getComputedStyle`), and re-read when a
 * `class` / `data-theme` changes on an ancestor (dark mode, theme scopes) or the layer's own
 * class / style changes (props, overrides).
 *
 * CSS variables:
 * - `--particles-color`: particle and link colour (default `var(--color-primary)`).
 * - `--particles-size`: base particle radius in px (default `1.6`).
 * - `--particles-link-distance`: link distance in px (default `110`; the prop wins).
 * - `--bg-density`: count multiplier; `--bg-speed`: drift speed; `--bg-opacity` (default `0.7`).
 */
export function ParticlesBackground({
  max = DEFAULT_MAX,
  links = true,
  linkDistance,
  repel = true,
  paused,
  fixed,
  className,
  classNames,
  ...props
}: ParticlesBackgroundProps) {
  const state = useBackgroundState({ paused, fixed });
  const touch = useIsTouch();
  const maxCount = Math.round(clampNumber(max, 0, MAX_PARTICLES) ?? DEFAULT_MAX);
  const linkProp = clampNumber(linkDistance, 0, 400);
  const repelOn = repel && !touch && !state.reduceMotion && state.animate;
  const sim = React.useRef<Simulation | null>(null);
  const fallbackRef = React.useRef<HTMLDivElement>(null);
  const layer = state.node;

  /**
   * Re-read colour / numbers from CSS and resize the particle pool to match. The layer's `color`
   * is `var(--particles-color)`, so the browser resolves tokens, theme scopes and color-mix().
   */
  const refresh = () => {
    const current = sim.current;
    if (!current || !layer) return;
    current.color = getComputedStyle(layer).color;
    current.speed = readCssNumber(layer, "--bg-speed", 1);
    current.density = readCssNumber(layer, "--bg-density", 1);
    current.radius = readCssNumber(layer, "--particles-size", 1.6);
    current.linkDistance = linkProp ?? readCssNumber(layer, "--particles-link-distance", 110);
    const { particles, width, height } = current;
    const count = targetCount(width, height, current.density, maxCount);
    while (particles.length < count) particles.push(spawn(width, height, current.radius));
    particles.length = count;
  };

  const draw = ({ ctx, width, height, delta }: CanvasFrame) => {
    const current = sim.current;
    if (!current) return;
    const { particles, color, linkDistance: maxDistance } = current;
    const dt = Math.min(delta, MAX_DELTA) * current.speed;

    let pointerX = Number.NaN;
    let pointerY = Number.NaN;
    if (repelOn && dt > 0 && layer) {
      const pointer = getPointerState();
      if (pointer.active && pointer.pointerType !== "touch") {
        const rect = layer.getBoundingClientRect();
        pointerX = pointer.x - rect.left;
        pointerY = pointer.y - rect.top;
      }
    }

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const p of particles) {
      if (dt > 0) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (!Number.isNaN(pointerX)) {
          const dx = p.x - pointerX;
          const dy = p.y - pointerY;
          const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < REPEL_RADIUS) {
            const push = (1 - distance / REPEL_RADIUS) * REPEL_PX_PER_MS * dt;
            p.x += (dx / distance) * push;
            p.y += (dy / distance) * push;
          }
        }
        p.x = wrap(p.x, width, p.r);
        p.y = wrap(p.y, height, p.r);
      }
      ctx.moveTo(p.x + p.r, p.y);
      ctx.arc(p.x, p.y, p.r, 0, TAU);
    }
    ctx.fill();

    if (!links || maxDistance <= 0) return;
    const linked = Math.min(particles.length, MAX_LINKED);
    const limit = maxDistance * maxDistance;
    const paths = Array.from({ length: LINK_BUCKETS }, () => new Path2D());
    for (let i = 0; i < linked; i++) {
      const a = particles[i];
      if (!a) continue;
      for (let j = i + 1; j < linked; j++) {
        const b = particles[j];
        if (!b) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= limit) continue;
        const strength = 1 - Math.sqrt(d2) / maxDistance;
        const bucket = paths[Math.min(LINK_BUCKETS - 1, Math.floor(strength * LINK_BUCKETS))];
        bucket?.moveTo(a.x, a.y);
        bucket?.lineTo(b.x, b.y);
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    paths.forEach((path, k) => {
      ctx.globalAlpha = ((k + 1) / LINK_BUCKETS) * LINK_ALPHA;
      ctx.stroke(path);
    });
    ctx.globalAlpha = 1;
  };

  const { ref: canvasRef, canvas } = useCanvas({
    animate: !state.reduceMotion,
    paused: Boolean(paused),
    onResize: ({ width, height, dpr }) => {
      sim.current ??= {
        particles: [],
        color: "",
        speed: 1,
        density: 1,
        radius: 1.6,
        linkDistance: 110,
        width,
        height,
        dpr,
      };
      const current = sim.current;
      // Keep particles inside the new bounds instead of re-seeding (no jump on resize).
      for (const p of current.particles) {
        p.x = width > 0 ? p.x % width : 0;
        p.y = height > 0 ? p.y % height : 0;
      }
      current.width = width;
      current.height = height;
      current.dpr = dpr;
      refresh();
      if (fallbackRef.current) fallbackRef.current.hidden = true;
    },
    draw,
  });

  // Keep the shared pointer listener alive while repulsion is possible (draw reads its state).
  React.useEffect(() => {
    if (!repelOn) return;
    return subscribePointer(() => {});
  }, [repelOn]);

  // Theme / prop changes: re-read CSS, and repaint when no loop is running to do it.
  const latest = React.useRef({ refresh, draw, animating: false });
  React.useEffect(() => {
    latest.current = { refresh, draw, animating: !state.reduceMotion && !paused && state.visible };
  });
  React.useEffect(() => {
    if (!canvas || !layer || typeof MutationObserver === "undefined") return;
    const ctx = canvas.getContext("2d");
    const update = () => {
      const { refresh: refreshNow, draw: drawNow, animating } = latest.current;
      refreshNow();
      const current = sim.current;
      if (animating || !ctx || !current || current.width === 0) return;
      ctx.setTransform(current.dpr, 0, 0, current.dpr, 0, 0);
      drawNow({
        ctx,
        width: current.width,
        height: current.height,
        dpr: current.dpr,
        time: 0,
        delta: 0,
      });
    };
    const observer = new MutationObserver(update);
    observer.observe(layer, { attributes: true, attributeFilter: ["class", "style"] });
    for (let el = layer.parentElement; el; el = el.parentElement) {
      observer.observe(el, { attributes: true, attributeFilter: ["class", "data-theme"] });
    }
    update();
    return () => observer.disconnect();
  }, [canvas, layer, maxCount, linkProp, links]);

  return (
    <BackgroundLayer
      variant="particles"
      state={state}
      fixed={fixed}
      className={cn(
        "[--bg-opacity:0.7] [--particles-color:var(--color-primary)]",
        "text-(--particles-color)",
        className,
      )}
      {...props}
    >
      <div
        ref={fallbackRef}
        data-slot="particles-background-fallback"
        className={cn("absolute inset-0 opacity-50", classNames?.fallback)}
        style={FALLBACK_STYLE}
      />
      <canvas
        ref={canvasRef}
        data-slot="particles-background-canvas"
        className={cn("absolute inset-0 block", classNames?.canvas)}
      />
    </BackgroundLayer>
  );
}
