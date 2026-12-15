/**
 * Seeded demo data (playground only).
 *
 * Deliberately awkward: diacritics and non-Latin names to exercise the collator, RTL names,
 * nulls, very long values and every status, so the table's edge cases are visible in the
 * playground rather than only in tests. Generated from a fixed seed so a reload gives the
 * same rows and a sort can be eyeballed against the previous one.
 */

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  logins: number | null;
  spend: number | null;
  joined: string;
}

const FIRST = [
  "Zoë",
  "Ingrid",
  "Hiroshi",
  "Åsa",
  "Émile",
  "Søren",
  "Mária",
  "إبراهيم",
  "דניאל",
  "Chloé",
  "Björn",
  "Ana",
  "Nguyễn",
  "Oluwaseun",
  "Þór",
];

const LAST = [
  "Ames",
  "Olsen",
  "Tanaka",
  "Lindqvist",
  "Dubois",
  "Kristensen",
  "Kovács",
  "خليل",
  "לוי",
  "Moreau",
  "Andersen",
  "Silva",
  "Trần",
  "Adebayo",
  "Sigurðsson",
];

const ROLES = ["Owner", "Admin", "Editor", "Viewer", "Billing"];
const STATUSES = ["active", "pending", "invited", "archived"];

/** Mulberry32: a small, fast, deterministic PRNG. Same seed, same table, every reload. */
function makeRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[], fallback: T): T {
  return items[Math.floor(random() * items.length)] ?? fallback;
}

export function makeUsers(count: number, seed = 42): DemoUser[] {
  const random = makeRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    const first = pick(random, FIRST, "Zoë");
    const last = pick(random, LAST, "Ames");
    const name = `${first} ${last}`;
    // Every tenth row is missing numbers, so empty-value handling is always visible.
    const sparse = index % 10 === 0;
    const day = 1 + Math.floor(random() * 28);
    const month = 1 + Math.floor(random() * 12);
    return {
      id: String(index + 1),
      name,
      email: `${transliterate(first)}.${transliterate(last)}${index}@example.com`.toLowerCase(),
      role: pick(random, ROLES, "Viewer"),
      status: pick(random, STATUSES, "active"),
      logins: sparse ? null : Math.floor(random() * 2000),
      spend: sparse ? null : Math.round(random() * 500000) / 100,
      joined: `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    };
  });
}

/** An ASCII-ish email local part, so addresses stay plausible for non-Latin names. */
function transliterate(value: string): string {
  const stripped = value.normalize("NFD").replace(/\p{M}/gu, "");
  const ascii = stripped.replace(/[^a-zA-Z]/g, "");
  return ascii || "user";
}
