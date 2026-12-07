import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Toaster,
  ToastIcon,
  closeToast,
  runToastButton,
  type ToastData,
  type ToastRenderApi,
  type ToasterProps,
} from "./toast";

export type PillToastProps = {
  toast: ToastData;
  api: ToastRenderApi;
  closeLabel?: string;
  className?: string;
};

/**
 * A compact, single-line pill: icon, title and at most one action. The description is not
 * shown visually (keep pill toasts short); it is still announced.
 */
export function PillToast({
  toast: t,
  api,
  closeLabel = "Dismiss notification",
  className,
}: PillToastProps) {
  const dismissible = t.dismissible ?? true;
  const icon =
    t.icon === undefined ? <ToastIcon type={t.type} reduceMotion={api.reduceMotion} /> : t.icon;
  return (
    <div
      data-slot="pill-toast"
      data-type={t.type}
      className={cn(
        "[--pill-toast-height:2.75rem]",
        "mx-auto flex min-h-(--pill-toast-height) w-fit max-w-full items-center gap-2 rounded-full border border-border bg-popover ps-3 pe-1.5 text-sm text-popover-foreground shadow-md",
        !t.action && !dismissible && "pe-4",
        className,
      )}
    >
      {icon}
      <span data-slot="toast-title" className="min-w-0 truncate font-medium">
        {t.title}
      </span>
      {t.description ? <span className="sr-only">{t.description}</span> : null}
      {t.action ? (
        <button
          type="button"
          onClick={(event) => {
            if (t.action) runToastButton(t.action, event, t.id);
          }}
          className="inline-flex h-8 shrink-0 items-center rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground outline-none transition-colors duration-motion-fast hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
        >
          {t.action.label}
        </button>
      ) : null}
      {dismissible ? (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={() => closeToast(t.id, "close-button")}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export type PillToasterProps = Omit<ToasterProps, "renderToast">;

/** A Toaster of minimal pills, top-center by default (Dynamic-Island style). */
export function PillToaster({
  position = "top-center",
  closeLabel,
  ...props
}: PillToasterProps) {
  return (
    <Toaster
      position={position}
      closeLabel={closeLabel}
      renderToast={(t, api) => <PillToast toast={t} api={api} closeLabel={closeLabel} />}
      {...props}
    />
  );
}
