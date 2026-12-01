/**
 * npm run check:registry
 *
 * Validates every src/registry/<category>/<family>/meta.ts:
 *  - meta shape: names are kebab-case, unique, folder name matches meta.name
 *  - every listed file exists
 *  - every import in a listed file is one of:
 *      ./sibling          (same folder only; must be declared as "<family>/<variant>")
 *      @/lib/<item>       (a lib item from src/registry/lib/meta.ts; declare it by name,
 *                          e.g. "utils", "motion-tokens", "use-merged-refs")
 *      an npm package     (must be listed in `dependencies`)
 *  - declared dependencies are actually used, and exist in package.json
 *  - registryDependencies resolve to an existing lib item or "<family>/<variant>"
 *  - every lib item has its src/lib/<file> re-export (so "@/lib/*" resolves in the app)
 * And for every file under src/registry: no hex colours, no Tailwind palette classes,
 * no imports from playground code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { libImportPath, type RegistryItemMeta } from "../src/registry/types.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const registryDir = join(root, "src", "registry");
const rel = (p: string) => relative(root, p).split(sep).join("/");

const errors: string[] = [];
const fail = (where: string, message: string) => errors.push(`  ✗ ${where}\n      ${message}`);

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Tests live next to components but are never listed in meta or shipped. */
const TEST_FILE = /\.test\.tsx?$/;
const TEST_ONLY_IMPORT = /^(vitest|@testing-library\/|axe-core|jsdom)|\.test(\.tsx?)?$|\/test\//;
const SOURCE_EXT = [".tsx", ".ts"];

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const installed = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** "motion/react" -> "motion", "@scope/pkg/sub" -> "@scope/pkg" */
function packageName(specifier: string) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? specifier);
}

function importsOf(file: string): string[] {
  const info = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
  return info.importedFiles.map((f) => f.fileName);
}

function resolveSibling(folder: string, specifier: string): string | undefined {
  const base = join(folder, specifier);
  if (existsSync(base) && statSync(base).isFile()) return base;
  return SOURCE_EXT.map((ext) => base + ext).find((p) => existsSync(p));
}

// ---------------------------------------------------------------------------
// 1. Load all meta.ts files
// ---------------------------------------------------------------------------

const metaFiles = walk(registryDir).filter((f) => f.endsWith(`${sep}meta.ts`));
if (metaFiles.length === 0) fail(rel(registryDir), "No meta.ts files found.");

const loaded: { folder: string; meta: RegistryItemMeta; file: string }[] = [];
for (const file of metaFiles) {
  const mod = (await import(pathToFileURL(file).href)) as {
    meta?: RegistryItemMeta;
    default?: RegistryItemMeta;
  };
  const meta = mod.meta ?? mod.default;
  if (!meta) {
    fail(rel(file), "meta.ts must export `meta` (named) or a default export.");
    continue;
  }
  loaded.push({ folder: dirname(file), meta, file });
}

// Registry ids -> absolute file path. Lib items use their bare name ("use-merged-refs"),
// components use "<family>/<variant>".
const registryIds = new Map<string, string>();
// "@/lib/<file>" import path -> lib item name
const libByImport = new Map<string, string>();
for (const { folder, meta, file } of loaded) {
  for (const v of meta.variants) {
    if (meta.category === "lib") {
      if (registryIds.has(v.name)) fail(rel(file), `lib item "${v.name}" is declared twice.`);
      registryIds.set(v.name, join(folder, v.file));
      libByImport.set(libImportPath(v.file), v.name);
      const reexport = join(root, "src", "lib", v.file);
      if (!existsSync(reexport)) {
        fail(
          `${rel(file)} → ${v.name}`,
          `missing app re-export ${rel(reexport)} (so "${libImportPath(v.file)}" resolves in the playground).`,
        );
      }
    } else {
      registryIds.set(`${meta.name}/${v.name}`, join(folder, v.file));
    }
  }
}
if (libByImport.size === 0) fail(rel(registryDir), 'No lib meta (category "lib") found.');

// ---------------------------------------------------------------------------
// 2. Validate each family
// ---------------------------------------------------------------------------

for (const { folder, meta, file: metaFile } of loaded) {
  const where = rel(metaFile);
  const folderName = folder.split(sep).pop();

  if (!KEBAB.test(meta.name)) fail(where, `name "${meta.name}" must be kebab-case.`);
  if (meta.name !== folderName)
    fail(where, `name "${meta.name}" must match its folder "${folderName}".`);
  if (!meta.title || !meta.description) fail(where, "title and description are required.");
  if (meta.variants.length === 0) fail(where, "variants must not be empty.");

  const seenNames = new Set<string>();
  const seenFiles = new Set<string>();

  for (const variant of meta.variants) {
    const vWhere = `${where} → ${variant.name}`;
    if (!KEBAB.test(variant.name))
      fail(vWhere, `variant name "${variant.name}" must be kebab-case.`);
    if (seenNames.has(variant.name)) fail(vWhere, `duplicate variant name "${variant.name}".`);
    if (seenFiles.has(variant.file)) fail(vWhere, `file "${variant.file}" is listed twice.`);
    seenNames.add(variant.name);
    seenFiles.add(variant.file);

    if (!variant.title || !variant.description) fail(vWhere, "title and description are required.");
    if (TEST_FILE.test(variant.file)) {
      fail(vWhere, `"${variant.file}" is a test file; tests are never listed in meta or shipped.`);
      continue;
    }
    if (!/^[a-z0-9-]+\.tsx?$/.test(variant.file)) {
      fail(vWhere, `file "${variant.file}" must be a kebab-case .ts/.tsx file in the same folder.`);
    }

    const filePath = join(folder, variant.file);
    if (!existsSync(filePath)) {
      fail(vWhere, `listed file does not exist: ${rel(filePath)}`);
      continue;
    }

    const declaredDeps = new Set(variant.dependencies);
    const declaredRegistry = new Set(variant.registryDependencies);
    const usedDeps = new Set<string>();
    const usedRegistry = new Set<string>();

    for (const dep of variant.dependencies) {
      if (!installed.has(dep)) fail(vWhere, `dependency "${dep}" is not in package.json.`);
    }
    for (const id of variant.registryDependencies) {
      if (!registryIds.has(id)) {
        fail(
          vWhere,
          `registryDependency "${id}" does not exist (expected a lib like "utils" or "<family>/<variant>").`,
        );
      }
    }

    for (const specifier of importsOf(filePath)) {
      const imp = `import "${specifier}" in ${variant.file}`;

      if (specifier.startsWith(".")) {
        if (!specifier.startsWith("./") || specifier.slice(2).includes("/")) {
          fail(vWhere, `${imp}: relative imports must stay in the same folder ("./name").`);
          continue;
        }
        const target = resolveSibling(folder, specifier);
        if (!target) {
          fail(vWhere, `${imp}: cannot resolve the file.`);
          continue;
        }
        const id = [...registryIds].find(([, path]) => path === target)?.[0];
        if (!id) {
          fail(
            vWhere,
            `${imp}: "${rel(target)}" is not listed in meta.ts, so the CLI would not ship it.`,
          );
        } else {
          usedRegistry.add(id);
          if (!declaredRegistry.has(id))
            fail(vWhere, `${imp}: add "${id}" to registryDependencies.`);
        }
        continue;
      }

      if (specifier.startsWith("@/")) {
        const lib = libByImport.get(specifier);
        if (!lib) {
          fail(
            vWhere,
            `${imp}: only ${[...libByImport.keys()].map((k) => `"${k}"`).join(" / ")} may be imported via "@/".`,
          );
          continue;
        }
        usedRegistry.add(lib);
        if (!declaredRegistry.has(lib))
          fail(vWhere, `${imp}: add "${lib}" to registryDependencies.`);
        continue;
      }

      const name = packageName(specifier);
      usedDeps.add(name);
      if (!declaredDeps.has(name)) fail(vWhere, `${imp}: add "${name}" to dependencies.`);
    }

    // cssVars / slots must exist in the file itself or in a same-folder file it imports.
    const ownSource = readFileSync(filePath, "utf8");
    const reachableSource = [
      ownSource,
      ...[...usedRegistry]
        .map((id) => registryIds.get(id))
        .filter((p): p is string => p !== undefined && existsSync(p))
        .map((p) => readFileSync(p, "utf8")),
    ].join("\n");
    for (const cssVar of variant.cssVars ?? []) {
      if (!cssVar.name.startsWith("--")) {
        fail(vWhere, `cssVar "${cssVar.name}" must start with "--".`);
      } else if (!ownSource.includes(cssVar.name)) {
        fail(
          vWhere,
          `cssVar "${cssVar.name}" is declared in meta but not used in ${variant.file}.`,
        );
      }
    }
    for (const slot of variant.slots ?? []) {
      // Either a literal attribute, or the value as a string literal (slot maps / helpers).
      const found =
        reachableSource.includes(`data-slot="${slot.dataSlot}"`) ||
        reachableSource.includes(`"${slot.dataSlot}"`);
      if (!found) {
        fail(
          vWhere,
          `slot "${slot.name}" expects data-slot="${slot.dataSlot}", which wasn't found.`,
        );
      }
    }

    for (const dep of declaredDeps) {
      if (!usedDeps.has(dep)) fail(vWhere, `dependency "${dep}" is declared but never imported.`);
    }
    for (const id of declaredRegistry) {
      if (!usedRegistry.has(id))
        fail(vWhere, `registryDependency "${id}" is declared but never imported.`);
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Guard rails over every registry source file
// ---------------------------------------------------------------------------

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const PALETTE =
  /\b(?:bg|text|border|ring|ring-offset|outline|from|via|to|shadow|fill|stroke|decoration|accent|caret|divide|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(?:-\d{2,3})?\b/;

for (const file of walk(registryDir).filter((f) => SOURCE_EXT.some((e) => f.endsWith(e)))) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    const at = `${rel(file)}:${i + 1}`;
    const hex = line.match(HEX);
    if (hex)
      fail(at, `hex colour "${hex[0]}": use a semantic token (bg-primary, text-foreground…).`);
    const palette = line.match(PALETTE);
    if (palette) fail(at, `palette class "${palette[0]}": use a semantic token instead.`);
  });
  for (const specifier of importsOf(file)) {
    if (specifier.includes("playground"))
      fail(rel(file), `imports playground code ("${specifier}").`);
    // Shipped code must never depend on tests or test tooling.
    if (!TEST_FILE.test(file) && TEST_ONLY_IMPORT.test(specifier))
      fail(rel(file), `imports test-only code ("${specifier}"); only *.test.ts(x) files may.`);
  }
}

// ---------------------------------------------------------------------------
// 4. Every shipped source file is listed in a meta (test files are exempt and never listed)
// ---------------------------------------------------------------------------

const listedFiles = new Set<string>();
for (const { folder, meta } of loaded) {
  for (const v of meta.variants) listedFiles.add(join(folder, v.file));
}
const UNLISTED_OK = new Set(["meta.ts", "index.ts"]);
for (const file of walk(registryDir).filter((f) => SOURCE_EXT.some((e) => f.endsWith(e)))) {
  const name = file.split(sep).pop() ?? "";
  if (TEST_FILE.test(name) || UNLISTED_OK.has(name) || file === join(registryDir, "types.ts")) {
    continue;
  }
  if (!listedFiles.has(file)) {
    fail(rel(file), "source file is not listed in any meta.ts, so the CLI would never ship it.");
  }
}

// ---------------------------------------------------------------------------

const variantCount = loaded.reduce((n, l) => n + l.meta.variants.length, 0);
if (errors.length > 0) {
  console.error(
    `\ncheck:registry failed with ${errors.length} problem(s):\n\n${errors.join("\n")}\n`,
  );
  process.exit(1);
}
console.log(`✓ check:registry passed: ${loaded.length} family(ies), ${variantCount} file(s).`);
