import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      css: false,
      restoreMocks: true,
      coverage: {
        provider: "v8",
        include: ["src/registry/**/*.{ts,tsx}"],
        exclude: ["**/*.test.{ts,tsx}", "**/meta.ts", "**/index.ts", "src/registry/types.ts"],
        reporter: ["text-summary", "text", "html"],
      },
    },
  }),
);
