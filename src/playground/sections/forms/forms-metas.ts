import { checkboxMeta } from "@/registry/ui/checkbox";
import { fieldMeta } from "@/registry/ui/field";
import { fileUploadMeta } from "@/registry/ui/file-upload";
import { formMeta } from "@/registry/ui/form";
import { inputMeta } from "@/registry/ui/input";
import { nativeSelectMeta } from "@/registry/ui/native-select";
import { radioGroupMeta } from "@/registry/ui/radio-group";
import { selectMeta } from "@/registry/ui/select";
import { sliderMeta } from "@/registry/ui/slider";
import { switchMeta } from "@/registry/ui/switch";
import { toggleGroupMeta } from "@/registry/ui/toggle-group";

/** Every family shown in the Forms nav entry and counted in its header. */
export const formsMetas = [
  fieldMeta,
  inputMeta,
  formMeta,
  checkboxMeta,
  radioGroupMeta,
  switchMeta,
  toggleGroupMeta,
  nativeSelectMeta,
  selectMeta,
  sliderMeta,
  fileUploadMeta,
];
