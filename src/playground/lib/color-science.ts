/**
 * Colour science for checking chart palettes. Dev-only (playground Color lab, the palette
 * script and its test); never shipped in the registry.
 *
 * - OKLCH ↔ OKLab ↔ linear sRGB (Björn Ottosson's matrices).
 * - WCAG 2 relative luminance and contrast ratio (non-text contrast, SC 1.4.11: ≥ 3:1).
 * - Colour-vision-deficiency simulation: Machado, Oliveira & Fernandes (2009) at severity 1.0,
 *   applied in linear RGB. The thresholds below are calibrated to that model, so the model is
 *   part of the standard, not an implementation detail.
 * - Distance: Euclidean in OKLab × 100 ("ΔE OK"). Targets: adjacent series ≥ 8 under
 *   protanopia and deuteranopia (6–8 only with secondary encoding), ≥ 15 under normal vision.
 */

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export type Vec3 = [number, number, number];
export type CvdKind = "protan" | "deutan" | "tritan";

/** Parses `oklch(L C H)` (L as 0–1 or a percentage). Alpha is ignored. */
export function parseOklch(input: string): Oklch | null {
  const match = /oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/i.exec(input.trim());
  if (!match) return null;
  const [, rawL = "0", percent, rawC = "0", rawH = "0"] = match;
  const l = Number(rawL) / (percent ? 100 : 1);
  return { l, c: Number(rawC), h: Number(rawH) };
}

export function formatOklch({ l, c, h }: Oklch): string {
  return `oklch(${round(l, 3)} ${round(c, 3)} ${round(h, 1)})`;
}

function round(value: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function oklchToOklab({ l, c, h }: Oklch): Vec3 {
  const rad = (h * Math.PI) / 180;
  return [l, c * Math.cos(rad), c * Math.sin(rad)];
}

export function oklabToLinearSrgb([L, a, b]: Vec3): Vec3 {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function linearSrgbToOklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklchToLinearSrgb(color: Oklch): Vec3 {
  return oklabToLinearSrgb(oklchToOklab(color));
}

const EPS = 1e-4;

/** Whether the colour is displayable in sRGB without clipping. */
export function inSrgbGamut(color: Oklch): boolean {
  return oklchToLinearSrgb(color).every((v) => v >= -EPS && v <= 1 + EPS);
}

function clip01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export function linearToGamma(v: number) {
  const x = clip01(v);
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
}

export function gammaToLinear(v: number) {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** `#rrggbb` for the (clipped) colour. Used to feed other validators and swatches. */
export function toHex(color: Oklch): string {
  return (
    "#" +
    oklchToLinearSrgb(color)
      .map((v) =>
        Math.round(linearToGamma(v) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** WCAG 2 relative luminance of a linear-sRGB colour (clipped to the gamut). */
export function relativeLuminance(lin: Vec3): number {
  const [r, g, b] = lin.map(clip01) as Vec3;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: Oklch, b: Oklch): number {
  const ya = relativeLuminance(oklchToLinearSrgb(a));
  const yb = relativeLuminance(oklchToLinearSrgb(b));
  const [hi, lo] = ya > yb ? [ya, yb] : [yb, ya];
  return (hi + 0.05) / (lo + 0.05);
}

/** Machado, Oliveira & Fernandes (2009), severity 1.0, linear RGB. */
const MACHADO: Record<CvdKind, [Vec3, Vec3, Vec3]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

export function simulateCvd(lin: Vec3, kind: CvdKind): Vec3 {
  const [r, g, b] = lin.map(clip01) as Vec3;
  const m = MACHADO[kind];
  return m.map((row) => clip01(row[0] * r + row[1] * g + row[2] * b)) as Vec3;
}

/** ΔE OK × 100 between two colours, optionally as seen with a colour-vision deficiency. */
export function deltaE(a: Oklch, b: Oklch, kind?: CvdKind): number {
  const view = (c: Oklch) => {
    const lin = oklchToLinearSrgb(c).map(clip01) as Vec3;
    return linearSrgbToOklab(kind ? simulateCvd(lin, kind) : lin);
  };
  const [l1, a1, b1] = view(a);
  const [l2, a2, b2] = view(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) * 100;
}

/* -------------------------------------------------------------------------------------------------
 * Palette report
 * -----------------------------------------------------------------------------------------------*/

export const PALETTE_THRESHOLDS = {
  /** WCAG 2.1 SC 1.4.11 non-text contrast against the chart background. */
  contrast: 3,
  /** Adjacent pairs under protanopia / deuteranopia: target. */
  cvdTarget: 8,
  /** Below this a pair fails outright; 6–8 is legal only with secondary encoding. */
  cvdFloor: 6,
  /** Adjacent pairs under normal vision. */
  normalFloor: 15,
  /** Chroma floor: below it a hue reads as grey. */
  chroma: 0.1,
} as const;

export interface PairResult {
  i: number;
  j: number;
  normal: number;
  protan: number;
  deutan: number;
  tritan: number;
  /** min(protan, deutan): what the gate checks. */
  cvd: number;
}

export interface PaletteReport {
  mode: "light" | "dark";
  colors: { color: Oklch; hex: string; contrast: number; inGamut: boolean }[];
  pairs: PairResult[];
  worstContrast: number;
  worstCvd: PairResult;
  worstNormal: PairResult;
  failures: string[];
  warnings: string[];
  pass: boolean;
}

/**
 * Runs the categorical checks: every colour ≥ 3:1 on the surface, in the sRGB gamut, chroma
 * above the floor; every adjacent pair (1-2, 2-3, … 7-8) ≥ 8 ΔE under protan and deutan
 * simulation and ≥ 15 under normal vision. `pairs: "all"` checks every pair (scatter-style
 * charts), which no eight-colour palette passes; it is reported, not gated, by the script.
 */
export function checkPalette(
  colors: Oklch[],
  surface: Oklch,
  { mode, pairs = "adjacent" }: { mode: "light" | "dark"; pairs?: "adjacent" | "all" },
): PaletteReport {
  const failures: string[] = [];
  const warnings: string[] = [];
  const rows = colors.map((color, index) => {
    const contrast = contrastRatio(color, surface);
    const gamut = inSrgbGamut(color);
    if (contrast < PALETTE_THRESHOLDS.contrast)
      failures.push(`--chart-${index + 1} contrast ${contrast.toFixed(2)}:1 < 3:1 (${mode})`);
    if (!gamut) failures.push(`--chart-${index + 1} is outside sRGB (${mode})`);
    if (color.c < PALETTE_THRESHOLDS.chroma)
      warnings.push(`--chart-${index + 1} chroma ${color.c} is below the ${PALETTE_THRESHOLDS.chroma} floor`);
    return { color, hex: toHex(color), contrast, inGamut: gamut };
  });

  const list: [number, number][] = [];
  if (pairs === "all") {
    for (let i = 0; i < colors.length; i++)
      for (let j = i + 1; j < colors.length; j++) list.push([i, j]);
  } else {
    for (let i = 0; i < colors.length - 1; i++) list.push([i, i + 1]);
  }

  const results = list.map(([i, j]): PairResult => {
    const a = colors[i] as Oklch;
    const b = colors[j] as Oklch;
    const protan = deltaE(a, b, "protan");
    const deutan = deltaE(a, b, "deutan");
    return {
      i,
      j,
      normal: deltaE(a, b),
      protan,
      deutan,
      tritan: deltaE(a, b, "tritan"),
      cvd: Math.min(protan, deutan),
    };
  });

  for (const pair of results) {
    const name = `--chart-${pair.i + 1} ↔ --chart-${pair.j + 1}`;
    if (pair.cvd < PALETTE_THRESHOLDS.cvdFloor)
      failures.push(`${name} CVD ΔE ${pair.cvd.toFixed(1)} < ${PALETTE_THRESHOLDS.cvdFloor} (${mode})`);
    else if (pair.cvd < PALETTE_THRESHOLDS.cvdTarget)
      warnings.push(`${name} CVD ΔE ${pair.cvd.toFixed(1)} is in the 6–8 band: needs secondary encoding`);
    if (pair.normal < PALETTE_THRESHOLDS.normalFloor)
      failures.push(`${name} normal-vision ΔE ${pair.normal.toFixed(1)} < 15 (${mode})`);
  }

  const by = (key: "cvd" | "normal") =>
    results.reduce((worst, p) => (p[key] < worst[key] ? p : worst), results[0] as PairResult);

  return {
    mode,
    colors: rows,
    pairs: results,
    worstContrast: Math.min(...rows.map((r) => r.contrast)),
    worstCvd: by("cvd"),
    worstNormal: by("normal"),
    failures,
    warnings,
    pass: failures.length === 0,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Reading tokens from globals.css (script + test)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Pulls `--name: oklch(...)` declarations out of one CSS block (`:root {`, `.dark {`, …),
 * resolving nothing: the chart tokens are literal OKLCH by design, so they can be checked.
 */
export function readTokenBlock(css: string, selector: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  let from = 0;
  for (;;) {
    const start = css.indexOf(`${selector} {`, from);
    if (start === -1) break;
    const end = css.indexOf("}", start);
    const body = css.slice(start, end);
    for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      const [, name, value] = match;
      if (name && value) tokens[name] = value.trim();
    }
    from = end;
  }
  return tokens;
}
