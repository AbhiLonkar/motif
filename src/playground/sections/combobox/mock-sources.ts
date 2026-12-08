import { SLOW_NETWORK_MS } from "@/playground/lib/mock";
import type { LoadOptionsContext } from "@/registry/lib/use-async-options";
import type { AddressSuggestion, UserOption } from "@/registry/ui/combobox";

/** Base latency for the fake services, so a request is visible without the slow toggle. */
const LATENCY_MS = 350;

export interface NetworkFlags {
  slow: boolean;
  fail: boolean;
}

/**
 * Resolves after the simulated latency, or rejects when "Fail requests" is on.
 *
 * Rejects on abort with the standard `AbortError`, which is what a real `fetch` does, so the
 * hook's abort handling is exercised rather than bypassed.
 */
function respond<T>(value: T, flags: NetworkFlags, signal: AbortSignal): Promise<T> {
  const delay = LATENCY_MS + (flags.slow ? SLOW_NETWORK_MS : 0);
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      if (flags.fail) reject(new Error("Service unavailable (playground: Fail requests)"));
      else resolve(value);
    }, delay);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/* Users ----------------------------------------------------------------------------------------- */

const FIRST = ["Ada", "Grace", "Alan", "Katherine", "Linus", "Margaret", "Dennis", "Barbara", "Ken", "Radia"];
const LAST = ["Lovelace", "Hopper", "Turing", "Johnson", "Torvalds", "Hamilton", "Ritchie", "Liskov", "Thompson", "Perlman"];

/** A stable directory of 500 people: the same list every render, so results don't jump. */
export const ALL_USERS: readonly UserOption[] = Array.from({ length: 500 }, (_, index) => {
  const first = FIRST[index % FIRST.length] ?? "Ada";
  const last = LAST[Math.floor(index / FIRST.length) % LAST.length] ?? "Lovelace";
  const name = `${first} ${last}${index >= FIRST.length * LAST.length ? ` ${index}` : ""}`;
  return {
    id: `u${index}`,
    name,
    email: `${first}.${last}${index}`.toLowerCase() + "@example.com",
  };
});

/** Server-side user search: the server decides what matches, so the client doesn't re-filter. */
export function makeLoadUsers(flags: NetworkFlags) {
  return (query: string, context: LoadOptionsContext) => {
    const needle = query.trim().toLowerCase();
    const matches = ALL_USERS.filter(
      (user) => user.name.toLowerCase().includes(needle) || user.email.includes(needle),
    ).slice(0, 25);
    return respond(matches, flags, context.signal);
  };
}

/* Addresses ------------------------------------------------------------------------------------- */

const STREETS = ["Baker Street", "Rue de Rivoli", "Hauptstraße", "Gran Vía", "Nyhavn", "Dam Square"];
const CITIES: readonly { city: string; region: string; postal: string; country: string }[] = [
  { city: "London", region: "England", postal: "NW1 6XE", country: "United Kingdom" },
  { city: "Paris", region: "Île-de-France", postal: "75001", country: "France" },
  { city: "Berlin", region: "Berlin", postal: "10117", country: "Germany" },
  { city: "Madrid", region: "Comunidad de Madrid", postal: "28013", country: "Spain" },
  { city: "Copenhagen", region: "Hovedstaden", postal: "1051", country: "Denmark" },
  { city: "Amsterdam", region: "North Holland", postal: "1012", country: "Netherlands" },
];

/** A toy geocoder: builds plausible suggestions from whatever was typed. */
export function makeLoadAddresses(flags: NetworkFlags) {
  return (query: string, context: LoadOptionsContext) => {
    const trimmed = query.trim();
    const suggestions: AddressSuggestion[] = CITIES.map((place, index) => {
      const street = STREETS[index % STREETS.length] ?? "Baker Street";
      const number = 10 + index * 7;
      return {
        id: `${place.city}-${index}`,
        description: `${trimmed || number} ${street}, ${place.city}, ${place.country}`,
        address: {
          line1: `${trimmed || number} ${street}`,
          city: place.city,
          region: place.region,
          postalCode: place.postal,
          country: place.country,
        },
      };
    });
    return respond(suggestions, flags, context.signal);
  };
}

/* Big lists ------------------------------------------------------------------------------------- */

/** 10,000 options, built once: the virtualization lab must not re-create them per render. */
export const TEN_THOUSAND: readonly string[] = Array.from(
  { length: 10_000 },
  (_, index) => `Option ${String(index).padStart(5, "0")}`,
);
