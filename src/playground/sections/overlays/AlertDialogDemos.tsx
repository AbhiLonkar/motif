import { useState, type ReactNode } from "react";
import { Archive, CircleCheck, Info, LogOut, Trash2, TriangleAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogConfirmInput,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger,
  ConfirmProvider,
  alertDialogButtonVariants,
  alertDialogMeta,
  useConfirm,
  type AlertDialogIconTone,
} from "@/registry/ui/alert-dialog";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = alertDialogMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`alert-dialog meta has no variant "${name}"`);
  return found;
}

const btn = alertDialogButtonVariants;

/** Resolves after the simulated latency; rejects when "Fail requests" is on. */
function useMockAction() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return () =>
    new Promise<void>((resolve, reject) => {
      window.setTimeout(
        () =>
          failNetwork
            ? reject(new Error("The server couldn’t delete it (simulated). Try again."))
            : resolve(),
        BASE_LATENCY_MS + 600 + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
    });
}

/* ---------------------------------------------------------------------------------------------- */

export function AlertDialogDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const action = useMockAction();
  const [cancelWhilePending, setCancelWhilePending] = useState(false);
  const [log, setLog] = useState("—");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} The async example waits ~1s; turn on Fail requests to see the error state.`}
      meta={meta.file}
      previewClassName="block"
      controls={
        <ToggleSwitch
          label="cancel while pending"
          checked={cancelWhilePending}
          onChange={setCancelWhilePending}
        />
      }
    >
      <div className="grid gap-4">
        <KeyboardMap
          title="Alert dialog"
          source="https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/"
          bindings={[
            {
              keys: ["Tab", "Shift+Tab"],
              action: "Cycle Cancel / Action (focus starts on Cancel)",
            },
            { keys: ["Esc"], action: "Cancel (disabled while the action is pending)" },
            { keys: ["Enter", "Space"], action: "Activate the focused button" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <AlertDialog onOpenChange={(open) => !open && setLog("closed")}>
            <AlertDialogTrigger className={btn({ variant: "outline" })}>
              Sign out
            </AlertDialogTrigger>
            <AlertDialogContent className={scope.className} dir={scope.dir}>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
                <AlertDialogDescription>
                  You’ll need to sign in again on every device.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Stay signed in</AlertDialogCancel>
                <AlertDialogAction onConfirm={() => setLog("signed out")}>
                  Sign out
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog cancelWhilePending={cancelWhilePending}>
            <AlertDialogTrigger className={btn({ variant: "destructive" })}>
              Delete (async)
            </AlertDialogTrigger>
            <AlertDialogContent className={scope.className} dir={scope.dir}>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete 24 files?</AlertDialogTitle>
                <AlertDialogDescription>They’ll be removed for everyone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  pendingLabel="Deleting…"
                  onConfirm={async () => {
                    await action();
                    setLog("deleted 24 files");
                  }}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Last result: {log}
          </p>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function TypeToConfirmDemo() {
  const meta = variant("type-to-confirm");
  const scope = usePortalScope();
  const action = useMockAction();
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <AlertDialog>
        <AlertDialogTrigger className={btn({ variant: "destructive" })}>
          Delete project…
        </AlertDialogTrigger>
        <AlertDialogContent className={scope.className} dir={scope.dir}>
          <AlertDialogHeader>
            <AlertDialogIcon>
              <Trash2 />
            </AlertDialogIcon>
            <AlertDialogTitle>Delete the “atlas-web” project?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes 3 environments, 128 deployments and all logs.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogConfirmInput confirmWord="atlas-web" />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onConfirm={action}>
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const tones: { tone: AlertDialogIconTone; icon: ReactNode; title: string; label: string }[] = [
  { tone: "destructive", icon: <Trash2 />, title: "Delete this card?", label: "Destructive" },
  { tone: "warning", icon: <TriangleAlert />, title: "Unpublish the page?", label: "Warning" },
  { tone: "info", icon: <Info />, title: "Switch to the new editor?", label: "Info" },
  {
    tone: "success",
    icon: <CircleCheck />,
    title: "Mark the order as complete?",
    label: "Success",
  },
  { tone: "neutral", icon: <Archive />, title: "Archive this thread?", label: "Neutral" },
];

export function IconAlertDialogDemo() {
  const meta = variant("icon");
  const scope = usePortalScope();
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      {tones.map(({ tone, icon, title, label }) => (
        <AlertDialog key={tone}>
          <AlertDialogTrigger className={btn({ variant: "outline" })}>{label}</AlertDialogTrigger>
          <AlertDialogContent className={scope.className} dir={scope.dir}>
            <AlertDialogHeader className="justify-items-center text-center">
              <AlertDialogIcon tone={tone}>{icon}</AlertDialogIcon>
              <AlertDialogTitle>{title}</AlertDialogTitle>
              <AlertDialogDescription>
                You can change this later in settings.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="sm:justify-center">
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant={tone === "destructive" ? "destructive" : "default"}>
                Continue
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ))}
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function ConfirmButtons() {
  const confirm = useConfirm();
  const action = useMockAction();
  const [result, setResult] = useState("—");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={btn({ variant: "outline" })}
        onClick={async () => {
          const ok = await confirm({
            title: "Leave the workspace?",
            description: "You’ll lose access to its projects.",
            confirmLabel: "Leave",
            cancelLabel: "Stay",
          });
          setResult(ok ? "confirmed" : "cancelled");
        }}
      >
        <LogOut aria-hidden="true" />
        confirm()
      </button>
      <button
        type="button"
        className={btn({ variant: "destructive" })}
        onClick={async () => {
          const ok = await confirm({
            title: "Empty the trash?",
            description: "12 items will be deleted forever.",
            confirmLabel: "Empty trash",
            destructive: true,
            onConfirm: action,
          });
          setResult(ok ? "trash emptied" : "cancelled");
        }}
      >
        confirm() with async work
      </button>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Result: {result}
      </p>
    </div>
  );
}

export function ConfirmDemo() {
  const meta = variant("confirm");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <ConfirmProvider>
        <ConfirmButtons />
      </ConfirmProvider>
    </PreviewFrame>
  );
}
