import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { CheckoutExample } from "./CheckoutExample";
import { CheckoutRhfExample } from "./CheckoutRhfExample";
import { TanstackFormExample } from "./TanstackFormExample";

export function CheckoutExampleDemo() {
  return (
    <PreviewFrame
      title="Checkout (Motif useForm)"
      description="Contact, shipping address (NativeSelect country, async Select region with retry), radio-card shipping, masked card number, async promo check (SAVE10 / EXPIRED), live order summary and server errors mapped to fields (card 4000 0000 0000 0002 is declined). Slow network / Fail requests apply."
      previewClassName="block"
    >
      <CheckoutExample />
    </PreviewFrame>
  );
}

export function CheckoutRhfDemo() {
  return (
    <PreviewFrame
      title="Checkout (React Hook Form + Zod)"
      description="The same checkout with React Hook Form and zodResolver: register() for Input, MaskedInput, NativeSelect, RadioCard and Checkbox (native elements), Controller for Select. The promo code is an async Zod refinement."
      previewClassName="block"
    >
      <CheckoutRhfExample />
    </PreviewFrame>
  );
}

export function TanstackFormDemo() {
  return (
    <PreviewFrame
      title="TanStack Form"
      description="A small @tanstack/react-form form: Input, Select, Slider and Switch wired through value + change callbacks in form.Field render props."
      previewClassName="block"
    >
      <TanstackFormExample />
    </PreviewFrame>
  );
}
