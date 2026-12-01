import { Tag } from "lucide-react";
import { Badge } from "@/registry/ui/badge";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { BADGE_SIZES, BADGE_VARIANTS, noop } from "./shared";

const COLUMNS = [...BADGE_SIZES, "icon", "dot", "removable", "disabled"] as const;

export function BadgeStateMatrix() {
  return (
    <PreviewFrame
      title="States"
      description="Every variant × size, plus icon, dot, removable and disabled (removal is a no-op here). Tab through to check the remove buttons' focus rings."
      meta="badge.tsx"
      previewClassName="block p-0 sm:p-2"
    >
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-x-3 border-spacing-y-3 text-left">
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Variant
              </th>
              {COLUMNS.map((c) => (
                <th key={c} scope="col" className="text-xs font-medium text-muted-foreground">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BADGE_VARIANTS.map((variant) => (
              <tr key={variant}>
                <th
                  scope="row"
                  className="pr-2 text-xs font-medium whitespace-nowrap text-muted-foreground"
                >
                  {variant}
                </th>
                {BADGE_SIZES.map((size) => (
                  <td key={size}>
                    <Badge variant={variant} size={size}>
                      Badge
                    </Badge>
                  </td>
                ))}
                <td>
                  <Badge variant={variant} icon={<Tag aria-hidden />}>
                    Label
                  </Badge>
                </td>
                <td>
                  <Badge variant={variant} dot>
                    Status
                  </Badge>
                </td>
                <td>
                  <Badge variant={variant} onRemove={noop} removeLabel={`Remove ${variant} tag`}>
                    Tag
                  </Badge>
                </td>
                <td>
                  <Badge variant={variant} dot onRemove={noop} disabled>
                    Disabled
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PreviewFrame>
  );
}
