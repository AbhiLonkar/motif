import * as React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  findTypeaheadIndex,
  nodeText,
  type SelectProps,
} from "./select";
import { AnimatedSelect } from "./animated-select";
import { RichSelect } from "./rich-select";
import { StatusSelect } from "./status-select";

const FRUITS = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry"] as const;

function Fruits(props: SelectProps<string>) {
  return (
    <Select {...props}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
      <SelectContent>
        {FRUITS.map((fruit) => (
          <SelectItem key={fruit} value={fruit.toLowerCase()} disabled={fruit === "Blueberry"}>
            {fruit}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const trigger = () => screen.getByRole("combobox");
const listbox = () => screen.getByRole("listbox");
const activeOption = () =>
  must(document.getElementById(must(trigger().getAttribute("aria-activedescendant"))), "active");
const optionNames = () =>
  within(listbox())
    .getAllByRole("option")
    .map((o) => o.textContent);

async function openWithClick(user: ReturnType<typeof userEvent.setup>) {
  await user.click(trigger());
  return listbox();
}

describe("helpers", () => {
  const options = ["Apple", "Apricot", "Banana", "Blueberry", "Cherry"].map((label) => ({ label }));
  it("findTypeaheadIndex: single char cycles after the active option", () => {
    expect(findTypeaheadIndex(options, -1, "a")).toBe(0);
    expect(findTypeaheadIndex(options, 0, "a")).toBe(1);
    expect(findTypeaheadIndex(options, 1, "a")).toBe(0); // wraps
    expect(findTypeaheadIndex(options, 0, "b")).toBe(2);
  });
  it("findTypeaheadIndex: repeated letters cycle, longer buffers search from the active option", () => {
    expect(findTypeaheadIndex(options, 2, "bb")).toBe(3);
    expect(findTypeaheadIndex(options, 3, "bb")).toBe(2);
    expect(findTypeaheadIndex(options, 2, "bl")).toBe(3);
    expect(findTypeaheadIndex(options, 3, "bl")).toBe(3);
    expect(findTypeaheadIndex(options, 0, "ap")).toBe(0);
    expect(findTypeaheadIndex(options, 0, "apr")).toBe(1);
  });
  it("findTypeaheadIndex: no match, empty, disabled, case", () => {
    expect(findTypeaheadIndex(options, 0, "z")).toBe(-1);
    expect(findTypeaheadIndex(options, 0, "")).toBe(-1);
    expect(findTypeaheadIndex([], 0, "a")).toBe(-1);
    expect(
      findTypeaheadIndex([{ label: "Beta", disabled: true }, { label: "Bravo" }], -1, "b"),
    ).toBe(1);
    expect(findTypeaheadIndex(options, -1, "CH")).toBe(4);
  });
  it("nodeText flattens nested nodes", () => {
    expect(nodeText(["a", 1, <b key="x">c{"d"}</b>, null, false])).toBe("a1cd");
  });
});

describe("Select: ARIA", () => {
  it("is a combobox with listbox popup; the active option is referenced by aria-activedescendant", async () => {
    const user = userEvent.setup();
    render(<Fruits defaultValue="banana" />);
    const box = trigger();
    expect(box.tagName).toBe("BUTTON");
    expect(box).toHaveAttribute("aria-haspopup", "listbox");
    expect(box).toHaveAttribute("aria-expanded", "false");
    expect(box).not.toHaveAttribute("aria-controls");
    expect(box).toHaveTextContent("Banana");
    await openWithClick(user);
    expect(box).toHaveAttribute("aria-expanded", "true");
    expect(box).toHaveAttribute("aria-controls", listbox().id);
    expect(listbox()).toHaveAccessibleName("Fruit");
    expect(activeOption()).toHaveTextContent("Banana"); // opens on the selected option
    expect(activeOption()).toHaveAttribute("role", "option");
    const banana = screen.getByRole("option", { name: "Banana" });
    expect(banana).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("option", { name: "Blueberry" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(banana).toHaveAttribute("aria-setsize", "5");
    expect(banana).toHaveAttribute("aria-posinset", "3");
    expect(box).toHaveFocus(); // focus never leaves the trigger
  });

  it("shows the placeholder while nothing is selected", () => {
    render(<Fruits />);
    expect(trigger()).toHaveTextContent("Pick a fruit");
    expect(trigger()).toHaveAttribute("data-placeholder");
  });

  it("has no axe violations closed, open, with groups and multiple", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Select name="x">
        <SelectTrigger aria-label="Food">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Fruit</SelectLabel>
            <SelectItem value="a">Apple</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Veg</SelectLabel>
            <SelectItem value="b">Beet</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>,
    );
    await expectNoAxeViolations(container);
    await user.click(trigger());
    await expectNoAxeViolations(document.body);
  });
});

describe("Select: keyboard (APG select-only combobox)", () => {
  it.each([["{Enter}"], [" "], ["{ArrowDown}"], ["{ArrowUp}"]])(
    "%s opens the list",
    async (keys) => {
      const user = userEvent.setup();
      render(<Fruits />);
      await user.tab();
      expect(trigger()).toHaveFocus();
      await user.keyboard(keys);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      expect(listbox()).toBeInTheDocument();
    },
  );

  it("Home / End open on the first / last enabled option", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Fruits />);
    await user.tab();
    await user.keyboard("{End}");
    expect(activeOption()).toHaveTextContent("Cherry");
    unmount();
    render(<Fruits />);
    await user.tab();
    await user.keyboard("{Home}");
    expect(activeOption()).toHaveTextContent("Apple");
  });

  it("arrows move without wrapping, skip disabled options, Home / End jump", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Apple");
    await user.keyboard("{ArrowUp}");
    expect(activeOption()).toHaveTextContent("Apple"); // no wrap
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Banana");
    await user.keyboard("{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Cherry"); // Blueberry is disabled
    await user.keyboard("{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Cherry");
    await user.keyboard("{Home}");
    expect(activeOption()).toHaveTextContent("Apple");
    await user.keyboard("{End}");
    expect(activeOption()).toHaveTextContent("Cherry");
    expect(trigger()).toHaveFocus();
  });

  it("PageDown / PageUp move by ten (clamped)", async () => {
    const user = userEvent.setup();
    const items = Array.from({ length: 30 }, (_, i) => `Item ${i + 1}`);
    render(<Select items={items} aria-label="n" triggerProps={{ "aria-label": "n" }} />);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Item 1");
    await user.keyboard("{PageDown}");
    expect(activeOption()).toHaveTextContent("Item 11");
    await user.keyboard("{PageDown}{PageDown}{PageDown}");
    expect(activeOption()).toHaveTextContent("Item 30");
    await user.keyboard("{PageUp}");
    expect(activeOption()).toHaveTextContent("Item 20");
  });

  it("Enter and Space select the active option, close, and keep focus on the trigger", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith("apricot");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveTextContent("Apricot");
    expect(trigger()).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowDown} ");
    expect(onValueChange).toHaveBeenLastCalledWith("banana");
    expect(trigger()).toHaveTextContent("Banana");
  });

  it("Escape closes without changing the value", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits defaultValue="apple" onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard("{ArrowDown}{ArrowDown}{Escape}");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveTextContent("Apple");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });

  it("Alt+ArrowUp selects the active option and closes", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard("{ArrowDown}{ArrowDown}{Alt>}{ArrowUp}{/Alt}");
    expect(onValueChange).toHaveBeenCalledWith("apricot");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("Tab selects the active option and moves focus on", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <Fruits onValueChange={onValueChange} />
        <button>next</button>
      </>,
    );
    await user.tab();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await user.tab();
    expect(onValueChange).toHaveBeenCalledWith("banana");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveTextContent("Banana");
    expect(screen.getByText("next")).toHaveFocus();
  });

  it("typeahead jumps to matching options and repeated letters cycle", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.tab();
    await user.keyboard("{ArrowDown}"); // opens on Apple
    await user.keyboard("b");
    expect(activeOption()).toHaveTextContent("Banana");
    await user.keyboard("b"); // "bb" cycles among b-options; Blueberry is disabled, so it wraps back
    expect(activeOption()).toHaveTextContent("Banana");
    await user.keyboard("{Escape}");
  });

  it("typeahead with a longer prefix", async () => {
    const user = userEvent.setup();
    render(
      <Select
        items={["Apple", "Apricot", "Banana", "Blueberry"]}
        triggerProps={{ "aria-label": "f" }}
      />,
    );
    await user.tab();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("bl");
    expect(activeOption()).toHaveTextContent("Blueberry");
    await user.keyboard("{Enter}");
    expect(trigger()).toHaveTextContent("Blueberry");
  });

  it("typeahead works on the closed trigger: it opens on the match", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.tab();
    await user.keyboard("c");
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(activeOption()).toHaveTextContent("Cherry");
  });

  it("a click selects, closes and returns to the trigger", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Cherry" }));
    expect(onValueChange).toHaveBeenCalledWith("cherry");
    expect(trigger()).toHaveTextContent("Cherry");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveFocus();
  });

  it("an outside press closes without changing anything", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <Fruits onValueChange={onValueChange} />
        <button>outside</button>
      </>,
    );
    await openWithClick(user);
    await user.click(screen.getByText("outside"));
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("clicking the trigger again closes it", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await openWithClick(user);
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Select: state modes", () => {
  it("controlled: the value changes only when the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Fruits value="apple" onValueChange={onValueChange} />);
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Cherry" }));
    expect(onValueChange).toHaveBeenCalledWith("cherry");
    expect(trigger()).toHaveTextContent("Apple");
    rerender(<Fruits value="cherry" onValueChange={onValueChange} />);
    expect(trigger()).toHaveTextContent("Cherry");
  });

  it("does not call onValueChange when the same option is chosen again", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits defaultValue="apple" onValueChange={onValueChange} />);
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Apple" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("null means controlled with no selection", () => {
    render(<Fruits value={null} />);
    expect(trigger()).toHaveTextContent("Pick a fruit");
  });

  it("controlled open / onOpenChange", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(<Fruits open={false} onOpenChange={onOpenChange} />);
    await user.click(trigger());
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    rerender(<Fruits open onOpenChange={onOpenChange} />);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("disabled select can't be opened; disabled option can't be chosen", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Fruits onValueChange={onValueChange} />);
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Blueberry" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    rerender(<Fruits disabled onValueChange={onValueChange} />);
    expect(trigger()).toBeDisabled();
  });

  it("soft-disabled (aria-disabled) stays focusable but doesn't open", async () => {
    const user = userEvent.setup();
    render(
      <Select>
        <SelectTrigger aria-label="s" aria-disabled>
          <SelectValue placeholder="x" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    );
    await user.tab();
    expect(trigger()).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Select: groups", () => {
  it("renders labelled groups and separators in the listbox", async () => {
    const user = userEvent.setup();
    render(
      <Select>
        <SelectTrigger aria-label="Food">
          <SelectValue placeholder="x" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Fruit</SelectLabel>
            <SelectItem value="a">Apple</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Veg</SelectLabel>
            <SelectItem value="b">Beet</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>,
    );
    await user.click(trigger());
    const fruit = screen.getByRole("group", { name: "Fruit" });
    expect(within(fruit).getByRole("option", { name: "Apple" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Veg" })).toBeInTheDocument();
    expect(document.querySelector("[data-slot=select-separator]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Beet");
  });

  it("items API groups consecutive items by getGroup", async () => {
    const user = userEvent.setup();
    const items = [
      { n: "Apple", g: "Fruit" },
      { n: "Pear", g: "Fruit" },
      { n: "Beet", g: "Veg" },
    ];
    render(
      <Select
        items={items}
        getLabel={(i) => i.n}
        getValue={(i) => i.n}
        getGroup={(i) => i.g}
        triggerProps={{ "aria-label": "f" }}
      />,
    );
    await user.click(trigger());
    expect(
      within(screen.getByRole("group", { name: "Fruit" })).getAllByRole("option"),
    ).toHaveLength(2);
    expect(within(screen.getByRole("group", { name: "Veg" })).getAllByRole("option")).toHaveLength(
      1,
    );
  });
});

describe("Select: multiple", () => {
  it("stays open, toggles values, shows chips and +N overflow", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select multiple defaultValue={["a"]} onValueChange={onValueChange} maxChips={2}>
        <SelectTrigger aria-label="Letters">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          {["A", "B", "C", "D"].map((l) => (
            <SelectItem key={l} value={l.toLowerCase()}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>,
    );
    await user.click(trigger());
    expect(listbox()).toHaveAttribute("aria-multiselectable", "true");
    await user.click(screen.getByRole("option", { name: "B" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b"]);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("option", { name: "C" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b", "c"]);
    const chips = trigger().querySelectorAll("[data-slot=select-chip]");
    expect(Array.from(chips, (c) => c.textContent)).toEqual(["A", "B", "+1"]);
    await user.click(screen.getByRole("option", { name: "A" }));
    expect(onValueChange).toHaveBeenLastCalledWith(["b", "c"]);
    expect(screen.getByRole("option", { name: "B" })).toHaveAttribute("aria-selected", "true");
  });

  it("Enter / Space toggle the active option and keep the list open", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select
        multiple
        items={["x", "y"]}
        onValueChange={onValueChange}
        triggerProps={{ "aria-label": "m" }}
      />,
    );
    await user.tab();
    await user.keyboard("{ArrowDown}{Enter}{ArrowDown} ");
    expect(onValueChange).toHaveBeenNthCalledWith(1, ["x"]);
    expect(onValueChange).toHaveBeenNthCalledWith(2, ["x", "y"]);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await user.tab(); // Tab doesn't toggle in multiple mode
    expect(onValueChange).toHaveBeenCalledTimes(2);
  });

  it("maxSelected disables the remaining options", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select
        multiple
        maxSelected={2}
        items={["a", "b", "c"]}
        onValueChange={onValueChange}
        triggerProps={{ "aria-label": "m" }}
      />,
    );
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "a" }));
    await user.click(screen.getByRole("option", { name: "b" }));
    expect(screen.getByRole("option", { name: "c" })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("option", { name: "c" }));
    expect(onValueChange).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("option", { name: "a" })); // deselect still works
    expect(onValueChange).toHaveBeenLastCalledWith(["b"]);
  });

  it("count display shows 'N selected' (i18n label)", () => {
    render(
      <Select
        multiple
        valueDisplay="count"
        countLabel={(n) => `${n} ausgewählt`}
        defaultValue={["a", "b", "c"]}
        items={["a", "b", "c"]}
        triggerProps={{ "aria-label": "m" }}
      />,
    );
    expect(trigger()).toHaveTextContent("3 ausgewählt");
  });

  it("submits one hidden input per value", () => {
    render(
      <form aria-label="f">
        <Select
          multiple
          name="tags"
          defaultValue={["a", "c"]}
          items={["a", "b", "c"]}
          triggerProps={{ "aria-label": "m" }}
        />
      </form>,
    );
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).getAll("tags")).toEqual(["a", "c"]);
  });
});

describe("Select: forms", () => {
  it("FormData has the value (and an empty string while nothing is chosen)", async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="f">
        <Fruits name="fruit" />
      </form>,
    );
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).get("fruit")).toBe("");
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Banana" }));
    expect(new FormData(form).get("fruit")).toBe("banana");
  });

  it("a disabled select is left out of FormData", () => {
    render(
      <form aria-label="f">
        <Fruits name="fruit" defaultValue="apple" disabled />
      </form>,
    );
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).has("fruit")).toBe(false);
  });

  it("works with React Hook Form Controller", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Rhf() {
      const { control, handleSubmit } = useForm({ defaultValues: { fruit: "banana" } });
      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Controller
            name="fruit"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(v) => field.onChange(v ?? "")}
                name={field.name}
              >
                <SelectTrigger aria-label="Fruit" ref={field.ref} onBlur={field.onBlur}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="banana">Banana</SelectItem>
                  <SelectItem value="cherry">Cherry</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
          <button type="submit">go</button>
        </form>
      );
    }
    render(<Rhf />);
    expect(trigger()).toHaveTextContent("Banana");
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Cherry" }));
    await user.click(screen.getByText("go"));
    expect(onSubmit).toHaveBeenCalledWith({ fruit: "cherry" }, expect.anything());
  });

  it("wires the Field: label click focuses, description, invalid, required", async () => {
    const user = userEvent.setup();
    render(
      <Field required error="Choose a fruit">
        <FieldLabel>Fruit</FieldLabel>
        <Select items={["a"]} placeholder="Pick" />
        <FieldDescription>Your favourite.</FieldDescription>
        <FieldError />
      </Field>,
    );
    const box = trigger();
    expect(box).toHaveAccessibleName(/Fruit/);
    expect(box).toHaveAccessibleDescription(/Your favourite/);
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveAttribute("aria-required", "true");
    await user.click(screen.getByText("Fruit"));
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-expanded", "false"); // label click doesn't open
    await user.click(box);
    expect(listbox()).toHaveAccessibleName(/Fruit/);
  });
});

describe("Select: values of any type", () => {
  interface User {
    id: number;
    name: string;
  }
  const users: User[] = [
    { id: 1, name: "Ada" },
    { id: 2, name: "Grace" },
  ];

  it("maps object values with getKey; FormData gets the key", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <form aria-label="f">
        <Select<User, User>
          items={users}
          getLabel={(u) => u.name}
          getKey={(u) => String(u.id)}
          name="user"
          defaultValue={users[1] ?? null}
          onValueChange={onValueChange}
          triggerProps={{ "aria-label": "User" }}
        />
      </form>,
    );
    expect(trigger()).toHaveTextContent("Grace");
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).get("user")).toBe("2");
    await openWithClick(user);
    await user.click(screen.getByRole("option", { name: "Ada" }));
    expect(onValueChange).toHaveBeenCalledWith(users[0]);
    expect(new FormData(form).get("user")).toBe("1");
  });

  it("objects without getKey are matched by identity", async () => {
    const user = userEvent.setup();
    const a = { n: "a" };
    const b = { n: "b" };
    render(
      <Select<{ n: string }, { n: string }>
        items={[a, b]}
        getLabel={(o) => o.n}
        value={b}
        triggerProps={{ "aria-label": "o" }}
      />,
    );
    expect(trigger()).toHaveTextContent("b");
    await user.click(trigger());
    expect(screen.getByRole("option", { name: "b" })).toHaveAttribute("aria-selected", "true");
  });

  it("numbers and booleans keep their type in onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select<number, number>
        items={[10, 20, 30]}
        getLabel={(n) => `${n} items`}
        onValueChange={onValueChange}
        triggerProps={{ "aria-label": "n" }}
      />,
    );
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "20 items" }));
    expect(onValueChange).toHaveBeenCalledWith(20);
  });

  it("compound SelectItem accepts any value type", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select<boolean> onValueChange={onValueChange}>
        <SelectTrigger aria-label="b">
          <SelectValue placeholder="?" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={true}>Yes</SelectItem>
          <SelectItem value={false}>No</SelectItem>
        </SelectContent>
      </Select>,
    );
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "No" }));
    expect(onValueChange).toHaveBeenCalledWith(false);
    expect(trigger()).toHaveTextContent("No");
  });
});

describe("Select: async options", () => {
  it("loading shows skeleton rows in the panel and no options", async () => {
    const user = userEvent.setup();
    render(<Select items={[]} loading loadingRows={3} triggerProps={{ "aria-label": "a" }} />);
    await user.click(trigger());
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("data-state", "loading");
    expect(status).toHaveTextContent("Loading…");
    expect(status.querySelectorAll("[aria-hidden=true]")).toHaveLength(3);
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(document.getElementById(must(trigger().getAttribute("aria-controls")))).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("error shows a message and Retry (button and keyboard)", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <Select
        items={[]}
        error={new Error("x")}
        onRetry={onRetry}
        triggerProps={{ "aria-label": "a" }}
      />,
    );
    await user.click(trigger());
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load options.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await user.keyboard("{Enter}");
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("empty shows 'No options' (customisable)", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Select items={[]} triggerProps={{ "aria-label": "a" }} />);
    await user.click(trigger());
    expect(screen.getByRole("status")).toHaveTextContent("No options");
    unmount();
    render(<Select items={[]} emptyMessage="Nothing here" triggerProps={{ "aria-label": "a" }} />);
    await user.click(trigger());
    expect(screen.getByRole("status")).toHaveTextContent("Nothing here");
  });

  it("keeps the selected label while the options reload", async () => {
    const { rerender } = render(
      <Select
        items={["a", "b"]}
        getLabel={(s) => s.toUpperCase()}
        defaultValue="b"
        triggerProps={{ "aria-label": "a" }}
      />,
    );
    expect(trigger()).toHaveTextContent("B");
    rerender(
      <Select
        items={[]}
        loading
        getLabel={(s: string) => s.toUpperCase()}
        defaultValue="b"
        triggerProps={{ "aria-label": "a" }}
      />,
    );
    expect(trigger()).toHaveTextContent("B");
  });

  it("an empty panel has no axe violations", async () => {
    const user = userEvent.setup();
    render(<Select items={[]} loading triggerProps={{ "aria-label": "a" }} />);
    await user.click(trigger());
    await expectNoAxeViolations(document.body);
  });
});

describe("Select: virtualization", () => {
  const items = Array.from({ length: 1000 }, (_, i) => `Option ${i + 1}`);

  it("renders only a window of options but reports the full set size", async () => {
    const user = userEvent.setup();
    render(<Select items={items} triggerProps={{ "aria-label": "big" }} />);
    await user.click(trigger());
    const rendered = screen.getAllByRole("option");
    expect(rendered.length).toBeGreaterThan(5);
    expect(rendered.length).toBeLessThan(60);
    expect(rendered[0]).toHaveAttribute("aria-setsize", "1000");
    expect(rendered[0]).toHaveAttribute("aria-posinset", "1");
  });

  it("keyboard navigation stays correct: aria-activedescendant always resolves", async () => {
    const user = userEvent.setup();
    render(<Select items={items} triggerProps={{ "aria-label": "big" }} />);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(activeOption()).toHaveTextContent("Option 1");
    await user.keyboard("{PageDown}{PageDown}{PageDown}");
    expect(activeOption()).toHaveTextContent("Option 31");
    expect(activeOption()).toHaveAttribute("aria-posinset", "31");
    await user.keyboard("{End}");
    expect(activeOption()).toHaveTextContent("Option 1000");
    await user.keyboard("{ArrowUp}");
    expect(activeOption()).toHaveTextContent("Option 999");
    await user.keyboard("{Home}");
    expect(activeOption()).toHaveTextContent("Option 1");
  });

  it("typeahead reaches options that aren't rendered and Enter selects them", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Select items={items} onValueChange={onValueChange} triggerProps={{ "aria-label": "big" }} />,
    );
    await user.tab();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("option 750");
    expect(activeOption()).toHaveTextContent("Option 750");
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("Option 750");
    expect(trigger()).toHaveTextContent("Option 750");
  });

  it("opens with the selected option mounted", async () => {
    const user = userEvent.setup();
    render(
      <Select items={items} defaultValue="Option 640" triggerProps={{ "aria-label": "big" }} />,
    );
    await user.click(trigger());
    expect(screen.getByRole("option", { name: "Option 640" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(activeOption()).toHaveTextContent("Option 640");
  });

  it("virtualize={false} renders everything; a threshold virtualizes smaller lists", async () => {
    const user = userEvent.setup();
    const small = items.slice(0, 80);
    const { unmount } = render(
      <Select items={small} virtualize={false} triggerProps={{ "aria-label": "s" }} />,
    );
    await user.click(trigger());
    expect(screen.getAllByRole("option")).toHaveLength(80);
    unmount();
    render(<Select items={small} virtualize={30} triggerProps={{ "aria-label": "s" }} />);
    await user.click(trigger());
    expect(screen.getAllByRole("option").length).toBeLessThan(80);
  });
});

describe("Select: native mode", () => {
  it("native renders a styled <select> with the same options and FormData", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <form aria-label="f">
        <Select native name="fruit" placeholder="Pick" onValueChange={onValueChange}>
          <SelectTrigger aria-label="Fruit" />
          <SelectContent>
            <SelectItem value="a">Apple</SelectItem>
            <SelectGroup>
              <SelectLabel>Stone</SelectLabel>
              <SelectItem value="c">Cherry</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </form>,
    );
    const select = screen.getByRole("combobox", { name: "Fruit" });
    expect(select.tagName).toBe("SELECT");
    expect(screen.getByRole("group", { name: "Stone" })).toBeInTheDocument();
    await user.selectOptions(select, "c");
    expect(onValueChange).toHaveBeenCalledWith("c");
    const form = screen.getByRole("form", { name: "f" }) as HTMLFormElement;
    expect(new FormData(form).getAll("fruit")).toEqual(["c"]);
  });

  it("nativeOnCoarsePointer switches on touch-first devices only", () => {
    const original = window.matchMedia;
    const stub = (matches: boolean) =>
      (window.matchMedia = ((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })) as typeof window.matchMedia);
    stub(true);
    const { unmount } = render(
      <Select nativeOnCoarsePointer items={["a"]} triggerProps={{ "aria-label": "x" }} />,
    );
    expect(screen.getByRole("combobox").tagName).toBe("SELECT");
    unmount();
    stub(false);
    render(<Select nativeOnCoarsePointer items={["a"]} triggerProps={{ "aria-label": "x" }} />);
    expect(screen.getByRole("combobox").tagName).toBe("BUTTON");
    window.matchMedia = original;
  });
});

describe("Select: variants", () => {
  it("RichSelect shows descriptions in the list and label only in the trigger", async () => {
    const user = userEvent.setup();
    render(
      <RichSelect
        triggerProps={{ "aria-label": "Plan" }}
        defaultValue="pro"
        items={[
          { value: "free", label: "Free", description: "For hobby use" },
          { value: "pro", label: "Pro", description: "For teams", avatar: { initials: "P" } },
        ]}
      />,
    );
    expect(trigger()).toHaveTextContent("Pro");
    expect(trigger()).not.toHaveTextContent("For teams");
    await user.click(trigger());
    expect(screen.getByRole("option", { name: /Free/ })).toHaveTextContent("For hobby use");
  });

  it("StatusSelect renders a token dot with the label", async () => {
    const user = userEvent.setup();
    render(
      <StatusSelect
        triggerProps={{ "aria-label": "Status" }}
        items={[
          { value: "ok", label: "Healthy", tone: "success" },
          { value: "bad", label: "Down", tone: "destructive" },
        ]}
      />,
    );
    await user.click(trigger());
    const dot = within(screen.getByRole("option", { name: "Healthy" })).getByText("", {
      selector: "[data-slot=status-select-dot]",
    });
    expect(dot).toHaveClass("bg-success");
  });

  it("AnimatedSelect opens, selects and has no axe violations", async () => {
    const user = userEvent.setup();
    render(<AnimatedSelect items={["a", "b"]} triggerProps={{ "aria-label": "anim" }} />);
    await user.click(trigger());
    await act(async () => {});
    await user.click(screen.getByRole("option", { name: "b" }));
    expect(trigger()).toHaveTextContent("b");
    await expectNoAxeViolations(document.body);
  });
});
