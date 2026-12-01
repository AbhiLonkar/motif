import { describe, expect, it } from "vitest";
import {
  clampPage,
  getItemRange,
  getPaginationItems,
  pageForPageSize,
  resolveTotalPages,
  type PaginationItem,
} from "./use-pagination";

const pagesOf = (items: PaginationItem[]) =>
  items.flatMap((i) => (i.type === "page" ? [i.page] : i.type.startsWith("ellipsis") ? ["…"] : []));

const windowSize = (items: PaginationItem[]) =>
  items.filter((i) => i.type === "page" || i.type === "ellipsis-start" || i.type === "ellipsis-end")
    .length;

describe("getPaginationItems", () => {
  it("handles 0 pages: no page items, prev/next disabled, page clamps to 1", () => {
    const { items, page, totalPages } = getPaginationItems({ page: 3, totalPages: 0 });
    expect(totalPages).toBe(0);
    expect(page).toBe(1);
    expect(pagesOf(items)).toEqual([]);
    expect(items.find((i) => i.type === "prev")).toMatchObject({ disabled: true });
    expect(items.find((i) => i.type === "next")).toMatchObject({ disabled: true });
  });

  it("handles 1 page", () => {
    const { items } = getPaginationItems({ page: 1, totalPages: 1 });
    expect(items.map((i) => i.type)).toEqual(["prev", "page", "next"]);
    expect(items[1]).toMatchObject({ page: 1, selected: true });
    expect(items[0]).toMatchObject({ disabled: true });
    expect(items[2]).toMatchObject({ disabled: true });
  });

  it("shows every page when they fit", () => {
    expect(pagesOf(getPaginationItems({ page: 4, totalPages: 7 }).items)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it("adds ellipses at the start, end or both", () => {
    expect(pagesOf(getPaginationItems({ page: 1, totalPages: 10 }).items)).toEqual([
      1,
      2,
      3,
      4,
      5,
      "…",
      10,
    ]);
    expect(pagesOf(getPaginationItems({ page: 5, totalPages: 10 }).items)).toEqual([
      1,
      "…",
      4,
      5,
      6,
      "…",
      10,
    ]);
    expect(pagesOf(getPaginationItems({ page: 10, totalPages: 10 }).items)).toEqual([
      1,
      "…",
      6,
      7,
      8,
      9,
      10,
    ]);
  });

  it("clamps an out-of-range page", () => {
    expect(getPaginationItems({ page: 50, totalPages: 10 }).page).toBe(10);
    expect(getPaginationItems({ page: 0, totalPages: 10 }).page).toBe(1);
    expect(getPaginationItems({ page: -4, totalPages: 10 }).page).toBe(1);
  });

  it("sanitises NaN, negative, infinite and float inputs", () => {
    expect(getPaginationItems({ page: Number.NaN, totalPages: 5 }).page).toBe(1);
    expect(getPaginationItems({ page: 2.7, totalPages: 5 }).page).toBe(2);
    expect(getPaginationItems({ page: 1, totalPages: 3.9 }).totalPages).toBe(3);
    expect(getPaginationItems({ page: 1, totalPages: -5 }).totalPages).toBe(0);
    expect(getPaginationItems({ page: 1, totalPages: Number.POSITIVE_INFINITY }).totalPages).toBe(
      0,
    );
    expect(getPaginationItems({ page: 1, totalItems: Number.NaN, pageSize: 10 }).totalPages).toBe(
      0,
    );
    // Negative sibling / boundary counts behave as 0.
    const { items } = getPaginationItems({
      page: 5,
      totalPages: 9,
      siblingCount: -2,
      boundaryCount: -1,
    });
    expect(pagesOf(items)).toContain(5);
  });

  it("derives totalPages from totalItems and pageSize", () => {
    expect(getPaginationItems({ page: 1, totalItems: 523, pageSize: 20 }).totalPages).toBe(27);
    expect(getPaginationItems({ page: 1, totalItems: 0, pageSize: 20 }).totalPages).toBe(0);
    expect(getPaginationItems({ page: 1, totalItems: 20, pageSize: 20 }).totalPages).toBe(1);
  });

  it("handles huge totals with a constant window", () => {
    const total = 1_000_000_000;
    const { items } = getPaginationItems({ page: 500_000_000, totalPages: total });
    expect(pagesOf(items)).toEqual([1, "…", 499_999_999, 500_000_000, 500_000_001, "…", total]);
  });

  it("includes first / last when asked, disabled at the edges", () => {
    const { items } = getPaginationItems({ page: 1, totalPages: 5, showFirstLast: true });
    expect(items[0]).toMatchObject({ type: "first", disabled: true, page: 1 });
    expect(items[items.length - 1]).toMatchObject({ type: "last", disabled: false, page: 5 });
  });

  it("omits prev / next when showPrevNext is false", () => {
    const { items } = getPaginationItems({ page: 1, totalPages: 3, showPrevNext: false });
    expect(items.every((i) => i.type === "page")).toBe(true);
  });

  it("never duplicates, stays ascending, selects exactly one page, keeps a stable count", () => {
    // ~13,000 combinations: collect failures with plain checks, assert once (fast).
    const failures: string[] = [];
    for (let sibling = 0; sibling <= 3; sibling++) {
      for (let boundary = 0; boundary <= 3; boundary++) {
        const slots = 2 * boundary + 2 * sibling + 3;
        for (let total = 1; total <= 40; total++) {
          for (let page = 1; page <= total; page++) {
            const { items } = getPaginationItems({
              page,
              totalPages: total,
              siblingCount: sibling,
              boundaryCount: boundary,
            });
            const pages: number[] = [];
            let selected = 0;
            let previousType = "";
            let adjacentEllipses = false;
            for (const item of items) {
              if (item.type === "page") {
                pages.push(item.page);
                if (item.selected) selected++;
              }
              if (previousType === "ellipsis-start" && item.type === "ellipsis-end")
                adjacentEllipses = true;
              previousType = item.type;
            }
            const ascending = pages.every((p, i) => i === 0 || p > (pages[i - 1] ?? 0));
            const problems = [
              !ascending && "not strictly ascending / duplicates",
              selected !== 1 && `${selected} selected`,
              !pages.includes(page) && "current page missing",
              adjacentEllipses && "adjacent ellipses",
              total > slots &&
                windowSize(items) !== slots &&
                `window ${windowSize(items)} ≠ ${slots}`,
            ].filter(Boolean);
            if (problems.length > 0) {
              failures.push(
                `sibling=${sibling} boundary=${boundary} total=${total} page=${page}: ${problems.join(", ")}`,
              );
            }
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 30_000);
});

describe("helpers", () => {
  it("resolveTotalPages prefers totalPages and clamps pageSize to at least 1", () => {
    expect(resolveTotalPages({ totalPages: 4, totalItems: 1000, pageSize: 10 })).toBe(4);
    expect(resolveTotalPages({ totalItems: 5, pageSize: 0 })).toBe(5);
  });

  it("clampPage", () => {
    expect(clampPage(3, 0)).toBe(1);
    expect(clampPage(Number.NaN, 4)).toBe(1);
    expect(clampPage(9, 4)).toBe(4);
  });

  it("pageForPageSize keeps the first visible item on screen", () => {
    expect(pageForPageSize(3, 20, 50)).toBe(1); // item 41 → page 1 of 50s
    expect(pageForPageSize(3, 20, 10)).toBe(5); // item 41 → page 5 of 10s
    expect(pageForPageSize(1, 20, 100)).toBe(1);
    expect(pageForPageSize(Number.NaN, 20, 10)).toBe(1);
  });

  it("getItemRange", () => {
    expect(getItemRange(2, 20, 523)).toEqual([21, 40]);
    expect(getItemRange(27, 20, 523)).toEqual([521, 523]);
    expect(getItemRange(1, 20, 0)).toEqual([0, 0]);
    expect(getItemRange(99, 20, 45)).toEqual([41, 45]);
  });
});
