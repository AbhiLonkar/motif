import { useState } from "react";
import { Home, LayoutGrid, Settings, Users } from "lucide-react";
import {
  BottomSheetContent,
  CartSheet,
  FiltersSheet,
  FiltersSheetTrigger,
  NavigationSheet,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  sheetMeta,
  type CartItem,
  type SheetSide,
} from "@/registry/ui/sheet";
import { Slider, type SliderValue } from "@/registry/ui/slider";
import { Checkbox, CheckboxGroup } from "@/registry/ui/checkbox";
import { ViewToggleGroup } from "@/registry/ui/toggle-group";
import { Select } from "@/registry/ui/select";
import { Field, FieldLabel } from "@/registry/ui/field";
import { Input } from "@/registry/ui/input";
import { Button } from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";

function sheetVariant(name: string): RegistryVariant {
  const found = sheetMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`sheet meta has no variant "${name}"`);
  return found;
}

const sides: readonly SegmentedOption<SheetSide>[] = [
  { value: "start", label: "start" },
  { value: "end", label: "end" },
  { value: "top", label: "top" },
  { value: "bottom", label: "bottom" },
  { value: "left", label: "left" },
  { value: "right", label: "right" },
];

const secondary =
  "inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-accent hover:text-accent-foreground";

/* ---------------------------------------------------------------------------------------------- */

export function SheetDemo() {
  const meta = sheetVariant("default");
  const [side, setSide] = useState<SheetSide>("end");
  const [modal, setModal] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Logical sides follow the RTL toggle. Non-modal keeps the page usable (no trap, no scroll lock, outside presses ignored).`}
      meta={meta.file}
      controls={
        <>
          <Segmented label="side" options={sides} value={side} onChange={setSide} />
          <ToggleSwitch label="modal" checked={modal} onChange={setModal} />
          <ToggleSwitch
            label="confirm unsaved changes"
            checked={confirmDiscard}
            onChange={setConfirmDiscard}
          />
        </>
      }
      customize={
        <Sheet>
          <SheetTrigger>Wide sheet</SheetTrigger>
          <SheetContent className="[--sheet-size:36rem]">
            <SheetHeader>
              <SheetTitle>Custom width</SheetTitle>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      }
      customizeLabel="[--sheet-size:36rem]"
    >
      <div className="grid w-full gap-4">
        <KeyboardMap
          title="Sheet (dialog)"
          source="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/"
          bindings={[
            { keys: ["Tab", "Shift+Tab"], action: "Cycle focus inside (modal)" },
            { keys: ["Esc"], action: "Close the top-most layer; focus returns to the trigger" },
            { keys: ["↑", "↓", "Home", "End"], action: "Bottom sheet handle: change snap point" },
          ]}
        />
        <div className="flex flex-wrap justify-center gap-3">
          <Sheet modal={modal} onOpenChange={(open) => !open && setDirty(false)}>
            <SheetTrigger>Open {side} sheet</SheetTrigger>
            <SheetContent
              side={side}
              onDismissAttempt={
                confirmDiscard && dirty
                  ? () => window.confirm("Discard your unsaved changes?")
                  : undefined
              }
            >
              <SheetHeader>
                <SheetTitle>Edit profile</SheetTitle>
                <SheetDescription>Changes are saved when you press Save.</SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-4">
                <Field>
                  <FieldLabel>Name</FieldLabel>
                  <Input defaultValue="Ada Lovelace" onChange={() => setDirty(true)} />
                </Field>
                <Field>
                  <FieldLabel>Username</FieldLabel>
                  <Input defaultValue="@ada" onChange={() => setDirty(true)} />
                </Field>
                {Array.from({ length: 12 }, (_, i) => (
                  <p key={i} className="text-sm text-muted-foreground">
                    Long content line {i + 1}: the body scrolls while header and footer stay put.
                  </p>
                ))}
              </SheetBody>
              <SheetFooter>
                <SheetClose className={secondary}>Cancel</SheetClose>
                <Button onClick={() => setDirty(false)}>Save</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function BottomSheetDemo() {
  const meta = sheetVariant("bottom");
  const [snap, setSnap] = useState(0.5);
  const [scaleBackground, setScaleBackground] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Mobile lab: open at 375px, focus an input (the sheet fits above the on-screen keyboard), scroll the list, then pull down from the top of the list.`}
      meta={meta.file}
      controls={
        <ToggleSwitch
          label="scale background (app shell)"
          checked={scaleBackground}
          onChange={setScaleBackground}
        />
      }
    >
      <div className="flex flex-col items-center gap-2">
        <Sheet>
          <SheetTrigger>Open bottom sheet</SheetTrigger>
          <BottomSheetContent
            snapPoint={snap}
            onSnapPointChange={setSnap}
            scaleBackground={scaleBackground}
          >
            <SheetHeader>
              <SheetTitle>Plan a trip</SheetTitle>
              <SheetDescription>Drag the handle, or use ↑ / ↓ on it.</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4 pb-6">
              <Field>
                <FieldLabel>From</FieldLabel>
                <Input placeholder="Current location" />
              </Field>
              <Field>
                <FieldLabel>To</FieldLabel>
                <Input placeholder="Destination" />
              </Field>
              <ul className="divide-y divide-border">
                {Array.from({ length: 30 }, (_, i) => (
                  <li key={i} className="py-3 text-sm">
                    Suggested place {i + 1}
                  </li>
                ))}
              </ul>
            </SheetBody>
          </BottomSheetContent>
        </Sheet>
        <p className="text-xs text-muted-foreground">Snap point: {Math.round(snap * 100)}%</p>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const NAV_ITEMS = [
  { href: "#overlays", label: "Overview", icon: <Home />, current: true },
  { href: "#overlays", label: "Projects", icon: <LayoutGrid /> },
  { href: "#overlays", label: "Team", icon: <Users /> },
  { href: "#overlays", label: "Settings", icon: <Settings /> },
];

export function NavigationSheetDemo() {
  const meta = sheetVariant("navigation");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <Sheet>
        <SheetTrigger aria-label="Open menu">☰ Menu</SheetTrigger>
        <NavigationSheet
          title="Motif"
          description="Navigation drawer"
          items={NAV_ITEMS}
          onNavigate={(_item, event) => event.preventDefault()}
        />
      </Sheet>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const BRANDS = ["Aero", "Bolt", "Cove", "Drift", "Ember"];

function toRange(value: SliderValue): [number, number] {
  if (Array.isArray(value)) return [value[0] ?? 0, value[1] ?? 300];
  return [0, value];
}

export function FiltersSheetDemo() {
  const meta = sheetVariant("filters");
  const [price, setPrice] = useState<[number, number]>([0, 300]);
  const [categories, setCategories] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [view, setView] = useState("grid");
  const active =
    (price[0] > 0 || price[1] < 300 ? 1 : 0) + (categories.length > 0 ? 1 : 0) + brands.length;
  const reset = () => {
    setPrice([0, 300]);
    setCategories([]);
    setBrands([]);
  };
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Filled with the Day 8 controls: Slider, CheckboxGroup, multi Select (its panel stacks above the sheet) and ToggleGroup.`}
      meta={meta.file}
    >
      <Sheet>
        <FiltersSheetTrigger activeCount={active} />
        <FiltersSheet
          description="Narrow down the product list."
          onReset={reset}
          applyLabel="Show results"
        >
          <Field>
            <FieldLabel>Price</FieldLabel>
            <Slider
              min={0}
              max={300}
              step={5}
              value={price}
              onValueChange={(value) => setPrice(toRange(value))}
              thumbLabels={["Minimum price", "Maximum price"]}
              formatValue={(value) => `$${value}`}
            />
          </Field>
          <CheckboxGroup
            legend="Category"
            selectAll="All categories"
            value={categories}
            onValueChange={setCategories}
          >
            {["Shoes", "Jackets", "Bags"].map((c) => (
              <Checkbox key={c} value={c.toLowerCase()} label={c} />
            ))}
          </CheckboxGroup>
          <Field>
            <FieldLabel>Brands</FieldLabel>
            <Select
              multiple
              items={BRANDS}
              value={brands}
              onValueChange={setBrands}
              placeholder="All brands"
              valueDisplay="count"
            />
          </Field>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Layout</span>
            <ViewToggleGroup
              aria-label="Layout"
              value={view}
              onValueChange={(next) => {
                if (next) setView(next);
              }}
            />
          </div>
        </FiltersSheet>
      </Sheet>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const CART: CartItem[] = [
  { id: "mug", name: "Ceramic mug", description: "Violet glaze", price: 18, quantity: 1 },
  { id: "tee", name: "Organic tee", description: "Size M", price: 32, quantity: 2 },
  { id: "cap", name: "Canvas cap", price: 24, quantity: 1 },
];

export function CartSheetDemo() {
  const meta = sheetVariant("cart");
  const [items, setItems] = useState(CART);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Remove everything to see the empty state.`}
      meta={meta.file}
      controls={
        <button type="button" className="text-xs underline" onClick={() => setItems(CART)}>
          Refill cart
        </button>
      }
    >
      <Sheet>
        <SheetTrigger>Cart ({items.reduce((n, i) => n + i.quantity, 0)})</SheetTrigger>
        <CartSheet
          items={items}
          onRemove={(id) => setItems((list) => list.filter((i) => i.id !== id))}
          onQuantityChange={(id, quantity) =>
            setItems((list) => list.map((i) => (i.id === id ? { ...i, quantity } : i)))
          }
          onCheckout={() => window.alert("Checkout (demo)")}
        />
      </Sheet>
    </PreviewFrame>
  );
}
