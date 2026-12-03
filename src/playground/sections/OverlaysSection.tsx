import {
  AlertDialogDemo,
  ConfirmDemo,
  IconAlertDialogDemo,
  TypeToConfirmDemo,
} from "./overlays/AlertDialogDemos";
import {
  DialogAsyncDemo,
  DialogDemo,
  DialogFormDemo,
  DialogVariantsDemo,
} from "./overlays/DialogDemos";
import {
  HoverCardDemo,
  LinkPreviewHoverCardDemo,
  ProfileHoverCardDemo,
} from "./overlays/HoverCardDemos";
import {
  AsyncLab,
  DialogNestingLab,
  MobileLab,
  ScrollLockLab,
  SheetNestingLab,
} from "./overlays/OverlayLabs";
import { overlaysMetas } from "./overlays/overlays-metas";
import {
  PickerPopoverDemo,
  PopoverDemo,
  PopoverStatesDemo,
  RenamePopoverDemo,
  SharePopoverDemo,
} from "./overlays/PopoverDemos";
import {
  BottomSheetDemo,
  CartSheetDemo,
  FiltersSheetDemo,
  NavigationSheetDemo,
  SheetDemo,
} from "./overlays/SheetDemos";
import { TooltipDemo, TooltipStatesDemo } from "./overlays/TooltipDemos";
import { SectionHeader } from "./SectionHeader";

export function OverlaysSection() {
  return (
    <section id="overlays" aria-labelledby="overlays-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="overlays-title"
        title="Overlays"
        description="Modal and floating surfaces on shared foundations: one layer stack (Esc closes exactly one layer, from the top), ref-counted scroll lock without layout shift, inert background, focus trap with sensible focus return, and interceptable dismissal."
        count={overlaysMetas.reduce((n, m) => n + m.variants.length, 0)}
      />
      <DialogDemo />
      <DialogFormDemo />
      <DialogAsyncDemo />
      <DialogVariantsDemo />
      <AlertDialogDemo />
      <TypeToConfirmDemo />
      <IconAlertDialogDemo />
      <ConfirmDemo />
      <SheetDemo />
      <BottomSheetDemo />
      <NavigationSheetDemo />
      <FiltersSheetDemo />
      <CartSheetDemo />
      <PopoverDemo />
      <PopoverStatesDemo />
      <RenamePopoverDemo />
      <PickerPopoverDemo />
      <SharePopoverDemo />
      <TooltipDemo />
      <TooltipStatesDemo />
      <HoverCardDemo />
      <ProfileHoverCardDemo />
      <LinkPreviewHoverCardDemo />
      <DialogNestingLab />
      <SheetNestingLab />
      <ScrollLockLab />
      <MobileLab />
      <AsyncLab />
    </section>
  );
}
