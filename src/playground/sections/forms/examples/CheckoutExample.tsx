import { useEffect, useRef, useState } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Fieldset,
  FieldLegend,
} from "@/registry/ui/field";
import { Input } from "@/registry/ui/input";
import { NativeSelect } from "@/registry/ui/native-select";
import { Select } from "@/registry/ui/select";
import { RadioCard, RadioGroup } from "@/registry/ui/radio-group";
import {
  Form,
  FormErrorSummary,
  FormField,
  FormMessage,
  FormSubmit,
  email,
  required,
  useForm,
  useFormContext,
  useFormValue,
  type AsyncValidator,
} from "@/registry/ui/form";
import { Button } from "@/registry/ui/button";
import { toast } from "@/registry/ui/toast";
import {
  COUNTRIES,
  SHIPPING_METHODS,
  lookupPromo,
  money,
  useMockNetwork,
  type MockNetwork,
} from "./mock-server";
import {
  CHECKOUT_DEFAULTS,
  DECLINED_CARD,
  cardNumber,
  computeTotals,
  digitsOf,
  useRegions,
  type CheckoutValues,
} from "./checkout-model";

export function OrderSummary({ shippingId, promo }: { shippingId: string; promo: string }) {
  const totals = computeTotals(shippingId, promo);
  return (
    <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm">
      <h3 className="mb-3 font-semibold">Order summary</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd>{money(totals.subtotal)}</dd>
        <dt className="text-muted-foreground">Shipping</dt>
        <dd>{totals.shipping === 0 ? "Free" : money(totals.shipping)}</dd>
        {totals.discount > 0 ? (
          <>
            <dt className="text-muted-foreground">Discount</dt>
            <dd>−{money(totals.discount)}</dd>
          </>
        ) : null}
        <dt className="mt-2 border-t border-border pt-2 font-semibold">Total</dt>
        <dd className="mt-2 border-t border-border pt-2 font-semibold">{money(totals.total)}</dd>
      </dl>
    </div>
  );
}

function RegionField() {
  const network = useMockNetwork();
  const form = useFormContext<CheckoutValues>();
  const country = useFormValue<string>("country");
  const regions = useRegions(country, network);

  // A new country invalidates the chosen region.
  const previous = useRef(country);
  useEffect(() => {
    if (previous.current === country) return;
    previous.current = country;
    form.setValue("region", null);
  }, [country, form]);

  return (
    <FormField name="region" validate={required("Choose a state or region.")}>
      <Field required>
        <FieldLabel>State / region</FieldLabel>
        <Select
          items={regions.items}
          loading={regions.loading}
          error={regions.error}
          onRetry={regions.retry}
          placeholder="Choose…"
        />
        <FieldError />
      </Field>
    </FormField>
  );
}

function CheckoutSummary() {
  const shipping = useFormValue<string>("shipping");
  const promo = useFormValue<string>("promo");
  return <OrderSummary shippingId={shipping} promo={promo} />;
}

/** Promo codes are checked against the mock server (SAVE10 works, EXPIRED is rejected). */
function usePromoCheck(network: MockNetwork): AsyncValidator {
  return async (value, { signal }) => {
    const code = String(value ?? "").trim();
    if (!code) return undefined;
    const result = await network.request(() => lookupPromo(code), { signal });
    return "error" in result ? result.error : undefined;
  };
}

/**
 * Checkout built with Motif's useForm: NativeSelect country, async Select region, radio-card
 * shipping, card number, async promo validation, live order summary, and server errors
 * mapped back onto fields (card 4000 0000 0000 0002 is declined; "Fail requests" breaks the
 * payment server).
 */
export function CheckoutExample() {
  const network = useMockNetwork();
  const checkPromo = usePromoCheck(network);
  const [done, setDone] = useState<CheckoutValues | null>(null);

  const form = useForm<CheckoutValues>({
    defaultValues: CHECKOUT_DEFAULTS,
    onSubmit: (values) => {
      const attempt = (async () => {
        try {
          await network.request(() => true);
        } catch {
          return { formError: "We couldn't reach the payment server. Try again." };
        }
        if (digitsOf(values.card) === DECLINED_CARD) {
          return {
            fieldErrors: { card: "Your card was declined. Try another card." },
            formError: "Payment failed. Check the highlighted fields.",
          };
        }
        setDone(values);
        return undefined;
      })();
      // The form still maps errors onto fields; the toast reports the outcome (playground only).
      toast.promise(
        attempt.then((result) => {
          if (result) throw new Error(result.formError);
          return values;
        }),
        {
          id: "checkout",
          loading: "Placing your order…",
          success: (placed) => ({
            title: "Order placed",
            description: `A receipt is on its way to ${placed.email}.`,
          }),
          error: (error) => ({
            title: "Payment failed",
            description: error instanceof Error ? error.message : "Try again.",
          }),
        },
      );
      return attempt;
    },
  });

  if (done) {
    return (
      <div role="status" className="grid max-w-md gap-3">
        <p className="text-lg font-semibold">Order placed. Thank you, {done.name}!</p>
        <p className="text-sm text-muted-foreground">A receipt is on its way to {done.email}.</p>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            form.reset();
            setDone(null);
          }}
        >
          Start again
        </Button>
      </div>
    );
  }

  return (
    <Form
      form={form}
      aria-label="Checkout"
      className="grid max-w-4xl gap-6 md:grid-cols-[1fr_18rem]"
    >
      <div className="grid min-w-0 gap-5">
        <FormErrorSummary />
        <FormMessage />

        <Fieldset>
          <FieldLegend>Contact</FieldLegend>
          <FormField name="email" validate={[required("Enter your email."), email()]}>
            <Field required>
              <FieldLabel>Email</FieldLabel>
              <Input type="email" />
              <FieldError />
            </Field>
          </FormField>
        </Fieldset>

        <Fieldset>
          <FieldLegend>Shipping address</FieldLegend>
          <FormField name="name" validate={required("Enter your full name.")}>
            <Field required>
              <FieldLabel>Full name</FieldLabel>
              <Input autoComplete="shipping name" />
              <FieldError />
            </Field>
          </FormField>
          <FormField name="address" validate={required("Enter your street address.")}>
            <Field required>
              <FieldLabel>Street address</FieldLabel>
              <Input autoComplete="shipping street-address" />
              <FieldError />
            </Field>
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField name="country" validate={required("Choose a country.")}>
              <Field required>
                <FieldLabel>Country</FieldLabel>
                <NativeSelect autoComplete="shipping country">
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
                <FieldError />
              </Field>
            </FormField>
            <RegionField />
          </div>
        </Fieldset>

        <FormField name="shipping" validate={required("Choose a shipping method.")}>
          <Field required>
            <FieldLabel>Shipping method</FieldLabel>
            <RadioGroup className="grid gap-3 sm:grid-cols-3">
              {SHIPPING_METHODS.map((method) => (
                <RadioCard
                  key={method.id}
                  value={method.id}
                  label={method.label}
                  description={method.eta}
                  meta={method.price === 0 ? "Free" : money(method.price)}
                  badge={method.recommended ? "Recommended" : undefined}
                />
              ))}
            </RadioGroup>
            <FieldError />
          </Field>
        </FormField>

        <Fieldset>
          <FieldLegend>Payment</FieldLegend>
          <FormField name="card" validate={[required("Enter your card number."), cardNumber]}>
            <Field required>
              <FieldLabel>Card number</FieldLabel>
              <Input inputMode="numeric" autoComplete="cc-number" />
              <FieldDescription>Try 4000 0000 0000 0002 to see a declined card.</FieldDescription>
              <FieldError />
            </Field>
          </FormField>
          <FormField name="promo" validateAsync={checkPromo} showValid>
            <Field>
              <FieldLabel>Promo code</FieldLabel>
              <Input autoComplete="off" autoCapitalize="characters" />
              <FieldDescription>SAVE10 takes 10% off.</FieldDescription>
              <FieldError />
            </Field>
          </FormField>
        </Fieldset>

        <FormSubmit>
          {({ isSubmitting }) => (
            <Button
              type="submit"
              className="justify-self-start"
              loading={isSubmitting}
              loadingText="Placing order"
            >
              Place order
            </Button>
          )}
        </FormSubmit>
      </div>
      <div className="min-w-0 md:sticky md:top-4 md:self-start">
        <CheckoutSummary />
      </div>
    </Form>
  );
}
