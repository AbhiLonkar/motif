import { useEffect, useState } from "react";
import { Bookmark, FolderPlus } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardEmpty,
  CardError,
  CardFooter,
  CardGroup,
  CardHeader,
  CardIndicator,
  CardLink,
  CardMedia,
  CardTitle,
} from "@/registry/ui/card";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { placeholderImage } from "@/playground/lib/mock";
import { Cell } from "./Cell";

const RETRY_LATENCY_MS = 900;

/** Error → (retry) loading → content, with a reset back to the error. */
function ErrorRetryCard() {
  const [status, setStatus] = useState<"error" | "loading" | "ready">("error");

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => setStatus("ready"), RETRY_LATENCY_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <Card loading={status === "loading"} className="w-full">
      {status === "error" ? (
        <CardError onRetry={() => setStatus("loading")}>
          We couldn&apos;t load this report. Check your connection and try again.
        </CardError>
      ) : (
        <>
          <CardHeader>
            <CardTitle>Quarterly report</CardTitle>
            <CardDescription>Loaded after retry</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="sm" variant="outline" onClick={() => setStatus("error")}>
              Fail again
            </Button>
          </CardFooter>
        </>
      )}
    </Card>
  );
}

const PLANS = [
  { value: "starter", title: "Starter", description: "1 project · community support" },
  { value: "pro", title: "Pro", description: "Unlimited projects · email support" },
  { value: "team", title: "Team", description: "SSO · audit log · priority support" },
  { value: "enterprise", title: "Enterprise", description: "Contact sales (disabled)" },
] as const;

const ADDONS = [
  { value: "backups", title: "Daily backups", description: "+$4 / month" },
  { value: "analytics", title: "Analytics", description: "+$9 / month" },
  { value: "domains", title: "Custom domains", description: "+$2 / month" },
] as const;

export function CardStates() {
  const [plan, setPlan] = useState<string | null>("pro");
  const [addons, setAddons] = useState<string[]>(["analytics"]);
  const [saved, setSaved] = useState(0);
  const [newsletter, setNewsletter] = useState(false);

  return (
    <PreviewFrame
      title="States"
      description="Loading skeleton, error with retry, empty, disabled, standalone selectable, a link card with a nested button, and card groups (single: Tab in, then arrow keys / Home / End; multiple: Tab between, Space toggles)."
      meta="card.tsx"
      previewClassName="grid w-full grid-cols-1 items-start gap-6 sm:grid-cols-2 xl:grid-cols-3"
    >
      <Cell label="loading">
        <Card loading loadingLabel="Loading project" className="w-full" />
      </Cell>

      <Cell label="<CardError onRetry>">
        <ErrorRetryCard />
      </Cell>

      <Cell label="<CardEmpty action>">
        <Card className="w-full">
          <CardEmpty
            title="No projects yet"
            action={
              <Button size="sm" leftIcon={<FolderPlus aria-hidden />}>
                Create project
              </Button>
            }
          >
            Projects you create or join show up here.
          </CardEmpty>
        </Card>
      </Cell>

      <Cell label="disabled (link card)">
        <Card disabled className="w-full">
          <CardHeader>
            <CardTitle>
              <CardLink href="#cards">Archived workspace</CardLink>
            </CardTitle>
            <CardDescription>Focusable, aria-disabled, not navigable.</CardDescription>
          </CardHeader>
        </Card>
      </Cell>

      <Cell label="selectable (checkbox)">
        <Card selectable selected={newsletter} onSelectedChange={setNewsletter} className="w-full">
          <CardHeader>
            <CardTitle>Weekly digest</CardTitle>
            <CardDescription>{newsletter ? "Subscribed" : "Not subscribed"}</CardDescription>
            <CardAction>
              <CardIndicator />
            </CardAction>
          </CardHeader>
        </Card>
      </Cell>

      <Cell label="link card + nested button (relative z-10)">
        <Card className="w-full">
          <CardMedia src={placeholderImage(3, 640, 360)} alt="" ratio={21 / 9} />
          <CardHeader>
            <CardTitle>
              <CardLink href="#cards" onClick={(event) => event.preventDefault()}>
                Designing for motion
              </CardLink>
            </CardTitle>
            <CardDescription>
              The whole card is one link; the button below is separate.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button
              size="sm"
              variant="outline"
              className="relative z-10"
              leftIcon={<Bookmark aria-hidden />}
              onClick={() => setSaved((n) => n + 1)}
            >
              Save{saved > 0 ? ` (${saved})` : ""}
            </Button>
          </CardFooter>
        </Card>
      </Cell>

      <Cell
        label={`<CardGroup type="single"> value=${JSON.stringify(plan)}`}
        className="sm:col-span-2 xl:col-span-3"
      >
        <CardGroup
          aria-label="Plan"
          value={plan}
          onValueChange={setPlan}
          className="sm:grid-cols-2 xl:grid-cols-4"
        >
          {PLANS.map((p) => (
            <Card key={p.value} value={p.value} size="sm" disabled={p.value === "enterprise"}>
              <CardHeader>
                <CardTitle className="text-base">{p.title}</CardTitle>
                <CardDescription>{p.description}</CardDescription>
                <CardAction>
                  <CardIndicator />
                </CardAction>
              </CardHeader>
            </Card>
          ))}
        </CardGroup>
      </Cell>

      <Cell
        label={`<CardGroup type="multiple"> value=${JSON.stringify(addons)}`}
        className="sm:col-span-2 xl:col-span-3"
      >
        <CardGroup
          type="multiple"
          aria-label="Add-ons"
          value={addons}
          onValueChange={setAddons}
          className="sm:grid-cols-3"
        >
          {ADDONS.map((a) => (
            <Card key={a.value} value={a.value} size="sm" variant="outline">
              <CardHeader>
                <CardTitle className="text-base">{a.title}</CardTitle>
                <CardDescription>{a.description}</CardDescription>
                <CardAction>
                  <CardIndicator />
                </CardAction>
              </CardHeader>
            </Card>
          ))}
        </CardGroup>
      </Cell>

      <Cell
        label="uncontrolled single group, defaultValue={null}"
        className="sm:col-span-2 xl:col-span-3"
      >
        <CardGroup aria-label="Shipping speed" defaultValue={null} className="sm:grid-cols-3">
          {["Standard", "Express", "Overnight"].map((speed) => (
            <Card
              key={speed}
              value={speed.toLowerCase()}
              size="sm"
              variant="ghost"
              className="border-border"
            >
              <CardContent className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">{speed}</CardTitle>
                <CardIndicator />
              </CardContent>
            </Card>
          ))}
        </CardGroup>
      </Cell>
    </PreviewFrame>
  );
}
