import {
  CheckoutExampleDemo,
  CheckoutRhfDemo,
  TanstackFormDemo,
} from "./forms/examples/CheckoutExamples";
import { FiltersExampleDemo, WizardExampleDemo } from "./forms/examples/WizardFiltersExamples";
import { SettingsExample } from "./forms/examples/SettingsExample";
import { examplesMeta } from "./forms/examples/examples-meta";
import { SectionHeader } from "./SectionHeader";

export function ExampleFormsSection() {
  return (
    <section id="examples" aria-labelledby="examples-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="examples-title"
        title={examplesMeta.title}
        description={examplesMeta.description}
        count={examplesMeta.variants.length}
      />
      <CheckoutExampleDemo />
      <SettingsExample />
      <WizardExampleDemo />
      <FiltersExampleDemo />
      <CheckoutRhfDemo />
      <TanstackFormDemo />
    </section>
  );
}
