import { useState } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Avatar, AvatarFallback } from "@/registry/ui/avatar";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
} from "@/registry/ui/card";
import {
  Skeleton,
  SkeletonCard,
  SkeletonListItem,
  SkeletonTable,
  type SkeletonAnimation,
} from "@/registry/ui/skeleton";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { placeholderImage, useMockRequest } from "@/playground/lib/mock";
import { animationOptions } from "./shared";

interface Item {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  status: string;
}

const ITEMS: Item[] = [
  { id: "a", title: "Arc desk lamp", subtitle: "Ada Lovelace", amount: 89, status: "Paid" },
  { id: "b", title: "Linen notebook", subtitle: "Grace Hopper", amount: 12, status: "Pending" },
  { id: "c", title: "Stoneware mug", subtitle: "Alan Turing", amount: 18, status: "Paid" },
];

// Same shape as the real data, rendered invisibly while loading so the final size is reserved.
const PLACEHOLDER: Item[] = ITEMS.map((item, i) => ({
  ...item,
  id: `placeholder-${i}`,
}));

const IMAGES = ITEMS.map((_, i) => placeholderImage(i + 1, 640, 400));
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function ProductCards({ items }: { items: readonly Item[] }) {
  return (
    <div className="grid w-full gap-4 sm:grid-cols-3">
      {items.map((item, i) => (
        <Card key={item.id} size="sm">
          <CardMedia src={IMAGES[i]} alt="" ratio={16 / 9} />
          <CardHeader>
            <CardTitle>{item.title}</CardTitle>
            <CardDescription>Sold by {item.subtitle}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="sm" variant="outline">
              View
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function CardsFallback({ count }: { count: number }) {
  return (
    <div className="grid w-full gap-4 sm:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        // Same --card-padding / --card-gap as Card size="sm".
        <SkeletonCard key={i} lines={0} className="[--card-gap:1rem] [--card-padding:1rem]" />
      ))}
    </div>
  );
}

function PeopleList({ items }: { items: readonly Item[] }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card px-4">
      {items.map((item) => (
        <li key={item.id} className="flex min-w-0 items-center gap-3 py-2.5">
          <Avatar name={item.subtitle}>
            <AvatarFallback colorize />
          </Avatar>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{item.subtitle}</span>
            <span className="truncate text-xs text-muted-foreground">Ordered {item.title}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PeopleFallback({ count }: { count: number }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card px-4">
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <SkeletonListItem />
        </li>
      ))}
    </ul>
  );
}

const CELL = "px-4 py-3 text-start";

function OrdersTable({ items }: { items: readonly Item[] }) {
  return (
    <div className="w-full overflow-x-auto rounded-lg border border-border">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className={`${CELL} font-medium`}>Item</th>
            <th className={`${CELL} font-medium`}>Customer</th>
            <th className={`${CELL} font-medium`}>Amount</th>
            <th className={`${CELL} font-medium`}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-t border-border">
          {items.map((item) => (
            <tr key={item.id}>
              <td className={`${CELL} truncate`}>{item.title}</td>
              <td className={`${CELL} truncate`}>{item.subtitle}</td>
              <td className={`${CELL} tabular-nums`}>{money.format(item.amount)}</td>
              <td className={CELL}>{item.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SkeletonRealData() {
  const { status, data, error, retry } = useMockRequest(() => ITEMS);
  const [forceLoading, setForceLoading] = useState(false);
  const [animation, setAnimation] = useState<SkeletonAnimation>("shimmer");
  const [sync, setSync] = useState(true);

  const loading = forceLoading || status === "loading";
  const items = data ?? PLACEHOLDER;
  const common = { loading, animation, sync };

  return (
    <PreviewFrame
      title="Real data: skeleton → content crossfade"
      description='Three wrappers fed by useMockRequest (honours Slow network and Fail requests). While loading, the real markup is rendered invisibly with placeholder data so its size is reserved and the skeleton overlays it; when the data arrives the skeleton fades out and the content fades in with no layout shift. "Hold loading" keeps the skeletons up.'
      meta="useMockRequest + <Skeleton loading fallback>"
      previewClassName="block"
      controls={
        <>
          <Switch label="Hold loading" checked={forceLoading} onChange={setForceLoading} />
          <Segmented
            label="Animation"
            value={animation}
            options={animationOptions}
            onChange={setAnimation}
          />
          <Switch label="Sync" checked={sync} onChange={setSync} />
          <Button variant="outline" size="sm" leftIcon={<RefreshCw aria-hidden />} onClick={retry}>
            Reload
          </Button>
        </>
      }
    >
      {status === "error" ? (
        <div
          role="status"
          className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg border border-border bg-card p-8 text-center"
        >
          <CircleAlert aria-hidden className="size-6 text-destructive" />
          <p className="text-sm text-muted-foreground">{error?.message ?? "Request failed"}</p>
          <Button variant="outline" size="sm" leftIcon={<RefreshCw aria-hidden />} onClick={retry}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <Skeleton {...common} label="products" fallback={<CardsFallback count={items.length} />}>
            <ProductCards items={items} />
          </Skeleton>
          <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start">
            <Skeleton
              {...common}
              label="customers"
              fallback={<PeopleFallback count={items.length} />}
            >
              <PeopleList items={items} />
            </Skeleton>
            <Skeleton
              {...common}
              label="orders"
              fallback={<SkeletonTable rows={items.length} columns={4} />}
            >
              <OrdersTable items={items} />
            </Skeleton>
          </div>
        </div>
      )}
    </PreviewFrame>
  );
}
