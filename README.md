# Motif

Animated, copy-paste React components (shadcn-style). Built with React 19, TypeScript, Tailwind
CSS v4 and [motion](https://motion.dev). You don't install Motif as a package: you copy a
component file into your project and own it.

Components use shadcn-compatible design tokens (`--primary`, `--muted-foreground`, …), so they
drop into an existing shadcn/Tailwind project.

> Status: foundation + the first family (Buttons). Docs site and CLI come later.

## Run the playground

Requires Node 20.19+ (see `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173
```

The playground (`src/playground`) is a dev-only viewer. It lets you switch light/dark/system,
force reduced motion, change the preview font, and check each component at 375px.
Add `?theme=light` or `?theme=dark` to the URL to force a theme without saving it.

| Script                   | What it does                                                         |
| ------------------------ | -------------------------------------------------------------------- |
| `npm run dev`            | Start the playground                                                 |
| `npm run build`          | Typecheck + production build                                         |
| `npm run preview`        | Serve the production build                                           |
| `npm run typecheck`      | `tsc -b --noEmit`                                                    |
| `npm run lint`           | ESLint                                                               |
| `npm run test`           | Vitest (jsdom, Testing Library, axe-core)                            |
| `npm run test:watch`     | Vitest in watch mode                                                 |
| `npm run test:coverage`  | Tests with V8 coverage (registry code)                               |
| `npm run format`         | Prettier (with Tailwind class sorting)                               |
| `npm run check:registry` | Validate every `meta.ts`, its files, their imports, and colour usage |

## Use a component in your project

1. Have Tailwind v4 set up, and add the token blocks (sections 1–3) of
   [`src/styles/globals.css`](src/styles/globals.css) to your CSS.
2. Copy `src/registry/lib/utils.ts` to `@/lib/utils` (and `lib/motion.ts` to `@/lib/motion`
   if the component lists `motion-tokens`).
3. Copy the component file(s). Each variant's `meta.ts` entry lists its npm `dependencies` and
   the `registryDependencies` it needs.

## Add a component

See **"How to add a new component family"** in [CLAUDE.md](CLAUDE.md). In short: create
`src/registry/ui/<name>/` with the component files, a `meta.ts` and an `index.ts`, add a
section in `src/playground/sections/`, register it in `src/playground/families.ts`, then run
`npm run check:registry && npm run lint && npm run typecheck`.

## Layout

```
src/registry/     the library (what users copy)
src/playground/   dev-only viewer, never shipped
src/styles/       globals.css: tokens + playground font
scripts/          check-registry.ts
```
