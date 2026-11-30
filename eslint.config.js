import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist", "node_modules", "coverage"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strict,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  {
    // Registry files export variant helpers (e.g. buttonVariants) next to components,
    // which is the shadcn convention. Fast-refresh purity doesn't matter for shipped code.
    files: ["src/registry/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
      // Guard rails for the library: no palette colours, no playground imports.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/playground/*", "**/playground/**"],
              message: "Registry code must not import playground code.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["scripts/**/*.ts", "vite.config.ts"],
    languageOptions: { globals: globals.node },
  },
]);
