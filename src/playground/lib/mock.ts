import { useCallback, useEffect, useState } from "react";
import { usePlaygroundSettings } from "./settings";

/** Extra latency when "Slow network" is on. */
export const SLOW_NETWORK_MS = 2000;
/** Baseline latency for every mock request, so loading states are visible. */
export const BASE_LATENCY_MS = 400;
/** A URL that 404s, for broken-image demos. */
export const BROKEN_IMAGE_URL = "/__motif-broken-image__.jpg";

export type MockStatus = "loading" | "success" | "error";

export interface MockRequest<T> {
  status: MockStatus;
  data: T | undefined;
  error: Error | undefined;
  /** Run the request again (e.g. from an error state's retry button). */
  retry: () => void;
}

/**
 * Simulated async load for playground demos. Honours the header's "Slow network" (+2s)
 * and "Fail" toggles. Stale results are ignored when settings change, `retry` is called,
 * or the component unmounts.
 */
export function useMockRequest<T>(load: () => T): MockRequest<T> {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    status: MockStatus;
    data?: T;
    error?: Error;
  }>({ key: "", status: "loading" });

  const key = `${attempt}:${slowNetwork}:${failNetwork}`;

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(
      () => {
        if (!active) return;
        if (failNetwork) {
          setResult({ key, status: "error", error: new Error("Request failed (simulated)") });
        } else {
          setResult({ key, status: "success", data: load() });
        }
      },
      BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // `load` is intentionally excluded: demos pass inline functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, slowNetwork, failNetwork]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // A result for an older key means a new request is in flight.
  const current = result.key === key ? result : { status: "loading" as const };

  return {
    status: current.status,
    data: "data" in current ? current.data : undefined,
    error: "error" in current ? current.error : undefined,
    retry,
  };
}

/**
 * Image src that honours the network toggles: `undefined` while a slow load is pending
 * (so components show their loading/fallback state), a broken URL when "Fail" is on.
 */
export function useSimulatedImageSrc(src: string | undefined) {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const key = `${src}:${slowNetwork}`;

  useEffect(() => {
    if (!slowNetwork) return;
    const timer = window.setTimeout(() => setReadyKey(key), SLOW_NETWORK_MS);
    return () => window.clearTimeout(timer);
  }, [key, slowNetwork]);

  if (!src) return undefined;
  if (failNetwork) return BROKEN_IMAGE_URL;
  if (slowNetwork && readyKey !== key) return undefined;
  return src;
}

const PALETTES = [
  ["#6f55e2", "#c4b5fd"],
  ["#0f766e", "#99f6e4"],
  ["#c2410c", "#fed7aa"],
  ["#1d4ed8", "#bfdbfe"],
  ["#be185d", "#fbcfe8"],
  ["#4d7c0f", "#d9f99d"],
] as const;

/**
 * Offline placeholder image (SVG data URI), deterministic per seed. Playground only:
 * registry code must never use hex colours, but mock data may.
 */
export function placeholderImage(seed: number, width = 640, height = 400, label?: string) {
  const [a, b] = PALETTES[Math.abs(seed) % PALETTES.length] ?? PALETTES[0];
  const text = label
    ? `<text x="50%" y="54%" font-family="system-ui,sans-serif" font-size="${Math.round(height / 6)}" font-weight="600" fill="white" text-anchor="middle">${label}</text>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${width * 0.75}" cy="${height * 0.3}" r="${height * 0.22}" fill="white" fill-opacity="0.25"/>${text}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
