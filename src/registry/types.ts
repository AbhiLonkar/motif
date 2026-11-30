/** Shared registry metadata types. Drives check:registry now, and the CLI + docs later. */

export type RegistryCategory = "ui";

/** Names of shared registry items a component can depend on. */
export type RegistryLibItem = "utils" | "motion-tokens";

export interface RegistryVariant {
  /** kebab-case, e.g. "magnetic". "default" is reserved for the base component. */
  name: string;
  title: string;
  description: string;
  /** File name relative to the meta.ts folder, e.g. "magnetic-button.tsx". */
  file: string;
  /** npm packages imported by the file, e.g. ["motion"]. */
  dependencies: string[];
  /** Other registry items: shared libs ("utils", "motion-tokens") or "<family>/<variant>". */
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

/** Shared lib files a component may import via the "@/lib/*" alias. */
export const registryLibs = {
  utils: {
    importPath: "@/lib/utils",
    file: "lib/utils.ts",
    dependencies: ["clsx", "tailwind-merge"],
  },
  "motion-tokens": { importPath: "@/lib/motion", file: "lib/motion.ts", dependencies: ["motion"] },
} as const satisfies Record<
  RegistryLibItem,
  { importPath: string; file: string; dependencies: string[] }
>;
