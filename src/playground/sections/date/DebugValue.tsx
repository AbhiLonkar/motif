/** One line of the debug panels under the date demos: a label and a monospace value. */
export function DebugValue({ label, value }: { label: string; value: string }) {
  return (
    <p className="font-mono text-xs text-muted-foreground tabular-nums">
      <span className="text-foreground">{label}</span>: {value}
    </p>
  );
}
