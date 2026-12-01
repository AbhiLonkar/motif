/** Shared registry metadata types. Drives check:registry now, and the CLI + docs later. */

/** "ui" = components (src/registry/ui/*), "lib" = shared helpers (src/registry/lib). */
export type RegistryCategory = "ui" | "lib";

export interface RegistryVariant {
  /** kebab-case, e.g. "magnetic". "default" is reserved for the base component. */
  name: string;
  title: string;
  description: string;
  /** File name relative to the meta.ts folder, e.g. "magnetic-button.tsx". */
  file: string;
  /** npm packages imported by the file, e.g. ["motion"]. */
  dependencies: string[];
  /**
   * Other registry items: lib items by name ("utils", "motion-tokens",
   * "use-controllable-state", … see src/registry/lib/meta.ts) or "<family>/<variant>".
   */
  registryDependencies: string[];
  /**
   * Component-level CSS variables users can override (via className `[--x:…]` or `style`)
   * to theme this component without editing its source. Optional; documented in docs later.
   */
  cssVars?: RegistryCssVar[];
  /** Inner elements styleable via the `classNames` prop and targetable via `data-slot`. */
  slots?: RegistrySlot[];
}

export interface RegistryCssVar {
  /** Including the leading dashes, e.g. "--glow-color". Must appear in the file. */
  name: string;
  /** Default value as written in the component, e.g. "var(--color-primary)". */
  default: string;
  description: string;
}

export interface RegistrySlot {
  /** Key in the `classNames` prop, e.g. "content". */
  name: string;
  /** Value of the element's data-slot attribute, e.g. "button-content". */
  dataSlot: string;
  description: string;
}

export interface RegistryItemMeta {
  /** kebab-case folder name, e.g. "button". */
  name: string;
  title: string;
  description: string;
  category: RegistryCategory;
  variants: RegistryVariant[];
}

/** Import path components use for a lib item file, e.g. "use-merged-refs.ts" -> "@/lib/use-merged-refs". */
export function libImportPath(file: string) {
  return `@/lib/${file.replace(/\.tsx?$/, "")}`;
}
