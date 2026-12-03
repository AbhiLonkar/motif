import * as React from "react";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import {
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  useSheet,
  type SheetContentProps,
  type SheetContentSlot,
} from "./sheet";

export interface CartItem {
  id: string;
  name: string;
  /** Unit price. */
  price: number;
  quantity: number;
  description?: string;
  /** Thumbnail URL (decorative). */
  image?: string;
}

export type CartSheetSlot = SheetContentSlot | "list" | "item" | "summary" | "empty";

export type CartSheetProps = Omit<SheetContentProps, "children" | "title" | "classNames"> & {
  items: readonly CartItem[];
  onQuantityChange?: (id: string, quantity: number) => void;
  onRemove?: (id: string) => void;
  onCheckout?: () => void;
  title?: React.ReactNode;
  /** Shown when the cart is empty, above the "continue" button. */
  emptyMessage?: React.ReactNode;
  continueLabel?: React.ReactNode;
  checkoutLabel?: React.ReactNode;
  /** ISO currency (default "USD") and locale for prices. */
  currency?: string;
  locale?: string;
  /** Per-item quantity cap. Default 99. */
  maxQuantity?: number;
  classNames?: SlotClassNames<CartSheetSlot>;
};

function currencyFormatter(locale: string | undefined, currency: string) {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency });
  } catch {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
  }
}

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const iconButton = cn(
  "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40",
  focusRing,
);

/**
 * Cart drawer: items with quantity steppers and remove buttons, a subtotal, checkout, and an
 * empty state. After removing an item, focus moves to the next item's remove button (else the
 * previous one, else "Continue shopping"); removals are announced politely.
 */
export function CartSheet({
  items,
  onQuantityChange,
  onRemove,
  onCheckout,
  title = "Cart",
  emptyMessage = "Your cart is empty.",
  continueLabel = "Continue shopping",
  checkoutLabel = "Checkout",
  currency = "USD",
  locale,
  maxQuantity = 99,
  classNames,
  side = "end",
  ...props
}: CartSheetProps) {
  const sheet = useSheet();
  const money = currencyFormatter(locale, currency);
  const max = Number.isFinite(maxQuantity) && maxQuantity >= 1 ? Math.floor(maxQuantity) : 99;
  const count = items.reduce((n, item) => n + Math.max(0, item.quantity), 0);
  const subtotal = items.reduce((n, item) => n + item.price * Math.max(0, item.quantity), 0);

  const removeButtons = React.useRef(new Map<string, HTMLButtonElement>());
  const continueRef = React.useRef<HTMLButtonElement>(null);
  const [focusAfterRemove, setFocusAfterRemove] = React.useState<number | null>(null);
  const [announcement, setAnnouncement] = React.useState("");

  // After a removal: the item now at that position, else the previous one, else "continue".
  React.useEffect(() => {
    if (focusAfterRemove === null) return;
    const target = items[Math.min(focusAfterRemove, items.length - 1)];
    const button = target ? removeButtons.current.get(target.id) : continueRef.current;
    button?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot request, cleared after use
    setFocusAfterRemove(null);
  }, [focusAfterRemove, items]);

  const remove = (item: CartItem, index: number) => {
    onRemove?.(item.id);
    setAnnouncement(`Removed ${item.name}.`);
    setFocusAfterRemove(index);
  };

  return (
    <SheetContent side={side} classNames={classNames} {...props}>
      <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>{count === 1 ? "1 item" : `${count} items`}</SheetDescription>
      </SheetHeader>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {items.length === 0 ? (
        <SheetBody
          data-state="empty"
          className={cn(
            "flex flex-col items-center justify-center gap-4 py-10 text-center",
            classNames?.empty,
          )}
        >
          <ShoppingBag aria-hidden="true" className="size-10 text-muted-foreground" />
          <p data-slot="cart-sheet-empty" className="text-sm text-muted-foreground">
            {emptyMessage}
          </p>
          <button
            ref={continueRef}
            type="button"
            onClick={() => sheet.setOpen(false)}
            className={cn(
              "inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
              focusRing,
            )}
          >
            {continueLabel}
          </button>
        </SheetBody>
      ) : (
        <>
          <SheetBody className="py-0">
            <ul
              data-slot="cart-sheet-list"
              aria-label="Items"
              className={cn("divide-y divide-border", classNames?.list)}
            >
              {items.map((item, index) => (
                <li
                  key={item.id}
                  data-slot="cart-sheet-item"
                  className={cn("flex gap-3 py-4", classNames?.item)}
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      alt=""
                      className="size-16 shrink-0 rounded-md border border-border bg-muted object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.name}</p>
                    {item.description ? (
                      <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                    ) : null}
                    <div className="mt-2 flex items-center gap-1">
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Decrease quantity of ${item.name}`}
                        disabled={item.quantity <= 1}
                        onClick={() => onQuantityChange?.(item.id, item.quantity - 1)}
                      >
                        <Minus aria-hidden="true" className="size-3.5" />
                      </button>
                      <span
                        data-slot="cart-sheet-quantity"
                        className="min-w-6 text-center text-sm tabular-nums"
                      >
                        <span className="sr-only">Quantity </span>
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={item.quantity >= max}
                        onClick={() => onQuantityChange?.(item.id, item.quantity + 1)}
                      >
                        <Plus aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end justify-between">
                    <span className="text-sm font-medium tabular-nums">
                      {money.format(item.price * item.quantity)}
                    </span>
                    <button
                      ref={(node) => {
                        if (node) removeButtons.current.set(item.id, node);
                        else removeButtons.current.delete(item.id);
                      }}
                      type="button"
                      className={iconButton}
                      aria-label={`Remove ${item.name}`}
                      onClick={() => remove(item, index)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </SheetBody>
          <SheetFooter className="flex-col gap-3 sm:flex-col sm:justify-start">
            <div
              data-slot="cart-sheet-summary"
              className={cn("flex items-center justify-between text-sm", classNames?.summary)}
            >
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-semibold tabular-nums">{money.format(subtotal)}</span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className={cn(
                "inline-flex h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-motion-fast ease-motion-out hover:bg-primary/90",
                focusRing,
              )}
            >
              {checkoutLabel}
            </button>
          </SheetFooter>
        </>
      )}
    </SheetContent>
  );
}
