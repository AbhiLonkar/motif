import { useEffect, useState } from "react";
import type { Validator } from "@/registry/ui/form";
import {
  SHIPPING_METHODS,
  SUBTOTAL,
  listRegions,
  lookupPromo,
  type MockNetwork,
} from "./mock-server";

export type CheckoutValues = {
  email: string;
  name: string;
  address: string;
  country: string;
  region: string | null;
  shipping: string;
  card: string;
  promo: string;
};

export const CHECKOUT_DEFAULTS: CheckoutValues = {
  email: "",
  name: "",
  address: "",
  country: "US",
  region: null,
  shipping: "standard",
  card: "",
  promo: "",
};

/** A card number the mock payment server always declines. */
export const DECLINED_CARD = "4000000000000002";

export const digitsOf = (value: unknown) => String(value ?? "").replace(/\D/g, "");

export const cardNumber: Validator = (value) =>
  digitsOf(value).length === 16 ? undefined : "Enter the 16-digit card number.";

/** Order totals for the summary (shared by the RHF version). */
export function computeTotals(shippingId: string, promo: string) {
  const shipping = SHIPPING_METHODS.find((m) => m.id === shippingId)?.price ?? 0;
  const lookup = promo.trim() ? lookupPromo(promo) : null;
  const discount = lookup && "discount" in lookup ? SUBTOTAL * lookup.discount : 0;
  return { subtotal: SUBTOTAL, shipping, discount, total: SUBTOTAL + shipping - discount };
}

/** Async regions for a country: AbortSignal per request, retry, stale results ignored. */
export function useRegions(country: string, network: MockNetwork) {
  const [attempt, setAttempt] = useState(0);
  const key = `${country}:${attempt}:${network.latency}:${network.failing}`;
  const [result, setResult] = useState<{ key: string; items: string[]; error?: Error }>({
    key: "",
    items: [],
  });

  useEffect(() => {
    const controller = new AbortController();
    network
      .request(() => listRegions(country), { signal: controller.signal })
      .then((items) => setResult({ key, items }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          key,
          items: [],
          error: error instanceof Error ? error : new Error(String(error)),
        });
      });
    return () => controller.abort();
  }, [key, country, network]);

  const current = result.key === key ? result : null;
  return {
    loading: current === null,
    items: current?.items ?? [],
    error: current?.error,
    retry: () => setAttempt((n) => n + 1),
  };
}
