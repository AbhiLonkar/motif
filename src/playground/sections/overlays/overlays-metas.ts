import { alertDialogMeta } from "@/registry/ui/alert-dialog";
import { contextMenuMeta } from "@/registry/ui/context-menu";
import { dropdownMenuMeta } from "@/registry/ui/dropdown-menu";
import { kbdMeta } from "@/registry/ui/kbd";
import { menubarMeta } from "@/registry/ui/menubar";
import { toastMeta } from "@/registry/ui/toast";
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
  dropdownMenuMeta,
  contextMenuMeta,
  menubarMeta,
  kbdMeta,
  toastMeta,
];
