import { useEffect, useRef, useState } from "react";
import { Slider, type SliderValue } from "@/registry/ui/slider";
import { Checkbox, CheckboxGroup } from "@/registry/ui/checkbox";
import { ViewToggleGroup } from "@/registry/ui/toggle-group";
import { Select } from "@/registry/ui/select";
import { Field, FieldLabel } from "@/registry/ui/field";
import { Button } from "@/registry/ui/button";
import { cn } from "@/lib/utils";
import {
  BRANDS,
  CATEGORIES,
  DEFAULT_FILTERS,
  filterProducts,
  money,
  useMockNetwork,
  type Product,
  type ProductFilters,
} from "./mock-server";

/** Wait this long after the last change before fetching. */
export const FILTER_DEBOUNCE_MS = 300;

const BRAND_ITEMS: string[] = [...BRANDS];
const PRICE_MIN = DEFAULT_FILTERS.price[0];
const PRICE_MAX = DEFAULT_FILTERS.price[1];

const filtersKey = (filters: ProductFilters) => JSON.stringify(filters);

function toRange(value: SliderValue): [number, number] {
  if (Array.isArray(value)) return [value[0] ?? PRICE_MIN, value[1] ?? PRICE_MAX];
  return [PRICE_MIN, value];
}

interface Result {
  key: string;
  status: "success" | "error";
  products: readonly Product[];
}

/**
 * Filters panel: Slider price range, CheckboxGroup categories, multi Select brands and a
 * ToggleGroup view switch, driving a mock result list. Changes are debounced; every request
 * gets an AbortController and a run id, so a slow older response can never overwrite a newer
 * one. Loading, error (with retry, via the Fail requests toggle) and empty (with reset) states;
 * the result count is announced in a polite live region.
 */
export function FiltersExample() {
  const network = useMockNetwork();
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_FILTERS);
  const [debounced, setDebounced] = useState<ProductFilters>(DEFAULT_FILTERS);
  const [view, setView] = useState<string>("grid");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const runRef = useRef(0);

  // Debounce filter changes.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(filters), FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filters]);

  const requestKey = `${attempt}:${filtersKey(debounced)}`;

  // Fetch: abort the previous request and ignore anything but the latest run.
  useEffect(() => {
    const controller = new AbortController();
    const run = ++runRef.current;
    network
      .request(() => filterProducts(debounced), { signal: controller.signal })
      .then((products) => {
        if (run === runRef.current) setResult({ key: requestKey, status: "success", products });
      })
      .catch(() => {
        if (controller.signal.aborted || run !== runRef.current) return;
        setResult({ key: requestKey, status: "error", products: [] });
      });
    return () => controller.abort();
  }, [network, debounced, requestKey]);

  // The result for the current request, or null while it is loading.
  const settled = result !== null && result.key === requestKey ? result : null;
  const pending = settled === null || filtersKey(filters) !== filtersKey(debounced);
  const reset = () => setFilters(DEFAULT_FILTERS);
  // Keep showing the previous results (dimmed) while the next request loads.
  const products = result?.products ?? [];

  const announcement = !settled
    ? "Loading results…"
    : settled.status === "error"
      ? "Couldn't load results."
      : `${products.length} ${products.length === 1 ? "result" : "results"}`;

  return (
    <div className="grid w-full gap-6 md:grid-cols-[16rem_1fr]">
      <aside aria-label="Filters" className="grid content-start gap-5">
        <Field>
          <FieldLabel>Price</FieldLabel>
          <Slider
            min={PRICE_MIN}
            max={PRICE_MAX}
            step={5}
            minStepsBetweenThumbs={2}
            value={filters.price}
            onValueChange={(value) => setFilters((f) => ({ ...f, price: toRange(value) }))}
            thumbLabels={["Minimum price", "Maximum price"]}
            formatValue={(value) => money(value)}
          />
          <p className="text-sm text-muted-foreground">
            {money(filters.price[0])} – {money(filters.price[1])}
          </p>
        </Field>

        <CheckboxGroup
          legend="Category"
          selectAll="All categories"
          value={filters.categories}
          onValueChange={(categories) => setFilters((f) => ({ ...f, categories }))}
        >
          {CATEGORIES.map((category) => (
            <Checkbox
              key={category}
              value={category}
              label={category.charAt(0).toUpperCase() + category.slice(1)}
            />
          ))}
        </CheckboxGroup>

        <Field>
          <FieldLabel>Brands</FieldLabel>
          <Select
            multiple
            items={BRAND_ITEMS}
            value={filters.brands}
            onValueChange={(brands) => setFilters((f) => ({ ...f, brands }))}
            placeholder="All brands"
            valueDisplay="count"
          />
        </Field>

        <Button variant="outline" onClick={reset}>
          Reset filters
        </Button>
      </aside>

      <section aria-label="Results" aria-busy={pending || undefined} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p aria-live="polite" className="me-auto text-sm text-muted-foreground">
            {announcement}
          </p>
          <ViewToggleGroup
            aria-label="Layout"
            value={view}
            onValueChange={(next) => {
              if (next) setView(next);
            }}
          />
        </div>

        {settled?.status === "error" ? (
          <div className="grid justify-items-start gap-3 rounded-lg border border-border p-4">
            <p className="text-sm">The results couldn&apos;t be loaded.</p>
            <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </Button>
          </div>
        ) : settled && products.length === 0 ? (
          <div className="grid justify-items-start gap-3 rounded-lg border border-dashed border-border p-4">
            <p className="text-sm">No products match these filters.</p>
            <Button size="sm" variant="outline" onClick={reset}>
              Reset filters
            </Button>
          </div>
        ) : (
          <ul
            data-view={view}
            className={cn(
              "grid gap-3 transition-opacity duration-motion-fast",
              view === "grid" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1",
              pending && "opacity-60",
            )}
          >
            {products.map((product) => (
              <li
                key={product.id}
                className={cn(
                  "rounded-lg border border-border bg-card p-3 text-sm text-card-foreground",
                  view === "list" && "flex items-center justify-between gap-3",
                )}
              >
                <span className="block truncate font-medium">{product.name}</span>
                <span className="text-muted-foreground">
                  {product.category} · {money(product.price)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
