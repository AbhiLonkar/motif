/**
 * axe smoke test: one representative example per earlier family (Days 1–4).
 * Catches structural accessibility regressions (roles, names, nesting, ARIA validity).
 */
import { Plus } from "lucide-react";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Avatar, AvatarFallback, AvatarGroup, AvatarImage } from "@/registry/ui/avatar";
import { DotGridBackground } from "@/registry/ui/background";
import { Badge, CountBadge } from "@/registry/ui/badge";
import { AsyncButton, Button, RippleButton } from "@/registry/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardLink,
  CardTitle,
} from "@/registry/ui/card";
import { FilterableGrid, Grid, GridItem } from "@/registry/ui/grid";
import { ProgressBar, SpinnerLoader } from "@/registry/ui/loader";
import { DotRingPointer, PointerArea } from "@/registry/ui/pointer";
import { Separator } from "@/registry/ui/separator";
import { Skeleton } from "@/registry/ui/skeleton";
import { SplitRevealText } from "@/registry/ui/text";

const examples: Record<string, () => ReactElement> = {
  buttons: () => (
    <div>
      <Button>Save</Button>
      <Button size="icon" aria-label="Add item">
        <Plus />
      </Button>
      <Button loading loadingText="Saving">
        Save
      </Button>
      <AsyncButton onClick={() => Promise.resolve()}>Publish</AsyncButton>
      <RippleButton variant="outline">Ripple</RippleButton>
    </div>
  ),
  cards: () => (
    <Card>
      <CardHeader>
        <CardTitle>
          <CardLink href="#post">Designing for motion</CardLink>
        </CardTitle>
        <CardDescription>A short description.</CardDescription>
      </CardHeader>
      <CardContent>Body</CardContent>
      <CardFooter>
        <Button size="sm">Save</Button>
      </CardFooter>
    </Card>
  ),
  badges: () => (
    <div>
      <Badge variant="success">Shipped</Badge>
      <Badge onRemove={() => {}}>React</Badge>
      <CountBadge value={5} label="unread" />
    </div>
  ),
  avatars: () => (
    <div>
      <Avatar name="Ada Lovelace">
        <AvatarImage src="/ada.png" alt="Ada Lovelace" />
        <AvatarFallback name="Ada Lovelace" />
      </Avatar>
      <AvatarGroup max={2}>
        {["Ada Lovelace", "Grace Hopper", "Alan Turing"].map((name) => (
          <Avatar key={name} name={name}>
            <AvatarFallback name={name} />
          </Avatar>
        ))}
      </AvatarGroup>
    </div>
  ),
  texts: () => <SplitRevealText text="Animated heading" trigger="mount" />,
  loaders: () => (
    <div>
      <SpinnerLoader label="Loading results" />
      <ProgressBar value={40} label="Upload" />
    </div>
  ),
  skeletons: () => (
    <Skeleton loading label="profile">
      <p>Profile content</p>
    </Skeleton>
  ),
  separators: () => (
    <div>
      <p>Above</p>
      <Separator decorative={false}>or continue with</Separator>
      <p>Below</p>
    </div>
  ),
  backgrounds: () => (
    <section className="relative">
      <DotGridBackground />
      <h2>Hero</h2>
      <button type="button">Click</button>
    </section>
  ),
  pointers: () => (
    <PointerArea>
      <DotRingPointer />
      <a href="#x">A link</a>
      <input aria-label="Name" />
    </PointerArea>
  ),
  grids: () => (
    <div>
      <Grid aria-label="Projects" keyboardNavigation columns={2}>
        <GridItem>One</GridItem>
        <GridItem>Two</GridItem>
      </Grid>
      <FilterableGrid
        items={[
          { id: 1, categories: ["Design"] },
          { id: 2, categories: ["Ops"] },
        ]}
        renderItem={(item) => <div>{`Item ${item.id}`}</div>}
      />
    </div>
  ),
};

describe("axe: earlier families", () => {
  for (const [family, Example] of Object.entries(examples)) {
    it(`${family} has no violations`, async () => {
      const { container } = render(<Example />);
      await expectNoAxeViolations(container);
    });
  }
});
