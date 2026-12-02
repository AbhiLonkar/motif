import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  Fieldset,
} from "@/registry/ui/field";
import { Input, MaskedInput } from "@/registry/ui/input";
import { NativeSelect } from "@/registry/ui/native-select";
import { Select } from "@/registry/ui/select";
import { RadioCard, RadioGroup } from "@/registry/ui/radio-group";
import { Checkbox } from "@/registry/ui/checkbox";
import { Button } from "@/registry/ui/button";
import {
  COUNTRIES,
  SHIPPING_METHODS,
  lookupPromo,
  money,
  useMockNetwork,
  type MockNetwork,
} from "./mock-server";
import { DECLINED_CARD, digitsOf, useRegions } from "./checkout-model";
import { OrderSummary } from "./CheckoutExample";

/** Zod schema; the promo refinement is async and hits the mock server. */
function createSchema(network: MockNetwork) {
  return z.object({
    email: z.string().min(1, "Enter your email.").email("Enter a valid email address."),
    name: z.string().min(1, "Enter your full name."),
    address: z.string().min(1, "Enter your street address."),
    country: z.string().min(1, "Choose a country."),
    region: z.string().min(1, "Choose a state or region."),
    shipping: z.string().min(1, "Choose a shipping method."),
    card: z
      .string()
      .min(1, "Enter your card number.")
      .refine((value) => digitsOf(value).length === 16, "Enter the 16-digit card number."),
    promo: z.string().superRefine(async (value, ctx) => {
      const code = value.trim();
      if (!code) return;
      try {
        const result = await network.request(() => lookupPromo(code));
        if ("error" in result) ctx.addIssue({ code: "custom", message: result.error });
      } catch {
        // A failed check must not block checkout (same rule as Motif's async validation).
      }
    }),
    saveAddress: z.boolean(),
  });
}

type RhfCheckout = z.infer<ReturnType<typeof createSchema>>;

const DEFAULTS: RhfCheckout = {
  email: "",
  name: "",
  address: "",
  country: "US",
  region: "",
  shipping: "standard",
  card: "",
  promo: "",
  saveAddress: false,
};

/**
 * The same checkout with React Hook Form + Zod.
 *
 * - `register()` wherever Motif renders a native element: Input, MaskedInput, NativeSelect,
 *   every RadioCard (native radios sharing a name) and Checkbox.
 * - `Controller` for Select (a custom combobox; its value isn't a DOM value).
 * - Errors go to `<Field error>`, so labels, aria-invalid and aria-describedby stay wired.
 */
export function CheckoutRhfExample() {
  const network = useMockNetwork();
  const schema = useMemo(() => createSchema(network), [network]);
  const [done, setDone] = useState<RhfCheckout | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RhfCheckout>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULTS,
    mode: "onTouched",
  });

  const country = useWatch({ control, name: "country" });
  const shipping = useWatch({ control, name: "shipping" });
  const promo = useWatch({ control, name: "promo" });
  const regions = useRegions(country, network);

  // A new country invalidates the chosen region.
  const previous = useRef(country);
  useEffect(() => {
    if (previous.current === country) return;
    previous.current = country;
    setValue("region", "");
  }, [country, setValue]);

  const onSubmit = async (values: RhfCheckout) => {
    setFormError(null);
    try {
      await network.request(() => true);
    } catch {
      setFormError("We couldn't reach the payment server. Try again.");
      return;
    }
    if (digitsOf(values.card) === DECLINED_CARD) {
      // Server errors mapped back onto fields.
      setError(
        "card",
        { type: "server", message: "Your card was declined. Try another card." },
        { shouldFocus: true },
      );
      setFormError("Payment failed. Check the highlighted fields.");
      return;
    }
    setDone(values);
  };

  if (done) {
    return (
      <div role="status" className="grid max-w-md gap-3">
        <p className="text-lg font-semibold">
          Order placed (React Hook Form). Thank you, {done.name}!
        </p>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            reset(DEFAULTS);
            setDone(null);
          }}
        >
          Start again
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      aria-label="Checkout (React Hook Form)"
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="grid max-w-4xl gap-6 md:grid-cols-[1fr_18rem]"
    >
      <div className="grid min-w-0 gap-5">
        {formError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/60 bg-destructive/10 p-3 text-sm"
          >
            {formError}
          </p>
        ) : null}

        <Fieldset>
          <FieldLegend>Contact</FieldLegend>
          <Field required error={errors.email?.message}>
            <FieldLabel>Email</FieldLabel>
            {/* register: real <input> */}
            <Input type="email" {...register("email")} />
            <FieldError />
          </Field>
        </Fieldset>

        <Fieldset>
          <FieldLegend>Shipping address</FieldLegend>
          <Field required error={errors.name?.message}>
            <FieldLabel>Full name</FieldLabel>
            <Input autoComplete="shipping name" {...register("name")} />
            <FieldError />
          </Field>
          <Field required error={errors.address?.message}>
            <FieldLabel>Street address</FieldLabel>
            <Input autoComplete="shipping street-address" {...register("address")} />
            <FieldError />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field required error={errors.country?.message}>
              <FieldLabel>Country</FieldLabel>
              {/* register: real <select> */}
              <NativeSelect autoComplete="shipping country" {...register("country")}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
              <FieldError />
            </Field>
            <Field required error={errors.region?.message}>
              <FieldLabel>State / region</FieldLabel>
              {/* Controller: custom combobox, the value lives in React state */}
              <Controller
                control={control}
                name="region"
                render={({ field }) => (
                  <Select
                    name={field.name}
                    value={field.value || null}
                    onValueChange={(value) => field.onChange(value ?? "")}
                    items={regions.items}
                    loading={regions.loading}
                    error={regions.error}
                    onRetry={regions.retry}
                    placeholder="Choose…"
                    triggerProps={{ ref: field.ref, onBlur: field.onBlur }}
                  />
                )}
              />
              <FieldError />
            </Field>
          </div>
          {/* register: native checkbox → boolean */}
          <Checkbox label="Save this address for next time" {...register("saveAddress")} />
        </Fieldset>

        <Field required error={errors.shipping?.message}>
          <FieldLabel>Shipping method</FieldLabel>
          {/* register on each RadioCard: native radios sharing one name */}
          <RadioGroup className="grid gap-3 sm:grid-cols-3">
            {SHIPPING_METHODS.map((method) => (
              <RadioCard
                key={method.id}
                value={method.id}
                label={method.label}
                description={method.eta}
                meta={method.price === 0 ? "Free" : money(method.price)}
                badge={method.recommended ? "Recommended" : undefined}
                {...register("shipping")}
              />
            ))}
          </RadioGroup>
          <FieldError />
        </Field>

        <Fieldset>
          <FieldLegend>Payment</FieldLegend>
          <Field required error={errors.card?.message}>
            <FieldLabel>Card number</FieldLabel>
            {/* register: MaskedInput is a real <input>; RHF reads the formatted value */}
            <MaskedInput mask="card" {...register("card")} />
            <FieldDescription>Try 4000 0000 0000 0002 to see a declined card.</FieldDescription>
            <FieldError />
          </Field>
          <Field error={errors.promo?.message}>
            <FieldLabel>Promo code</FieldLabel>
            <Input autoComplete="off" {...register("promo")} />
            <FieldDescription>
              SAVE10 takes 10% off (checked by an async Zod refinement).
            </FieldDescription>
            <FieldError />
          </Field>
        </Fieldset>

        <Button
          type="submit"
          className="justify-self-start"
          loading={isSubmitting}
          loadingText="Placing order"
        >
          Place order
        </Button>
      </div>
      <div className="min-w-0 md:sticky md:top-4 md:self-start">
        <OrderSummary shippingId={shipping} promo={errors.promo ? "" : promo} />
      </div>
    </form>
  );
}
