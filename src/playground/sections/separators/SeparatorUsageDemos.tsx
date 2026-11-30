import { useId, useState, type FormEvent } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bell,
  Bold,
  ChevronRight,
  Globe,
  Italic,
  KeyRound,
  Redo2,
  Shield,
  Underline,
  Undo2,
  User,
} from "lucide-react";
import { Button } from "@/registry/ui/button";
import { GradientFadeSeparator, Separator } from "@/registry/ui/separator";
import { PreviewFrame } from "@/playground/components/PreviewFrame";

/* ---------------------------------------------------------------------------------------------- */

const GROUPS = [
  [
    { label: "Undo", icon: <Undo2 /> },
    { label: "Redo", icon: <Redo2 /> },
  ],
  [
    { label: "Bold", icon: <Bold /> },
    { label: "Italic", icon: <Italic /> },
    { label: "Underline", icon: <Underline /> },
  ],
  [
    { label: "Align left", icon: <AlignLeft /> },
    { label: "Align center", icon: <AlignCenter /> },
    { label: "Align right", icon: <AlignRight /> },
  ],
];

const STATS = [
  { label: "Visitors", value: "12.4k" },
  { label: "Signups", value: "318" },
  { label: "Conversion", value: "2.6%" },
] as const;

export function SeparatorToolbarDemo() {
  return (
    <PreviewFrame
      title="In a toolbar and a grid"
      description="Vertical separators between button groups in a flex row stretch to the row height (shortened with my-2), and between cells of a CSS grid. Both read --separator-spacing / --separator-color from the container."
      meta="separator.tsx"
      previewClassName="flex-col"
    >
      <div
        role="group"
        aria-label="Formatting"
        className="flex max-w-full flex-wrap items-stretch rounded-lg border border-border bg-card p-1 [--separator-spacing:0.25rem]"
      >
        {GROUPS.map((group, index) => (
          <div key={index} className="flex items-stretch">
            {index > 0 && <Separator orientation="vertical" className="my-2" />}
            {group.map((item) => (
              <Button key={item.label} variant="ghost" size="icon" aria-label={item.label}>
                {item.icon}
              </Button>
            ))}
          </div>
        ))}
      </div>

      <div className="grid w-full max-w-lg grid-cols-[1fr_auto_1fr_auto_1fr] rounded-lg border border-border bg-card py-4 text-center [--separator-color:var(--color-input)]">
        {STATS.map((stat, index) => (
          <div key={stat.label} className="contents">
            {index > 0 && <Separator orientation="vertical" />}
            <div className="min-w-0 px-2">
              <p className="text-xl font-semibold tabular-nums">{stat.value}</p>
              <p className="truncate text-xs text-muted-foreground">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function SeparatorFormDemo() {
  const emailId = useId();
  const [sent, setSent] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("email");
    setSent(typeof value === "string" && value ? value : "your inbox");
  };

  return (
    <PreviewFrame
      title="In a form"
      description='A labelled "or continue with" separator between social sign-in and an email form. Decorative, so the label is simply read in order. Check it at 375px (the label wraps instead of squeezing the lines) and with RTL.'
      meta="separator.tsx + Button"
    >
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground">
        <div className="space-y-1 text-center">
          <h4 className="text-lg font-semibold">Sign in</h4>
          <p className="text-sm text-muted-foreground">Pick the method you used last time.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" leftIcon={<Globe aria-hidden />}>
            Google
          </Button>
          <Button variant="outline" leftIcon={<KeyRound aria-hidden />}>
            Passkey
          </Button>
        </div>
        <Separator className="[--separator-spacing:0.25rem]">or continue with</Separator>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={emailId} className="text-sm font-medium">
              Email
            </label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              placeholder="ada@example.com"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
          </div>
          <Button type="submit">Email me a link</Button>
          <p role="status" className="min-h-5 text-center text-xs text-muted-foreground">
            {sent ? `Demo only: no email was sent to ${sent}.` : ""}
          </p>
        </form>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const SETTINGS = [
  { label: "Account", hint: "Name, email, language", icon: <User aria-hidden /> },
  { label: "Notifications", hint: "Email, push, digest", icon: <Bell aria-hidden /> },
  { label: "Privacy & security", hint: "Passkeys, sessions", icon: <Shield aria-hidden /> },
] as const;

export function SeparatorListDemo() {
  return (
    <PreviewFrame
      title="In a list"
      description="Inset gradient-fade separators between rows (ms-12 + w-auto, a logical inset that flips in RTL). They sit inside each row, so the list keeps valid markup; the rows are real buttons."
      meta="gradient-fade-separator.tsx"
    >
      <ul
        aria-label="Settings"
        className="w-full max-w-sm rounded-xl border border-border bg-card p-1"
      >
        {SETTINGS.map((item, index) => (
          <li key={item.label}>
            {index > 0 && <GradientFadeSeparator className="ms-12 w-auto" />}
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-start outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0"
            >
              <span className="flex size-6 items-center justify-center text-muted-foreground">
                {item.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{item.label}</span>
                <span className="truncate text-xs text-muted-foreground">{item.hint}</span>
              </span>
              <ChevronRight aria-hidden className="text-muted-foreground rtl:-scale-x-100" />
            </button>
          </li>
        ))}
      </ul>
    </PreviewFrame>
  );
}
