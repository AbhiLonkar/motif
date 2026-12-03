import * as React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog";

export interface ConfirmOptions {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Default "Confirm". */
  confirmLabel?: React.ReactNode;
  /** Default "Cancel". */
  cancelLabel?: React.ReactNode;
  /** Red action for irreversible operations. */
  destructive?: boolean;
  /** Optional async work: the dialog shows pending / error and resolves true on success. */
  onConfirm?: () => unknown;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
type Request = ConfirmOptions & { id: number; resolve: (confirmed: boolean) => void };

const ConfirmContext = React.createContext<ConfirmFn | null>(null);

/**
 * Renders one AlertDialog on demand for `useConfirm()`. Requests are queued (one dialog at a
 * time). Unmounting resolves any open requests with `false`.
 */
export function ConfirmProvider({ children }: { children?: React.ReactNode }) {
  const [queue, setQueue] = React.useState<Request[]>([]);
  const nextId = React.useRef(0);
  // Set by the Action right before it closes the dialog, read by onOpenChange(false).
  const confirmed = React.useRef(false);
  const queueRef = React.useRef(queue);
  React.useEffect(() => {
    queueRef.current = queue;
  });
  React.useEffect(
    () => () => {
      for (const request of queueRef.current) request.resolve(false);
    },
    [],
  );

  const confirm = React.useCallback<ConfirmFn>(
    (options) =>
      new Promise<boolean>((resolve) => {
        nextId.current += 1;
        const id = nextId.current;
        setQueue((q) => [...q, { ...options, id, resolve }]);
      }),
    [],
  );

  const current = queue[0];

  return (
    <ConfirmContext value={confirm}>
      {children}
      <AlertDialog
        key={current?.id ?? "idle"}
        open={current !== undefined}
        onOpenChange={(open) => {
          if (open || !current) return;
          current.resolve(confirmed.current);
          confirmed.current = false;
          setQueue((q) => q.filter((r) => r.id !== current.id));
        }}
      >
        {current ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{current.title}</AlertDialogTitle>
              {current.description ? (
                <AlertDialogDescription>{current.description}</AlertDialogDescription>
              ) : null}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{current.cancelLabel ?? "Cancel"}</AlertDialogCancel>
              <AlertDialogAction
                variant={current.destructive ? "destructive" : "default"}
                onConfirm={async () => {
                  await current.onConfirm?.();
                  confirmed.current = true;
                }}
              >
                {current.confirmLabel ?? "Confirm"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </ConfirmContext>
  );
}

/**
 * `const confirm = useConfirm(); if (await confirm({ title: "Delete file?" })) …`
 * Resolves true when confirmed, false on Cancel / Escape. Needs a `<ConfirmProvider>` above.
 */
export function useConfirm() {
  const confirm = React.useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm() must be used inside <ConfirmProvider>.");
  return confirm;
}
