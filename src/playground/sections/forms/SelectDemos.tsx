import { useEffect, useMemo, useState } from "react";
import { Globe, Moon, Sun, Monitor } from "lucide-react";
import {
  AnimatedSelect,
  RichSelect,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  StatusSelect,
  selectMeta,
  type SelectSize,
} from "@/registry/ui/select";
import { NativeSelect, nativeSelectMeta, type NativeSelectSize } from "@/registry/ui/native-select";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";

function variantOf(meta: { name: string; variants: RegistryVariant[] }, name: string) {
  const found = meta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`${meta.name} meta has no variant "${name}"`);
  return found;
}

const sizeOptions: readonly SegmentedOption<SelectSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

const FRUITS = [
  { value: "apple", label: "Apple" },
  { value: "apricot", label: "Apricot" },
  { value: "banana", label: "Banana" },
  { value: "blueberry", label: "Blueberry", disabled: true },
  { value: "cherry", label: "Cherry" },
  { value: "grape", label: "Grape" },
  { value: "mango", label: "Mango" },
  { value: "peach", label: "Peach" },
];

/* -------------------------------------------------------------------------------------------------
 * Native select
 * -----------------------------------------------------------------------------------------------*/

export function NativeSelectDemo() {
  const meta = variantOf(nativeSelectMeta, "default");
  const [size, setSize] = useState<NativeSelectSize>("md");
  return (
    <PreviewFrame
      title="Native select"
      description="The recommended default on phones and for simple lists: the OS picker, real FormData, register() friendly. The placeholder can't be re-selected when the field is required."
      meta={meta.file}
      previewClassName="block"
      controls={<Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />}
      customize={
        <NativeSelect aria-label="Custom" className="rounded-full ps-5" defaultValue="b">
          <option value="a">Rounded</option>
          <option value="b">Rounded (override)</option>
        </NativeSelect>
      }
      customizeLabel='className="rounded-full ps-5"'
    >
      <div className="grid w-full gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>Country</FieldLabel>
          <NativeSelect size={size} placeholder="Choose a country" required>
            <optgroup label="Americas">
              <option value="us">United States</option>
              <option value="ca">Canada</option>
            </optgroup>
            <optgroup label="Europe">
              <option value="de">Germany</option>
              <option value="fr">France</option>
            </optgroup>
          </NativeSelect>
          <FieldDescription>Required: the placeholder can't be picked again.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel>Optional with clear</FieldLabel>
          <NativeSelect size={size} placeholder="None">
            <option value="a">Option A</option>
            <option value="b">Option B</option>
          </NativeSelect>
        </Field>
        <Field error="Pick a plan">
          <FieldLabel>Invalid</FieldLabel>
          <NativeSelect size={size} placeholder="Choose a plan">
            <option value="free">Free</option>
          </NativeSelect>
          <FieldError />
        </Field>
        <Field>
          <FieldLabel>Disabled</FieldLabel>
          <NativeSelect size={size} disabled defaultValue="a">
            <option value="a">Option A</option>
          </NativeSelect>
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel>Multiple</FieldLabel>
          <NativeSelect size={size} multiple defaultValue={["a", "c"]}>
            <option value="a">Alpha</option>
            <option value="b">Beta</option>
            <option value="c">Gamma</option>
          </NativeSelect>
        </Field>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Select
 * -----------------------------------------------------------------------------------------------*/

export function SelectDemo() {
  const meta = variantOf(selectMeta, "default");
  const [size, setSize] = useState<SelectSize>("md");
  const [value, setValue] = useState<string | null>("banana");
  const [multi, setMulti] = useState<string[]>(["apple", "cherry", "mango", "peach"]);
  const [display, setDisplay] = useState(false);
  return (
    <>
      <PreviewFrame
        title="Select (select-only combobox)"
        description={meta.description}
        meta={meta.file}
        previewClassName="block"
        controls={
          <>
            <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
            <ToggleSwitch
              label="“N selected” for multiple"
              checked={display}
              onChange={setDisplay}
            />
          </>
        }
        customize={
          <Select
            items={FRUITS}
            getLabel={(f) => f.label}
            getValue={(f) => f.value}
            placeholder="Wide + rounded"
            triggerProps={{ "aria-label": "Custom", className: "rounded-full" }}
            contentProps={{ className: "[--select-max-height:10rem]" }}
          />
        }
        customizeLabel='triggerProps.className="rounded-full" · contentProps [--select-max-height:10rem]'
      >
        <div className="grid w-full gap-5 sm:grid-cols-2">
          <RenderProbe label="controlled renders">
            <Field>
              <FieldLabel>Controlled</FieldLabel>
              <Select size={size} value={value} onValueChange={setValue} placeholder="Pick a fruit">
                <SelectTrigger />
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Soft fruit</SelectLabel>
                    <SelectItem value="apple">Apple</SelectItem>
                    <SelectItem value="banana">Banana</SelectItem>
                    <SelectItem value="blueberry" disabled>
                      Blueberry (out of season)
                    </SelectItem>
                  </SelectGroup>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Stone fruit</SelectLabel>
                    <SelectItem value="cherry">Cherry</SelectItem>
                    <SelectItem value="peach">Peach</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Value: {value ?? "none"}</FieldDescription>
            </Field>
          </RenderProbe>
          <Field>
            <FieldLabel>Multiple</FieldLabel>
            <Select
              multiple
              size={size}
              value={multi}
              onValueChange={setMulti}
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              getDisabled={(f) => f.disabled === true}
              valueDisplay={display ? "count" : "chips"}
              maxChips={2}
              maxSelected={5}
              placeholder="Pick fruit"
            />
            <FieldDescription>Stays open, checkmarks, up to 5.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Default</FieldLabel>
            <Select
              size={size}
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              placeholder="Pick a fruit"
            />
          </Field>
          <Field>
            <FieldLabel>Selected + disabled option</FieldLabel>
            <Select
              size={size}
              defaultValue="banana"
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              getDisabled={(f) => f.disabled === true}
            />
          </Field>
          <Field>
            <FieldLabel>Disabled</FieldLabel>
            <Select
              size={size}
              disabled
              defaultValue="apple"
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
            />
          </Field>
          <Field>
            <FieldLabel>Soft disabled (stays focusable)</FieldLabel>
            <Select
              size={size}
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              placeholder="Can't open"
              triggerProps={{ "aria-disabled": true }}
            />
          </Field>
          <Field required error="Choose a fruit">
            <FieldLabel>Invalid + required</FieldLabel>
            <Select
              size={size}
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              placeholder="Pick a fruit"
            />
            <FieldError />
          </Field>
          <Field>
            <FieldLabel>Native fallback on touch</FieldLabel>
            <Select
              size={size}
              nativeOnCoarsePointer
              items={FRUITS}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              placeholder="Pick a fruit"
            />
            <FieldDescription>Custom list with a mouse, OS picker on phones.</FieldDescription>
          </Field>
        </div>
      </PreviewFrame>
      <KeyboardMap
        title="Select (select-only combobox)"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/"
        bindings={[
          { keys: ["Enter", "Space", "↓", "↑"], action: "Open the list (on the selected option)" },
          {
            keys: ["Home", "End"],
            action: "Closed: open on the first / last option. Open: move there",
          },
          { keys: ["↓", "↑"], action: "Move the active option (focus stays on the trigger)" },
          { keys: ["PageDown", "PageUp"], action: "Move by 10 options" },
          {
            keys: ["Enter", "Space"],
            action: "Select the active option (multiple: toggle, stays open)",
          },
          { keys: ["Alt+↑"], action: "Select the active option and close" },
          { keys: ["Esc"], action: "Close without changing the value; focus stays on the trigger" },
          { keys: ["Tab"], action: "Select the active option (single), close and move on" },
          {
            keys: ["a–z"],
            action: "Typeahead; repeating a letter cycles; works on the closed trigger",
          },
        ]}
      />
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

const PLANS = [
  { value: "free", label: "Free", description: "For side projects", icon: <Globe /> },
  { value: "pro", label: "Pro", description: "For small teams", avatar: { initials: "P" } },
  {
    value: "scale",
    label: "Scale",
    description: "SSO, audit logs and SLAs",
    avatar: { initials: "S" },
  },
  {
    value: "legacy",
    label: "Legacy",
    description: "No longer sold",
    icon: <Monitor />,
    disabled: true,
  },
];

const STATUSES = [
  { value: "live", label: "Live", tone: "success" as const },
  { value: "review", label: "In review", tone: "warning" as const },
  { value: "draft", label: "Draft", tone: "neutral" as const },
  { value: "beta", label: "Beta", tone: "info" as const },
  { value: "failed", label: "Failed", tone: "destructive" as const },
];

const THEMES = [
  { value: "light", label: "Light", icon: <Sun /> },
  { value: "dark", label: "Dark", icon: <Moon /> },
  { value: "system", label: "System", icon: <Monitor /> },
];

export function SelectVariantsDemo() {
  const rich = variantOf(selectMeta, "rich");
  const status = variantOf(selectMeta, "status");
  const animated = variantOf(selectMeta, "animated");
  return (
    <>
      <PreviewFrame
        title={rich.title}
        description={rich.description}
        meta={rich.file}
        previewClassName="block"
      >
        <div className="grid w-full gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel>Plan (avatars + descriptions)</FieldLabel>
            <RichSelect items={PLANS} defaultValue="pro" />
          </Field>
          <Field>
            <FieldLabel>Theme (icons)</FieldLabel>
            <RichSelect items={THEMES} defaultValue="system" />
          </Field>
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={status.title}
        description={status.description}
        meta={status.file}
        previewClassName="block"
      >
        <div className="grid w-full gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel>Status</FieldLabel>
            <StatusSelect items={STATUSES} defaultValue="live" />
          </Field>
          <Field>
            <FieldLabel>Multiple statuses</FieldLabel>
            <StatusSelect
              multiple
              items={STATUSES}
              defaultValue={["live", "beta"]}
              placeholder="Any status"
            />
          </Field>
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={animated.title}
        description={animated.description}
        meta={animated.file}
        previewClassName="block"
      >
        <Field className="max-w-sm">
          <FieldLabel>Staggered options (try “Reduce motion”)</FieldLabel>
          <AnimatedSelect
            items={FRUITS}
            getLabel={(f) => f.label}
            getValue={(f) => f.value}
            placeholder="Pick a fruit"
          />
        </Field>
      </PreviewFrame>
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * 10,000 options (virtualized)
 * -----------------------------------------------------------------------------------------------*/

const BIG = Array.from({ length: 10_000 }, (_, i) => ({
  id: i + 1,
  name: `Product ${String(i + 1).padStart(5, "0")}`,
}));
const bigLabel = (item: (typeof BIG)[number]) => item.name;
const bigKey = (item: (typeof BIG)[number]) => String(item.id);

export function VirtualSelectDemo() {
  const meta = variantOf(selectMeta, "default");
  const [value, setValue] = useState<(typeof BIG)[number] | null>(BIG[4_999] ?? null);
  return (
    <PreviewFrame
      title="10,000 options (virtualized)"
      description="Only the visible window is in the DOM (check the Elements panel). Arrow keys, Home / End, PageUp / PageDown and typeahead (“Product 07”) reach rows that aren't mounted; aria-setsize / aria-posinset describe the full list."
      meta={meta.file}
      previewClassName="block"
    >
      <Field className="max-w-sm">
        <FieldLabel>Product</FieldLabel>
        <RenderProbe label="renders">
          <Select<(typeof BIG)[number], (typeof BIG)[number]>
            items={BIG}
            getLabel={bigLabel}
            getKey={bigKey}
            value={value}
            onValueChange={setValue}
            placeholder="Pick a product"
          />
        </RenderProbe>
        <FieldDescription>Selected: {value?.name ?? "none"}</FieldDescription>
      </Field>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Async options
 * -----------------------------------------------------------------------------------------------*/

const CITIES = [
  "Amsterdam",
  "Athens",
  "Auckland",
  "Austin",
  "Bangkok",
  "Barcelona",
  "Berlin",
  "Boston",
  "Brussels",
  "Budapest",
  "Cairo",
  "Chicago",
  "Copenhagen",
  "Dallas",
  "Delhi",
  "Dublin",
  "Helsinki",
  "Istanbul",
  "Lagos",
  "Lima",
  "Lisbon",
  "London",
  "Madrid",
  "Melbourne",
  "Mumbai",
  "Nairobi",
  "Oslo",
  "Paris",
  "Prague",
  "Rome",
  "Seoul",
  "Sydney",
  "Tokyo",
  "Toronto",
  "Vienna",
  "Warsaw",
  "Zurich",
];

/** Search-as-you-type source: debounced, stale responses ignored, honours Slow / Fail. */
function useCitySearch(query: string) {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [attempt, setAttempt] = useState(0);
  const key = `${query}|${attempt}|${slowNetwork}|${failNetwork}`;
  const [result, setResult] = useState<{ key: string; items: string[]; error: boolean }>({
    key: "",
    items: [],
    error: false,
  });
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(
      () => {
        if (!active) return;
        setResult({
          key,
          error: failNetwork,
          items: failNetwork
            ? []
            : CITIES.filter((c) => c.toLowerCase().includes(query.trim().toLowerCase())),
        });
      },
      250 + BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [key, query, slowNetwork, failNetwork]);
  const current = result.key === key;
  return {
    items: current ? result.items : [],
    loading: !current,
    error: current && result.error,
    retry: () => setAttempt((n) => n + 1),
  };
}

export function AsyncSelectDemo() {
  const meta = variantOf(selectMeta, "default");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<string | null>(null);
  const { items, loading, error, retry } = useCitySearch(query);
  return (
    <PreviewFrame
      title="Async options"
      description="Skeleton rows while loading, an error with Retry (also Enter when the list is open), and “No options” for an empty result. Type to search server-side; the chosen city keeps its label while results reload. Use the header's Slow network and Fail requests toggles."
      meta={meta.file}
      previewClassName="block"
    >
      <div className="grid w-full max-w-md gap-4">
        <Field>
          <FieldLabel>Search cities</FieldLabel>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try “lon” or “zzz”"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>
        <Field>
          <FieldLabel>City</FieldLabel>
          <Select
            items={items}
            value={city}
            onValueChange={setCity}
            loading={loading}
            error={error}
            onRetry={retry}
            placeholder="Pick a city"
            emptyMessage={`No cities match “${query}”`}
          />
          <FieldDescription>Selected: {city ?? "none"}</FieldDescription>
        </Field>
      </div>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Placement: never clipped, flips near the edges
 * -------------------------------------------------------------------------------------------------*/

export function SelectPlacementDemo() {
  const meta = variantOf(selectMeta, "default");
  const items = useMemo(() => FRUITS, []);
  return (
    <PreviewFrame
      title="Placement: portal, flip, max height"
      description="The list renders in a portal, so overflow:hidden parents can't clip it. Near the bottom of the viewport it flips above the trigger and its height fits the space. The box below scrolls and clips its content."
      meta={meta.file}
      previewClassName="block"
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="h-40 overflow-auto rounded-lg border border-border p-3">
          <p className="mb-24 text-sm text-muted-foreground">
            Scroll inside this overflow:hidden-style container ↓
          </p>
          <Field>
            <FieldLabel>Inside a scrolling container</FieldLabel>
            <Select
              items={items}
              getLabel={(f) => f.label}
              getValue={(f) => f.value}
              placeholder="Opens outside the clip"
            />
          </Field>
          <div className="h-24" />
        </div>
        <Field>
          <FieldLabel>Near the page bottom (scroll this to the bottom, then open)</FieldLabel>
          <Select
            items={items}
            getLabel={(f) => f.label}
            getValue={(f) => f.value}
            placeholder="Flips above when there is no room"
            contentProps={{ className: "[--select-max-height:24rem]" }}
          />
        </Field>
      </div>
    </PreviewFrame>
  );
}
