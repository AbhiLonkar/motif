interface SectionHeaderProps {
  id: string;
  title: string;
  description: string;
  count: number;
}

export function SectionHeader({ id, title, description, count }: SectionHeaderProps) {
  return (
    <div className="space-y-2 pb-2">
      <div className="flex items-baseline gap-3">
        <h2 id={id} className="text-3xl sm:text-4xl">
          {title}
        </h2>
        <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground tabular-nums">
          {count} components
        </span>
      </div>
      <p className="max-w-2xl text-muted-foreground">{description}</p>
    </div>
  );
}
