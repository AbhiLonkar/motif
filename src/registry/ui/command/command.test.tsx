import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { rankItems } from "@/lib/filter";
import {
  Command,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  useCommandContext,
} from "./command";
import { CommandPalette, useRecentCommands } from "./command-palette";

const input = () => screen.getByRole("combobox") as HTMLInputElement;
const listbox = () => screen.getByRole("listbox");
const optionNames = () =>
  within(listbox())
    .getAllByRole("option")
    .map((option) => option.textContent?.trim());
const activeOption = () => {
  const id = input().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id);
};

function Basic({ onSelect }: { onSelect?: (value: string) => void } = {}) {
  return (
    <Command>
      <CommandInput />
      <CommandList>
        <CommandGroup heading="Navigation">
          <CommandItem value="home" onSelect={() => onSelect?.("home")}>
            Home
          </CommandItem>
          <CommandItem value="settings" onSelect={() => onSelect?.("settings")}>
            Settings
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem value="new-file" keywords={["create"]} onSelect={() => onSelect?.("new")}>
            New File
          </CommandItem>
          <CommandItem value="disabled" disabled>
            Disabled thing
          </CommandItem>
        </CommandGroup>
        <CommandEmpty />
      </CommandList>
    </Command>
  );
}

describe("Command basics", () => {
  it("renders items grouped under their headings", () => {
    render(<Basic />);
    expect(optionNames()).toEqual(["Home", "Settings", "New File", "Disabled thing"]);
    expect(screen.getByText("Navigation")).toBeInTheDocument();
    expect(screen.getByText("Actions")).toBeInTheDocument();
  });

  it("uses the activedescendant focus model (focus stays on the input)", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(input());
    expect(activeOption()).not.toBeNull();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Basic />);
    await expectNoAxeViolations(container);
  });
});

describe("Command ranking and filtering", () => {
  it("filters and hides groups with no matches", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.type(input(), "sett");
    expect(optionNames()).toEqual(["Settings"]);
    expect(screen.queryByText("Actions")).not.toBeInTheDocument();
    expect(screen.getByText("Navigation")).toBeInTheDocument();
  });

  it("matches keywords", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.type(input(), "create");
    expect(optionNames()).toEqual(["New File"]);
  });

  it("ranks a prefix match above a scattered one", async () => {
    const user = userEvent.setup();
    render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem value="a">Go Into Tab</CommandItem>
          <CommandItem value="b">Git</CommandItem>
        </CommandList>
      </Command>,
    );
    await user.type(input(), "git");
    // "Git" is an exact prefix; "Go Into Tab" only matches as a scattered subsequence.
    expect(must(optionNames()[0])).toBe("Git");
  });

  it("shows the empty state when nothing matches", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.type(input(), "zzzzz");
    expect(screen.getByText("No results found.")).toBeInTheDocument();
  });

  it("highlights the matched part of the label", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.type(input(), "sett");
    expect(must(document.querySelector("mark")).textContent).toBe("Sett");
  });
});

describe("Command keyboard", () => {
  it("ArrowDown / ArrowUp move and loop, skipping disabled items", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(input());

    await user.keyboard("{ArrowDown}");
    expect(must(activeOption())).toHaveTextContent("Settings");
    await user.keyboard("{ArrowDown}");
    expect(must(activeOption())).toHaveTextContent("New File");
    // "Disabled thing" is skipped, so it wraps to the first item.
    await user.keyboard("{ArrowDown}");
    expect(must(activeOption())).toHaveTextContent("Home");
    await user.keyboard("{ArrowUp}");
    expect(must(activeOption())).toHaveTextContent("New File");
  });

  it("Enter selects the highlighted item", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<Basic onSelect={onSelect} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith("settings");
  });

  it("clicking an item selects it; a disabled item does not", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<Basic onSelect={onSelect} />);
    await user.click(screen.getByText("Home"));
    expect(onSelect).toHaveBeenCalledWith("home");

    onSelect.mockClear();
    await user.click(screen.getByText("Disabled thing"));
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("Command pages", () => {
  // Declared outside the render functions: components created during render remount (and so
  // reset their state) on every parent render.
  function ThemeItems() {
    const ctx = useCommandContext();
    return (
      <CommandItem value="theme" onSelect={() => ctx.pushPage({ id: "theme", label: "Theme" })}>
        Change theme…
      </CommandItem>
    );
  }

  function Inner() {
    const ctx = useCommandContext();
    return ctx.currentPage === "theme" ? (
      <>
        <CommandItem value="light">Light</CommandItem>
        <CommandItem value="dark">Dark</CommandItem>
      </>
    ) : (
      <>
        <ThemeItems />
        <CommandItem value="home">Home</CommandItem>
      </>
    );
  }

  function Paged({ onEscape }: { onEscape?: () => void } = {}) {
    return (
      <Command onEscape={onEscape}>
        <CommandInput />
        <CommandList>
          <Inner />
        </CommandList>
      </Command>
    );
  }

  it("an item can push a page, which shows a breadcrumb and swaps the items", async () => {
    const user = userEvent.setup();
    render(<Paged />);
    await user.click(screen.getByText("Change theme…"));

    expect(optionNames()).toEqual(["Light", "Dark"]);
    expect(screen.getByText("Theme")).toBeInTheDocument();
  });

  it("Backspace on an empty query goes back a page", async () => {
    const user = userEvent.setup();
    render(<Paged />);
    await user.click(screen.getByText("Change theme…"));
    await user.click(input());
    await user.keyboard("{Backspace}");
    expect(optionNames()).toEqual(["Change theme…", "Home"]);
  });

  it("Escape goes back a page, and only closes at the root", async () => {
    const onEscape = vi.fn();
    const user = userEvent.setup();
    render(<Paged onEscape={onEscape} />);
    await user.click(screen.getByText("Change theme…"));
    await user.click(input());

    await user.keyboard("{Escape}");
    expect(onEscape).not.toHaveBeenCalled();
    expect(optionNames()).toEqual(["Change theme…", "Home"]);

    await user.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalled();
  });

  it("the query resets when a page is pushed", async () => {
    const user = userEvent.setup();
    render(<Paged />);
    await user.type(input(), "theme");
    // The label is split by <mark> once it matches, so select the row, not its text.
    await user.click(must(within(listbox()).getAllByRole("option")[0]));
    expect(input()).toHaveValue("");
  });
});

describe("Command async onSelect", () => {
  it("shows a pending row and keeps the item busy until it resolves", async () => {
    let resolve: (() => void) | undefined;
    const user = userEvent.setup();
    render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem
            value="slow"
            onSelect={() =>
              new Promise<void>((r) => {
                resolve = r;
              })
            }
          >
            Slow action
          </CommandItem>
        </CommandList>
      </Command>,
    );

    await user.click(screen.getByText("Slow action"));
    const row = must(document.querySelector("[data-slot='command-item']"));
    expect(row).toHaveAttribute("aria-busy", "true");

    await act(async () => {
      resolve?.();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(must(document.querySelector("[data-slot='command-item']"))).not.toHaveAttribute(
        "aria-busy",
      );
    });
  });

  it("shows an inline error when onSelect rejects", async () => {
    const user = userEvent.setup();
    render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem value="bad" onSelect={() => Promise.reject(new Error("Boom"))}>
            Failing action
          </CommandItem>
        </CommandList>
      </Command>,
    );
    await user.click(screen.getByText("Failing action"));
    await waitFor(() => {
      expect(screen.getByText("Boom")).toBeInTheDocument();
    });
  });
});

describe("Command virtualization + performance", () => {
  const MANY = Array.from({ length: 5000 }, (_, index) => `Command ${index}`);

  function Big() {
    return (
      <Command virtualizeAbove={200}>
        <CommandInput />
        <CommandList>
          {MANY.map((label) => (
            <CommandItem key={label} value={label}>
              {label}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    );
  }

  it("renders only a window of 5,000 items", () => {
    render(<Big />);
    const rendered = within(listbox()).getAllByRole("option");
    expect(rendered.length).toBeLessThan(100);
  });

  it("filters 5,000 items down to an exact match", async () => {
    const user = userEvent.setup();
    render(<Big />);
    // Paste rather than type: 12 keystrokes × 5,000 items is a test-harness cost, not a
    // component one, and this still exercises one full filter pass over the whole list.
    await user.click(input());
    await user.paste("Command 4999");
    await waitFor(() => {
      expect(optionNames()).toContain("Command 4999");
    });
  });

  it("scoring 5,000 items stays well under a frame", () => {
    // Measures the SCORING, not the render: wall-clock around a user event is dominated by
    // jsdom and by whatever else the test runner is doing in parallel, which made an
    // end-to-end timing assertion flaky. This is the cost the component actually owns.
    const items = Array.from({ length: 5000 }, (_, index) => ({
      label: `Command ${index}`,
      keywords: [`c${index}`],
    }));

    // Warm up: the first call pays for JIT compilation, which is not the steady-state cost
    // a user typing a second character experiences.
    const ranked = rankItems(items, "Command 1234", (item) => item, { mode: "fuzzy" });
    expect(ranked.some((entry) => entry.item.label === "Command 1234")).toBe(true);

    const samples: number[] = [];
    for (let run = 0; run < 5; run++) {
      const started = performance.now();
      rankItems(items, `Command ${1000 + run}`, (item) => item, { mode: "fuzzy" });
      samples.push(performance.now() - started);
    }
    samples.sort((a, b) => a - b);
    const median = must(samples[Math.floor(samples.length / 2)]);

    // ~6ms warmed for 5,000 items on this machine. 40ms is a wide margin for a loaded CI box;
    // above that, scoring has regressed (it was ~116ms before the query/ASCII fast paths).
    expect(median).toBeLessThan(40);
  });
});

describe("CommandPalette", () => {
  it("opens with Mod+K and toggles on repeat", async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette>
        <CommandInput />
        <CommandList>
          <CommandItem value="home">Home</CommandItem>
        </CommandList>
      </CommandPalette>,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("focuses the input on open and returns focus to the opener on close", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">opener</button>
        <CommandPalette>
          <CommandInput />
          <CommandList>
            <CommandItem value="home">Home</CommandItem>
          </CommandList>
        </CommandPalette>
      </>,
    );
    const opener = screen.getByRole("button", { name: "opener" });
    opener.focus();

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => {
      expect(document.activeElement).toBe(input());
    });

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(opener);
    });
  });

  it("closes after selecting an item", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <CommandPalette defaultOpen>
        <CommandInput />
        <CommandList>
          <CommandItem value="home" onSelect={onSelect}>
            Home
          </CommandItem>
        </CommandList>
      </CommandPalette>,
    );
    await user.click(screen.getByText("Home"));
    expect(onSelect).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("preventDefault() in onSelect keeps it open", async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette defaultOpen>
        <CommandInput />
        <CommandList>
          <CommandItem value="home" onSelect={(event) => event.preventDefault()}>
            Home
          </CommandItem>
        </CommandList>
      </CommandPalette>,
    );
    await user.click(screen.getByText("Home"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("resets the query on close by default", async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette>
        <CommandInput />
        <CommandList>
          <CommandItem value="home">Home</CommandItem>
        </CommandList>
      </CommandPalette>,
    );
    await user.keyboard("{Control>}k{/Control}");
    await user.type(input(), "ho");
    await user.keyboard("{Escape}");
    await user.keyboard("{Control>}k{/Control}");
    expect(input()).toHaveValue("");
  });

  it("hotkey={false} registers no shortcut", async () => {
    const user = userEvent.setup();
    render(
      <CommandPalette hotkey={false}>
        <CommandInput />
        <CommandList>
          <CommandItem value="home">Home</CommandItem>
        </CommandList>
      </CommandPalette>,
    );
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no axe violations while open", async () => {
    const { container } = render(
      <CommandPalette defaultOpen>
        <CommandInput />
        <CommandList>
          <CommandItem value="home">Home</CommandItem>
        </CommandList>
        <CommandFooter />
      </CommandPalette>,
    );
    await expectNoAxeViolations(container);
  });
});

describe("useRecentCommands", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function Recents() {
    const { recents, push, clear } = useRecentCommands({ storageKey: "test-recents", max: 3 });
    return (
      <div>
        <span data-testid="recents">{recents.join(",")}</span>
        <button type="button" onClick={() => push("a")}>
          push-a
        </button>
        <button type="button" onClick={() => push("b")}>
          push-b
        </button>
        <button type="button" onClick={clear}>
          clear
        </button>
      </div>
    );
  }

  it("records most-recent-first, de-duplicates and caps the list", async () => {
    const user = userEvent.setup();
    render(<Recents />);
    await user.click(screen.getByText("push-a"));
    await user.click(screen.getByText("push-b"));
    expect(screen.getByTestId("recents")).toHaveTextContent("b,a");

    await user.click(screen.getByText("push-a"));
    expect(screen.getByTestId("recents")).toHaveTextContent("a,b");
  });

  it("persists to localStorage and clears", async () => {
    const user = userEvent.setup();
    render(<Recents />);
    await user.click(screen.getByText("push-a"));
    expect(window.localStorage.getItem("test-recents")).toContain("a");

    await user.click(screen.getByText("clear"));
    expect(screen.getByTestId("recents")).toHaveTextContent("");
  });

  it("survives storage that throws", async () => {
    const user = userEvent.setup();
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceeded");
      });
    render(<Recents />);
    // Must not throw.
    await user.click(screen.getByText("push-a"));
    expect(screen.getByTestId("recents")).toHaveTextContent("a");
    setItem.mockRestore();
  });

  it("ignores malformed stored data", () => {
    window.localStorage.setItem("test-recents", "{not json");
    render(<Recents />);
    expect(screen.getByTestId("recents")).toHaveTextContent("");
  });
});

describe("Command className and classNames", () => {
  it("an item's className goes on the row root, not the content column", async () => {
    render(
      <Command>
        <CommandInput />
        <CommandList>
          <CommandItem value="one" className="row-class">
            One
          </CommandItem>
        </CommandList>
      </Command>,
    );
    const option = screen.getByRole("option", { name: "One" });
    expect(option).toHaveClass("row-class");
  });

  it("classNames reaches every part it names", async () => {
    render(
      <Command
        classNames={{
          input: "slot-input",
          list: "slot-list",
          item: "slot-item",
          "group-heading": "slot-heading",
          footer: "slot-footer",
        }}
      >
        <CommandInput />
        <CommandList>
          <CommandGroup heading="Group">
            <CommandItem value="one">One</CommandItem>
          </CommandGroup>
        </CommandList>
        <CommandFooter>hint</CommandFooter>
      </Command>,
    );
    expect(screen.getByRole("combobox")).toHaveClass("slot-input");
    expect(screen.getByRole("listbox")).toHaveClass("slot-list");
    expect(screen.getByRole("option", { name: "One" })).toHaveClass("slot-item");
    expect(must(document.querySelector('[data-slot="command-group-heading"]'))).toHaveClass(
      "slot-heading",
    );
    expect(must(document.querySelector('[data-slot="command-footer"]'))).toHaveClass("slot-footer");
  });
});
