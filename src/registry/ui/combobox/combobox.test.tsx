import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Field, FieldLabel } from "@/registry/ui/field";
import {
  Combobox,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
  nodeText,
  type ComboboxMultipleProps,
  type ComboboxProps,
} from "./combobox";
import { CountryCombobox } from "./country-combobox";
import { SearchableSelect } from "./searchable-select";
import { InlineCombobox } from "./inline-combobox";
import { TagsCombobox } from "./tags-combobox";

const FRUITS = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry"] as const;

function Fruits(props: Partial<ComboboxProps<string, string>> = {}) {
  return (
    <Combobox<string, string> {...(props as ComboboxProps<string, string>)}>
      <ComboboxField>
        <ComboboxInput aria-label="Fruit" />
        <ComboboxClear />
        <ComboboxTrigger />
      </ComboboxField>
      <ComboboxContent>
        {FRUITS.map((fruit) => (
          <ComboboxItem key={fruit} value={fruit.toLowerCase()} disabled={fruit === "Blueberry"}>
            {fruit}
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}

const input = () => screen.getByRole("combobox") as HTMLInputElement;
const listbox = () => screen.getByRole("listbox");
const queryListbox = () => screen.queryByRole("listbox");
const optionNames = () =>
  within(listbox())
    .getAllByRole("option")
    .map((option) => option.textContent);
const activeOption = () => {
  const id = input().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id);
};

describe("helpers", () => {
  it("nodeText flattens nested nodes", () => {
    expect(nodeText(<span>Hello {"world"}</span>)).toBe("Hello world");
    expect(nodeText(null)).toBe("");
    expect(nodeText([<b key="a">A</b>, "B"])).toBe("AB");
  });
});

describe("Combobox ARIA", () => {
  it("has the APG editable-combobox attributes", async () => {
    const user = userEvent.setup();
    render(<Fruits />);

    expect(input()).toHaveAttribute("aria-expanded", "false");
    expect(input()).toHaveAttribute("aria-autocomplete", "list");
    expect(input()).not.toHaveAttribute("aria-controls");

    await user.click(input());
    await user.keyboard("{ArrowDown}");

    expect(input()).toHaveAttribute("aria-expanded", "true");
    expect(input()).toHaveAttribute("aria-controls", listbox().id);
    expect(listbox()).toBeInTheDocument();
  });

  it("options carry aria-selected, posinset and setsize", async () => {
    const user = userEvent.setup();
    render(<Fruits defaultValue="apple" />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");

    const options = within(listbox()).getAllByRole("option");
    expect(options).toHaveLength(FRUITS.length);
    expect(must(options[0])).toHaveAttribute("aria-selected", "true");
    expect(must(options[0])).toHaveAttribute("aria-posinset", "1");
    expect(must(options[0])).toHaveAttribute("aria-setsize", String(FRUITS.length));
    expect(must(options[3])).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps DOM focus on the input while navigating (never on options)", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(input());
    expect(activeOption()).not.toBeNull();
  });

  it("has no axe violations open and closed", async () => {
    const user = userEvent.setup();
    const { container } = render(<Fruits />);
    await expectNoAxeViolations(container);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await expectNoAxeViolations(container);
  });
});

describe("Combobox keyboard map (APG)", () => {
  it("ArrowDown opens and highlights the first option; ArrowUp opens on the last", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(must(activeOption())).toHaveTextContent("Apple");

    await user.keyboard("{Escape}");
    await user.keyboard("{ArrowUp}");
    expect(must(activeOption())).toHaveTextContent("Cherry");
  });

  it("Alt+ArrowDown opens WITHOUT moving the highlight", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(listbox()).toBeInTheDocument();
    expect(input()).not.toHaveAttribute("aria-activedescendant");
  });

  it("Alt+ArrowUp closes the list", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(queryListbox()).toBeInTheDocument();
    await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(queryListbox()).not.toBeInTheDocument();
  });

  it("skips disabled options", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    // Apple, Apricot, Banana, [Blueberry disabled], Cherry
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(must(activeOption())).toHaveTextContent("Cherry");
  });

  it("loops at the ends", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{ArrowUp}"); // opens on last = Cherry
    await user.keyboard("{ArrowDown}"); // wraps to Apple
    expect(must(activeOption())).toHaveTextContent("Apple");
  });

  it("Enter selects the highlighted option and closes", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(onValueChange).toHaveBeenCalledWith("apricot");
    expect(queryListbox()).not.toBeInTheDocument();
    expect(input()).toHaveValue("Apricot");
  });

  it("Enter is IGNORED during IME composition", async () => {
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    const element = input();
    element.focus();

    // Open the list first.
    await userEvent.setup().keyboard("{ArrowDown}");

    // A composing Enter (keyCode 229 / isComposing) must not select.
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "isComposing", { value: true });
    element.dispatchEvent(event);

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("Escape closes the list; a second Escape clears the input", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.type(input(), "ap");
    expect(queryListbox()).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(queryListbox()).not.toBeInTheDocument();
    expect(input()).toHaveValue("ap");

    await user.keyboard("{Escape}");
    expect(input()).toHaveValue("");
  });

  it("Home / End move the caret in the input, not the list (APG)", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.type(input(), "ap");
    await user.keyboard("{ArrowDown}");
    const before = input().getAttribute("aria-activedescendant");

    await user.keyboard("{Home}");
    // The highlight did not move: Home belongs to the text box.
    expect(input().getAttribute("aria-activedescendant")).toBe(before);
    expect(input().selectionStart).toBe(0);
  });

  it("caretHomeEnd={false} makes Home / End move the list instead", async () => {
    const user = userEvent.setup();
    render(<Fruits caretHomeEnd={false} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{End}");
    expect(must(activeOption())).toHaveTextContent("Cherry");
    await user.keyboard("{Home}");
    expect(must(activeOption())).toHaveTextContent("Apple");
  });

  it("Tab closes the list and does not select by default", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await user.tab();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(queryListbox()).not.toBeInTheDocument();
  });

  it("selectOnTab selects the highlighted option", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits selectOnTab onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await user.tab();
    expect(onValueChange).toHaveBeenCalledWith("apple");
  });

  it("typing opens the list and filters", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.type(input(), "ap");
    expect(optionNames()).toEqual(["Apple", "Apricot"]);
  });
});

describe("Combobox filtering", () => {
  it("is diacritic- and case-insensitive", async () => {
    const user = userEvent.setup();
    render(
      <Combobox>
        <ComboboxField>
          <ComboboxInput aria-label="Dessert" />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxItem value="creme">Crème Brûlée</ComboboxItem>
          <ComboboxItem value="tart">Tarte Tatin</ComboboxItem>
        </ComboboxContent>
      </Combobox>,
    );
    await user.type(input(), "creme");
    expect(optionNames()).toEqual(["Crème Brûlée"]);
  });

  it("matches keywords without showing them", async () => {
    const user = userEvent.setup();
    render(
      <Combobox>
        <ComboboxField>
          <ComboboxInput aria-label="Thing" />
        </ComboboxField>
        <ComboboxContent>
          <ComboboxItem value="a" keywords={["crimson"]}>
            Red
          </ComboboxItem>
          <ComboboxItem value="b">Blue</ComboboxItem>
        </ComboboxContent>
      </Combobox>,
    );
    await user.type(input(), "crimson");
    expect(optionNames()).toEqual(["Red"]);
  });

  it("shows the empty state when nothing matches", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.type(input(), "zzzz");
    expect(within(listbox()).queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("No results")).toBeInTheDocument();
  });

  it("announces the result count politely", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.type(input(), "ap");
    await waitFor(
      () => {
        expect(screen.getByText("2 results")).toBeInTheDocument();
      },
      { timeout: 2000 },
    );
  });
});

describe("Combobox selection modes", () => {
  it("uncontrolled: defaultValue shows and selection updates it", async () => {
    const user = userEvent.setup();
    render(<Fruits defaultValue="apple" />);
    expect(input()).toHaveValue("Apple");

    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(input()).toHaveValue("Apricot");
  });

  it("controlled: the callback fires but the value only changes when the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Fruits value="apple" onValueChange={onValueChange} />);
    expect(input()).toHaveValue("Apple");

    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("apricot");
    // The prop did not change, so neither did the displayed value.
    expect(input()).toHaveValue("Apple");

    rerender(<Fruits value="apricot" onValueChange={onValueChange} />);
    expect(input()).toHaveValue("Apricot");
  });

  it("strict mode reverts the input on blur", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Fruits defaultValue="apple" />
        <button type="button">outside</button>
      </>,
    );
    await user.clear(input());
    await user.type(input(), "nonsense");
    await user.click(screen.getByText("outside"));
    expect(input()).toHaveValue("Apple");
  });

  it("strict mode clears the input on blur when nothing is selected", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Fruits />
        <button type="button">outside</button>
      </>,
    );
    await user.type(input(), "nonsense");
    await user.click(screen.getByText("outside"));
    expect(input()).toHaveValue("");
  });

  it("freeSolo keeps arbitrary text as the value", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Fruits freeSolo onValueChange={onValueChange} />
        <button type="button">outside</button>
      </>,
    );
    await user.type(input(), "durian");
    await user.click(screen.getByText("outside"));
    expect(onValueChange).toHaveBeenCalledWith("durian");
    expect(input()).toHaveValue("durian");
  });

  it("clicking an option selects it", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await user.click(within(listbox()).getByText("Banana"));
    expect(onValueChange).toHaveBeenCalledWith("banana");
  });

  it("disabled options cannot be chosen", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await user.click(within(listbox()).getByText("Blueberry"));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("the clear button empties the selection", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<Fruits defaultValue="apple" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onValueChange).toHaveBeenCalledWith(null);
    expect(input()).toHaveValue("");
  });
});

describe("Combobox multiple + chips", () => {
  function MultiFruits(props: Partial<ComboboxMultipleProps<string>> = {}) {
    return (
      <Combobox<string, string>
        {...props}
        multiple
      >
        <ComboboxField>
          <ComboboxChips />
          <ComboboxInput aria-label="Fruits" />
          <ComboboxTrigger />
        </ComboboxField>
        <ComboboxContent>
          {FRUITS.map((fruit) => (
            <ComboboxItem key={fruit} value={fruit.toLowerCase()}>
              {fruit}
            </ComboboxItem>
          ))}
        </ComboboxContent>
      </Combobox>
    );
  }

  it("selects several values and keeps the list open", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<MultiFruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(["apple"]);
    expect(queryListbox()).toBeInTheDocument();
  });

  it("Backspace on an empty input highlights the last chip, then removes it", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<MultiFruits defaultValue={["apple", "banana"]} onValueChange={onValueChange} />);

    await user.click(input());
    await user.keyboard("{Backspace}");
    // First press highlights only.
    expect(onValueChange).not.toHaveBeenCalled();
    const chip = screen.getByText("Banana").closest("[data-slot='combobox-chip']");
    expect(must(chip)).toHaveAttribute("data-active");

    await user.keyboard("{Backspace}");
    expect(onValueChange).toHaveBeenCalledWith(["apple"]);
  });

  it("ArrowLeft / ArrowRight move between chips", async () => {
    const user = userEvent.setup();
    render(<MultiFruits defaultValue={["apple", "banana"]} />);
    await user.click(input());

    await user.keyboard("{ArrowLeft}");
    expect(
      must(screen.getByText("Banana").closest("[data-slot='combobox-chip']")),
    ).toHaveAttribute("data-active");

    await user.keyboard("{ArrowLeft}");
    expect(must(screen.getByText("Apple").closest("[data-slot='combobox-chip']"))).toHaveAttribute(
      "data-active",
    );

    await user.keyboard("{ArrowRight}");
    expect(
      must(screen.getByText("Banana").closest("[data-slot='combobox-chip']")),
    ).toHaveAttribute("data-active");
  });

  it("a chip's remove button removes it", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(<MultiFruits defaultValue={["apple", "banana"]} onValueChange={onValueChange} />);
    await user.click(screen.getByRole("button", { name: "Remove Apple" }));
    expect(onValueChange).toHaveBeenCalledWith(["banana"]);
  });

  it("maxSelected blocks further selection", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <MultiFruits defaultValue={["apple"]} maxSelected={1} onValueChange={onValueChange} />,
    );
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await user.click(within(listbox()).getByText("Banana"));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("has no axe violations with chips", async () => {
    const { container } = render(<MultiFruits defaultValue={["apple", "banana"]} />);
    await expectNoAxeViolations(container);
  });
});

describe("Combobox creatable", () => {
  it("offers a create row when nothing matches exactly and creates on Enter", async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(<Fruits creatable onCreate={onCreate} />);
    await user.type(input(), "Durian");

    const create = screen.getByText(/Create/);
    expect(create).toBeInTheDocument();
    await user.click(create);
    expect(onCreate).toHaveBeenCalledWith("Durian");
  });

  it("does not offer a duplicate (case- and diacritic-insensitive)", async () => {
    const user = userEvent.setup();
    render(<Fruits creatable />);
    await user.type(input(), "APPLE");
    expect(screen.queryByText(/Create/)).not.toBeInTheDocument();
  });

  it("shows a pending state while an async create resolves", async () => {
    let resolve: ((value: string | undefined) => void) | undefined;
    const onCreate = vi.fn(
      () =>
        new Promise<string | undefined>((r) => {
          resolve = r;
        }),
    );
    const user = userEvent.setup();
    render(<Fruits creatable onCreate={onCreate} />);
    await user.type(input(), "Durian");
    await user.click(screen.getByText(/Create/));

    const row = must(document.querySelector("[data-slot='combobox-create']"));
    expect(row).toHaveAttribute("aria-busy", "true");

    await React.act(async () => {
      resolve?.(undefined);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(document.querySelector("[data-slot='combobox-create']")).toBeNull();
    });
  });

  it("shows an inline error when create rejects", async () => {
    const onCreate = vi.fn(() => Promise.reject(new Error("Nope")));
    const user = userEvent.setup();
    render(<Fruits creatable onCreate={onCreate} />);
    await user.type(input(), "Durian");
    await user.click(screen.getByText(/Create/));
    await waitFor(() => {
      expect(screen.getByText("Nope")).toBeInTheDocument();
    });
  });
});

describe("Combobox forms", () => {
  it("submits the selected key through a hidden input", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <Fruits name="fruit" defaultValue="apple" />
        <button type="submit">Save</button>
      </form>,
    );
    const form = must(document.querySelector("form"));
    expect(new FormData(form).get("fruit")).toBe("apple");

    await user.click(input());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(new FormData(form).get("fruit")).toBe("apricot");
  });

  it("submits one hidden input per value when multiple", async () => {
    render(
      <form>
        <Combobox<string, string> multiple name="fruit" defaultValue={["apple", "banana"]}>
          <ComboboxField>
            <ComboboxChips />
            <ComboboxInput aria-label="Fruits" />
          </ComboboxField>
          <ComboboxContent>
            {FRUITS.map((fruit) => (
              <ComboboxItem key={fruit} value={fruit.toLowerCase()}>
                {fruit}
              </ComboboxItem>
            ))}
          </ComboboxContent>
        </Combobox>
      </form>,
    );
    const form = must(document.querySelector("form"));
    expect(new FormData(form).getAll("fruit")).toEqual(["apple", "banana"]);
  });

  it("works with a React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();

    function Form() {
      const { control, handleSubmit } = useForm<{ fruit: string | null }>({
        defaultValues: { fruit: null },
      });
      return (
        <form onSubmit={handleSubmit(submitted)}>
          <Controller
            control={control}
            name="fruit"
            render={({ field }) => (
              <Fruits value={field.value} onValueChange={field.onChange} />
            )}
          />
          <button type="submit">Save</button>
        </form>
      );
    }

    render(<Form />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(submitted).toHaveBeenCalled();
    });
    expect(submitted.mock.calls[0]?.[0]).toMatchObject({ fruit: "apple" });
  });

  it("wires up to a Field (label, id, required)", async () => {
    render(
      <Field required>
        <FieldLabel>Fruit</FieldLabel>
        <Fruits />
      </Field>,
    );
    const element = screen.getByLabelText(/Fruit/);
    expect(element).toHaveAttribute("role", "combobox");
    expect(element).toBeRequired();
  });

  it("disabled blocks interaction", async () => {
    const user = userEvent.setup();
    render(<Fruits disabled />);
    expect(input()).toBeDisabled();
    await user.click(input());
    expect(queryListbox()).not.toBeInTheDocument();
  });
});

describe("Combobox items API + virtualization", () => {
  const MANY = Array.from({ length: 1000 }, (_, index) => `Item ${index}`);

  it("renders only a window of a large list but keeps the highlighted row mounted", async () => {
    const user = userEvent.setup();
    render(
      <Combobox<string, string>
        items={MANY}
        virtualize={100}
        triggerProps={{ "aria-label": "Items" }}
      />,
    );
    await user.click(input());
    await user.keyboard("{ArrowDown}");

    const rendered = within(listbox()).getAllByRole("option");
    expect(rendered.length).toBeLessThan(MANY.length);
    expect(must(activeOption())).toHaveTextContent("Item 0");
  });

  it("keyboard navigation works through a virtualized list", async () => {
    const user = userEvent.setup();
    render(
      <Combobox<string, string>
        items={MANY}
        virtualize={100}
        triggerProps={{ "aria-label": "Items" }}
      />,
    );
    await user.click(input());
    // One call with a repeat count: 31 separate user.keyboard() calls over a 1,000-item
    // virtualized list spend most of their time in per-call setup and make this flaky.
    await user.keyboard("{ArrowDown>31/}");
    expect(must(activeOption())).toHaveTextContent("Item 30");
  });

  it("filters the items API", async () => {
    const user = userEvent.setup();
    render(
      <Combobox<string, string> items={["Alpha", "Beta", "Gamma"]} triggerProps={{ "aria-label": "G" }} />,
    );
    await user.type(input(), "mm");
    expect(optionNames()).toEqual(["Gamma"]);
  });

  it("groups items with groupBy", async () => {
    const user = userEvent.setup();
    render(
      <Combobox<string, string>
        items={["Apple", "Avocado", "Banana"]}
        groupBy={(item) => (item.startsWith("A") ? "A" : "B")}
        triggerProps={{ "aria-label": "Grouped" }}
      />,
    );
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(within(listbox()).getAllByRole("group")).toHaveLength(2);
  });
});

describe("Country / Tags / Inline / SearchableSelect variants", () => {
  it("country picker finds accented names without accents and by code", async () => {
    const user = userEvent.setup();
    render(<CountryCombobox />);
    const element = screen.getByRole("combobox");
    await user.type(element, "cote");
    expect(screen.getByText(/Ivoire/)).toBeInTheDocument();

    await user.clear(element);
    await user.type(element, "+225");
    expect(screen.getByText(/Ivoire/)).toBeInTheDocument();
  });

  it("tags combobox creates a new tag", async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    render(
      <TagsCombobox
        options={[{ value: "a", label: "Alpha" }]}
        onValueChange={onValueChange}
      />,
    );
    await user.type(screen.getByRole("combobox"), "Omega");
    await user.click(screen.getByText(/Create/));
    expect(onValueChange).toHaveBeenCalledWith(["Omega"]);
  });

  it("inline completion fills in the rest and selects it", async () => {
    const user = userEvent.setup();
    render(
      <InlineCombobox
        options={[
          { value: "react", label: "React" },
          { value: "svelte", label: "Svelte" },
        ]}
      />,
    );
    const element = screen.getByRole("combobox") as HTMLInputElement;
    expect(element).toHaveAttribute("aria-autocomplete", "both");
    await user.type(element, "re");
    await waitFor(() => {
      expect(element.value).toBe("React");
    });
    // The completed remainder is selected, so typing replaces it.
    expect(element.selectionStart).toBe(2);
    expect(element.selectionEnd).toBe(5);
  });

  it("searchable select uses a dialog trigger with the search box inside", async () => {
    const user = userEvent.setup();
    render(
      <SearchableSelect
        aria-label="Framework"
        options={[
          { value: "react", label: "React" },
          { value: "vue", label: "Vue" },
        ]}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Framework" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(trigger);
    const search = screen.getByRole("combobox");
    expect(search).toHaveAttribute("aria-autocomplete", "list");

    await user.type(search, "vu");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Framework" })).toHaveTextContent("Vue");
  });

  it("searchable select has no axe violations when open", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <SearchableSelect
        aria-label="Framework"
        options={[
          { value: "react", label: "React" },
          { value: "vue", label: "Vue" },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Framework" }));
    await expectNoAxeViolations(container);
  });
});

describe("Combobox className and classNames", () => {
  it("className is merged last onto the field, so consumer classes win", async () => {
    render(
      <Combobox<string, string>
        items={[...FRUITS]}
        className="rounded-none border-destructive"
        triggerProps={{ "aria-label": "Fruit" }}
      />,
    );
    const field = must(document.querySelector('[data-slot="combobox-field"]'));
    expect(field).toHaveClass("rounded-none", "border-destructive");
    // tailwind-merge drops the conflicting defaults rather than keeping both.
    expect(field).not.toHaveClass("rounded-md");
  });

  it("classNames reaches every part it names", async () => {
    const user = userEvent.setup();
    render(
      <Combobox<string, string>
        items={[...FRUITS]}
        triggerProps={{ "aria-label": "Fruit" }}
        classNames={{
          field: "slot-field",
          input: "slot-input",
          trigger: "slot-trigger",
          content: "slot-content",
          list: "slot-list",
          item: "slot-item",
        }}
      />,
    );
    expect(must(document.querySelector('[data-slot="combobox-field"]'))).toHaveClass("slot-field");
    expect(screen.getByRole("combobox")).toHaveClass("slot-input");
    expect(must(document.querySelector('[data-slot="combobox-trigger"]'))).toHaveClass(
      "slot-trigger",
    );

    // A click alone doesn't open the list (openOnFocus is off); ArrowDown does.
    await user.click(screen.getByRole("combobox"));
    await user.keyboard("{ArrowDown}");
    expect(must(document.querySelector('[data-slot="combobox-content"]'))).toHaveClass(
      "slot-content",
    );
    expect(screen.getByRole("listbox")).toHaveClass("slot-list");
    for (const option of screen.getAllByRole("option")) {
      expect(option).toHaveClass("slot-item");
    }
  });

  it("two instances with different classNames stay independent", async () => {
    render(
      <>
        <Combobox<string, string>
          items={[...FRUITS]}
          triggerProps={{ "aria-label": "One" }}
          classNames={{ field: "first-field" }}
        />
        <Combobox<string, string>
          items={[...FRUITS]}
          triggerProps={{ "aria-label": "Two" }}
          classNames={{ field: "second-field" }}
        />
      </>,
    );
    const fields = document.querySelectorAll('[data-slot="combobox-field"]');
    expect(fields).toHaveLength(2);
    expect(must(fields[0])).toHaveClass("first-field");
    expect(must(fields[0])).not.toHaveClass("second-field");
    expect(must(fields[1])).toHaveClass("second-field");
  });
});
