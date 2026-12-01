import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { DotsPagination } from "./dots-pagination";
import { LoadMorePagination } from "./load-more-pagination";
import {
  CursorPagination,
  JumpToPage,
  PageSizeSelect,
  Pagination,
  RangeLabel,
  type PaginationProps,
} from "./pagination";
import { SimplePagination } from "./simple-pagination";

// jsdom applies no CSS, so the responsive compact view would duplicate controls: force full.
const Full = (props: PaginationProps) => <Pagination compact={false} {...props} />;

const page = (n: number) => screen.getByRole("button", { name: `Page ${n}` });

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("Pagination: ARIA", () => {
  it("is a labelled nav with aria-current on the current page", () => {
    render(<Full totalPages={10} defaultPage={3} />);
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument();
    expect(page(3)).toHaveAttribute("aria-current", "page");
    expect(page(4)).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Previous page" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeInTheDocument();
  });

  it("hides ellipses from assistive tech and the tab order", () => {
    const { container } = render(<Full totalPages={20} defaultPage={10} />);
    const ellipses = container.querySelectorAll("[data-slot=pagination-ellipsis]");
    expect(ellipses.length).toBe(2);
    for (const e of ellipses) {
      expect(e).toHaveAttribute("aria-hidden", "true");
      expect(e.tagName).toBe("SPAN");
    }
  });

  it("disables prev on the first page and next on the last (focus kept via aria-disabled)", () => {
    const { rerender } = render(<Full totalPages={3} page={1} />);
    expect(screen.getByRole("button", { name: "Previous page" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    rerender(<Full totalPages={3} page={3} />);
    expect(screen.getByRole("button", { name: "Next page" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("has no axe violations", async () => {
    const { container } = render(<Full totalPages={12} defaultPage={6} showFirstLast />);
    await expectNoAxeViolations(container);
  });
});

describe("Pagination: state", () => {
  it("works uncontrolled", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Full totalPages={5} onPageChange={onPageChange} />);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(page(2)).toHaveAttribute("aria-current", "page");
  });

  it("works controlled", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Full totalPages={5} page={2} onPageChange={onPageChange} />);
    await user.click(page(4));
    expect(onPageChange).toHaveBeenCalledWith(4);
    expect(page(2)).toHaveAttribute("aria-current", "page");
  });

  it("clamps an out-of-range page", () => {
    render(<Full totalPages={4} page={99} />);
    expect(page(4)).toHaveAttribute("aria-current", "page");
  });

  it("renders gracefully with 0 pages", () => {
    render(<Full totalPages={0} />);
    expect(screen.queryByRole("button", { name: /^Page / })).toBeNull();
    expect(screen.getByRole("button", { name: "Next page" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("ignores clicks while loading and marks the nav busy", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Full totalPages={5} loading onPageChange={onPageChange} />);
    expect(screen.getByRole("navigation")).toHaveAttribute("aria-busy", "true");
    await user.click(page(3));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("ignores further clicks while an onPageChange promise is pending", async () => {
    const user = userEvent.setup();
    const pending = deferred();
    const onPageChange = vi.fn(() => pending.promise);
    render(<Full totalPages={5} onPageChange={onPageChange} />);
    await user.click(page(2));
    await user.click(page(3));
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("navigation")).toHaveAttribute("aria-busy", "true");
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
    expect(screen.getByRole("navigation")).not.toHaveAttribute("aria-busy");
    await user.click(page(3));
    expect(onPageChange).toHaveBeenCalledTimes(2);
  });
});

describe("Pagination: link mode", () => {
  it("renders real links with hrefs", () => {
    render(<Full totalPages={5} defaultPage={2} getHref={(p) => `?page=${p}`} />);
    const link = screen.getByRole("link", { name: "Page 3" });
    expect(link).toHaveAttribute("href", "?page=3");
    expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
  });

  it("supports renderLink for router links", () => {
    render(
      <Full
        totalPages={3}
        getHref={(p) => `/items/${p}`}
        renderLink={({ href, children, ...rest }) => (
          <a href={href} data-router="yes" {...rest}>
            {children}
          </a>
        )}
      />,
    );
    expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("data-router", "yes");
  });
});

describe("Pagination parts", () => {
  it("JumpToPage validates the range and submits with Enter", async () => {
    const user = userEvent.setup();
    const onJump = vi.fn();
    render(<JumpToPage totalPages={10} onJump={onJump} />);
    const input = screen.getByRole("textbox", { name: "Go to page" });
    await user.type(input, "42{Enter}");
    expect(onJump).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("between 1 and 10");
    await user.clear(input);
    await user.type(input, "7{Enter}");
    expect(onJump).toHaveBeenCalledWith(7);
  });

  it("PageSizeSelect keeps the user near the same item", async () => {
    const user = userEvent.setup();
    const onPageSizeChange = vi.fn();
    render(<PageSizeSelect pageSize={20} page={3} onPageSizeChange={onPageSizeChange} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "10");
    expect(onPageSizeChange).toHaveBeenCalledWith(10, 5);
  });

  it("RangeLabel formats ranges and handles 0 results", () => {
    const { rerender } = render(
      <RangeLabel page={2} pageSize={20} totalItems={523} locale="en-US" />,
    );
    expect(screen.getByText("Showing 21–40 of 523")).toBeInTheDocument();
    rerender(<RangeLabel page={1} pageSize={20} totalItems={12345} locale="en-US" />);
    expect(screen.getByText("Showing 1–20 of 12,345")).toBeInTheDocument();
    rerender(<RangeLabel page={1} pageSize={20} totalItems={0} />);
    expect(screen.getByText("No results")).toBeInTheDocument();
  });
});

describe("CursorPagination", () => {
  it("only moves when allowed", async () => {
    const user = userEvent.setup();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    render(
      <CursorPagination
        hasPreviousPage={false}
        hasNextPage
        onPrevious={onPrevious}
        onNext={onNext}
        pageLabel="Page 1"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPrevious).not.toHaveBeenCalled();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe("SimplePagination", () => {
  it("announces the current page", async () => {
    const user = userEvent.setup();
    render(<SimplePagination totalPages={4} />);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Page 2 of 4")).toBeInTheDocument();
  });
});

describe("DotsPagination", () => {
  it("buttons mode: aria-current on the active dot", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DotsPagination count={3} onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: "Slide 1 of 3" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Slide 3 of 3" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("tabs mode: one tab stop and arrow keys select", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [active, setActive] = useState(0);
      return <DotsPagination count={4} mode="tabs" active={active} onSelect={setActive} />;
    }
    render(<Controlled />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.filter((t) => t.getAttribute("tabindex") === "0")).toHaveLength(1);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Slide 2 of 4" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("sanitises a bad count", () => {
    render(<DotsPagination count={Number.NaN} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("LoadMorePagination", () => {
  it("shows progress and ignores clicks while loading", async () => {
    const user = userEvent.setup();
    const pending = deferred();
    const onLoadMore = vi.fn(() => pending.promise);
    render(<LoadMorePagination shown={40} total={523} onLoadMore={onLoadMore} locale="en-US" />);
    expect(screen.getByText("Showing 40 of 523")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await user.click(screen.getByRole("button", { name: "Loading more" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
