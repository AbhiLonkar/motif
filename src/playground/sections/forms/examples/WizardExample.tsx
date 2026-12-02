import { useRef, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/registry/ui/tabs";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { Input } from "@/registry/ui/input";
import { RadioGroup, RadioGroupItem } from "@/registry/ui/radio-group";
import { NativeSelect } from "@/registry/ui/native-select";
import { Switch } from "@/registry/ui/switch";
import { Checkbox } from "@/registry/ui/checkbox";
import {
  Form,
  FormField,
  FormMessage,
  FormSubmit,
  email,
  minLength,
  required,
  useForm,
  type Validator,
} from "@/registry/ui/form";
import { Button } from "@/registry/ui/button";
import { COUNTRIES, useMockNetwork } from "./mock-server";

export interface WizardValues extends Record<string, unknown> {
  name: string;
  email: string;
  plan: string;
  country: string;
  newsletter: boolean;
  terms: boolean;
}

const DEFAULTS: WizardValues = {
  name: "",
  email: "",
  plan: "",
  country: "",
  newsletter: false,
  terms: false,
};

type StepId = "account" | "plan" | "preferences" | "review";

const STEPS: readonly {
  id: StepId;
  title: string;
  fields: readonly (keyof WizardValues & string)[];
}[] = [
  { id: "account", title: "Account", fields: ["name", "email"] },
  { id: "plan", title: "Plan", fields: ["plan", "country"] },
  { id: "preferences", title: "Preferences", fields: ["newsletter", "terms"] },
  { id: "review", title: "Review", fields: [] },
];

const PLANS = [
  { value: "starter", label: "Starter", description: "1 project, community support" },
  { value: "pro", label: "Pro", description: "Unlimited projects, email support" },
  { value: "team", label: "Team", description: "Shared workspaces, SSO" },
];

const mustAccept: Validator = (value) =>
  value === true ? undefined : "Accept the terms to continue.";

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((item) => item.value === value)?.label ?? "—";

/**
 * Multi-step wizard on one Motif `useForm` store: a Tabs stepper (future steps disabled until
 * reached, visited panels kept mounted so values and FormData persist), per-step validation
 * before Next (only that step's fields), Back / Next, a review step with Edit links, and a
 * submit with loading + success states. Enter in a field moves to the next step instead of
 * submitting early.
 */
export function WizardExample() {
  const network = useMockNetwork();
  const [step, setStep] = useState<StepId>("account");
  const [reached, setReached] = useState(0);
  const [done, setDone] = useState<WizardValues | null>(null);
  const panels = useRef(new Map<StepId, HTMLDivElement | null>());

  const form = useForm<WizardValues>({ defaultValues: DEFAULTS });
  const index = STEPS.findIndex((s) => s.id === step);
  const current = STEPS[index];

  const goTo = (id: StepId) => {
    const target = STEPS.findIndex((s) => s.id === id);
    if (target <= reached) setStep(id);
  };

  const next = async () => {
    if (!current) return;
    const results = await Promise.all(current.fields.map((name) => form.validate(name)));
    if (results.every(Boolean)) {
      const following = STEPS[index + 1];
      if (!following) return;
      setReached((r) => Math.max(r, index + 1));
      setStep(following.id);
      return;
    }
    // Focus the first invalid control of this step.
    const panel = panels.current.get(step);
    panel?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  };

  const back = () => {
    const previous = STEPS[index - 1];
    if (previous) setStep(previous.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    // Enter in a text field means "Next" until the review step.
    if (
      event.key === "Enter" &&
      step !== "review" &&
      event.target instanceof HTMLInputElement &&
      event.target.type !== "checkbox" &&
      event.target.type !== "radio"
    ) {
      event.preventDefault();
      void next();
    }
  };

  if (done) {
    return (
      <div role="status" className="grid max-w-md gap-3 rounded-lg border border-border p-6">
        <p className="flex items-center gap-2 font-semibold">
          <Check aria-hidden="true" className="size-5 text-primary" />
          Account created
        </p>
        <p className="text-sm text-muted-foreground">
          Welcome, {done.name}. We sent a confirmation to {done.email}.
        </p>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            form.reset();
            setDone(null);
            setReached(0);
            setStep("account");
          }}
        >
          Start over
        </Button>
      </div>
    );
  }

  const values = form.getValues();
  const panelRef = (id: StepId) => (node: HTMLDivElement | null) => {
    panels.current.set(id, node);
  };

  return (
    <Form
      form={form}
      aria-label="Create account"
      className="max-w-xl"
      onKeyDown={onKeyDown}
      onSubmit={async (submitted) => {
        if (step !== "review") {
          await next();
          return;
        }
        await network.request(() => undefined);
        setDone({ ...submitted });
      }}
    >
      <Tabs value={step} onValueChange={(v) => goTo(v as StepId)} keepMounted>
        <TabsList aria-label="Steps">
          {STEPS.map((s, i) => (
            <TabsTrigger key={s.id} value={s.id} disabled={i > reached}>
              {i + 1}. {s.title}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="account" className="pt-4">
          <div ref={panelRef("account")} className="grid gap-4">
            <FormField name="name" validate={[required("Enter your name."), minLength(2)]}>
              <Field required>
                <FieldLabel>Full name</FieldLabel>
                <Input autoComplete="name" />
                <FieldError />
              </Field>
            </FormField>
            <FormField name="email" validate={[required("Enter your email."), email()]}>
              <Field required>
                <FieldLabel>Email</FieldLabel>
                <Input type="email" />
                <FieldError />
              </Field>
            </FormField>
          </div>
        </TabsContent>

        <TabsContent value="plan" className="pt-4">
          <div ref={panelRef("plan")} className="grid gap-4">
            <FormField name="plan" validate={required("Choose a plan.")}>
              <Field required>
                <FieldLabel>Plan</FieldLabel>
                <RadioGroup>
                  {PLANS.map((plan) => (
                    <RadioGroupItem
                      key={plan.value}
                      value={plan.value}
                      label={plan.label}
                      description={plan.description}
                    />
                  ))}
                </RadioGroup>
                <FieldError />
              </Field>
            </FormField>
            <FormField name="country" validate={required("Choose your country.")}>
              <Field required>
                <FieldLabel>Country</FieldLabel>
                <NativeSelect placeholder="Select a country">
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
                <FieldError />
              </Field>
            </FormField>
          </div>
        </TabsContent>

        <TabsContent value="preferences" className="pt-4">
          <div ref={panelRef("preferences")} className="grid gap-4">
            <FormField name="newsletter">
              <Field>
                <Switch label="Send me the monthly newsletter" />
              </Field>
            </FormField>
            <FormField name="terms" validate={mustAccept}>
              <Field required>
                <Checkbox label="I accept the terms of service" />
                <FieldDescription>Required to create an account.</FieldDescription>
                <FieldError />
              </Field>
            </FormField>
          </div>
        </TabsContent>

        <TabsContent value="review" className="pt-4">
          <div ref={panelRef("review")}>
            <h3 className="mb-2 font-semibold">Review your details</h3>
            <dl className="grid gap-2 text-sm sm:grid-cols-[10rem_1fr_auto] sm:items-center">
              {(
                [
                  ["Name", values.name, "account"],
                  ["Email", values.email, "account"],
                  ["Plan", labelOf(PLANS, values.plan), "plan"],
                  [
                    "Country",
                    COUNTRIES.find((c) => c.code === values.country)?.name ?? "—",
                    "plan",
                  ],
                  ["Newsletter", values.newsletter ? "Yes" : "No", "preferences"],
                ] as const
              ).map(([label, value, target]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 truncate">{value || "—"}</dd>
                  <dd>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${label.toLowerCase()}`}
                      onClick={() => setStep(target)}
                    >
                      Edit
                    </Button>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </TabsContent>
      </Tabs>

      <FormMessage />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={back} disabled={index === 0}>
          Back
        </Button>
        {step === "review" ? (
          <FormSubmit>
            {({ isSubmitting }) => (
              <Button type="submit" loading={isSubmitting}>
                Create account
              </Button>
            )}
          </FormSubmit>
        ) : (
          <Button type="button" onClick={() => void next()}>
            Next
          </Button>
        )}
        <span className="ms-auto text-sm text-muted-foreground" aria-live="polite">
          Step {index + 1} of {STEPS.length}
        </span>
      </div>
    </Form>
  );
}
