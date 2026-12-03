import { alertDialogMeta } from "@/registry/ui/alert-dialog";
import { dialogMeta } from "@/registry/ui/dialog";
import { hoverCardMeta } from "@/registry/ui/hover-card";
import { popoverMeta } from "@/registry/ui/popover";
import { sheetMeta } from "@/registry/ui/sheet";
import { tooltipMeta } from "@/registry/ui/tooltip";

/** Every family shown in the Overlays nav entry and counted in its header. */
export const overlaysMetas = [
  dialogMeta,
  alertDialogMeta,
  sheetMeta,
  popoverMeta,
  tooltipMeta,
  hoverCardMeta,
];
