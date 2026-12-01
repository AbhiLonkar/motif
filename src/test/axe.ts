import axe from "axe-core";
import { expect } from "vitest";

/**
 * Assert that axe-core finds no accessibility violations inside `container`.
 * Colour contrast is skipped (jsdom has no layout / computed colours); landmark rules that
 * only make sense for whole pages are skipped too.
 */
export async function expectNoAxeViolations(container: Element) {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
      region: { enabled: false },
      "landmark-one-main": { enabled: false },
      "page-has-heading-one": { enabled: false },
    },
  });
  const violations = results.violations.map(
    (v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
  expect(violations).toEqual([]);
}
