import { useEffect, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/registry/ui/tabs";
import { Switch } from "@/registry/ui/switch";
import { Checkbox, CheckboxGroup } from "@/registry/ui/checkbox";
import { AvatarFileUpload } from "@/registry/ui/file-upload";
import { Field, FieldDescription, FieldLabel } from "@/registry/ui/field";
import { Input } from "@/registry/ui/input";
import { Button } from "@/registry/ui/button";
import { toast } from "@/registry/ui/toast";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";

/** Simulated save honouring the header's Slow network / Fail requests toggles. */
function useMockSave() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return () =>
    new Promise<void>((resolve, reject) => {
      window.setTimeout(
        () => (failNetwork ? reject(new Error("Request failed (simulated)")) : resolve()),
        BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
    });
}

const CHANNELS = [
  { value: "email", label: "Email" },
  { value: "push", label: "Push notifications" },
  { value: "sms", label: "SMS" },
  { value: "digest", label: "Weekly digest" },
];

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

type SectionId = "preferences" | "notifications" | "profile";

/**
 * Settings page: vertical Tabs, autosaving async switches (optimistic + rollback), a
 * notification CheckboxGroup with select-all and a profile section (avatar + name) that use
 * a dirty-state Save / Discard bar, plus an unsaved-changes guard (tab switch + page unload).
 */
export function SettingsExample() {
  const save = useMockSave();
  /**
   * Autosave switches report through toasts (one id, so rapid toggles update one toast). The
   * rejection is re-thrown so the Switch still rolls back.
   */
  const autosave = (label: string) => (checked: boolean) =>
    save().then(
      () => {
        toast.success(`${label} ${checked ? "on" : "off"}`, {
          id: "settings-autosave",
          description: "Saved automatically.",
        });
      },
      (error: unknown) => {
        toast.error(`Couldn't save "${label}"`, {
          id: "settings-autosave",
          description: "The change was undone. Check your connection and try again.",
        });
        throw error;
      },
    );
  const [section, setSection] = useState<SectionId>("preferences");

  // Saved (server) values and drafts for the non-autosave sections.
  const [savedChannels, setSavedChannels] = useState<string[]>(["email"]);
  const [channels, setChannels] = useState<string[]>(["email"]);
  const [savedName, setSavedName] = useState("Ada Lovelace");
  const [name, setName] = useState("Ada Lovelace");
  const [avatarFiles, setAvatarFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const dirty: Record<SectionId, boolean> = {
    preferences: false,
    notifications: !sameList(channels, savedChannels),
    profile: name !== savedName || avatarFiles.length > 0,
  };
  const anyDirty = dirty.notifications || dirty.profile;

  // Unsaved-changes guard for leaving the page.
  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [anyDirty]);

  const discard = () => {
    setChannels(savedChannels);
    setName(savedName);
    setAvatarFiles([]);
    setStatus("idle");
  };

  const onSave = async () => {
    setStatus("saving");
    try {
      await save();
      if (!mounted.current) return;
      setSavedChannels(channels);
      setSavedName(name);
      setAvatarFiles([]);
      setStatus("saved");
      toast.success("Settings saved", { id: "settings-save" });
    } catch {
      if (mounted.current) setStatus("error");
      toast.error("Couldn't save your settings", {
        id: "settings-save",
        description: "Nothing was changed on the server.",
        action: { label: "Retry", onClick: () => void onSave() },
      });
    }
  };

  const changeSection = (next: string) => {
    if (anyDirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    if (anyDirty) discard();
    setSection(next as SectionId);
  };

  const message =
    status === "saving"
      ? "Saving…"
      : status === "error"
        ? "Could not save. Try again."
        : status === "saved" && !anyDirty
          ? "All changes saved."
          : dirty[section]
            ? "You have unsaved changes."
            : "No changes.";

  return (
    <PreviewFrame
      title="Settings page"
      description="Vertical tabs, autosaving async switches (optimistic, rollback on failure), notification CheckboxGroup with select-all, avatar upload, a dirty-state Save / Discard bar and an unsaved-changes guard (try switching tabs with edits). Slow network / Fail requests apply."
      previewClassName="block"
    >
      <Tabs
        value={section}
        onValueChange={changeSection}
        orientation="vertical"
        className="flex max-w-3xl flex-col gap-6 md:flex-row"
      >
        <TabsList aria-label="Settings sections" className="md:w-44 md:flex-col md:items-stretch">
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
          <TabsTrigger value="notifications">
            Notifications{dirty.notifications ? " •" : ""}
          </TabsTrigger>
          <TabsTrigger value="profile">Profile{dirty.profile ? " •" : ""}</TabsTrigger>
        </TabsList>

        <div className="min-w-0 flex-1 space-y-6">
          <TabsContent value="preferences" className="space-y-4">
            <h3 className="font-semibold">Preferences (autosave)</h3>
            <p className="text-sm text-muted-foreground">
              Each switch saves immediately. It flips at once, shows a pending spinner, and rolls
              back with an error if the request fails. Clicks while pending are ignored.
            </p>
            <Switch
              label="Two-factor authentication"
              description="Require a code when signing in."
              onCheckedChange={autosave("Two-factor authentication")}
            />
            <Switch
              label="Public profile"
              description="Let anyone view your profile."
              defaultChecked
              onCheckedChange={autosave("Public profile")}
            />
            <Switch
              label="Product updates"
              description="Occasional news about new features."
              onCheckedChange={autosave("Product updates")}
            />
          </TabsContent>

          <TabsContent value="notifications" className="space-y-4">
            <CheckboxGroup
              legend="Notify me by"
              selectAll="All channels"
              min={1}
              minMessage="Pick at least one channel."
              value={channels}
              onValueChange={setChannels}
              name="channels"
            >
              {CHANNELS.map((channel) => (
                <Checkbox key={channel.value} value={channel.value} label={channel.label} />
              ))}
            </CheckboxGroup>
          </TabsContent>

          <TabsContent value="profile" className="space-y-4">
            <AvatarFileUpload
              alt="Your avatar"
              maxSize={2 * 1024 * 1024}
              accept="image/*"
              value={avatarFiles}
              onValueChange={setAvatarFiles}
            />
            <Field>
              <FieldLabel>Display name</FieldLabel>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
              <FieldDescription>Shown on your public profile.</FieldDescription>
            </Field>
          </TabsContent>

          {section !== "preferences" ? (
            <div
              role="group"
              aria-label="Unsaved changes"
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/40 p-3"
            >
              <p aria-live="polite" className="me-auto text-sm text-muted-foreground">
                {message}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={!dirty[section] || status === "saving"}
                onClick={discard}
              >
                Discard
              </Button>
              <Button
                size="sm"
                loading={status === "saving"}
                disabled={!dirty[section] || (section === "notifications" && channels.length < 1)}
                onClick={() => void onSave()}
              >
                Save changes
              </Button>
            </div>
          ) : null}
        </div>
      </Tabs>
    </PreviewFrame>
  );
}
