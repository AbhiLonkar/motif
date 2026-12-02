import { useMemo } from "react";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePlaygroundSettings } from "@/playground/lib/settings";

/* -------------------------------------------------------------------------------------------------
 * Latency + failure (honours the header's Slow network / Fail requests toggles)
 * -----------------------------------------------------------------------------------------------*/

/** Resolve after `ms`; reject with an AbortError as soon as `signal` aborts. */
export function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export interface MockNetwork {
  latency: number;
  failing: boolean;
  /** Simulate a request: wait, maybe fail, then produce the response. */
  request: <T>(
    produce: () => T,
    options?: { signal?: AbortSignal; latency?: number },
  ) => Promise<T>;
}

export function useMockNetwork(): MockNetwork {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return useMemo(() => {
    const latency = BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0);
    return {
      latency,
      failing: failNetwork,
      request: async (produce, options) => {
        await wait(options?.latency ?? latency, options?.signal);
        if (failNetwork) throw new TypeError("Failed to fetch (simulated)");
        return produce();
      },
    };
  }, [slowNetwork, failNetwork]);
}

/* -------------------------------------------------------------------------------------------------
 * Data
 * -----------------------------------------------------------------------------------------------*/

export const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "IN", name: "India" },
] as const;

const REGIONS: Record<string, readonly string[]> = {
  US: ["California", "Colorado", "New York", "Texas", "Washington"],
  CA: ["Alberta", "British Columbia", "Ontario", "Quebec"],
  GB: ["England", "Northern Ireland", "Scotland", "Wales"],
  IN: ["Delhi", "Karnataka", "Maharashtra", "Tamil Nadu"],
};

export function listRegions(country: string): string[] {
  return [...(REGIONS[country] ?? [])];
}

export interface ShippingMethod {
  id: string;
  label: string;
  eta: string;
  price: number;
  recommended?: boolean;
}

export const SHIPPING_METHODS: readonly ShippingMethod[] = [
  { id: "standard", label: "Standard", eta: "5–7 business days", price: 0 },
  { id: "express", label: "Express", eta: "2–3 business days", price: 12, recommended: true },
  { id: "overnight", label: "Overnight", eta: "Next business day", price: 25 },
];

export const SUBTOTAL = 128;

export const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

/** Promo codes: SAVE10 (10% off), EXPIRED (rejected), anything else is unknown. */
export function lookupPromo(code: string): { discount: number } | { error: string } {
  const normalised = code.trim().toUpperCase();
  if (normalised === "SAVE10") return { discount: 0.1 };
  if (normalised === "EXPIRED") return { error: "This code has expired." };
  return { error: "We don't recognise that code." };
}

export interface Product {
  id: number;
  name: string;
  category: string;
  brand: string;
  price: number;
}

export const CATEGORIES = ["shoes", "jackets", "bags", "hats"] as const;
export const BRANDS = ["Aero", "Bolt", "Cove", "Drift", "Ember"] as const;

export const PRODUCTS: readonly Product[] = Array.from({ length: 48 }, (_, i) => ({
  id: i + 1,
  name: `${BRANDS[i % BRANDS.length] ?? "Aero"} ${["Runner", "Parka", "Tote", "Cap"][i % 4] ?? "Item"} ${i + 1}`,
  category: CATEGORIES[i % CATEGORIES.length] ?? "shoes",
  brand: BRANDS[i % BRANDS.length] ?? "Aero",
  price: 12 + ((i * 37) % 289),
}));

export interface ProductFilters {
  price: [number, number];
  categories: string[];
  brands: string[];
}

export const DEFAULT_FILTERS: ProductFilters = { price: [0, 300], categories: [], brands: [] };

export function filterProducts(filters: ProductFilters): Product[] {
  return PRODUCTS.filter(
    (p) =>
      p.price >= filters.price[0] &&
      p.price <= filters.price[1] &&
      (filters.categories.length === 0 || filters.categories.includes(p.category)) &&
      (filters.brands.length === 0 || filters.brands.includes(p.brand)),
  );
}
