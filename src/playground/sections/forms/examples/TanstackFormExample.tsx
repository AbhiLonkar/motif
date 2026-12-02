import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { Input } from "@/registry/ui/input";
import { Switch } from "@/registry/ui/switch";
import { Select } from "@/registry/ui/select";
import { Slider } from "@/registry/ui/slider";
import { Button } from "@/registry/ui/button";

const PLANS = ["Starter", "Team", "Enterprise"];

/** TanStack's meta.errors can hold anything a validator returned; keep the strings. */
function messages(errors: readonly unknown[], show: boolean) {
  if (!show) return undefined;
  const list = errors.filter((e): e is string => typeof e === "string" && e.length > 0);
  return list.length > 0 ? list : undefined;
}

/**
 * A small TanStack Form: every Motif control takes `value` + a change callback, so each
 * `form.Field` render prop wires `field.state.value` / `field.handleChange` / `field.handleBlur`
 * and passes `meta.errors` to `<Field error>`.
 */
export function TanstackFormExample() {
  const [result, setResult] = useState("");
  const form = useForm({
    defaultValues: { workspace: "", plan: "Team", seats: 5, newsletter: true },
    onSubmit: ({ value }) => {
      setResult(JSON.stringify(value));
    },
  });

  return (
    <form
      noValidate
      aria-label="Workspace (TanStack Form)"
      className="grid max-w-md gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field
        name="workspace"
        validators={{
          onChange: ({ value }) =>
            value.trim().length < 3 ? "Use at least 3 characters." : undefined,
        }}
      >
        {(field) => (
          <Field required error={messages(field.state.meta.errors, field.state.meta.isTouched)}>
            <FieldLabel>Workspace name</FieldLabel>
            <Input
              name={field.name}
              value={field.state.value}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
            />
            <FieldError />
          </Field>
        )}
      </form.Field>

      <form.Field name="plan">
        {(field) => (
          <Field>
            <FieldLabel>Plan</FieldLabel>
            <Select
              name={field.name}
              items={PLANS}
              value={field.state.value}
              onValueChange={(value) => field.handleChange(value ?? "Team")}
              triggerProps={{ onBlur: field.handleBlur }}
            />
          </Field>
        )}
      </form.Field>

      <form.Field name="seats">
        {(field) => (
          <Field>
            <FieldLabel>Seats</FieldLabel>
            <Slider
              name={field.name}
              min={1}
              max={50}
              value={field.state.value}
              onValueChange={(value) =>
                field.handleChange(typeof value === "number" ? value : (value[0] ?? 1))
              }
              formatValue={(value) => `${value} seats`}
            />
            <FieldDescription>Billed per seat.</FieldDescription>
          </Field>
        )}
      </form.Field>

      <form.Field name="newsletter">
        {(field) => (
          <Switch
            name={field.name}
            label="Product newsletter"
            checked={field.state.value}
            onCheckedChange={(checked) => field.handleChange(checked)}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button type="submit" className="justify-self-start" loading={isSubmitting}>
            Create workspace
          </Button>
        )}
      </form.Subscribe>
      <output
        aria-label="Submitted values"
        className="font-mono text-xs break-all text-muted-foreground"
      >
        {result || "Submitted values appear here"}
      </output>
    </form>
  );
}
