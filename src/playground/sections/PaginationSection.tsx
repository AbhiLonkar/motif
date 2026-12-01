import { useEffect, useRef, useState } from "react";
import {
  AnimatedPagination,
  CompactPagination,
  CursorPagination,
  DotsPagination,
  JumpToPage,
  LoadMorePagination,
  PageSizeSelect,
  Pagination,
  RangeLabel,
  SimplePagination,
  paginationMeta,
  resolveTotalPages,
} from "@/registry/ui/pagination";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SectionHeader } from "./SectionHeader";

function variantMeta(name: string): RegistryVariant {
  const found = paginationMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`pagination meta has no variant "${name}"`);
  return found;
}

/* Base with edge cases -------------------------------------------------------------------------- */

type Total = "0" | "1" | "7" | "10000";
const totalOptions: readonly SegmentedOption<Total>[] = [
  { value: "0", label: "0" },
  { value: "1", label: "1" },
  { value: "7", label: "7" },
  { value: "10000", label: "10,000" },
];
type Count = "0" | "1" | "2";
const countOptions: readonly SegmentedOption<Count>[] = [
  { value: "0", label: "0" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
];

function BaseDemo() {
  const meta = variantMeta("default");
  const [total, setTotal] = useState<Total>("10000");
  const [page, setPage] = useState(1);
  const [siblings, setSiblings] = useState<Count>("1");
  const [boundary, setBoundary] = useState<Count>("1");
  const [firstLast, setFirstLast] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex-col"
      controls={
        <>
          <Segmented label="totalPages" value={total} options={totalOptions} onChange={setTotal} />
          <Segmented
            label="siblings"
            value={siblings}
            options={countOptions}
            onChange={setSiblings}
          />
          <Segmented
            label="boundary"
            value={boundary}
            options={countOptions}
            onChange={setBoundary}
          />
          <Switch label="first/last" checked={firstLast} onChange={setFirstLast} />
          <Switch label="loading" checked={loading} onChange={setLoading} />
          <button
            type="button"
            onClick={() => setPage(99999)}
            className="rounded-md border border-input px-2 py-1 text-xs hover:bg-accent"
          >
            page = 99,999 (out of range → clamps)
          </button>
        </>
      }
      customizeLabel="size='sm' + classNames={{ page: 'rounded-full' }}"
      customize={
        <Pagination
          totalPages={9}
          defaultPage={5}
          size="sm"
          classNames={{ page: "rounded-full" }}
        />
      }
    >
      <Pagination
        totalPages={Number(total)}
        page={page}
        onPageChange={setPage}
        siblingCount={Number(siblings)}
        boundaryCount={Number(boundary)}
        showFirstLast={firstLast}
        loading={loading}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        page state: {page} · the item count stays constant while paging (no jumping)
      </p>
    </PreviewFrame>
  );
}

/* Real data table ------------------------------------------------------------------------------- */

const TOTAL_ROWS = 523;
const BASE_LATENCY = 500;

interface Row {
  id: number;
  name: string;
  amount: number;
}

function makeRows(page: number, pageSize: number): Row[] {
  const start = (page - 1) * pageSize;
  return Array.from({ length: Math.max(0, Math.min(pageSize, TOTAL_ROWS - start)) }, (_, i) => {
    const id = start + i + 1;
    return {
      id,
      name: `Invoice #${String(id).padStart(4, "0")}`,
      amount: ((id * 7919) % 100000) / 100,
    };
  });
}

function TableDemo() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rows, setRows] = useState<Row[]>(() => makeRows(1, 20));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  const totalPages = resolveTotalPages({ totalItems: TOTAL_ROWS, pageSize });

  // Simulated server: returns a promise so Pagination stays busy (and ignores clicks) meanwhile.
  const load = (nextPage: number, nextSize = pageSize) => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    return new Promise<void>((resolve) => {
      window.setTimeout(
        () => {
          if (id === request.current) {
            if (failNetwork) setError("Couldn't load this page (simulated).");
            else setRows(makeRows(nextPage, nextSize));
            setLoading(false);
          }
          resolve();
        },
        BASE_LATENCY + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
    });
  };

  useEffect(() => {
    const current = request;
    return () => {
      current.current += 1;
    };
  }, []);

  const nf = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });

  return (
    <PreviewFrame
      title="Real data: paginated table"
      description="Mock server latency (and the header's Slow network / Fail toggles). Rapid clicks while a page loads are ignored. Page size keeps you near the same rows; jump-to-page validates."
      previewClassName="block"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <RangeLabel page={page} pageSize={pageSize} totalItems={TOTAL_ROWS} aria-live="polite" />
        <PageSizeSelect
          page={page}
          pageSize={pageSize}
          onPageSizeChange={(size, nextPage) => {
            setPageSize(size);
            setPage(nextPage);
            void load(nextPage, size);
          }}
        />
      </div>
      <div
        aria-busy={loading || undefined}
        className="overflow-x-auto rounded-lg border border-border"
      >
        <table className="w-full text-sm">
          <caption className="sr-only">Invoices, page {page}</caption>
          <thead className="bg-muted text-start text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">
                #
              </th>
              <th scope="col" className="px-3 py-2 text-start font-medium">
                Invoice
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className={loading ? "opacity-60" : undefined}>
            {error ? (
              <tr>
                <td colSpan={3} role="alert" className="px-3 py-6 text-center text-destructive">
                  {error}{" "}
                  <button type="button" className="underline" onClick={() => void load(page)}>
                    Retry
                  </button>
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="px-3 py-2 tabular-nums">{row.id}</td>
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{nf.format(row.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4 pt-4">
        <Pagination
          totalItems={TOTAL_ROWS}
          pageSize={pageSize}
          page={page}
          onPageChange={(next) => {
            setPage(next);
            return load(next);
          }}
        />
        <JumpToPage
          totalPages={totalPages}
          onJump={(next) => {
            setPage(next);
            void load(next);
          }}
        />
      </div>
    </PreviewFrame>
  );
}

/* Link mode ------------------------------------------------------------------------------------- */

function LinkDemo() {
  const [page, setPage] = useState(3);
  const [lastHref, setLastHref] = useState<string | null>(null);
  return (
    <PreviewFrame
      title="Link mode"
      description="getHref renders real <a href> links (SEO, middle-click, open in new tab). renderLink lets a router take over: here it prevents navigation and shows the href."
      previewClassName="flex-col"
    >
      <Pagination
        totalPages={12}
        page={page}
        onPageChange={setPage}
        getHref={(p) => `?page=${p}`}
        renderLink={({ href, page: linkPage, children, onClick, ...rest }) => (
          <a
            href={href}
            data-page={linkPage}
            {...rest}
            onClick={(event) => {
              onClick(event);
              if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey) {
                event.preventDefault(); // stand-in for router navigation
                setLastHref(href);
              }
            }}
          >
            {children}
          </a>
        )}
      />
      <p className="text-xs text-muted-foreground">
        Last navigated href: <code>{lastHref ?? "(none yet)"}</code>
      </p>
    </PreviewFrame>
  );
}

/* Cursor ---------------------------------------------------------------------------------------- */

function CursorDemo() {
  const { slowNetwork } = usePlaygroundSettings();
  const [page, setPage] = useState(1);
  const delay = () =>
    new Promise<void>((r) => window.setTimeout(r, 400 + (slowNetwork ? SLOW_NETWORK_MS : 0)));
  return (
    <PreviewFrame
      title="Cursor mode"
      description="No total known: only previous / next with hasPreviousPage / hasNextPage, and an optional page label."
    >
      <CursorPagination
        hasPreviousPage={page > 1}
        hasNextPage={page < 5}
        onPrevious={() => delay().then(() => setPage((p) => p - 1))}
        onNext={() => delay().then(() => setPage((p) => p + 1))}
        pageLabel={`Page ${page}`}
      />
    </PreviewFrame>
  );
}

/* Variants -------------------------------------------------------------------------------------- */

function VariantDemos() {
  const [dotsMode, setDotsMode] = useState<"buttons" | "tabs">("buttons");
  const [slide, setSlide] = useState(0);
  const [shown, setShown] = useState(40);
  const { slowNetwork } = usePlaygroundSettings();
  return (
    <>
      <PreviewFrame
        title={variantMeta("simple").title}
        description={variantMeta("simple").description}
        meta={variantMeta("simple").file}
      >
        <SimplePagination totalPages={20} defaultPage={3} />
      </PreviewFrame>
      <PreviewFrame
        title={variantMeta("compact").title}
        description={variantMeta("compact").description}
        meta={variantMeta("compact").file}
      >
        <CompactPagination totalPages={20} defaultPage={3} />
      </PreviewFrame>
      <PreviewFrame
        title={variantMeta("animated").title}
        description={variantMeta("animated").description}
        meta={variantMeta("animated").file}
        customizeLabel="[--pagination-highlight:var(--color-success)]"
        customize={
          <AnimatedPagination
            totalPages={8}
            defaultPage={2}
            className="[--pagination-highlight:var(--color-success)]"
          />
        }
      >
        <AnimatedPagination totalPages={12} defaultPage={4} />
      </PreviewFrame>
      <PreviewFrame
        title={variantMeta("dots").title}
        description={variantMeta("dots").description}
        meta={variantMeta("dots").file}
        controls={
          <Segmented
            label="mode"
            value={dotsMode}
            options={[
              { value: "buttons", label: "buttons" },
              { value: "tabs", label: "tabs" },
            ]}
            onChange={setDotsMode}
          />
        }
        customizeLabel="[--dots-size:0.75rem] [--dots-color:var(--color-destructive)]"
        customize={
          <DotsPagination
            count={4}
            className="[--dots-color:var(--color-destructive)] [--dots-size:0.75rem]"
          />
        }
      >
        <DotsPagination count={5} mode={dotsMode} active={slide} onSelect={setSlide} />
        <span className="text-xs text-muted-foreground tabular-nums">active: {slide}</span>
      </PreviewFrame>
      <PreviewFrame
        title={variantMeta("load-more").title}
        description={variantMeta("load-more").description}
        meta={variantMeta("load-more").file}
        controls={
          <button
            type="button"
            onClick={() => setShown(40)}
            className="rounded-md border border-input px-2 py-1 text-xs hover:bg-accent"
          >
            Reset
          </button>
        }
      >
        <LoadMorePagination
          shown={shown}
          total={TOTAL_ROWS}
          onLoadMore={() =>
            new Promise<void>((r) =>
              window.setTimeout(
                () => {
                  setShown((s) => Math.min(TOTAL_ROWS, s + 40));
                  r();
                },
                600 + (slowNetwork ? SLOW_NETWORK_MS : 0),
              ),
            )
          }
        />
      </PreviewFrame>
    </>
  );
}

export function PaginationSection() {
  return (
    <section id="pagination" aria-labelledby="pagination-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="pagination-title"
        title={paginationMeta.title}
        description={paginationMeta.description}
        count={paginationMeta.variants.length}
      />
      <KeyboardMap
        title="Pagination"
        bindings={[
          {
            keys: ["Tab", "Shift+Tab"],
            action: "Move between page controls (ellipses are skipped)",
          },
          { keys: ["Enter", "Space"], action: "Go to the focused page (links: Enter)" },
          { keys: ["Ctrl/⌘+click"], action: "Link mode: open the page in a new tab" },
          { keys: ["→", "←", "Home", "End"], action: "Dots in tabs mode: move and select" },
          { keys: ["Enter"], action: "Jump to page: submit (invalid input shows an error)" },
        ]}
      />
      <BaseDemo />
      <TableDemo />
      <LinkDemo />
      <CursorDemo />
      <VariantDemos />
    </section>
  );
}
