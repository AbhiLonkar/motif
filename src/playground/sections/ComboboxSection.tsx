import { useMemo, useState } from "react";
import {
  AddressCombobox,
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  CountryCombobox,
  InlineCombobox,
  MultiCountryCombobox,
  SearchableSelect,
  TagsCombobox,
  UserCombobox,
  comboboxMeta,
  type StructuredAddress,
} from "@/registry/ui/combobox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Switch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SectionHeader } from "./SectionHeader";
import { TEN_THOUSAND, makeLoadAddresses, makeLoadUsers } from "./combobox/mock-sources";

function variantMeta(name: string): RegistryVariant {
  const found = comboboxMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`combobox meta has no variant "${name}"`);
  return found;
}

const FRAMEWORKS = [
  { value: "react", label: "React", group: "Libraries" },
  { value: "preact", label: "Preact", group: "Libraries" },
  { value: "solid", label: "Solid", group: "Libraries" },
  { value: "next", label: "Next.js", group: "Frameworks" },
  { value: "nuxt", label: "Nuxt", group: "Frameworks" },
  { value: "remix", label: "Remix", group: "Frameworks" },
  { value: "astro", label: "Astro", group: "Frameworks", disabled: true },
];

/** Diacritics and aliases, so "cafe" finds "Café" and "js" finds "JavaScript". */
const ACCENTED = [
  { value: "cafe", label: "Café Münster", keywords: ["coffee"] },
  { value: "cote", label: "Côte d’Ivoire", keywords: ["ivory coast"] },
  { value: "vietnam", label: "Việt Nam", keywords: ["vn"] },
  { value: "javascript", label: "JavaScript", keywords: ["js", "ecmascript"] },
  { value: "typescript", label: "TypeScript", keywords: ["ts"] },
];

const BINDINGS = [
  { keys: ["↓"], action: "Open the list, or move the highlight down" },
  { keys: ["↑"], action: "Open at the last option, or move the highlight up" },
  { keys: ["Alt", "↓"], action: "Open the list WITHOUT moving the highlight" },
  { keys: ["Alt", "↑"], action: "Close the list, keeping the input value" },
  { keys: ["Home", "End"], action: "Move the caret in the input (not the list)" },
  { keys: ["PageUp", "PageDown"], action: "Move the highlight by a page" },
  { keys: ["Enter"], action: "Select the highlighted option; in freeSolo, commit the text" },
  { keys: ["Esc"], action: "First press closes the list; second clears the input" },
  { keys: ["Tab"], action: "Close and move on (selectOnTab picks the highlight first)" },
  { keys: ["Backspace"], action: "With chips: highlight the last chip, then remove it" },
  { keys: ["←", "→"], action: "With chips: move between chips when the caret is at the start" },
];

/* Base ------------------------------------------------------------------------------------------ */

function BaseDemo() {
  const meta = variantMeta("default");
  const [freeSolo, setFreeSolo] = useState(false);
  const [multiple, setMultiple] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [openOnFocus, setOpenOnFocus] = useState(false);
  const [single, setSingle] = useState<string | null>(null);
  const [many, setMany] = useState<string[]>([]);

  const shared = {
    items: FRAMEWORKS,
    getLabel: (item: (typeof FRAMEWORKS)[number]) => item.label,
    getValue: (item: (typeof FRAMEWORKS)[number]) => item.value,
    getDisabled: (item: (typeof FRAMEWORKS)[number]) => item.disabled === true,
    groupBy: (item: (typeof FRAMEWORKS)[number]) => item.group,
    freeSolo,
    disabled,
    openOnFocus,
    placeholder: "Search frameworks…",
    triggerProps: { "aria-label": "Framework" },
  };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="combobox.tsx"
      controls={
        <>
          <Switch label="multiple" checked={multiple} onChange={setMultiple} />
          <Switch label="freeSolo" checked={freeSolo} onChange={setFreeSolo} />
          <Switch label="openOnFocus" checked={openOnFocus} onChange={setOpenOnFocus} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <Combobox<string, (typeof FRAMEWORKS)[number]>
          {...shared}
          multiple={false}
          value={single}
          onValueChange={setSingle}
          className="[--combobox-item-height:3rem] [--combobox-max-height:12rem]"
        />
      }
      customizeLabel="[--combobox-item-height:3rem] [--combobox-max-height:12rem]"
    >
      <div className="w-full max-w-sm space-y-3">
        <RenderProbe label="combobox">
          {multiple ? (
            <Combobox<string, (typeof FRAMEWORKS)[number]>
              {...shared}
              multiple
              value={many}
              onValueChange={setMany}
            />
          ) : (
            <Combobox<string, (typeof FRAMEWORKS)[number]>
              {...shared}
              multiple={false}
              value={single}
              onValueChange={setSingle}
            />
          )}
        </RenderProbe>
        <p className="text-xs text-muted-foreground tabular-nums">
          value: {multiple ? JSON.stringify(many) : JSON.stringify(single)}
        </p>
      </div>
    </PreviewFrame>
  );
}

/* Compound children + filtering ------------------------------------------------------------------ */

function CompoundDemo() {
  return (
    <PreviewFrame
      title="Compound children, keywords and diacritics"
      description="Items written as children instead of an items array. Searching is diacritic-insensitive and matches the hidden keywords: try “cafe”, “cote”, “viet”, “js”."
      meta="combobox.tsx"
    >
      <div className="w-full max-w-sm">
        <Combobox<string> placeholder="Try “cafe” or “js”…" triggerProps={{ "aria-label": "Term" }}>
          <ComboboxField>
            <ComboboxInput />
            <ComboboxTrigger />
          </ComboboxField>
          <ComboboxContent>
            <ComboboxList>
              <ComboboxGroup>
                <ComboboxGroupLabel>Terms</ComboboxGroupLabel>
                {ACCENTED.map((option) => (
                  <ComboboxItem key={option.value} value={option.value} keywords={option.keywords}>
                    {option.label}
                  </ComboboxItem>
                ))}
              </ComboboxGroup>
              <ComboboxEmpty>Nothing matched. Keywords count too.</ComboboxEmpty>
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </PreviewFrame>
  );
}

/* Variants --------------------------------------------------------------------------------------- */

function CountryDemo() {
  const meta = variantMeta("country");
  const [multi, setMulti] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="country-combobox.tsx"
      controls={<Switch label="multiple" checked={multi} onChange={setMulti} />}
    >
      <div className="w-full max-w-sm">
        {multi ? (
          <MultiCountryCombobox defaultValue={["FR", "JP"]} maxSelected={5} />
        ) : (
          <CountryCombobox defaultValue="CI" />
        )}
      </div>
    </PreviewFrame>
  );
}

function UserDemo() {
  const meta = variantMeta("user");
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  // Re-created when the toggles change so the new flags take effect immediately.
  const loadUsers = useMemo(
    () => makeLoadUsers({ slow: slowNetwork, fail: failNetwork }),
    [slowNetwork, failNetwork],
  );
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="user-combobox.tsx"
    >
      <div className="w-full max-w-sm space-y-2">
        <UserCombobox loadUsers={loadUsers} placeholder="Search 500 people…" maxSelected={4} />
        <p className="text-xs text-muted-foreground">
          Type quickly: every keystroke aborts the previous request and a late response for an
          older query is dropped. Turn on <strong>Slow network</strong> and{" "}
          <strong>Fail requests</strong> in the header to see the loading and retry states.
        </p>
      </div>
    </PreviewFrame>
  );
}

function TagsDemo() {
  const meta = variantMeta("tags");
  const [tags, setTags] = useState<string[]>(["design"]);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="tags-combobox.tsx"
    >
      <div className="w-full max-w-sm space-y-2">
        <TagsCombobox
          options={[
            { value: "design", label: "Design" },
            { value: "engineering", label: "Engineering" },
            { value: "cafe", label: "Café" },
          ]}
          value={tags}
          onValueChange={setTags}
          // Async creation: the row spins, the menu stays open, a rejection shows inline.
          onCreate={async (label) => {
            await new Promise((resolve) => window.setTimeout(resolve, 600));
            if (label.toLowerCase() === "nope") throw new Error("That tag is reserved.");
            return label.toLowerCase();
          }}
          placeholder="Add a tag…"
        />
        <p className="text-xs text-muted-foreground">
          Creating waits 600ms. Type “cafe” — a case- and accent-insensitive duplicate offers no
          Create row. Type “nope” to see a rejected creation.
        </p>
      </div>
    </PreviewFrame>
  );
}

function AddressDemo() {
  const meta = variantMeta("address");
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const loadSuggestions = useMemo(
    () => makeLoadAddresses({ slow: slowNetwork, fail: failNetwork }),
    [slowNetwork, failNetwork],
  );
  const [picked, setPicked] = useState<StructuredAddress | null>(null);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="address-combobox.tsx"
    >
      <div className="w-full max-w-sm space-y-2">
        <AddressCombobox
          loadSuggestions={loadSuggestions}
          onSelectAddress={setPicked}
          placeholder="Start typing an address…"
        />
        <p className="text-xs text-muted-foreground">
          freeSolo: text the geocoder doesn’t know stays in the field. Needs 3 characters.
        </p>
        {picked && (
          <pre className="overflow-x-auto rounded-md bg-muted p-2 text-xs">
            {JSON.stringify(picked, null, 2)}
          </pre>
        )}
      </div>
    </PreviewFrame>
  );
}

function SearchableSelectDemo() {
  const meta = variantMeta("searchable-select");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="searchable-select.tsx"
    >
      <div className="w-full max-w-sm">
        <SearchableSelect
          aria-label="Framework"
          options={FRAMEWORKS.map((item) => ({
            value: item.value,
            label: item.label,
            group: item.group,
            disabled: item.disabled,
          }))}
          defaultValue="next"
          placeholder="Pick a framework"
          filterMode="fuzzy"
        />
      </div>
    </PreviewFrame>
  );
}

function InlineDemo() {
  const meta = variantMeta("inline");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta="inline-combobox.tsx">
      <div className="w-full max-w-sm space-y-2">
        <InlineCombobox
          options={FRAMEWORKS.filter((item) => !item.disabled).map((item) => ({
            value: item.value,
            label: item.label,
          }))}
          placeholder="Type “r”…"
        />
        <p className="text-xs text-muted-foreground">
          Typing “r” fills in “React” and selects “eact”, so the next keystroke replaces it.
          Backspace discards the completion instead of re-completing.
        </p>
      </div>
    </PreviewFrame>
  );
}

/* Labs -------------------------------------------------------------------------------------------- */

function VirtualizationLab() {
  const [rendered, setRendered] = useState<number | null>(null);
  return (
    <PreviewFrame
      title="Lab: 10,000 options, virtualized"
      description="Only a window of rows is in the DOM; the highlighted row is force-mounted so aria-activedescendant always points at a real element. Arrow to the end — it never slows down."
      meta="combobox.tsx (virtualize)"
    >
      <div className="w-full max-w-sm space-y-2">
        <RenderProbe label="10k list">
          <Combobox<string, string>
            items={TEN_THOUSAND}
            virtualize={200}
            placeholder="Search 10,000 options…"
            triggerProps={{ "aria-label": "Big list" }}
          />
        </RenderProbe>
        <button
          type="button"
          className="rounded-md border border-border px-2 py-1 text-xs"
          onClick={() => {
            const list = document.querySelector('[data-slot="combobox-list"]');
            setRendered(list ? list.querySelectorAll('[role="option"]').length : null);
          }}
        >
          Measure rendered rows
        </button>
        <p className="text-xs text-muted-foreground tabular-nums">
          {rendered === null
            ? "Open the list, then measure."
            : `${rendered} of ${TEN_THOUSAND.length.toLocaleString()} rows in the DOM.`}
        </p>
      </div>
    </PreviewFrame>
  );
}

function FormLab() {
  const [submitted, setSubmitted] = useState<string | null>(null);
  return (
    <PreviewFrame
      title="Lab: forms (FormData, Field, validation)"
      description="A real form: single values submit under one name, multiple values submit one hidden input per value. Field wires the label, description and error."
      meta="combobox.tsx (name / Field)"
    >
      <form
        className="w-full max-w-sm space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setSubmitted(JSON.stringify([...data.entries()]));
        }}
      >
        <Field>
          <FieldLabel>Country</FieldLabel>
          <CountryCombobox name="country" required />
          <FieldDescription>Submits the ISO code, not the display name.</FieldDescription>
          <FieldError />
        </Field>
        <Field>
          <FieldLabel>Stack</FieldLabel>
          <Combobox<string, (typeof FRAMEWORKS)[number]>
            multiple
            name="stack"
            items={FRAMEWORKS}
            getLabel={(item) => item.label}
            getValue={(item) => item.value}
            placeholder="Pick a few…"
          />
          <FieldDescription>One hidden input per selected value.</FieldDescription>
        </Field>
        <button
          type="submit"
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          Submit
        </button>
        {submitted && (
          <pre className="overflow-x-auto rounded-md bg-muted p-2 text-xs">{submitted}</pre>
        )}
      </form>
    </PreviewFrame>
  );
}

function MobileAndImeLab() {
  return (
    <PreviewFrame
      title="Lab: mobile sheet and IME"
      description="Below 640px the list opens as a full-screen sheet with a focus trap, scroll lock and an inert background. Resize the window (or use 375px) to see it."
      meta="combobox.tsx (mobileSheetBelow)"
    >
      <div className="w-full max-w-sm space-y-3">
        <Combobox<string, (typeof FRAMEWORKS)[number]>
          items={FRAMEWORKS}
          getLabel={(item) => item.label}
          getValue={(item) => item.value}
          placeholder="Open me at 375px…"
          triggerProps={{ "aria-label": "Mobile" }}
        />
        <div className="rounded-lg border border-dashed border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">IME check (manual)</p>
          <p>
            Switch to a Japanese or Chinese IME and type <code>にほん</code>. While candidates are
            open, Enter must commit the candidate and must <strong>not</strong> select an option;
            filtering only runs once composition ends.
          </p>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* Section ----------------------------------------------------------------------------------------- */

export function ComboboxSection() {
  return (
    <section className="space-y-6">
      <SectionHeader
        id="combobox"
        title={comboboxMeta.title}
        description={comboboxMeta.description}
        count={comboboxMeta.variants.length}
      />
      <KeyboardMap
        title="Combobox"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/combobox/"
        bindings={BINDINGS}
      />
      <BaseDemo />
      <CompoundDemo />
      <CountryDemo />
      <UserDemo />
      <TagsDemo />
      <AddressDemo />
      <SearchableSelectDemo />
      <InlineDemo />
      <VirtualizationLab />
      <FormLab />
      <MobileAndImeLab />
    </section>
  );
}
