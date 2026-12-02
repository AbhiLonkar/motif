import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { FiltersExample } from "./FiltersExample";
import { WizardExample } from "./WizardExample";

export function WizardExampleDemo() {
  return (
    <PreviewFrame
      title="Multi-step wizard"
      description="One useForm store across a Tabs stepper: each step validates only its own fields before Next (focus moves to the first invalid one), values survive Back / Next, future steps stay disabled until reached, and the review step has Edit links. Enter in a field goes to the next step. Slow network / Fail requests apply to the final submit."
      previewClassName="block"
    >
      <WizardExample />
    </PreviewFrame>
  );
}

export function FiltersExampleDemo() {
  return (
    <PreviewFrame
      title="Filters panel"
      description="Slider price range, CheckboxGroup with select-all, multi Select and a ToggleGroup view switch drive a mock product list. Updates are debounced (300 ms); every request is aborted when a newer one starts and checked against a run id, so results are never stale. Try Slow network (results dim while loading), Fail requests (retry) and narrowing to zero results (reset)."
      previewClassName="block"
    >
      <FiltersExample />
    </PreviewFrame>
  );
}
