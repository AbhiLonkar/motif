import { alertDialogMeta } from "@/registry/ui/alert-dialog";
import { dropdownMenuMeta } from "@/registry/ui/dropdown-menu";
import { kbdMeta } from "@/registry/ui/kbd";
import { toastMeta } from "@/registry/ui/toast";
import { dialogMeta } from "@/registry/ui/dialog";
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
  dropdownMenuMeta,
  kbdMeta,
  toastMeta,
];
